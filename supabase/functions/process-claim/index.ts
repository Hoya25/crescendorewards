import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SYNC_SECRET = Deno.env.get("SYNC_SECRET")!;
const BH_ADMIN_API_URL = "https://auibudfactqhisvmiotw.supabase.co/functions/v1/admin-api";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TIER_ORDER: Record<string, number> = {
  bronze: 1, silver: 2, gold: 3, platinum: 4, diamond: 5,
};

serve(async (req) => {
  const cors = getCorsHeaders(req);
  const preflight = handleCorsPreflightRequest(req);
  if (preflight) return preflight;

  const jhdr = { ...cors, "Content-Type": "application/json" };
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: jhdr });

  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  // ── STEP 1: Authenticate ──
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return json(401, { error: "unauthenticated" });

  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const token = authHeader.replace("Bearer ", "");
  const { data: userData, error: userErr } = await userClient.auth.getUser(token);
  if (userErr || !userData?.user?.id) return json(401, { error: "unauthenticated" });
  const userId = userData.user.id;

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // ── STEP 2: Parse body ──
  let body: any;
  try { body = await req.json(); } catch { return json(400, { error: "invalid_request", detail: "body must be JSON" }); }
  const reward_id = body?.reward_id;
  const shipping_info = body?.shipping_info ?? null;
  if (!reward_id || typeof reward_id !== "string" || !UUID_RE.test(reward_id)) {
    return json(400, { error: "invalid_request", detail: "reward_id required" });
  }

  console.log("[process-claim] starting", { reward_id, user_id: userId });

  // ── STEP 3: Read reward ──
  const { data: reward, error: rErr } = await admin.from("rewards").select("*").eq("id", reward_id).maybeSingle();
  if (rErr) return json(500, { error: "reward_read_failed", detail: rErr.message });
  if (!reward) return json(404, { error: "reward_not_found" });
  // Rehearsal rewards exist only for the accounts listed on them.
  if (reward.is_rehearsal === true && !(Array.isArray(reward.rehearsal_user_ids) && reward.rehearsal_user_ids.includes(userId))) {
    return json(404, { error: "reward_not_found" });
  }
  if (reward.is_active !== true) return json(409, { error: "reward_not_available" });
  // Preview rewards are visible but not claimable. Checked before any credit
  // or write; the database trigger on rewards_claims enforces it for every path.
  if (reward.is_preview === true) return json(409, { error: "reward_preview", detail: "This reward is a preview and is not claimable yet" });
  if (reward.stock_quantity !== null && !(reward.stock_quantity > 0)) {
    return json(409, { error: "reward_sold_out" });
  }

  // Publish window: not claimable before publish_at or from unpublish_at on.
  const nowMs = Date.now();
  if (reward.publish_at && nowMs < new Date(reward.publish_at).getTime()) {
    return json(409, { error: "reward_not_open_yet", opens_at: reward.publish_at });
  }
  if (reward.unpublish_at && nowMs >= new Date(reward.unpublish_at).getTime()) {
    return json(409, { error: "reward_closed" });
  }

  // Member's tier name: read once, used by the tier gate and the charge rule.
  const { data: up } = await admin
    .from("unified_profiles")
    .select("current_tier_id, status_tiers!unified_profiles_current_tier_id_fkey(tier_name)")
    .eq("auth_user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  const memberTierRaw: string | null = (up as any)?.status_tiers?.tier_name ?? null;

  // Early window: a head start for the listed statuses. From opens_to_all_at
  // onwards it no longer applies. Separate from the status gate below.
  if (reward.opens_to_all_at && nowMs < new Date(reward.opens_to_all_at).getTime()) {
    const earlyStatuses: string[] = Array.isArray(reward.early_access_statuses) ? reward.early_access_statuses : [];
    if (!memberTierRaw || !earlyStatuses.includes(memberTierRaw.toLowerCase())) {
      return json(409, { error: "reward_not_open_yet", opens_at: reward.opens_to_all_at });
    }
  }

  // ── STEP 5: Tier gate (canonical column: min_tier_required) ──
  const minTierRequired = reward.min_tier_required ?? reward.min_status_tier ?? reward.required_status_tier;
  if (minTierRequired) {
    const requiredTierName = String(minTierRequired).toLowerCase();

    const requiredRank = TIER_ORDER[requiredTierName] ?? 0;

    const memberTierName: string | null =
      memberTierRaw?.toLowerCase() ?? null;
    const memberRank = memberTierName ? (TIER_ORDER[memberTierName] ?? 0) : 0;

    if (!memberTierName || memberRank < requiredRank) {
      return json(403, {
        error: "tier_requirement_not_met",
        required_tier: minTierRequired,
        member_tier: memberTierName,
      });
    }
  }

  // ── Charge: the same rule the reward page shows (getRewardPriceForUser) ──
  // The member's entry in status_tier_claims_cost (exact key, then
  // case-insensitive), otherwise cost. claims_required no longer sets it.
  let tierOverride: number | null = null;
  const tierCostMap = reward.status_tier_claims_cost;
  if (memberTierRaw && tierCostMap && typeof tierCostMap === "object") {
    const map = tierCostMap as Record<string, unknown>;
    if (memberTierRaw in map && typeof map[memberTierRaw] === "number") {
      tierOverride = map[memberTierRaw] as number;
    } else {
      const key = Object.keys(map).find((k) => k.toLowerCase() === memberTierRaw.toLowerCase());
      if (key && typeof map[key] === "number") tierOverride = map[key] as number;
    }
  }
  const claims_required: number = tierOverride ?? reward.cost ?? 0;
  console.log("[process-claim] reward read", { reward_origin: reward.reward_origin, claims_required });

  // ── Read-only pre-check, so no contributor is paid for a claim the member
  // cannot afford. The real check is the atomic debit in record_reward_claim. ──
  const { data: profile, error: pErr } = await admin
    .from("profiles").select("claim_balance").eq("id", userId).maybeSingle();
  if (pErr) return json(500, { error: "profile_read_failed", detail: pErr.message });
  const claim_balance = profile?.claim_balance ?? 0;
  if (claim_balance < claims_required) {
    return json(402, { error: "insufficient_claims", required: claims_required, available: claim_balance });
  }

  // ── STEP 6: Branch ──
  const claim_id = crypto.randomUUID();
  const origin = reward.reward_origin;

  // Contributor payout switch: on only when admin_settings.contributor_payout_enabled
  // is exactly JSON true. A read error, a missing row or anything else counts as off.
  if (origin === "contributor") {
    let payoutEnabled = false;
    try {
      const { data: switchRow, error: switchError } = await admin
        .from("admin_settings")
        .select("setting_value")
        .eq("setting_key", "contributor_payout_enabled")
        .maybeSingle();
      payoutEnabled = !switchError && switchRow?.setting_value === true;
    } catch (_e) {
      payoutEnabled = false;
    }
    if (!payoutEnabled) {
      console.log("[process-claim] refused: contributor_payout_off", { reward_id });
      return json(409, { error: "contributor_payout_off" });
    }
  }
  let nctr_owed: number | null = null;
  let nctr_rate_at_claim: number | null = null;
  let contributor_user_id: string | null = null;
  let bh_credit_response: any = null;

  if (origin === "contributor") {
    contributor_user_id = reward.contributor_user_id;
    if (!contributor_user_id) {
      return json(503, { error: "contributor_unresolved", detail: "reward missing contributor_user_id" });
    }

    // (i) Resolve identity
    const { data: cu } = await admin
      .from("unified_profiles")
      .select("email, bh_user_id")
      .eq("auth_user_id", contributor_user_id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (!cu || (!cu.email && !cu.bh_user_id)) {
      return json(503, { error: "contributor_unresolved", detail: "Contributor identity could not be resolved" });
    }

    // (ii) Oracle
    const priceRes = await fetch(`${SUPABASE_URL}/functions/v1/get-nctr-price`, {
      method: "POST",
      headers: { Authorization: `Bearer ${SUPABASE_ANON_KEY}`, "Content-Type": "application/json" },
      body: "{}",
    });
    if (!priceRes.ok) {
      const t = await priceRes.text();
      return json(503, { error: "oracle_unavailable", detail: `status ${priceRes.status}: ${t}` });
    }
    const priceBody = await priceRes.json();
    const nctr_usd = Number(priceBody?.nctr_usd);
    if (!(nctr_usd > 0 && nctr_usd < 10000)) {
      return json(503, { error: "oracle_unavailable", detail: "Price out of bounds" });
    }
    console.log("[process-claim] price fetched", { nctr_usd });

    // (iii) Compute
    const usd = Number(reward.floor_usd_amount);
    const mult = Number(reward.multiplier_at_submission);
    const owed = Math.floor((usd * mult) / nctr_usd);
    if (!(owed > 0)) return json(500, { error: "computed_payout_invalid" });
    nctr_owed = owed;
    nctr_rate_at_claim = nctr_usd;

    // (v) Lock mapping
    let lock_type: string;
    if (reward.lock_option === "90lock") lock_type = "90LOCK";
    else if (reward.lock_option === "360lock") lock_type = "360LOCK";
    else return json(500, { error: "invalid_lock_option" });

    // (vi) BH credit
    console.log("[process-claim] BH credit called", { bh_user_id: cu.bh_user_id, nctr_owed });
    let bhRes: Response;
    try {
      bhRes = await fetch(BH_ADMIN_API_URL, {
        method: "POST",
        headers: { "x-sync-secret": SYNC_SECRET, "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "credit_member",
          user_id: cu.bh_user_id,
          email: cu.email,
          nctr_amount: nctr_owed,
          lock_type,
          source: "crescendo_contributor_settlement",
          merchant_id: `contributor_settlement_${claim_id}`,
          rate_used: nctr_usd,
          note: reward.title,
        }),
      });
    } catch (e: any) {
      console.error("[process-claim] BH credit fetch failed", e);
      return json(503, { error: "contributor_credit_failed", detail: e?.message ?? "fetch failed" });
    }
    const bhText = await bhRes.text();
    let bhBody: any = null;
    try { bhBody = JSON.parse(bhText); } catch { bhBody = { raw: bhText }; }
    console.log("[process-claim] BH credit response", { status: bhRes.status, body: bhBody });
    if (!bhRes.ok || bhBody?.success === false || bhBody?.error) {
      return json(503, { error: "contributor_credit_failed", detail: bhBody?.error ?? bhBody?.detail ?? bhText });
    }
    bh_credit_response = bhBody;
  } else if (origin === "sponsor" || origin === "admin_manual") {
    // no BH, no oracle
  } else {
    return json(500, { error: "unknown_reward_origin", detail: String(origin) });
  }

  // ── STEP 7: Local writes ──
  const errCode = origin === "contributor" ? "claim_settlement_recovery_required" : "claim_recording_failed";
  const logCritical = (where: string, error: unknown) => {
    if (origin === "contributor") {
      console.error("[process-claim] CRITICAL: BH credit succeeded but local DB write failed", {
        where, claim_id, contributor_user_id, nctr_owed, member_id: userId, error,
      });
    } else {
      console.error("[process-claim] local write failed", { where, claim_id, error });
    }
  };

  // One call, one transaction: limit and stock checks, atomic debit,
  // stock decrement and the claim row. A refusal writes nothing.
  const { data: rec, error: recErr } = await admin.rpc("record_reward_claim", {
    p_claim_id: claim_id,
    p_user_id: userId,
    p_reward_id: reward.id,
    p_amount: claims_required,
    p_shipping_info: shipping_info,
    p_delivery_method: reward.delivery_method,
    p_contributor_user_id: contributor_user_id,
    p_nctr_credited: nctr_owed,
    p_nctr_rate: nctr_rate_at_claim,
    p_contributor_settled: origin === "contributor",
    p_bh_credit_response: bh_credit_response,
  });
  if (recErr) {
    logCritical("record_reward_claim", recErr);
    return json(503, { error: errCode, detail: recErr.message });
  }
  if ((rec as any)?.success !== true) {
    const recError: string = String((rec as any)?.error ?? "unknown");
    // The Bounty Hunter credit already went through: this needs recovery.
    if (origin === "contributor") {
      logCritical("record_reward_claim", recError);
      return json(503, { error: errCode, detail: recError });
    }
    if (recError === "insufficient_claims") {
      return json(402, {
        error: "insufficient_claims",
        required: (rec as any)?.required ?? claims_required,
        available: (rec as any)?.available ?? 0,
      });
    }
    if (recError === "claim_limit_reached" || recError === "reward_sold_out") return json(409, { error: recError });
    if (recError === "reward_not_found") return json(404, { error: recError });
    if (recError === "invalid_amount") return json(400, { error: recError });
    logCritical("record_reward_claim", recError);
    return json(503, { error: errCode, detail: recError });
  }

  console.log("[process-claim] local writes complete", { claim_id });

  // ── STEP 8: Success ──
  return json(200, {
    success: true,
    claim_id,
    reward_origin: origin,
    claims_debited: claims_required,
    nctr_credited_to_contributor: nctr_owed,
    nctr_rate_at_claim,
  });
});
