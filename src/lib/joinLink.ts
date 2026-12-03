/** Bounty Hunter hand-off for the Join page. Codes are sanitised; return_to passes only for the Mall's post-login page. */
const BH_ORIGIN = 'https://bountyhunter.nctr.live';
const MALL_ORIGIN = 'https://themall.nctr.live';

export function sanitizeCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const v = raw.trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
  return v || null;
}

export function safeReturnTo(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.origin === MALL_ORIGIN && u.pathname === '/post-login' ? raw : null;
  } catch {
    return null;
  }
}

export function buildJoinHref(
  signupBase: string,
  { pathname, search, slug, code }: { pathname: string; search: string; slug?: string; code?: string },
): string {
  const q = new URLSearchParams(search);
  const cleanSlug = sanitizeCode(slug);
  if (pathname.startsWith('/join/') && cleanSlug) return `${BH_ORIGIN}/join/${cleanSlug}`;

  let ref: string | null = null;
  let invite: string | null = null;
  if (pathname.startsWith('/ref/') || pathname.startsWith('/invite/')) ref = sanitizeCode(code);
  else {
    ref = sanitizeCode(q.get('ref')) ?? sanitizeCode(q.get('invite'));
    if (!ref) invite = sanitizeCode(q.get('code'));
  }

  const url = new URL(signupBase);
  if (ref) url.searchParams.set('ref', ref);
  else if (invite) url.searchParams.set('code', invite);
  const back = safeReturnTo(q.get('return_to'));
  if (back) url.searchParams.set('return_to', back);
  return url.toString();
}
