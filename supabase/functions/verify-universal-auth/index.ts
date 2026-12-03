import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";
import { tierForCommitted } from "../_shared/tierFromCommitted.ts";
import { secretsMatch } from "../_shared/secretGuard.ts";
import { decideCheck, decideLink } from "../_shared/authCheck.ts";

// Tier in the lookup answer: computed from committed NCTR, title-case; left out below Bronze.
function withCommittedTier(profile: Record<string, unknown>) {
  const tier = tierForCommitted(Number(profile?.nctr_locked_points ?? 0));
  return tier ? { ...profile, crescendo_tier: tier } : { ...profile };
}

const BH_ADMIN_API = "https://auibudfactqhisvmiotw.supabase.co/functions/v1/admin-api";
const SITE_ORIGIN = "https://crescendo.nctr.live";
const DEFAULT_REDIRECT = `${SITE_ORIGIN}/dashboard`;
// Account-check limits per rolling hour. To switch the limit off, raise these.
const EMAIL_LIMIT_PER_HOUR = 3;
const IP_LIMIT_PER_HOUR = 30;

function safeRedirect(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_REDIRECT;
  try {
    const u = new URL(value);
    if (u.protocol === "https:" && u.origin === SITE_ORIGIN) return u.toString();
  } catch (_) { /* fall through */ }
  return DEFAULT_REDIRECT;
}

