-- Security S3 + S4.
-- Part A (S3): award_onboarding_item refuses first_referral and pays
--   profile_completed / first_wishlist_item only when the member is eligible.
-- Part B (S4): members can no longer insert rewards directly; the guard now
--   also runs on INSERT. Admin, approved-submission and service-role paths
--   return early as before.

-- ===== Part A =====
CREATE OR REPLACE FUNCTION public.award_onboarding_item(p_item text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_auth uuid := auth.uid();
  v_profile_id uuid;
  v_amount integer;
  v_already boolean;
BEGIN
  IF v_auth IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_authenticated');
  END IF;

  v_amount := CASE p_item
    WHEN 'profile_completed'   THEN 10
    WHEN 'first_wishlist_item' THEN 10
    WHEN 'first_referral'      THEN 50
    ELSE NULL
  END;

  IF v_amount IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_item');
  END IF;

  IF p_item = 'first_referral' THEN
    RETURN jsonb_build_object('success', false, 'error', 'item_not_available');
  END IF;

  SELECT id INTO v_profile_id
  FROM public.unified_profiles
  WHERE auth_user_id = v_auth;

  IF v_profile_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'profile_not_found');
  END IF;

  IF p_item = 'profile_completed' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.unified_profiles
      WHERE id = v_profile_id
        AND NULLIF(btrim(display_name), '') IS NOT NULL
        AND NULLIF(avatar_url, '') IS NOT NULL
    ) THEN
      RETURN jsonb_build_object('success', false, 'error', 'not_eligible');
    END IF;
  ELSIF p_item = 'first_wishlist_item' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.reward_wishlists WHERE user_id = v_auth
    ) THEN
      RETURN jsonb_build_object('success', false, 'error', 'not_eligible');
    END IF;
  END IF;

  INSERT INTO public.user_onboarding (user_id)
  VALUES (v_profile_id)
  ON CONFLICT (user_id) DO NOTHING;

  IF p_item = 'profile_completed' THEN
    SELECT COALESCE(profile_completed, false) INTO v_already
    FROM public.user_onboarding WHERE user_id = v_profile_id FOR UPDATE;
  ELSIF p_item = 'first_wishlist_item' THEN
    SELECT COALESCE(first_wishlist_item, false) INTO v_already
    FROM public.user_onboarding WHERE user_id = v_profile_id FOR UPDATE;
  ELSE
    SELECT COALESCE(first_referral, false) INTO v_already
    FROM public.user_onboarding WHERE user_id = v_profile_id FOR UPDATE;
  END IF;

  IF v_already THEN
    RETURN jsonb_build_object('success', true, 'awarded', false, 'reason', 'already_awarded');
  END IF;

  IF p_item = 'profile_completed' THEN
    UPDATE public.user_onboarding
       SET profile_completed = true, profile_completed_at = now(),
           onboarding_nctr_awarded = COALESCE(onboarding_nctr_awarded, 0) + v_amount,
           updated_at = now()
     WHERE user_id = v_profile_id;
  ELSIF p_item = 'first_wishlist_item' THEN
    UPDATE public.user_onboarding
       SET first_wishlist_item = true, first_wishlist_item_at = now(),
           onboarding_nctr_awarded = COALESCE(onboarding_nctr_awarded, 0) + v_amount,
           updated_at = now()
     WHERE user_id = v_profile_id;
  ELSE
    UPDATE public.user_onboarding
       SET first_referral = true, first_referral_at = now(),
           onboarding_nctr_awarded = COALESCE(onboarding_nctr_awarded, 0) + v_amount,
           updated_at = now()
     WHERE user_id = v_profile_id;
  END IF;

  UPDATE public.profiles
  SET available_nctr = COALESCE(available_nctr, 0) + v_amount,
      updated_at = now()
  WHERE id = v_auth;

  INSERT INTO public.nctr_transactions (
    user_id, source, base_amount, status_multiplier, merch_lock_multiplier,
    final_amount, notes, lock_type
  ) VALUES (
    v_profile_id, 'onboarding', v_amount, 1, 1, v_amount,
    'Onboarding step: ' || p_item, '360lock'
  );

  RETURN jsonb_build_object('success', true, 'awarded', true, 'item', p_item, 'nctr', v_amount);
END;
$function$;

-- ===== Part B =====
CREATE OR REPLACE FUNCTION public.block_contributor_reward_economics()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS NOT NULL AND public.is_current_user_admin() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    RAISE EXCEPTION 'New rewards are created by an admin or from an approved submission'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.cost IS DISTINCT FROM OLD.cost
     OR NEW.claims_required IS DISTINCT FROM OLD.claims_required
     OR NEW.dollar_value IS DISTINCT FROM OLD.dollar_value
     OR NEW.status_tier_claims_cost IS DISTINCT FROM OLD.status_tier_claims_cost
     OR NEW.stock_quantity IS DISTINCT FROM OLD.stock_quantity
     OR NEW.min_tier_required IS DISTINCT FROM OLD.min_tier_required
     OR NEW.contribution_status IS DISTINCT FROM OLD.contribution_status
     OR NEW.contributed_by IS DISTINCT FROM OLD.contributed_by
     OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'Pricing, stock, tier gating and approval state are admin-owned; submit a new reward version for re-approval';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS guard_contributor_reward_economics ON public.rewards;
CREATE TRIGGER guard_contributor_reward_economics
  BEFORE INSERT OR UPDATE ON public.rewards
  FOR EACH ROW EXECUTE FUNCTION public.block_contributor_reward_economics();
