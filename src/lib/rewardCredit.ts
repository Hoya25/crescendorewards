// Reward page credit, window and cost wording. One place, so the page, its
// dialogs and the tests agree. No imports: the test file loads this directly.

export type CreditKind = 'everyday' | 'official' | 'direct';

export interface RewardBrand {
  name: string;
  slug: string;
  accent_color: string | null;
  link: string | null;
  story: string | null;
  consent: boolean;
  /** Sent by the server when it reports whether the brand is hidden. Absent means not known. */
  hidden?: boolean | null;
  /** The brand's own logo; a joined brand's stands in for its name in headlines. */
  logo_url?: string | null;
  /** Brand page fields; the reward page does not read them. */
  tagline?: string | null;
  image_url?: string | null;
}

export type ImageFit = 'contain' | 'cover';

/**
 * How a reward's picture sits in its frame. 'cover' fills the frame edge to
 * edge (no mat, no padding, no blend); anything else is 'contain', the picture
 * whole on its mat.
 */
export function imageFit(value: unknown): ImageFit {
  return value === 'cover' ? 'cover' : 'contain';
}

/** A joined brand's logo, shown in place of its name set in type; null for every other brand. */
export function headlineLogo(brand: RewardBrand | null | undefined): string | null {
  if (!isJoinedBrand(brand)) return null;
  const url = (brand!.logo_url || '').trim();
  return url || null;
}

/** The only kind labels. "MEMBER PICK" is not used. */
export const CREDIT_KIND_LABELS: Record<CreditKind, string> = {
  everyday: 'SPOTLIGHT',
  official: 'OFFICIAL',
  direct: 'SPONSORED',
};

/** The eyebrow on a joined brand's page, /brands/:slug. */
export const BRAND_PAGE_EYEBROW = 'BRAND ALLY';

export const DEFAULT_ACCENT = '#5A5A58';
export const NCTR_ALLIANCE_SLUG = 'nctr-alliance';

const STATUS_ORDER = ['bronze', 'silver', 'gold', 'platinum', 'diamond'];

export function isCreditKind(v: unknown): v is CreditKind {
  return v === 'everyday' || v === 'official' || v === 'direct';
}

/**
 * A direct credit names a brand, so it needs that brand's consent. Without
 * consent the brand is not credited, and not shown, on the page.
 */
export function brandIsShown(kind: unknown, brand: RewardBrand | null | undefined): boolean {
  if (!brand) return false;
  if (kind === 'direct' && brand.consent !== true) return false;
  return true;
}

/** Kind label for the eyebrow, or null when no credit applies. */
export function creditKindLabel(kind: unknown, brand: RewardBrand | null | undefined): string | null {
  if (!isCreditKind(kind)) return null;
  if (kind === 'direct' && !brandIsShown(kind, brand)) return null;
  return CREDIT_KIND_LABELS[kind];
}

/** The "SPONSORED BY" line, or null when no credit block is shown. */
export function creditName(kind: unknown, brand: RewardBrand | null | undefined): string | null {
  if (kind === 'everyday') return "Members' everyday shopping";
  if (kind === 'official') return 'NCTR Alliance';
  if (kind === 'direct') return brandIsShown(kind, brand) ? brand!.name : null;
  return null;
}