async function hmacHex(key: string, value: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function clientIp(req: Request): string {
  const cf = req.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return "unknown";
}
// NOTE: no shared/static password exists anymore. Sessions are only ever
// established through one-time magic links / OTP tokens.


Deno.serve(async (req: Request) => {
  const corsResponse = handleCorsPreflightRequest(req);
  if (corsResponse) return corsResponse;

  const headers = { ...getCorsHeaders(req), "Content-Type": "application/json" };

  try {
    if (req.method !== "POST") {
      return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers });
    }

    const body = await req.json();
    const { email, action, bh_user_id, display_name, avatar_url, referral_code, nctr_balance, redirect_to, token } = body;

    // Create service-role client
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const bhServiceKey = Deno.env.get("BOUNTY_HUNTER_SERVICE_KEY") || Deno.env.get("SYNC_SECRET") || "";

    // --- Helper: call BH admin-api ---
    async function callBH(bhAction: string, payload: Record<string, unknown>) {
      console.log("[callBH] action:", bhAction);
      const res = await fetch(BH_ADMIN_API, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-sync-secret": bhServiceKey,
        },
        body: JSON.stringify({ action: bhAction, ...payload }),
      });
      console.log("[callBH] BH responded:", res.status);
      if (!res.ok) {
        console.error("[callBH] BH error status:", res.status);
        return null;
      }
      return await res.json();
    }

    // --- Helper: ensure auth user exists (never sets or resets a password) ---
    async function ensureAuthUser(emailAddr: string, displayName?: string, bhUserId?: string) {
      const PER_PAGE = 1000;
      let existingAuthUser: any = null;
      for (let page = 1; ; page++) {
        const { data: pageData, error: listErr } = await supabase.auth.admin.listUsers({ page, perPage: PER_PAGE });
        if (listErr) {
          console.error("[ensureAuthUser] list_failed");
          return null;
        }
        const users = pageData?.users ?? [];
        existingAuthUser = users.find((u: any) => u.email?.toLowerCase() === emailAddr) || null;
        if (existingAuthUser || users.length < PER_PAGE) break;
      }

      if (existingAuthUser) {
        // Existing accounts are left untouched — credentials are never rewritten here.
        return existingAuthUser;
      } else {
        const { data: newUser, error: createAuthErr } = await supabase.auth.admin.createUser({
          email: emailAddr,
          email_confirm: true,
          user_metadata: {
            display_name: displayName || "User",
            source: "bounty_hunter",
            bh_user_id: bhUserId || undefined,
          },
        });
        if (createAuthErr) {
          console.error("Auto-provision auth user failed:", createAuthErr.message);
          return null;
        }
        console.log("[ensureAuthUser] provisioned");
        return newUser?.user || null;
      }

    }

    // --- Helper: set bh_user_id only when no other profile already holds it ---
    async function fillBhId(profileId: string, bhId: string): Promise<boolean> {
      const { data: holder } = await supabase
        .from("unified_profiles")
        .select("id")
        .eq("bh_user_id", bhId)
        .neq("id", profileId)
        .limit(1)
        .maybeSingle();
      if (holder) {
        console.warn("[link] bh_id_held_elsewhere profile:", profileId);
        return false;
      }
      await supabase.from("unified_profiles").update({ bh_user_id: bhId }).eq("id", profileId);
      return true;
    }

    // --- Helper: ensure unified_profiles row ---
    async function ensureProfile(emailAddr: string, bhData: any) {
      const { data: existing } = await supabase
        .from("unified_profiles")
        .select("*, status_tiers(tier_name)")
        .eq("email", emailAddr)
        .maybeSingle();

      if (existing) {
        const link = decideLink(existing.bh_user_id, bhData.bh_user_id);
        if (link === "fill") {
          await fillBhId(existing.id, bhData.bh_user_id);
        } else if (link === "keep") {
          console.warn("[ensureProfile] link_mismatch profile:", existing.id);
        }
        return existing;
      }

      // Look up Bronze tier for new profiles
      const { data: bronzeTier } = await supabase
        .from("status_tiers")
        .select("id")
        .ilike("tier_name", "bronze")
        .single();

      const { data: newProfile } = await supabase
        .from("unified_profiles")
        .insert({
          email: emailAddr,
          display_name: bhData.display_name || "User",
          avatar_url: bhData.avatar_url || null,
          bh_user_id: bhData.bh_user_id || null,
          current_tier_id: bronzeTier?.id || null,
          nctr_balance_points: typeof bhData.nctr_balance === "number" ? bhData.nctr_balance : 0,
          nctr_locked_points: typeof bhData.nctr_locked_points === "number" ? bhData.nctr_locked_points : 0,
          created_at: new Date().toISOString(),
        })
        .select("*")
        .single();

      return newProfile;
    }

    // ============================================================
    // ACTION: token_login (seamless BH → Crescendo via token)
    // ============================================================
    if (action === "token_login") {
      if (!token || !email) {
        return new Response(JSON.stringify({ success: false, error: "token and email required" }), { status: 400, headers });
      }

      const normalizedEmail = email.toLowerCase().trim();

      // Validate token with BH
      const bhResult = await callBH("verify_crescendo_token", { token, email: normalizedEmail });

      if (!bhResult || !bhResult.valid) {
        console.warn("[token_login] token_invalid");
        return new Response(JSON.stringify({ success: false, error: "Invalid or expired token" }), { status: 200, headers });
      }

      // Token valid — provision user (no password is ever set)
      await ensureAuthUser(normalizedEmail, bhResult.display_name, bhResult.bh_user_id);

      await ensureProfile(normalizedEmail, {
        bh_user_id: bhResult.bh_user_id,
        display_name: bhResult.display_name,
        nctr_balance: bhResult.nctr_balance,
        nctr_locked_points: bhResult.nctr_locked_points,
      });

      // Generate one-time magic link for real session establishment
      const { data: linkData, error: linkError } = await supabase.auth.admin.generateLink({
        type: "magiclink",
        email: normalizedEmail,
      });

      if (linkError || !linkData) {
        console.error("[token_login] Failed to generate magic link:", linkError?.message);
        return new Response(JSON.stringify({ success: false, error: "Failed to issue session" }), { status: 500, headers });
      }

      // Extract token_hash + type from the action_link
      const actionLink = linkData.properties?.action_link || "";
      let tokenHash = linkData.properties?.hashed_token || "";
      let otpType = "magiclink";
      try {
        const u = new URL(actionLink);
        tokenHash = u.searchParams.get("token_hash") || tokenHash;
        otpType = u.searchParams.get("type") || otpType;
      } catch (_) { /* ignore */ }

      if (!tokenHash) {
        console.error("[token_login] No token_hash in generated link");
        return new Response(JSON.stringify({ success: false, error: "Failed to issue session" }), { status: 500, headers });
      }

      return new Response(JSON.stringify({
        success: true,
        email: normalizedEmail,
        display_name: bhResult.display_name,
        token_hash: tokenHash,
        type: otpType,
      }), { status: 200, headers });
    }

    // ============================================================
    // ACTION: check_bh_account (manual login — verify email with BH)
    // ============================================================
    if (action === "check_bh_account") {
      if (!email) {
        return new Response(JSON.stringify({ success: false, error: "email is required" }), { status: 400, headers });
      }

      const normalizedEmail = email.toLowerCase().trim();
      const neutral = () => new Response(JSON.stringify({ success: true, neutral: true }), { status: 200, headers });

      // Rate limit before calling Bounty Hunter. Only HMAC hashes are stored.
      const hashKey = Deno.env.get("SYNC_SECRET") || "";
      if (!hashKey) {
        console.error("[check_bh_account] outcome: unavailable (no_hash_key)");
        return new Response(JSON.stringify({
          success: false,
          unavailable: true,
          error: "Sign-in is temporarily unavailable. Try again in a minute.",
        }), { status: 200, headers });
      }
      const emailHash = await hmacHex(hashKey, normalizedEmail);
      // Unknown connection: skip the connection limit so visitors never share one bucket.
      const ip = clientIp(req);
      const ipHash = ip === "unknown" ? null : await hmacHex(hashKey, ip);
      const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

      const [{ count: emailCount }, { count: ipCount }] = await Promise.all([
        supabase.from("auth_check_attempts").select("id", { count: "exact", head: true })
          .eq("kind", "email").eq("key_hash", emailHash).gte("created_at", hourAgo),
        ipHash
          ? supabase.from("auth_check_attempts").select("id", { count: "exact", head: true })
            .eq("kind", "ip").eq("key_hash", ipHash).gte("created_at", hourAgo)
          : Promise.resolve({ count: 0 }),
      ]);
      const rateLimited = (emailCount ?? 0) >= EMAIL_LIMIT_PER_HOUR || (ipCount ?? 0) >= IP_LIMIT_PER_HOUR;

      if (!rateLimited) {
        const rows: { kind: string; key_hash: string }[] = [{ kind: "email", key_hash: emailHash }];
        if (ipHash) rows.push({ kind: "ip", key_hash: ipHash });
        await supabase.from("auth_check_attempts").insert(rows);
      }
      await supabase.from("auth_check_attempts").delete().lt("created_at", dayAgo);

      let bhStatus: "ok" | "not_found" | "error" = "error";
      let bhResult: any = null;
      if (!rateLimited) {
        bhResult = await callBH("get_user_status", { email: normalizedEmail });
        if (bhResult && bhResult.status === "not_found") bhStatus = "not_found";
        else if (bhResult && !bhResult.error) bhStatus = "ok";
      }
      const emailConfirmed = typeof bhResult?.email_confirmed === "boolean" ? bhResult.email_confirmed : undefined;
      const outcome = decideCheck({ rateLimited, bhStatus, emailConfirmed });
      console.log("[check_bh_account] outcome:", outcome);
      if (outcome === "proceed" && emailConfirmed === undefined) {
        console.log("[check_bh_account] confirm_unknown");
      }

      if (outcome === "unavailable") {
        return new Response(JSON.stringify({
          success: false,
          unavailable: true,
          error: "Sign-in is temporarily unavailable. Try again in a minute.",
        }), { status: 200, headers });
      }

      // skip_unconfirmed, not_found and rate_limited: no account, profile or email.
      if (outcome !== "proceed") return neutral();

      // BH user found and confirmed: provision auth + profile. No password is set,
      // and no session is returned: the only way in is the one-time link.
      await ensureAuthUser(normalizedEmail, bhResult.display_name, bhResult.user_id || bhResult.bh_user_id);
      await ensureProfile(normalizedEmail, {
        bh_user_id: bhResult.user_id || bhResult.bh_user_id,
        display_name: bhResult.display_name,
        nctr_balance: bhResult.nctr_balance,
        nctr_locked_points: bhResult.nctr_locked_points,
        avatar_url: bhResult.avatar_url,
      });

      try {
        const anonClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
          auth: { persistSession: false },
        });
        const { error: otpError } = await anonClient.auth.signInWithOtp({
          email: normalizedEmail,
          options: {
            shouldCreateUser: false,
            emailRedirectTo: safeRedirect(redirect_to),
          },
        });
        if (otpError) console.error("[check_bh_account] otp_send_failed");
      } catch (_e) {
        console.error("[check_bh_account] otp_send_threw");
      }

      return neutral();
    }

    // ============================================================
    // ACTION: generate_magic_link (existing flow)
    // ============================================================
    if (action === "generate_magic_link") {
      // Verify sync secret for server-to-server calls
      const syncSecret = Deno.env.get("SYNC_SECRET");
      if (!syncSecret) {
        return new Response(JSON.stringify({ error: "Service not configured" }), { status: 503, headers });
      }
      if (!secretsMatch(req.headers.get("x-sync-secret"), syncSecret)) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers });
      }

      const normalizedEmail = (email || "").toLowerCase().trim();
      if (!normalizedEmail) {
        return new Response(JSON.stringify({ error: "email is required" }), { status: 400, headers });
      }

      await ensureAuthUser(normalizedEmail, display_name, bh_user_id);

      const { data: linkData, error: linkError } = await supabase.auth.admin.generateLink({
        type: "magiclink",
        email: normalizedEmail,
        options: {
          redirectTo: redirect_to || "https://crescendo.nctr.live/dashboard",
        },
      });

      if (linkError) {
        return new Response(JSON.stringify({ error: linkError.message }), { status: 500, headers });
      }

      return new Response(
        JSON.stringify({ magic_link: linkData?.properties?.action_link }),
        { status: 200, headers }
      );
    }

    // ============================================================
    // DEFAULT: Profile provisioning (server-to-server, requires SYNC_SECRET)
    // ============================================================
    const syncSecret = Deno.env.get("SYNC_SECRET");
    if (!syncSecret) {
      return new Response(JSON.stringify({ error: "Service not configured" }), { status: 503, headers });
    }
    if (!secretsMatch(req.headers.get("x-sync-secret"), syncSecret)) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers });
    }

    if (!email || typeof email !== "string") {
      return new Response(JSON.stringify({ error: "email is required" }), { status: 400, headers });
    }
    if (!bh_user_id || typeof bh_user_id !== "string") {
      return new Response(JSON.stringify({ error: "bh_user_id is required" }), { status: 400, headers });
    }
    if (!display_name || typeof display_name !== "string") {
      return new Response(JSON.stringify({ error: "display_name is required" }), { status: 400, headers });
    }

    const normalizedEmail = email.toLowerCase().trim();

    await ensureAuthUser(normalizedEmail, display_name, bh_user_id);

    // Check if profile already exists by email
    const { data: existing, error: selectError } = await supabase
      .from("unified_profiles")
      .select("*, status_tiers(tier_name)")
      .eq("email", normalizedEmail)
      .maybeSingle();

    if (selectError) {
      return new Response(JSON.stringify({ error: selectError.message }), { status: 500, headers });
    }

    if (existing) {
      const link = decideLink(existing.bh_user_id, bh_user_id);
      if (link === "keep") {
        return new Response(JSON.stringify({ error: "bh_user_id_mismatch" }), { status: 409, headers });
      }
      if (link === "fill" && await fillBhId(existing.id, bh_user_id)) {
        existing.bh_user_id = bh_user_id;
      }
      return new Response(JSON.stringify({ exists: true, profile: withCommittedTier(existing) }), { status: 200, headers });
    }

    // Also check by bh_user_id
    const { data: existingByBh } = await supabase
      .from("unified_profiles")
      .select("*, status_tiers(tier_name)")
      .eq("bh_user_id", bh_user_id)
      .maybeSingle();

    if (existingByBh) {
      return new Response(JSON.stringify({ exists: true, profile: withCommittedTier(existingByBh) }), { status: 200, headers });
    }

    // Look up Bronze tier
    const { data: bronzeTier } = await supabase
      .from("status_tiers")
      .select("id")
      .ilike("tier_name", "bronze")
      .single();

    // Create new profile
    const { data: newProfile, error: insertError } = await supabase
      .from("unified_profiles")
      .insert({
        email: normalizedEmail,
        display_name,
        avatar_url: avatar_url || null,
        bh_user_id,
        current_tier_id: bronzeTier?.id || null,
        nctr_balance_points: typeof nctr_balance === "number" ? nctr_balance : 0,
        created_at: new Date().toISOString(),
      })
      .select("*")
      .single();

    if (insertError) {
      return new Response(JSON.stringify({ error: insertError.message }), { status: 500, headers });
    }

    return new Response(JSON.stringify({ exists: false, profile: withCommittedTier(newProfile) }), { status: 201, headers });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), { status: 500, headers });
  }
});
