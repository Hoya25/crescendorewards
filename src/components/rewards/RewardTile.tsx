import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuthContext } from '@/contexts/AuthContext';
import { useUnifiedUser } from '@/contexts/UnifiedUserContext';
import { NCTRNIcon } from '@/components/brand/NCTRLogos';
import { InlineWordmark } from '@/components/rewards/InlineWordmark';
import { CATEGORY_LABELS } from '@/constants/rewards';
import { getRewardPriceForUser } from '@/utils/getRewardPrice';
import { isPreviewReward } from '@/lib/previewRewards';
import {
  costLabel,
  eyebrowColorOn,
  STAGE,
  imageFit,
  officialHeadline,
  statusName,
  tileKindLabel,
  tileStateLine,
  type RewardListItem,
} from '@/lib/rewardCredit';

const HEAD = "'Barlow Condensed', sans-serif";
const BODY = "'DM Sans', sans-serif";
const MONO = "'DM Mono', monospace";

/** The list uses the reward stage's single palette. */
export const LIST = STAGE;

/** Dark page frame shared by the reward lists: 1200 wide, 32px sides (16 at 390). */
export function RewardListShell({ children }: { children: ReactNode }) {
  const { isAuthenticated, setShowAuthModal, setAuthMode } = useAuthContext();
  return (
    <div className="reward-dark reward-stage min-h-screen" style={{ background: LIST.background, color: LIST.text, fontFamily: BODY, fontSize: 16 }}>
      {/* Signed out there is no app frame: a minimal bar, home and sign in. */}
      {!isAuthenticated && (
        <header className="mx-auto flex w-full max-w-[1200px] items-center justify-between px-4 sm:px-8 pt-5">
          <Link
            to="/"
            className="outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#EDEDE6]"
            style={{ fontFamily: HEAD, fontWeight: 800, fontSize: 20, letterSpacing: '0.04em', textTransform: 'uppercase', lineHeight: 1, color: LIST.text }}
          >
            Crescendo
          </Link>
          <button
            type="button"
            onClick={() => { setAuthMode('signin'); setShowAuthModal(true); }}
            className="hover:underline underline-offset-4 outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#EDEDE6]"
            style={{ fontFamily: MONO, fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase', color: LIST.secondary }}
          >
            Sign in
          </button>
        </header>
      )}
      <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-8 pt-8 lg:pt-12 pb-32 lg:pb-16">{children}</div>
    </div>
  );
}

/** The list heading: Barlow Condensed 900 caps, 40px at 390 and 56px at 1280. */
export function RewardListHeading({ children }: { children: ReactNode }) {
  return (
    <h1 className="text-[40px] lg:text-[56px]" style={{ fontFamily: HEAD, fontWeight: 900, textTransform: 'uppercase', lineHeight: 1, color: LIST.text }}>
      {children}
    </h1>
  );
}

/** One quiet line: loading, empty, and the line under a heading. */
export function RewardListNote({ children, status = false }: { children: ReactNode; status?: boolean }) {
  return (
    <p role={status ? 'status' : undefined} style={{ fontFamily: MONO, fontSize: 14, color: LIST.quiet }}>
      {children}
    </p>
  );
}

/** Three columns at 1280, two at 768, one at 390; 24px gaps. */
export function RewardGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">{children}</div>;
}

/**
 * The one reward card. The whole card is a link to the reward page; nothing
 * inside it is a button. Claiming, backing and saving happen on that page.
 */
export function RewardTile({ reward }: { reward: RewardListItem }) {
  const { user } = useAuthContext();
  const { tier, loading: memberLoading } = useUnifiedUser();
  const signedIn = !!user;
  const memberStatus = signedIn ? tier?.tier_name?.toLowerCase() ?? null : null;

  const official = reward.credit_kind === 'official';
  const brand = reward.brand ?? null;
  const kindLabel = tileKindLabel(reward.credit_kind, !!brand);
  const category = reward.category ? (CATEGORY_LABELS[reward.category] || statusName(reward.category)).toUpperCase() : '';
  const eyebrow = kindLabel && category ? `${kindLabel} · ${category}` : kindLabel || category;

  // Same rule as the reward page: the member's own entry in status_tier_claims_cost, else cost.
  const price = signedIn
    ? getRewardPriceForUser(
        { id: reward.id, cost: reward.cost, status_tier_claims_cost: reward.status_tier_claims_cost ?? null },
        memberStatus ?? '',
      ).price
    : reward.cost;

  const state = tileStateLine({
    stock: reward.stock_quantity,
    claimLimit: reward.claim_limit,
    totalClaims: reward.total_claims,
    opensToAllAt: reward.opens_to_all_at,
    earlyStatuses: reward.early_access_statuses,
    gate: reward.min_tier_required,
    signedIn,
    statusKnown: !memberLoading,
    memberStatus,
  });

  return (
    <Link
      to={`/rewards/${reward.id}`}
      className="block border border-[#383833] hover:border-[#96968E] transition-colors outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#EDEDE6]"
      style={{ background: LIST.panel, color: LIST.text }}
    >
      <div className="aspect-[4/3] w-full overflow-hidden" style={{ background: reward.image_url && imageFit(reward.image_fit) === 'contain' ? LIST.mat : LIST.panel }}>
        {reward.image_url ? (
          // 'cover' fills the frame edge to edge; every other reward is shown whole, with padding.
          <img
            src={reward.image_url}
            alt=""
            loading="lazy"
            className={imageFit(reward.image_fit) === 'cover' ? 'h-full w-full object-cover' : 'h-full w-full object-contain p-4'}
            style={{ mixBlendMode: imageFit(reward.image_fit) === 'contain' ? 'multiply' : undefined }}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center p-6 text-center">
            {official ? (
              <span aria-hidden="true"><NCTRNIcon size={64} fill={LIST.toneOnTone} /></span>
            ) : (
              <span className="text-[32px]" style={{ fontFamily: HEAD, fontWeight: 900, textTransform: 'uppercase', lineHeight: 0.95, overflowWrap: 'anywhere' }}>
                {brand?.name || reward.title}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="p-4">
        {eyebrow && (
          <p style={{ fontFamily: MONO, fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase', color: eyebrowColorOn(brand?.accent_color, LIST.panel) }}>
            {eyebrow}
          </p>
        )}
        <h2 className="mt-2 line-clamp-2" style={{ fontFamily: HEAD, fontSize: 24, fontWeight: 800, textTransform: 'uppercase', lineHeight: 1.05, color: LIST.text }}>
          {official ? <><InlineWordmark fill={LIST.text} /> {officialHeadline(reward.title)}</> : reward.title}
        </h2>
        {/* A preview reward cannot be claimed yet: the label stands where the cost would be. */}
        <p className="mt-2" style={{ fontFamily: MONO, fontSize: 14, color: LIST.secondary }}>{isPreviewReward(reward) ? 'PREVIEW' : costLabel(price)}</p>
        {state && <p className="mt-1" style={{ fontFamily: MONO, fontSize: 14, color: LIST.quiet }}>{state}</p>}
      </div>
    </Link>
  );
}
