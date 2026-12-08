-- 0018_claim_path_server.sql
-- Claim path, part 1a (server): payout switch, one-transaction claim recording,
-- second claim path closed to members, no claim limit unless one is chosen.

-- ── a. Contributor payout switch (off) ──────────────────────────────────────
INSERT INTO public.admin_settings (setting_key, setting_value, description)
VALUES ('contributor_payout_enabled', 'false'::jsonb,
  'When exactly JSON true, process-claim pays contributors through Bounty Hunter. Anything else refuses contributor claims.')
ON CONFLICT (setting_key) DO NOTHING;

-- ── b. One-transaction claim recording ──────────────────────────────────────
CREATE OR REPLACE FUNCTION public.record_reward_claim(
  p_claim_id uuid,
  p_user_id uuid,
  p_reward_id uuid,
  p_amount integer,
  p_shipping_info jsonb,
  p_delivery_method text,
  p_contributor_user_id uuid,
  p_nctr_credited integer,
  p_nctr_rate numeric,
  p_contributor_settled boolean,
  p_bh_credit_response jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  v_stock integer;
  v_claim_limit integer;
  v_new_balance integer;
  v_available integer;
BEGIN
  -- 1) Amount must be a non-negative number.
  IF p_amount IS NULL OR p_amount < 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_amount');
  END IF;

  -- 2) Lock the reward row so concurrent claims on it queue up.
  SELECT stock_quantity, claim_limit
    INTO v_stock, v_claim_limit
    FROM public.rewards
   WHERE id = p_reward_id
     FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'reward_not_found');
  END IF;

  -- 3) Claim limit: total claims across all members. NULL means no limit.
  IF v_claim_limit IS NOT NULL THEN
    IF (SELECT count(*) FROM public.rewards_claims WHERE reward_id = p_reward_id) >= v_claim_limit THEN
      RETURN jsonb_build_object('success', false, 'error', 'claim_limit_reached');
    END IF;
  END IF;

  -- 4) Stock.
  IF v_stock IS NOT NULL AND v_stock <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'reward_sold_out');
  END IF;

  -- 5) Atomic debit: only succeeds when the balance covers the amount.
  UPDATE public.profiles
     SET claim_balance = claim_balance - p_amount
   WHERE id = p_user_id
     AND claim_balance >= p_amount
  RETURNING claim_balance INTO v_new_balance;
  IF NOT FOUND THEN
    SELECT claim_balance INTO v_available FROM public.profiles WHERE id = p_user_id;
    RETURN jsonb_build_object(
      'success', false,
      'error', 'insufficient_claims',
      'required', p_amount,
      'available', COALESCE(v_available, 0)
    );
  END IF;

  -- 6) Stock down by one, when stock is tracked.
  IF v_stock IS NOT NULL THEN
    UPDATE public.rewards
       SET stock_quantity = stock_quantity - 1
     WHERE id = p_reward_id;
  END IF;

  -- 7) The claim row, same columns and values process-claim wrote before.
  INSERT INTO public.rewards_claims (
    id, user_id, reward_id, claimed_at, status,
    shipping_info, delivery_method, contributor_user_id,
    nctr_credited_to_contributor, nctr_rate_at_claim,
    contributor_settlement_at, bh_credit_response
  ) VALUES (
    p_claim_id, p_user_id, p_reward_id, now(), 'pending',
    p_shipping_info, p_delivery_method, p_contributor_user_id,
    p_nctr_credited, p_nctr_rate,
    CASE WHEN p_contributor_settled THEN now() END, p_bh_credit_response
  );

  -- 8) Done.
  RETURN jsonb_build_object('success', true, 'claim_id', p_claim_id, 'new_balance', v_new_balance);
END;
$function$;

REVOKE ALL ON FUNCTION public.record_reward_claim(uuid, uuid, uuid, integer, jsonb, text, uuid, integer, numeric, boolean, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_reward_claim(uuid, uuid, uuid, integer, jsonb, text, uuid, integer, numeric, boolean, jsonb)
  TO service_role;

-- ── c. Close the second claim path to members (S5) ──────────────────────────
-- Function, body and owner are kept. service_role and the owner keep EXECUTE.
REVOKE EXECUTE ON FUNCTION public.claim_reward(uuid, jsonb) FROM PUBLIC, anon, authenticated;

-- ── d. No claim limit unless one is chosen ──────────────────────────────────
-- Before 0018: rewards.claim_limit DEFAULT 10; all 22 rewards had claim_limit = 10; 0 rows in rewards_claims.
ALTER TABLE public.rewards ALTER COLUMN claim_limit SET DEFAULT NULL;
UPDATE public.rewards SET claim_limit = NULL WHERE claim_limit IS NOT NULL;
