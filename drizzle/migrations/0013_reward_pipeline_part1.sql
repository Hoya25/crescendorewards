-- Reward pipeline repair, part 1 of 3. Additive only.
ALTER TABLE public.reward_submissions
  ADD COLUMN IF NOT EXISTS change_request_reason text,
  ADD COLUMN IF NOT EXISTS change_requested_at timestamptz,
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS decided_at timestamptz;
CREATE TABLE public.reward_brand_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL REFERENCES public.reward_submissions(id),
  sponsor_id uuid NOT NULL REFERENCES public.sponsors(id),
  content_hash text NOT NULL,
  approved_by uuid NOT NULL,
  approval_text text NOT NULL,
  approved_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.reward_brand_approvals TO authenticated;
GRANT ALL ON public.reward_brand_approvals TO service_role;
ALTER TABLE public.reward_brand_approvals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can view brand approvals" ON public.reward_brand_approvals FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));
CREATE INDEX reward_brand_approvals_submission_idx ON public.reward_brand_approvals (submission_id, content_hash);
CREATE OR REPLACE FUNCTION public.reward_submission_content_hash(s public.reward_submissions)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
 SELECT md5(jsonb_build_array(s.title, s.description, s.image_url, to_jsonb(s.image_urls), s.category, s.delivery_method, s.scheduling_notes, s.fulfillment_timing, s.fulfillment_days, s.fulfillment_date, s.inventory_type, s.inventory_count, s.stock_quantity, s.claims_required, s.required_status_tier, s.min_status_tier, s.status_tier_claims_cost)::text)
$$;
INSERT INTO public.admin_settings (setting_key, setting_value) VALUES ('member_contribute_live', '"false"') ON CONFLICT (setting_key) DO NOTHING;
CREATE OR REPLACE FUNCTION public.is_member_contribute_live()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
 SELECT COALESCE((SELECT replace(setting_value::text, '"', '') = 'true' FROM public.admin_settings WHERE setting_key = 'member_contribute_live'), false)
$function$;
REVOKE ALL ON FUNCTION public.is_member_contribute_live() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_member_contribute_live() TO authenticated;
CREATE OR REPLACE FUNCTION public.create_reward_from_submission()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
 v_reward_id uuid;
 v_gate text;
 v_cost integer;
 v_stock integer;
 v_sp_name text;
 v_sp_logo text;
 v_sp_site text;
