/** Claims the welcome message may state: the server's number, and only when it granted the bonus in this call. */
export function claimsGrantedNow(bonus: unknown): number | null {
  const b = bonus as { success?: unknown; awarded?: unknown; claims?: unknown } | null | undefined;
  if (!b || b.success !== true || b.awarded !== true) return null;
  const n = Number(b.claims);
  return Number.isFinite(n) && n > 0 ? n : null;
}
