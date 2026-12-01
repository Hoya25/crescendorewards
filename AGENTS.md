# Project rules
- Status Perks are queried from active, zero-cost, tier-gated rewards using existing reward columns; this avoids hardcoded inventory and routes fulfillment through the standard reward detail flow.
- Preserve integration identifiers and payload keys during commerce branding changes; only copy and destination URLs change to avoid breaking service contracts.
- Tier benefit copy comes only from the shared resolver (`src/lib/tierBenefits.ts` + `useTierBenefits`, mirrored server-side in `supabase/functions/_shared/tierBenefits.ts`) reading `status_tiers`, `tier_benefits` and active rewards; never hardcode per-tier benefit lists, so every surface, email and MCP tool stays in sync.
- Reward backing is written only through the `back_reward`/`withdraw_backing` RPCs and tallied only by the admin `tally_pick_cycle`; clients read aggregates via `backing_public`/`get_pick_cycles_public`, so the server decides weights.
- Preview (not-yet-claimable) rewards are flagged by `rewards.is_preview`; the `trg_reject_preview_reward_claim` trigger on `rewards_claims` refuses claims on them and `process-claim` rejects them before any credit, so no claim path can bypass the block.
- Any tier sent to Bounty Hunter (tier sync and the sign-in lookup answer) is computed at send time from committed NCTR via `supabase/functions/_shared/tierFromCommitted.ts`, title-case, and omitted below Bronze; stored tier ids are never forwarded, so the two apps can't drift on stale or lowercase values.
- Member screens show the committed balance only from `unified_profiles.nctr_locked_points` (via `useUnifiedUser().total360Locked`), Crescendo's mirror of Bounty Hunter's canonical balance; legacy `profiles` balance columns are not read for display.

- Landing sections use independent scroll reveals and a local reward-tiles switch; this keeps tall phone sections reachable and disabled catalog reads off.
- Landing status links reuse ProtectedRoute and its saved return path; this preserves the existing sign-in flow without a second auth implementation.
- Ally Path applications go only through the `submit-ally-application` function (validation, honeypot, salted-hash rate limit, service-role insert); `/become-sponsor` shows the new page only when `ally_path_live` is true or to admins, so the old page stays the public default until launch.
- Sponsor links on rewards are set inside `create_reward_from_submission()` in the same trigger transaction as the reward insert, so a sponsor-carrying submission can never yield an unlinked reward.
- Contribution entry uses shared live-setting and sponsor-access hooks, with matching database triggers; this keeps navigation helpful while the server enforces the pause and sponsor identity.
- Submission approval requires a matching written brand-approval hash and updates one reward across version lineage; this blocks unapproved brand publication and preserves reward identity and operational counters.
- Cross-page landing section links use `/#how-it-works`, with LandingPage scrolling after mount; this lets desktop and mobile Ally Path headers share the landing header's section target.