BEGIN
 IF NEW.status = 'approved' AND (OLD.status IS NULL OR OLD.status != 'approved') THEN
  IF NEW.sponsor_id IS NOT NULL OR NEW.reward_origin = 'sponsor' THEN
   IF NOT EXISTS (SELECT 1 FROM public.reward_brand_approvals a WHERE a.submission_id = NEW.id AND a.content_hash = public.reward_submission_content_hash(NEW)) THEN
    RAISE EXCEPTION 'brand_approval_required' USING HINT = 'This listing is linked to a brand. It can be published only after the brand approves this exact version in writing.';
   END IF;
  END IF;
  v_gate := lower(nullif(btrim(coalesce(NEW.min_status_tier, NEW.required_status_tier, '')), ''));
  IF v_gate IN ('all', 'none') THEN v_gate := NULL; END IF;
  v_cost := COALESCE(NEW.claims_required, NEW.claim_passes_required, 1);
  v_stock := COALESCE(NEW.stock_quantity, CASE NEW.inventory_type WHEN 'one' THEN 1 WHEN 'fixed' THEN NEW.inventory_count ELSE NULL END);
  IF NEW.sponsor_id IS NOT NULL THEN
   SELECT name, logo_url, website_url INTO v_sp_name, v_sp_logo, v_sp_site FROM public.sponsors WHERE id = NEW.sponsor_id;
  END IF;
  SELECT r.id INTO v_reward_id FROM public.rewards r WHERE r.submission_id = NEW.id ORDER BY r.created_at DESC LIMIT 1;
  IF v_reward_id IS NULL AND NEW.parent_submission_id IS NOT NULL THEN
   WITH RECURSIVE anc(id, depth) AS (
    SELECT NEW.parent_submission_id, 1 UNION ALL
    SELECT p.parent_submission_id, anc.depth + 1 FROM anc JOIN public.reward_submissions p ON p.id = anc.id WHERE p.parent_submission_id IS NOT NULL AND anc.depth < 100
   ) SELECT r.id INTO v_reward_id FROM public.rewards r WHERE r.submission_id IN (SELECT id FROM anc) ORDER BY r.created_at DESC LIMIT 1;
  END IF;
  IF v_reward_id IS NOT NULL THEN
   UPDATE public.rewards SET title = NEW.title, description = NEW.description, category = NEW.category, cost = v_cost, image_url = NEW.image_url, stock_quantity = v_stock, is_active = true, submission_id = NEW.id,
    floor_usd_amount = NEW.floor_usd_amount, lock_option = NEW.lock_option, multiplier_at_submission = NEW.multiplier_at_submission,
    claims_required = v_cost, contributor_user_id = CASE WHEN NEW.reward_origin = 'contributor' THEN NEW.user_id ELSE NULL END, reward_origin = NEW.reward_origin,
    min_tier_required = v_gate, required_status_tier = v_gate, min_status_tier = v_gate,
    delivery_method = COALESCE(NEW.delivery_method, delivery_method), delivery_instructions = COALESCE(NEW.scheduling_notes, delivery_instructions), status_tier_claims_cost = COALESCE(NEW.status_tier_claims_cost, '{}'::jsonb),
    linked_sponsor_id = COALESCE(NEW.sponsor_id, linked_sponsor_id), is_sponsored = CASE WHEN NEW.sponsor_id IS NOT NULL THEN true ELSE is_sponsored END,
    sponsor_name = CASE WHEN NEW.sponsor_id IS NOT NULL THEN v_sp_name ELSE sponsor_name END, sponsor_logo_url = CASE WHEN NEW.sponsor_id IS NOT NULL THEN v_sp_logo ELSE sponsor_logo_url END, sponsor_link = CASE WHEN NEW.sponsor_id IS NOT NULL THEN v_sp_site ELSE sponsor_link END
   WHERE id = v_reward_id;
   NEW.admin_notes := COALESCE(NEW.admin_notes || E'\n\n', '') || 'Updated reward ID: ' || v_reward_id::text;
  ELSE
   INSERT INTO public.rewards (title, description, category, cost, image_url, stock_quantity, is_active, is_featured, submission_id, floor_usd_amount, lock_option, multiplier_at_submission, claims_required, contributor_user_id, reward_origin, min_tier_required, required_status_tier, min_status_tier, delivery_method, delivery_instructions, status_tier_claims_cost, linked_sponsor_id, is_sponsored, sponsor_name, sponsor_logo_url, sponsor_link)
   VALUES (NEW.title, NEW.description, NEW.category, v_cost, NEW.image_url, v_stock, true, false, NEW.id, NEW.floor_usd_amount, NEW.lock_option, NEW.multiplier_at_submission, v_cost, CASE WHEN NEW.reward_origin = 'contributor' THEN NEW.user_id ELSE NULL END, NEW.reward_origin, v_gate, v_gate, v_gate, COALESCE(NEW.delivery_method, 'email'), NEW.scheduling_notes, COALESCE(NEW.status_tier_claims_cost, '{}'::jsonb), NEW.sponsor_id, NEW.sponsor_id IS NOT NULL, v_sp_name, v_sp_logo, v_sp_site)
   RETURNING id INTO v_reward_id;
   NEW.admin_notes := COALESCE(NEW.admin_notes || E'\n\n', '') || 'Published to marketplace as reward ID: ' || v_reward_id::text;
  END IF;
  RAISE NOTICE 'Reward % from submission %', v_reward_id, NEW.id;
  NEW.decided_at := now();
 END IF;
 RETURN NEW;
