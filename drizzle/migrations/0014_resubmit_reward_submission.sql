CREATE OR REPLACE FUNCTION public.resubmit_reward_submission(p_parent_id uuid, p_fields jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_admin boolean;
  p public.reward_submissions%ROWTYPE;
  v_brand boolean;
  v_title text := btrim(COALESCE(p_fields->>'title', ''));
  v_desc text := btrim(COALESCE(p_fields->>'description', ''));
  v_urls text[];
  v_image text;
  v_delivery text := p_fields->>'delivery_method';
  v_timing text := p_fields->>'fulfillment_timing';
  v_days int := NULLIF(p_fields->>'fulfillment_days', '')::int;
  v_date date := NULLIF(p_fields->>'fulfillment_date', '')::date;
  v_inv text := p_fields->>'inventory_type';
  v_count int := NULLIF(p_fields->>'inventory_count', '')::int;
  v_claims int;
  v_tier text;
  v_new uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  v_admin := public.has_role(v_uid, 'admin'::app_role);

  SELECT * INTO p FROM public.reward_submissions WHERE id = p_parent_id FOR UPDATE;
  IF NOT FOUND OR p.user_id IS DISTINCT FROM v_uid THEN RAISE EXCEPTION 'not_owner'; END IF;
  IF NOT p.is_latest_version THEN RAISE EXCEPTION 'not_latest_version'; END IF;
  IF NOT (p.status = 'rejected'
          OR (p.status = 'pending' AND p.change_requested_at IS NOT NULL)
          OR p.status = 'approved') THEN
    RAISE EXCEPTION 'not_editable';
  END IF;
  IF p.reward_origin = 'contributor' AND NOT (public.is_member_contribute_live() OR v_admin) THEN
    RAISE EXCEPTION 'member_contributions_paused';
  END IF;

  v_brand := COALESCE(p.is_brand_submission, false);

  IF v_title = '' OR length(v_title) > 100 THEN RAISE EXCEPTION 'invalid_title'; END IF;
  IF v_desc = '' OR length(v_desc) > 2500 THEN RAISE EXCEPTION 'invalid_description'; END IF;
  IF jsonb_typeof(p_fields->'image_urls') = 'array' THEN
    SELECT COALESCE(array_agg(x), '{}') INTO v_urls FROM jsonb_array_elements_text(p_fields->'image_urls') x;
  ELSE v_urls := '{}'; END IF;
  IF cardinality(v_urls) > 4 THEN RAISE EXCEPTION 'too_many_images'; END IF;
  v_image := COALESCE(NULLIF(p_fields->>'image_url', ''), v_urls[1]);
  IF v_delivery IS NULL OR v_delivery NOT IN ('instant_code','email','wallet_transfer','shipping','platform_delivery','scheduling','manual') THEN
    RAISE EXCEPTION 'invalid_delivery_method'; END IF;
  IF v_timing IS NULL OR v_timing NOT IN ('instant','within_days','on_date','ongoing') THEN
    RAISE EXCEPTION 'invalid_fulfillment_timing'; END IF;
  IF v_timing = 'within_days' THEN
    IF v_days IS NULL OR v_days < 1 OR v_days > 90 THEN RAISE EXCEPTION 'invalid_fulfillment_days'; END IF;
  ELSE v_days := NULL; END IF;
  IF v_timing = 'on_date' THEN
    IF v_date IS NULL OR v_date <= current_date THEN RAISE EXCEPTION 'invalid_fulfillment_date'; END IF;
  ELSE v_date := NULL; END IF;
  IF v_inv IS NULL OR v_inv NOT IN ('one','fixed','unlimited') THEN RAISE EXCEPTION 'invalid_inventory_type'; END IF;
  IF v_inv = 'fixed' THEN
    IF v_count IS NULL OR v_count < 2 OR v_count > 1000 THEN RAISE EXCEPTION 'invalid_inventory_count'; END IF;
  ELSE v_count := NULL; END IF;

  IF v_brand THEN
    v_claims := NULLIF(p_fields->>'claims_required', '')::int;
    IF v_claims IS NULL OR v_claims < 1 OR v_claims > 1000 THEN RAISE EXCEPTION 'invalid_claims_required'; END IF;
    v_tier := NULLIF(p_fields->>'required_status_tier', '');
    IF v_tier IS NOT NULL AND lower(v_tier) NOT IN ('bronze','silver','gold','platinum','diamond') THEN
      RAISE EXCEPTION 'invalid_required_status_tier'; END IF;
  ELSE
    v_claims := p.claims_required;
    v_tier := p.required_status_tier;
  END IF;

  INSERT INTO public.reward_submissions (
    user_id, reward_origin, is_brand_submission, sponsor_id, reward_type, lock_rate,
    floor_usd_amount, lock_option, nctr_rate_at_submission, claim_value_at_submission, multiplier_at_submission,
    nctr_amount_preview_at_submission, category, brand, nctr_value, claim_passes_required,
    min_status_tier, status_tier_claims_cost, browsing_tags,
    title, description, image_url, image_urls, delivery_method, scheduling_notes,
    fulfillment_timing, fulfillment_days, fulfillment_date, inventory_type, inventory_count,
    claims_required, required_status_tier,
    version, parent_submission_id, is_latest_version, status
  ) VALUES (
    p.user_id, p.reward_origin, p.is_brand_submission, p.sponsor_id, p.reward_type, p.lock_rate,
    p.floor_usd_amount, p.lock_option, p.nctr_rate_at_submission, p.claim_value_at_submission, p.multiplier_at_submission,
    p.nctr_amount_preview_at_submission, p.category, p.brand, p.nctr_value, p.claim_passes_required,
    p.min_status_tier, p.status_tier_claims_cost, p.browsing_tags,
    v_title, v_desc, v_image, v_urls, v_delivery, NULLIF(p_fields->>'scheduling_notes', ''),
    v_timing, v_days, v_date, v_inv, v_count,
    v_claims, v_tier,
    p.version + 1, p.id, true, 'pending'
  ) RETURNING id INTO v_new;

  UPDATE public.reward_submissions SET is_latest_version = false WHERE id = p.id;
  RETURN v_new;
END;
$$;

REVOKE ALL ON FUNCTION public.resubmit_reward_submission(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resubmit_reward_submission(uuid, jsonb) TO authenticated;