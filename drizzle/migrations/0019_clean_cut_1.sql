-- Clean cut 1: one Claims balance, drop the dead paths, close S8.
-- No CASCADE anywhere: if anything outside this list still depends on a
-- dropped object, the whole migration fails and nothing is applied.
-- No stored balance is read, copied, reset or deleted here.

-- 1. ONE CLAIMS BALANCE ------------------------------------------------------
-- The reverse sync no longer copies claim_balance from crescendo_data into
-- profiles. Copied from the live definition; only that one line is removed.
CREATE OR REPLACE FUNCTION public.sync_unified_to_profiles()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_exists boolean;
  v_crescendo_data jsonb;
BEGIN
  -- Check if a corresponding profile exists
  SELECT EXISTS(SELECT 1 FROM profiles WHERE id = NEW.auth_user_id) INTO v_profile_exists;
  
  IF NOT v_profile_exists THEN
    -- No legacy profile to update
    RETURN NEW;
  END IF;
  
  -- Extract crescendo_data for legacy fields
  v_crescendo_data := COALESCE(NEW.crescendo_data, '{}'::jsonb);
  
  -- Update the legacy profiles table with unified profile data
  UPDATE profiles
  SET
    email = COALESCE(NEW.email, email),
    full_name = COALESCE(NEW.display_name, full_name),
    avatar_url = COALESCE(NEW.avatar_url, avatar_url),
    wallet_address = COALESCE(NEW.wallet_address, wallet_address),
    -- Sync crescendo-specific data if present in crescendo_data
    level = COALESCE((v_crescendo_data->>'level')::integer, level),
    locked_nctr = COALESCE((v_crescendo_data->>'locked_nctr')::integer, locked_nctr),
    available_nctr = COALESCE((v_crescendo_data->>'available_nctr')::integer, available_nctr),
    bio = COALESCE(v_crescendo_data->>'bio', bio),
    updated_at = now()
  WHERE id = NEW.auth_user_id;
  
  -- Log the sync activity
  INSERT INTO cross_platform_activity_log (user_id, platform, action_type, action_data)
  VALUES (
    NEW.id,
    'crescendo',
    'profile_reverse_sync',
    jsonb_build_object(
      'synced_fields', jsonb_build_object(
        'email', NEW.email,
        'display_name', NEW.display_name,
        'avatar_url', NEW.avatar_url,
        'wallet_address', NEW.wallet_address
      ),
      'synced_at', now()
    )
  );
  
  RETURN NEW;
END;
$function$;

-- 2. SECOND CLAIM PATH AND SHARE PAYOUT --------------------------------------
DROP FUNCTION public.claim_reward(uuid, jsonb);
DROP FUNCTION public.track_reward_conversion(text, uuid);
DROP FUNCTION public.get_user_share_analytics();
DROP TABLE public.reward_shares;

-- 3. RESERVED HANDLES: ADMIN-ONLY READ (S8) ----------------------------------
DROP POLICY "Anyone can check reservations" ON public.reserved_handles;
CREATE POLICY "Admins can view reserved handles" ON public.reserved_handles
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

-- 4a. GROUNDBALL -------------------------------------------------------------
-- Tables member_groundball_status, groundball_rewards, member_reward_selections
-- and reward_redemptions stay (they hold rows), with their triggers.
DROP FUNCTION public.groundball_select_reward(uuid);
DROP FUNCTION public.groundball_swap_reward(uuid, boolean);
DROP FUNCTION public.groundball_purchase_bonus_slot();
DROP FUNCTION public.groundball_redeem_selection(uuid, text);
DROP FUNCTION public.groundball_ensure_status(uuid);

-- 4b. GEAR VAULT -------------------------------------------------------------
DROP FUNCTION public.gear_vault_claim_item(uuid);
DROP TABLE public.gear_vault_items;   -- its two triggers go with it
DROP TABLE public.gear_vault_config;  -- its trigger goes with it
DROP FUNCTION public.block_gear_vault_client_writes();

-- 4c. BUYING CLAIMS ----------------------------------------------------------
-- purchases and claim_packages stay.
DROP TABLE public.stripe_processed_events;

-- 4d. MEMBER GIFTING ---------------------------------------------------------
-- claim_gifts, cancel_gift, get_gift_stats and admin_credit_claims stay.
DROP FUNCTION public.send_gift_from_balance(text, integer, text);
DROP FUNCTION public.claim_gift(text);

-- 4e. SHARING AND CHECK-INS --------------------------------------------------
DROP FUNCTION public.perform_social_share(text);
DROP FUNCTION public.get_share_status(uuid);
DROP FUNCTION public.perform_daily_checkin();
DROP FUNCTION public.get_checkin_streak(uuid);
DROP TABLE public.social_shares;
DROP TABLE public.check_ins;

-- 4f. EMPTY TABLES WITH NO READER --------------------------------------------
DROP TABLE public.creator_referral_earnings;
DROP TABLE public.contributed_reward_earnings;
