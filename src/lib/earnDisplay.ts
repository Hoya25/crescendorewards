/** The note shown on an earnings row: the stored note without the internal reference that follows " · BH bounty". Display only. */
export function earningNote(notes: string | null | undefined): string {
  if (!notes) return '';
  const cut = notes.indexOf(' · BH bounty');
  return (cut === -1 ? notes : notes.slice(0, cut)).trim();
}

/** One step of a count-up from start to end: always between the two, and exactly end once the time is up. */
export function countUpValue(start: number, end: number, elapsed: number, duration: number): number {
  const progress = duration > 0 ? Math.min(Math.max(elapsed / duration, 0), 1) : 1;
  if (progress >= 1) return end;
  const eased = 1 - Math.pow(1 - progress, 3);
  return Math.round(start + (end - start) * eased);
}
