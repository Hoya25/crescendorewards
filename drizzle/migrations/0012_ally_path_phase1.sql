-- A. Preview setting (off by default)
INSERT INTO public.admin_settings (setting_key, setting_value)
VALUES ('ally_path_live', '"false"') ON CONFLICT (setting_key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.is_ally_path_live()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT replace(setting_value::text, '"', '') = 'true'
                   FROM public.admin_settings WHERE setting_key = 'ally_path_live'), false)
$$;
REVOKE ALL ON FUNCTION public.is_ally_path_live() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_ally_path_live() TO anon, authenticated;

-- C. Rate-limit table (hashes only, no client access)
CREATE TABLE public.ally_application_attempts (
  id bigserial PRIMARY KEY,
  email_hash text NOT NULL,
  ip_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ally_application_attempts TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.ally_application_attempts_id_seq TO service_role;
REVOKE ALL ON public.ally_application_attempts FROM anon, authenticated;
ALTER TABLE public.ally_application_attempts ENABLE ROW LEVEL SECURITY;
CREATE INDEX ally_attempts_email_idx ON public.ally_application_attempts (email_hash, created_at);
CREATE INDEX ally_attempts_ip_idx ON public.ally_application_attempts (ip_hash, created_at);

-- D. Link the records
ALTER TABLE public.sponsor_applications ADD COLUMN brand_key text;
ALTER TABLE public.sponsors
  ADD COLUMN brand_key text,
  ADD COLUMN application_id uuid REFERENCES public.sponsor_applications(id),
  ADD COLUMN bh_brand_ref text;
CREATE UNIQUE INDEX sponsors_one_per_profile ON public.sponsors(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX sponsors_contact_email_lower_idx ON public.sponsors (lower(contact_email));
ALTER TABLE public.reward_submissions ADD COLUMN sponsor_id uuid REFERENCES public.sponsors(id);

CREATE OR REPLACE FUNCTION public.create_reward_from_submission()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_reward_id uuid;
  v_gate text;
BEGIN
  IF NEW.status = 'approved' AND (OLD.status IS NULL OR OLD.status != 'approved') THEN
    v_gate := lower(nullif(btrim(coalesce(NEW.min_status_tier, NEW.required_status_tier, '')), ''));
    IF v_gate IN ('all', 'none') THEN
      v_gate := NULL;
    END IF;

    INSERT INTO public.rewards (
      title,
      description,
      category,
      cost,
      image_url,
      stock_quantity,
      is_active,
      is_featured,
      submission_id,
      floor_usd_amount,
      lock_option,
      multiplier_at_submission,
      claims_required,
      contributor_user_id,
      reward_origin,
      min_tier_required
    )
    VALUES (
      NEW.title,
      NEW.description,
      NEW.category,
      COALESCE(NEW.claims_required, NEW.claim_passes_required, 1),
      NEW.image_url,
      NEW.stock_quantity,
      true,
      false,
      NEW.id,
      NEW.floor_usd_amount,
      NEW.lock_option,
      NEW.multiplier_at_submission,
      COALESCE(NEW.claims_required, NEW.claim_passes_required, 1),
      CASE WHEN NEW.reward_origin = 'contributor' THEN NEW.user_id ELSE NULL END,
      NEW.reward_origin,
      v_gate
    )
    RETURNING id INTO v_reward_id;

    -- Ally Path: link the reward to its sponsor when the submission carries one
    IF NEW.sponsor_id IS NOT NULL THEN
      UPDATE public.rewards
         SET linked_sponsor_id = NEW.sponsor_id,
             sponsor_name = (SELECT name FROM public.sponsors WHERE id = NEW.sponsor_id)
       WHERE id = v_reward_id;
    END IF;

    RAISE NOTICE 'Created reward % from submission %', v_reward_id, NEW.id;

    NEW.admin_notes := COALESCE(NEW.admin_notes || E'\n\n', '') ||
                       'Published to marketplace as reward ID: ' || v_reward_id::text;
  END IF;

  RETURN NEW;
END;
$function$;

-- E. Claim by email (confirmed email only)
CREATE OR REPLACE FUNCTION public.claim_sponsor_by_email()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text; v_confirmed timestamptz;
  v_profile uuid; v_existing uuid; v_match uuid; v_n int;
BEGIN
  IF v_uid IS NULL THEN RETURN jsonb_build_object('linked', false, 'reason', 'auth'); END IF;
  SELECT email, email_confirmed_at INTO v_email, v_confirmed FROM auth.users WHERE id = v_uid;
  IF v_confirmed IS NULL THEN RETURN jsonb_build_object('linked', false, 'reason', 'unverified'); END IF;
  SELECT id INTO v_profile FROM public.unified_profiles WHERE auth_user_id = v_uid LIMIT 1;
  IF v_profile IS NULL THEN RETURN jsonb_build_object('linked', false, 'reason', 'none'); END IF;
  SELECT id INTO v_existing FROM public.sponsors WHERE user_id = v_profile LIMIT 1;
  IF v_existing IS NOT NULL THEN RETURN jsonb_build_object('linked', true, 'sponsor_id', v_existing); END IF;
  SELECT count(*), min(id::text)::uuid INTO v_n, v_match FROM public.sponsors
   WHERE is_active = true AND user_id IS NULL AND lower(contact_email) = lower(v_email);
  IF v_n = 0 THEN RETURN jsonb_build_object('linked', false, 'reason', 'none'); END IF;
  IF v_n > 1 THEN RETURN jsonb_build_object('linked', false, 'reason', 'ambiguous'); END IF;
  UPDATE public.sponsors SET user_id = v_profile WHERE id = v_match;
  RETURN jsonb_build_object('linked', true, 'sponsor_id', v_match);
END $$;
REVOKE ALL ON FUNCTION public.claim_sponsor_by_email() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_sponsor_by_email() TO authenticated;

-- F. Status for the caller's own linked sponsor
CREATE OR REPLACE FUNCTION public.my_ally_path_status()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH s AS (
    SELECT sp.id FROM public.sponsors sp
    JOIN public.unified_profiles up ON up.id = sp.user_id
    WHERE up.auth_user_id = auth.uid() LIMIT 1
  )
  SELECT CASE
    WHEN NOT EXISTS (SELECT 1 FROM s) THEN NULL
    WHEN EXISTS (SELECT 1 FROM public.rewards r, s WHERE r.linked_sponsor_id = s.id AND r.is_active) THEN 'listed'
    WHEN EXISTS (SELECT 1 FROM public.reward_submissions rs, s WHERE rs.sponsor_id = s.id) THEN 'submitted'
    ELSE 'applied' END
$$;
REVOKE ALL ON FUNCTION public.my_ally_path_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_ally_path_status() TO authenticated;