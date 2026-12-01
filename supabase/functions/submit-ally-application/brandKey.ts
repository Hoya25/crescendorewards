/** Registrable domain from a site URL: lowercased, leading www. dropped, last two labels (three for known two-part suffixes). */
const TWO_PART_SUFFIXES = new Set(['co.uk', 'com.au', 'co.nz', 'co.jp', 'com.br', 'org.uk', 'net.au', 'co.za', 'com.mx']);

export function brandKeyFrom(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const labels = host.split('.').filter(Boolean);
    if (labels.length < 2) return null;
    const lastTwo = labels.slice(-2).join('.');
    if (TWO_PART_SUFFIXES.has(lastTwo)) return labels.length >= 3 ? labels.slice(-3).join('.') : null;
    return lastTwo;
  } catch {
    return null;
  }
}
