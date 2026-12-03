// Pure decision helpers for the Sign In account check. No I/O.
export type CheckOutcome = "rate_limited" | "unavailable" | "not_found" | "skip_unconfirmed" | "proceed";
export type LinkOutcome = "keep" | "same" | "fill" | "none";

export function decideCheck(input: {
  rateLimited: boolean;
  bhStatus: "ok" | "not_found" | "error";
  emailConfirmed?: boolean;
}): CheckOutcome {
  if (input.rateLimited) return "rate_limited";
  if (input.bhStatus === "error") return "unavailable";
  if (input.bhStatus === "not_found") return "not_found";
  if (input.emailConfirmed === false) return "skip_unconfirmed";
  return "proceed";
}

export function decideLink(existingBhId?: string | null, incomingBhId?: string | null): LinkOutcome {
  const existing = existingBhId || "";
  const incoming = incomingBhId || "";
  // Mismatch only when both ids are present and different.
  if (existing && incoming && existing !== incoming) return "keep";
  if (existing) return "same";
  if (!existing && incoming) return "fill";
  return "none";
}