export function statusName(status: string): string {
  const s = (status || '').trim().toLowerCase();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

/** ['gold','diamond','platinum'] -> "Gold, Platinum and Diamond" (status order). */
export function joinStatuses(statuses: string[] | null | undefined): string {
  const names = (statuses || [])
    .map((s) => (s || '').trim().toLowerCase())
    .filter((s) => STATUS_ORDER.includes(s))
    .sort((a, b) => STATUS_ORDER.indexOf(a) - STATUS_ORDER.indexOf(b))
    .filter((s, i, all) => all.indexOf(s) === i)
    .map(statusName);
  if (names.length <= 1) return names[0] || '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** True while the early window is running: a future date and at least one status. */
export function earlyWindowOpen(
  opensToAllAt: string | null | undefined,
  statuses: string[] | null | undefined,
  now: number = Date.now(),
): boolean {
  if (!opensToAllAt || !statuses || statuses.length === 0) return false;
  const t = new Date(opensToAllAt).getTime();
  return Number.isFinite(t) && now < t;
}

/** "December 22, 2026", or '' when the value is not a date. */
export function longDate(value: string | null | undefined): string {
  if (!value) return '';
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

/** 0 -> "costs no Claims", 1 -> "1 Claim", n -> "n Claims". */
export function costLabel(cost: number): string {
  if (!(cost > 0)) return 'costs no Claims';
  return cost === 1 ? '1 Claim' : `${cost} Claims`;
}

/** "<stock> available · <cost>"; the cost alone when stock is not tracked. */
export function availabilityLine(stock: number | null | undefined, cost: number): string {
  const c = costLabel(cost);
  return stock === null || stock === undefined ? c : `${stock} available · ${c}`;
}

/** "Not open yet" description: with the date when the server sends opens_at. */
export function notOpenYetText(opensAt: string | null | undefined): string {
  const d = longDate(opensAt);
  return d
    ? `This reward isn't open for claims yet. It opens on ${d}.`
    : "This reward isn't open for claims yet.";
}

/** True when a member's status is below the reward's status gate. No status counts as below. */
export function belowStatusGate(memberStatus: string | null | undefined, gate: string | null | undefined): boolean {
  const g = STATUS_ORDER.indexOf((gate || '').trim().toLowerCase());
  if (g < 0) return false;
  return STATUS_ORDER.indexOf((memberStatus || '').trim().toLowerCase()) < g;
}

/** Default colour for the eyebrow and the small mono labels. */
export const LABEL_COLOR = '#A3A3A0';
export const PAGE_BACKGROUND = '#0D0D0D';

function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec((hex || '').trim());
  if (!m) return NaN;
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** WCAG contrast ratio of two #RRGGBB colours; 0 when either is not a colour. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  if (!Number.isFinite(la) || !Number.isFinite(lb)) return 0;
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Reward page, top stage (dark). */
export const STAGE = {
  background: '#1C1C1A',
  text: '#EDEDE6',
  secondary: '#C4C4BC',
  quiet: '#96968E',
  line: '#383833',
  panel: '#252523',
  mat: '#EFEDE6',
  toneOnTone: '#3F3F3A',
  lime: '#E2FF6D',
} as const;

/** Reward page, lower half (paper). */
export const PAPER = {
  background: '#F5F4F0',
  ink: '#131313',
  secondary: '#3D3D3A',
  quiet: '#62625E',
  line: '#E4E0D5',
  card: '#FCFBF8',
} as const;

/**
 * The brand accent colours the eyebrow only when it reads at 4.5:1 on its
 * background; else the fallback label colour. The list checks against its own
 * page colour (the defaults); the reward page passes the stage's.
 */
export function eyebrowColor(
  accent: string | null | undefined,
  background: string = PAGE_BACKGROUND,
  fallback: string = LABEL_COLOR,
): string {
  return accent && contrastRatio(accent, background) >= 4.5 ? accent : fallback;
}

/** Eyebrow on another dark surface, falling back to the stage's quiet label. */
export function eyebrowColorOn(accent: string | null | undefined, background: string): string {
  return eyebrowColor(accent, background, STAGE.quiet);
}

/** The eyebrow on the reward page's stage: checked against #1C1C1A, falling back to #96968E. */
export function stageEyebrowColor(accent: string | null | undefined): string {
  return eyebrowColor(accent, STAGE.background, STAGE.quiet);
}

/** Claim button: off-white unless a joined brand's accent carries the ink. */
export const CLAIM_BUTTON_DEFAULT = STAGE.text;
export const CLAIM_BUTTON_TEXT = PAPER.ink;

/**
 * A joined brand: consent given, known not to be hidden, and not the Alliance
 * itself. A brand whose hidden state is not known does not count as joined.
 */
export function isJoinedBrand(brand: RewardBrand | null | undefined): boolean {
  if (!brand) return false;
  return brand.consent === true && brand.hidden === false && brand.slug !== NCTR_ALLIANCE_SLUG;
}

/**
 * Claim button background. A joined brand's accent, only on a reward that is
 * neither a spotlight (everyday) nor an official one, and only when #131313
 * reads on it at 4.5:1 or more; off-white #EDEDE6 in every other case.
 */
export function claimButtonColour(
  reward: { credit_kind?: string | null } | null | undefined,
  brand: RewardBrand | null | undefined,
): string {
  const kind = reward?.credit_kind;
  if (kind === 'everyday' || kind === 'official') return CLAIM_BUTTON_DEFAULT;
  if (!isJoinedBrand(brand)) return CLAIM_BUTTON_DEFAULT;
  const accent = (brand!.accent_color || '').trim();
  return contrastRatio(CLAIM_BUTTON_TEXT, accent) >= 4.5 ? accent : CLAIM_BUTTON_DEFAULT;
}

/**
 * "Visit <brand>" button on the brand page: the brand's accent when #131313
 * reads on it at 4.5:1 or more (the claim button's test), else off-white.
 */
export function visitButtonColour(brand: Pick<RewardBrand, 'accent_color'> | null | undefined): string {
  const accent = (brand?.accent_color || '').trim();
  return contrastRatio(CLAIM_BUTTON_TEXT, accent) >= 4.5 ? accent : CLAIM_BUTTON_DEFAULT;
}

/** Official headline: the title without its leading "NCTR " (the wordmark stands in for it). */
export function officialHeadline(title: string | null | undefined): string {
  return (title || '').replace(/^\s*NCTR\s+/i, '').trim();
}

/** The line above the claim area for a reward with a status gate. */
export function statusGateLine(gateName: string, memberStatusName: string | null | undefined, meetsGate: boolean): string {
  return meetsGate && memberStatusName ? `Your ${memberStatusName} status opens this.` : `Opens at ${gateName}.`;
}

/** "Needs 20 Claims. You have 5." */
export function needsClaimsLine(price: number, balance: number): string {
  return `Needs ${price === 1 ? '1 Claim' : `${price} Claims`}. You have ${balance}.`;
}

export type ClaimArea = 'preview' | 'sold_out' | 'opens_on' | 'gated' | 'needs_claims' | 'claim';

/**
 * What the claim area shows: one state at a time, first match wins.
 * 'opens_on' mirrors the server: a future opens_to_all_at with no early
 * statuses refuses every member until the date.
 */
export function claimAreaState(i: {
  preview: boolean;
  stock: number | null | undefined;
  opensToAllAt: string | null | undefined;
  earlyStatuses: string[] | null | undefined;
  belowGate: boolean;
  signedIn: boolean;
  balanceKnown: boolean;
  balance: number;
  price: number;
  now?: number;
}): ClaimArea {
  if (i.preview) return 'preview';
  if (i.stock !== null && i.stock !== undefined && i.stock <= 0) return 'sold_out';
  const t = i.opensToAllAt ? new Date(i.opensToAllAt).getTime() : NaN;
  if (Number.isFinite(t) && (i.now ?? Date.now()) < t && (!i.earlyStatuses || i.earlyStatuses.length === 0)) return 'opens_on';
  if (i.signedIn && i.belowGate) return 'gated';
  if (i.signedIn && i.balanceKnown && i.balance < i.price) return 'needs_claims';
  return 'claim';
}

/** "5 Claims", "1 Claim": a count of Claims, for the balance line. */
export function claimsCount(n: number): string {
  return n === 1 ? '1 Claim' : `${n} Claims`;
}

/** One reward as get_rewards_list returns it. Pages with their own read fill what they have. */
export interface RewardListItem {
  id: string;
  title: string;
  category: string | null;
  image_url: string | null;
  image_fit?: string | null;
  cost: number;
  claims_required?: number | null;
  status_tier_claims_cost?: Record<string, number> | null;
  stock_quantity?: number | null;
  claim_limit?: number | null;
  total_claims?: number | null;
  min_tier_required?: string | null;
  early_access_statuses?: string[] | null;
  opens_to_all_at?: string | null;
  publish_at?: string | null;
  unpublish_at?: string | null;
  is_preview?: boolean | null;
  sponsor_name?: string | null;
  credit_kind?: string | null;
  /** Set by the server only when the brand is visible and may be credited. */
  brand?: { name: string; slug: string; accent_color: string | null } | null;
}

/** Kind label for a list card. A direct credit shows only when the server sent its brand. */
export function tileKindLabel(kind: unknown, hasBrand: boolean): string | null {
  if (!isCreditKind(kind)) return null;
  if (kind === 'direct' && !hasBrand) return null;
  return CREDIT_KIND_LABELS[kind];
}

/**
 * The one state line on a list card: the first that applies, else null.
 * memberStatus is null when signed out; statusKnown is false while a
 * signed-in member's status is still loading (no line is guessed).
 */
export function tileStateLine(i: {
  stock: number | null | undefined;
  claimLimit: number | null | undefined;
  totalClaims: number | null | undefined;
  opensToAllAt: string | null | undefined;
  earlyStatuses: string[] | null | undefined;
  gate: string | null | undefined;
  signedIn: boolean;
  statusKnown: boolean;
  memberStatus: string | null | undefined;
  now?: number;
}): string | null {
  if (i.stock === 0) return 'All claimed.';
  if (i.claimLimit !== null && i.claimLimit !== undefined && (i.totalClaims ?? 0) >= i.claimLimit) return 'All claimed.';
  if (earlyWindowOpen(i.opensToAllAt, i.earlyStatuses, i.now)) return `Open to ${joinStatuses(i.earlyStatuses)} now.`;
  const gate = (i.gate || '').trim().toLowerCase();
  if (STATUS_ORDER.includes(gate)) {
    if (!i.signedIn) return `Opens at ${statusName(gate)}.`;
    if (i.statusKnown && belowStatusGate(i.memberStatus, gate)) return `Opens at ${statusName(gate)}.`;
  }
  return null;
}

/**
 * The listing window, the same rule get_rewards_list applies: listed from
 * publish_at (when set) until unpublish_at (when set).
 */
export function isListedNow(
  publishAt: string | null | undefined,
  unpublishAt: string | null | undefined,
  now: number = Date.now(),
): boolean {
  if (publishAt && !(Date.parse(publishAt) <= now)) return false;
  if (unpublishAt && !(Date.parse(unpublishAt) > now)) return false;
  return true;
}