END;
$function$;
CREATE OR REPLACE FUNCTION public.guard_submission_owner_columns()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
BEGIN
 IF current_user NOT IN ('anon', 'authenticated') THEN RETURN NEW; END IF;
 IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin'::app_role) THEN RETURN NEW; END IF;
 IF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.sponsor_id IS DISTINCT FROM OLD.sponsor_id OR NEW.reward_origin IS DISTINCT FROM OLD.reward_origin OR NEW.is_brand_submission IS DISTINCT FROM OLD.is_brand_submission OR NEW.status IS DISTINCT FROM OLD.status OR NEW.admin_notes IS DISTINCT FROM OLD.admin_notes OR NEW.change_request_reason IS DISTINCT FROM OLD.change_request_reason OR NEW.change_requested_at IS DISTINCT FROM OLD.change_requested_at OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason OR NEW.decided_at IS DISTINCT FROM OLD.decided_at THEN
  RAISE EXCEPTION 'submission_field_locked';
 END IF;
 RETURN NEW;
END;
$function$;
CREATE TRIGGER guard_submission_owner_columns BEFORE UPDATE ON public.reward_submissions FOR EACH ROW EXECUTE FUNCTION public.guard_submission_owner_columns();
CREATE OR REPLACE FUNCTION public.reward_submission_before_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
 v_uid uuid := auth.uid();
 v_admin boolean := false;
 v_own uuid;
BEGIN
 IF v_uid IS NOT NULL THEN v_admin := public.has_role(v_uid, 'admin'::app_role); END IF;
 IF v_uid IS NOT NULL AND NOT v_admin THEN
  NEW.status := 'pending';
  IF COALESCE(NEW.is_brand_submission, false) THEN NEW.reward_origin := 'sponsor';
  ELSIF NEW.reward_origin IS DISTINCT FROM 'contributor' THEN NEW.reward_origin := 'contributor'; END IF;
  IF NEW.reward_origin = 'contributor' AND NOT public.is_member_contribute_live() THEN RAISE EXCEPTION 'member_contributions_paused'; END IF;
 END IF;
 IF COALESCE(NEW.is_brand_submission, false) THEN
  IF NOT (v_admin AND NEW.sponsor_id IS NOT NULL) THEN
   SELECT s.id INTO v_own FROM public.sponsors s JOIN public.unified_profiles up ON up.id = s.user_id WHERE up.auth_user_id = NEW.user_id AND s.is_active ORDER BY s.created_at LIMIT 1;
   IF v_uid IS NOT NULL AND NOT v_admin AND v_own IS NULL THEN RAISE EXCEPTION 'sponsor_link_required'; END IF;
   NEW.sponsor_id := v_own;
  END IF;
 ELSIF v_uid IS NOT NULL AND NOT v_admin THEN NEW.sponsor_id := NULL;
 END IF;
 RETURN NEW;
END;
$function$;
CREATE TRIGGER reward_submission_before_insert BEFORE INSERT ON public.reward_submissions FOR EACH ROW EXECUTE FUNCTION public.reward_submission_before_insert();
CREATE OR REPLACE FUNCTION public.link_sponsor_submissions()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_auth uuid;
BEGIN
 IF NEW.user_id IS NULL THEN RETURN NEW; END IF;
 IF TG_OP = 'UPDATE' AND OLD.user_id IS NOT DISTINCT FROM NEW.user_id THEN RETURN NEW; END IF;
 SELECT auth_user_id INTO v_auth FROM public.unified_profiles WHERE id = NEW.user_id;
 IF v_auth IS NULL THEN RETURN NEW; END IF;
 WITH linked AS (UPDATE public.reward_submissions SET sponsor_id = NEW.id WHERE is_brand_submission AND sponsor_id IS NULL AND user_id = v_auth RETURNING id)
 UPDATE public.rewards r SET linked_sponsor_id = NEW.id WHERE r.submission_id IN (SELECT id FROM linked) AND r.linked_sponsor_id IS NULL;
 RETURN NEW;
END;
$function$;
CREATE TRIGGER link_sponsor_submissions AFTER INSERT OR UPDATE OF user_id ON public.sponsors FOR EACH ROW EXECUTE FUNCTION public.link_sponsor_submissions();