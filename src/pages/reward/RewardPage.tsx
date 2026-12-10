import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { track } from '@/lib/track';
import { toast } from '@/hooks/use-toast';
import { useAuthContext } from '@/contexts/AuthContext';
import { useUnifiedUser } from '@/contexts/UnifiedUserContext';
import { useTracking } from '@/contexts/ActivityTrackerContext';
import { useClaimBalance } from '@/hooks/useClaimBalance';
import { useDeliveryProfile } from '@/hooks/useDeliveryProfile';
import { ClaimConfirmationDialog } from '@/components/ClaimConfirmationDialog';
import { ClaimDeliveryModal } from '@/components/rewards/ClaimDeliveryModal';
import { DataErrorState } from '@/components/DataErrorState';
import { NCTRNIcon } from '@/components/brand/NCTRLogos';
import { InlineWordmark } from '@/components/rewards/InlineWordmark';
import { RewardActions } from '@/components/rewards/RewardActions';
import { PaperFooter, TellUsCard } from '@/components/rewards/PaperBlocks';
import { CATEGORY_LABELS } from '@/constants/rewards';
import { isPreviewReward, previewOpensLabel } from '@/lib/previewRewards';
import { getRewardPriceForUser, getTierDisplayName } from '@/utils/getRewardPrice';
import type { DeliveryMethod, RequiredDataField } from '@/types/delivery';
import { DELIVERY_METHOD_REQUIRED_FIELDS } from '@/types/delivery';
import {
  CLAIM_BUTTON_DEFAULT,
  CLAIM_BUTTON_TEXT,
  DEFAULT_ACCENT,
  NCTR_ALLIANCE_SLUG,
  PAPER,
  STAGE,
  availabilityLine,
  belowStatusGate,
  brandIsShown,
  claimAreaState,
  claimButtonColour,
  needsClaimsLine,
  officialHeadline,
  statusGateLine,
  creditKindLabel,
  creditName,
  earlyWindowOpen,
  headlineLogo,
  imageFit,
  isJoinedBrand,
  joinStatuses,
  longDate,
  notOpenYetText,
  stageEyebrowColor,
  statusName,
  type RewardBrand,
} from '@/lib/rewardCredit';

/** What get_reward_page returns. The server picks the fields; nothing else is read. */
interface RewardPageData {
  id: string;
  title: string;
  description: string;
  category: string;
  image_url: string | null;
  image_fit?: string | null;
  cost: number;
  claims_required: number;
  status_tier_claims_cost: Record<string, number> | null;
  stock_quantity: number | null;
  min_tier_required: string | null;
  is_preview: boolean;
  sponsor_name: string | null;
  delivery_method: DeliveryMethod | null;
  required_user_data: RequiredDataField[] | null;
  delivery_instructions: string | null;
  credit_kind: string | null;
  credit_line: string | null;
  story: string | null;
  early_access_statuses: string[];
  opens_to_all_at: string | null;
  publish_at: string | null;
  unpublish_at: string | null;
  is_rehearsal: boolean;
  brand: RewardBrand | null;
  backer_count: number;
}

interface RewardPageProps {
  onClaimSuccess?: () => void;
}

const HEAD = "'Barlow Condensed', sans-serif";
const BODY = "'DM Sans', sans-serif";
const MONO = "'DM Mono', monospace";

/** The top stage (dark): back link, image, title, credit, status, claim, Back this and Save. */
const C = {
  page: STAGE.background,
  panel: STAGE.panel,
  mat: STAGE.mat,
  lime: STAGE.lime,
  text: STAGE.text,
  soft: STAGE.secondary,
  quiet: STAGE.quiet,
  label: STAGE.quiet,
  line: STAGE.line,
  tone: STAGE.toneOnTone,
};
/** The lower half (paper): reasons, "After you claim" and the footer. */
const P = PAPER;

const monoLabel = { fontFamily: MONO, fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase' as const };
/** Cost and balance lines. */
const costStyle = { fontFamily: MONO, fontSize: 14, color: C.quiet } as const;

/** Toasts opened from this page use the page's system in both themes. */
const pageToast = (opts: Parameters<typeof toast>[0]) => toast({ ...opts, className: 'reward-dark reward-stage' });

/** The one lime mark on the page: the official N at 18px, before one line on the stage. */
function LimeMark() {
  return (
    <span aria-hidden="true" data-lime-mark className="inline-flex shrink-0">
      <NCTRNIcon size={18} fill={C.lime} />
    </span>
  );
}

/** A line of the claim area; carries the lime mark when it is the page's marked line. */
function StageLine({ marked, className = '', style, children }: { marked: boolean; className?: string; style?: CSSProperties; children: ReactNode }) {
  if (!marked) return <p className={className} style={style}>{children}</p>;
  return (
    <p className={`flex items-center gap-2 ${className}`} style={style}>
      <LimeMark />
      <span>{children}</span>
    </p>
  );
}

/** A brand name in large condensed caps; the NCTR part is the official wordmark. */
function BrandName({ brand, className }: { brand: RewardBrand; className: string }) {
  const isAlliance = brand.slug === NCTR_ALLIANCE_SLUG;
  const rest = isAlliance ? brand.name.replace(/^NCTR\s*/i, '') : brand.name;
  return (
    <span className={className} style={{ fontFamily: HEAD, fontWeight: 900, textTransform: 'uppercase', lineHeight: 0.95, color: C.text, overflowWrap: 'anywhere' }}>
      {isAlliance && <InlineWordmark fill={C.text} />}
      {isAlliance && rest ? ' ' : ''}
      {rest}
    </span>
  );
}

/** The stage on top; the paper lower half, when there is one, fills the rest of the content area. */
function Shell({ children, paper, signedIn }: { children: ReactNode; paper?: ReactNode; signedIn: boolean }) {
  // Room for the sticky claim bar and the bottom menu, under whichever half ends the page.
  const endPad = `${signedIn ? 'pb-48 md:pb-32' : 'pb-32'} lg:pb-16`;
  return (
    <div className="reward-dark reward-stage flex min-h-screen flex-col" style={{ background: C.page, color: C.text, fontFamily: BODY, fontSize: 16 }}>
      <div className={`mx-auto w-full max-w-[1200px] px-5 sm:px-8 pt-6 lg:pt-10 ${paper ? 'pb-12 lg:pb-16' : endPad}`}>
        {children}
      </div>
      {paper && (
        <div className="reward-paper flex-1" style={{ background: P.background, color: P.ink }}>
          <div className={`mx-auto w-full max-w-[1200px] px-5 sm:px-8 pt-12 lg:pt-16 ${endPad}`}>
            {paper}
          </div>
        </div>
      )}
    </div>
  );
}

function BackLink() {
  return (
    <Link to="/rewards" className="inline-flex items-center gap-2 hover:text-[#EDEDE6]" style={{ ...monoLabel, color: C.label }}>
      <ArrowLeft size={16} strokeWidth={1.5} />
      Back to rewards
    </Link>
  );
}

export function RewardPage({ onClaimSuccess }: RewardPageProps) {
  const navigate = useNavigate();
  const { id: rewardId } = useParams<{ id: string }>();
  const { user, setShowAuthModal, setAuthMode } = useAuthContext();
  const { profile, tier, loading: memberLoading, refreshUnifiedProfile } = useUnifiedUser();
  const { checkRequiredFields } = useDeliveryProfile();
  const { trackAction } = useTracking();
  const { claimBalance, balanceKnown, refetch: refetchClaimBalance } = useClaimBalance();

  const [reward, setReward] = useState<RewardPageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [showDeliveryModal, setShowDeliveryModal] = useState(false);
  const [deliveryData, setDeliveryData] = useState<Record<string, string>>({});
  const [showConfirmClaim, setShowConfirmClaim] = useState(false);
  const [showClaimSuccess, setShowClaimSuccess] = useState(false);
  const [claimCode, setClaimCode] = useState<string | null>(null);

  const signedIn = !!user;
  const userId = user?.id ?? null;

  const fetchReward = useCallback(async (isRetry = false) => {
    if (!rewardId) return;
    if (isRetry) setRetrying(true);
    setError(null);
    try {
      // One read. The server returns null for anything this caller may not see.
      const { data, error: fetchError } = await supabase.rpc('get_reward_page', { p_reward_id: rewardId });
      // An id that is not a valid id cannot exist: not available, not a load failure.
      if (fetchError && (fetchError as { code?: string }).code !== '22P02') throw fetchError;
      setReward(data ? (data as unknown as RewardPageData) : null);
    } catch (err) {
      console.error('Error fetching reward:', err);
      setError(err instanceof Error ? err : new Error('Refresh to load reward'));
    } finally {
      setLoading(false);
      setRetrying(false);
    }
  }, [rewardId]);

  // Re-read when the signed-in member changes: a rehearsal reward is visible to its accounts only.
  useEffect(() => {
    fetchReward();
  }, [fetchReward, userId]);

  if (loading) {
    return (
      <Shell signedIn={signedIn}>
        <p role="status" style={{ ...monoLabel, color: C.label }}>Loading reward</p>
      </Shell>
    );
  }

  if (error) {
    return (
      <Shell signedIn={signedIn}>
        <BackLink />
        <div className="mt-8">
          <DataErrorState
            title="Refresh to load reward"
            message="We couldn't load the reward details. Please try again."
            onRetry={() => fetchReward(true)}
            retrying={retrying}
            variant="fullpage"
            showIcon={false}
          />
        </div>
      </Shell>
    );
  }

  if (!reward) {
    return (
      <Shell signedIn={signedIn}>
        <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
          <h1 style={{ fontFamily: HEAD, fontWeight: 900, textTransform: 'uppercase', fontSize: 36, lineHeight: 1 }}>
            This reward isn't available.
          </h1>
          <p className="mt-3" style={{ color: C.quiet }}>See what's open now.</p>
          <button
            type="button"
            onClick={() => navigate('/rewards')}
            className="mt-6 h-12 px-6"
            style={{ background: CLAIM_BUTTON_DEFAULT, color: CLAIM_BUTTON_TEXT, fontFamily: BODY, fontWeight: 600 }}
          >
            Browse rewards
          </button>
        </div>
      </Shell>
    );
  }

  // ── What the server sent, turned into what the page shows ──
  const brand = brandIsShown(reward.credit_kind, reward.brand) ? reward.brand : null;
  const accent = brand?.accent_color || DEFAULT_ACCENT;
  const brandLogo = headlineLogo(brand);
  const fills = imageFit(reward.image_fit) === 'cover';
  const kindLabel = creditKindLabel(reward.credit_kind, reward.brand);
  const categoryLabel = (CATEGORY_LABELS[reward.category] || statusName(reward.category)).toUpperCase();
  const credit = creditName(reward.credit_kind, reward.brand);
  const preview = isPreviewReward(reward);

  const memberStatus = tier?.tier_name?.toLowerCase() ?? null;
  const gate = reward.min_tier_required;
  const gated = signedIn && !memberLoading && belowStatusGate(memberStatus, gate);
  const earlyOpen = earlyWindowOpen(reward.opens_to_all_at, reward.early_access_statuses);

  // The charge is the member's own entry in status_tier_claims_cost, else cost: the rule process-claim applies.
  const pricing = getRewardPriceForUser(
    { id: reward.id, cost: reward.cost, status_tier_claims_cost: reward.status_tier_claims_cost, min_tier_required: gate, stock_quantity: reward.stock_quantity },
    memberStatus ?? '',
  );
  const costLine = availabilityLine(reward.stock_quantity, pricing.price);
  // Official kind: the product is the headline; the wordmark stands in for "NCTR".
  const official = reward.credit_kind === 'official';
  // One state at a time, first match wins (see claimAreaState).
  const area = claimAreaState({
    preview,
    stock: reward.stock_quantity,
    opensToAllAt: reward.opens_to_all_at,
    earlyStatuses: reward.early_access_statuses,
    belowGate: gated,
    signedIn,
    balanceKnown,
    balance: claimBalance,
    price: pricing.price,
  });
  const showClaimButton = area === 'claim';
  // The brand as the server sent it, its hidden value included: a brand counts as joined only when hidden is false.
  const joinedBrand = reward.credit_kind === 'direct' && isJoinedBrand(reward.brand) ? reward.brand : null;
  // Off-white, or a joined brand's accent when #131313 reads on it (see claimButtonColour).
  const buttonColour = claimButtonColour(reward, reward.brand);
  const gateLine = gate
    ? statusGateLine(
        getTierDisplayName(gate),
        tier?.display_name || statusName(memberStatus ?? ''),
        signedIn && !memberLoading && !gated,
      )
    : null;
  // The lime mark sits before the status line when the state shows one, else before the
  // cost line, else before the state's own first line. Exactly one line carries it.
  const gateLineShown = !!gateLine && (area === 'gated' || area === 'needs_claims' || area === 'claim');
  const markOn: 'status' | 'cost' | 'first' = gateLineShown ? 'status' : area === 'claim' ? 'cost' : 'first';

  const openSignIn = () => {
    setAuthMode('signin');
    setShowAuthModal(true);
  };

  // Fields the delivery step asks for: the reward's own list, else the delivery method's, else by category.
  const getRequiredFields = (): RequiredDataField[] => {
    if (reward.required_user_data && reward.required_user_data.length > 0) return reward.required_user_data;
    if (reward.delivery_method) return DELIVERY_METHOD_REQUIRED_FIELDS[reward.delivery_method] || ['email'];
    switch (reward.category) {
      case 'merch':
      case 'experiences':
        return ['email', 'phone', 'shipping_address'];
      default:
        return ['email'];
    }
  };

  // The one claim flow: delivery step when something is missing, then confirm.
  const initiateClaimFlow = () => {
    if (preview) return;
    if (!signedIn) {
      openSignIn();
      return;
    }
    const { complete } = checkRequiredFields(getRequiredFields());
    if (complete) setShowConfirmClaim(true);
    else setShowDeliveryModal(true);
  };

  const handleDeliveryComplete = (data: Record<string, string>) => {
    setDeliveryData(data);
    setShowDeliveryModal(false);
    setShowConfirmClaim(true);
  };

  // Each server code shows its own message; the default applies only when no code can be read.
  const mapError = (code: string | undefined, payload: any): { title: string; description: string } => {
    switch (code) {
      case 'insufficient_claims':
        return { title: 'Needs more claims', description: `You need ${payload?.required} claims to claim this. You have ${payload?.available}.` };
      case 'reward_sold_out':
        return { title: 'Sold out', description: 'This reward is sold out.' };
      case 'reward_not_open_yet':
        return { title: 'Not open yet', description: notOpenYetText(payload?.opens_at) };
      case 'reward_closed':
        return { title: 'Closed', description: 'This reward is closed for claims.' };
      case 'claim_limit_reached':
        return { title: 'All claimed', description: 'Every claim for this reward has been taken.' };
      case 'contributor_payout_off':
        return { title: 'Unavailable', description: "This reward isn't available right now." };
      case 'reward_not_available':
        return { title: 'Unavailable', description: "This reward isn't available right now." };
      case 'tier_requirement_not_met':
        return { title: 'Status required', description: `This reward requires ${payload?.required_tier} status. You're currently ${payload?.member_tier ?? 'unranked'}.` };
      case 'oracle_unavailable':
      case 'contributor_credit_failed':
        return { title: 'Try again', description: "Couldn't process your claim right now. Please try again in a moment." };
      case 'contributor_unresolved':
        return { title: 'Contact support', description: "Couldn't process your claim right now. Please contact support." };
      case 'claim_settlement_recovery_required':
        return { title: 'Something went wrong', description: 'Something went wrong with your claim. Our team has been notified. Please contact support.' };
      case 'claim_recording_failed':
        return { title: 'Try again', description: "Couldn't record your claim. Please try again." };
      case 'reward_not_found':
        return { title: "We couldn't find this reward", description: "This reward couldn't be found." };
      default:
        return { title: 'Claim failed', description: "Couldn't complete your claim. Please try again." };
    }
  };

  const handleClaim = async () => {
    if (!signedIn || preview) return;
    setClaiming(true);
    trackAction('claim_reward', { reward_id: reward.id, reward_name: reward.title });
    try {
      const claimData = {
        name: '',
        email: profile?.email || '',
        address: '',
        city: '',
        state: '',
        zip: '',
        country: '',
        notes: '',
        walletAddress: '',
        walletType: 'base',
        ...deliveryData,
        delivery_method: reward.delivery_method || 'email',
      };

      const { data, error: invokeError } = await supabase.functions.invoke('process-claim', {
        body: { reward_id: reward.id, shipping_info: claimData },
      });

      let payload: any = data ?? {};
      // A refused claim (402, 409, ...) arrives as an error with no data: the
      // server's code and its details are in the error's response body.
      if (invokeError && !payload?.error) {
        try {
          const body = await (invokeError as any)?.context?.json?.();
          if (body && typeof body === 'object') payload = body;
        } catch {
          // no readable body: the default wording applies
        }
      }
      if (payload?.error === 'unauthenticated' || (invokeError && (invokeError as any)?.status === 401)) {
        openSignIn();
        return;
      }

      if (invokeError || !payload?.success) {
        const msg = mapError(payload?.error, payload);
        pageToast({ title: msg.title, description: msg.description, variant: 'destructive' });
        return;
      }

      track('reward_claimed', {
        reward_id: reward.id,
        claims_cost: pricing.price,
        reward_origin: payload.reward_origin,
      });

      setClaimCode(payload.code ?? null);
      setShowConfirmClaim(false);
      setShowClaimSuccess(true);
      setDeliveryData({});
      onClaimSuccess?.();
      refetchClaimBalance();
      refreshUnifiedProfile();
      fetchReward();
    } catch (err) {
      console.error('Error claiming reward:', err);
      pageToast({ title: 'Claim failed', description: "Couldn't complete your claim. Please try again.", variant: 'destructive' });
    } finally {
      setClaiming(false);
    }
  };

  const claimButton = (extraClass = '') => (
    <button
      type="button"
      onClick={initiateClaimFlow}
      disabled={claiming}
      className={`min-h-[56px] w-full text-base disabled:opacity-60 ${extraClass}`}
      // While processing, off-white: #131313 still reads at 4.5:1 through the reduced opacity.
      style={{ background: claiming ? CLAIM_BUTTON_DEFAULT : buttonColour, color: CLAIM_BUTTON_TEXT, fontFamily: BODY, fontWeight: 700 }}
    >
      {claiming ? 'Processing...' : 'Claim this reward'}
    </button>
  );

  const reasons = reward.backer_count > 0
    ? { title: 'Why members picked this', body: `Backed by ${reward.backer_count} ${reward.backer_count === 1 ? 'member' : 'members'}.` }
    : reward.story
      ? { title: "Why it's here", body: reward.story }
      : null;

  // The paper lower half: reasons, "After you claim" and the footer.
  const paper = (
    <>
      {/* g: reasons */}
      {reasons && (
        <section className="mb-14">
          <h2 className="text-[28px] lg:text-[36px]" style={{ fontFamily: HEAD, fontWeight: 800, textTransform: 'uppercase', lineHeight: 1, color: P.ink }}>{reasons.title}</h2>
          <p className="mt-3 max-w-[720px]" style={{ color: P.secondary, lineHeight: 1.6 }}>{reasons.body}</p>
        </section>
      )}

      {/* h: after you claim */}
      <section>
        <h2 style={{ ...monoLabel, color: P.quiet }}>After you claim</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {brand?.link && (
            <div className="p-6" style={{ background: P.card, border: `1px solid ${P.line}` }}>
              <h3 className="text-[24px]" style={{ fontFamily: HEAD, fontWeight: 800, textTransform: 'uppercase', lineHeight: 1, color: P.ink }}>Thank the maker</h3>
              <a href={brand.link} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 underline underline-offset-4" style={{ color: P.ink }}>
                <span>Visit {brand.slug === NCTR_ALLIANCE_SLUG ? <><InlineWordmark fill={P.ink} /> Alliance</> : brand.name}</span>
                <ArrowUpRight size={16} strokeWidth={1.5} />
              </a>
            </div>
          )}
          <TellUsCard rewardId={reward.id} />
        </div>
      </section>

      {/* i: footer */}
      <PaperFooter />
    </>
  );

  return (
    <Shell signedIn={signedIn} paper={paper}>
      <BackLink />

      <div className="mt-6 lg:mt-8 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-12">
        {/* a, b: eyebrow, brand, title, description */}
        <header className="lg:col-start-2 lg:row-start-1">
          <p style={{ ...monoLabel, color: stageEyebrowColor(brand?.accent_color) }}>
            {kindLabel ? `${kindLabel} · ${categoryLabel}` : categoryLabel}
          </p>
          {preview && (
            <span className="mt-3 inline-block px-2 py-0.5" style={{ ...monoLabel, fontWeight: 600, background: C.text, color: CLAIM_BUTTON_TEXT }}>
              PREVIEW
            </span>
          )}
          {official ? (
            <h1
              className="mt-3 text-[44px] lg:text-[72px]"
              style={{ fontFamily: HEAD, fontWeight: 900, textTransform: 'uppercase', lineHeight: 0.95, overflowWrap: 'anywhere' }}
            >
              <InlineWordmark fill={C.text} /> {officialHeadline(reward.title)}
            </h1>
          ) : brand ? (
            <>
              <h1 className="mt-3">
                {brandLogo ? (
                  // A joined brand's own logo, as supplied, at the headline's size.
                  <img src={brandLogo} alt={brand.name} className="block h-[44px] w-auto max-w-full lg:h-[72px]" />
                ) : (
                  <BrandName brand={brand} className="block text-[44px] lg:text-[72px]" />
                )}
              </h1>
              <p className="mt-4 text-[20px] lg:text-[22px]" style={{ color: C.text, lineHeight: 1.3 }}>{reward.title}</p>
            </>
          ) : (
            <h1
              className="mt-3 text-[44px] lg:text-[72px]"
              style={{ fontFamily: HEAD, fontWeight: 900, textTransform: 'uppercase', lineHeight: 0.95, overflowWrap: 'anywhere' }}
            >
              {reward.title}
            </h1>
          )}
          {reward.description && (
            <p className="mt-3 line-clamp-3" style={{ color: C.soft, lineHeight: 1.55 }}>{reward.description}</p>
          )}
        </header>

        {/* c: image, or the brand set large on the card */}
        <div className="mt-8 lg:mt-0 lg:col-start-1 lg:row-start-1 lg:row-span-2 lg:self-start">
          {/* A square frame at every width: the photo whole on its mat, a 'cover' picture edge to edge, or a panel when there is none. */}
          <div className="aspect-square w-full overflow-hidden" style={{ background: reward.image_url && !fills ? C.mat : C.panel }}>
            {reward.image_url && fills ? (
              <img src={reward.image_url} alt={reward.title} className="h-full w-full object-cover" />
            ) : reward.image_url ? (
              <img src={reward.image_url} alt={reward.title} className="h-full w-full object-contain p-[8%]" style={{ mixBlendMode: 'multiply' }} />
            ) : (
              <div className="flex h-full w-full items-center justify-center p-8 text-center">
                {official ? (
                  <span aria-hidden="true"><NCTRNIcon size={160} fill={C.tone} className="h-[120px] w-[120px] lg:h-[160px] lg:w-[160px]" /></span>
                ) : brand ? (
                  <BrandName brand={brand} className="text-[48px] lg:text-[80px]" />
                ) : (
                  <span className="text-[48px] lg:text-[80px]" style={{ fontFamily: HEAD, fontWeight: 900, textTransform: 'uppercase', lineHeight: 0.95, overflowWrap: 'anywhere' }}>
                    {reward.title}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* e, f: credit, window and claim */}
        <div className="mt-8 lg:col-start-2 lg:row-start-2">
          {credit && (
            <section className="pt-4" style={{ borderTop: `2px solid ${accent}` }}>
              <p style={{ ...monoLabel, color: C.label }}>SPONSORED BY</p>
              <p className="mt-2 text-[18px]" style={{ color: C.text }}>
                {reward.credit_kind === 'official' ? (
                  <><InlineWordmark fill={C.text} /> Alliance</>
                ) : joinedBrand ? (
                  // A joined brand has its own page.
                  <Link to={`/brands/${joinedBrand.slug}`} className="hover:underline underline-offset-4" style={{ color: 'inherit' }}>{credit}</Link>
                ) : credit}
              </p>
              {reward.credit_line && <p className="mt-1" style={{ color: C.soft, lineHeight: 1.5 }}>{reward.credit_line}</p>}
            </section>
          )}

          <section className="mt-8">
            {earlyOpen && (
              <div className="mb-4" style={{ color: C.soft, lineHeight: 1.5 }}>
                <p>Open to {joinStatuses(reward.early_access_statuses)} now.</p>
                <p>Opens to everyone on {longDate(reward.opens_to_all_at)}.</p>
              </div>
            )}

            {area === 'preview' && (
              <button type="button" disabled className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 text-base" style={{ border: `1px solid ${C.line}`, color: C.soft, fontFamily: BODY, fontWeight: 600 }}>
                <LimeMark />
                <span>{previewOpensLabel(gate)}</span>
              </button>
            )}
            {area === 'sold_out' && <StageLine marked style={{ color: C.text }}>All claimed.</StageLine>}
            {area === 'opens_on' && <StageLine marked style={{ color: C.text }}>Opens on {longDate(reward.opens_to_all_at)}.</StageLine>}
            {area === 'gated' && (
              <>
                {gateLine && <StageLine marked={markOn === 'status'} className="mb-4" style={{ color: C.text }}>{gateLine}</StageLine>}
                <Link to="/membership" className="inline-flex items-center gap-1 underline underline-offset-4" style={{ color: C.text }}>
                  See how status opens rewards
                  <ArrowUpRight size={16} strokeWidth={1.5} />
                </Link>
                <p className="mt-3" style={costStyle}>{costLine}</p>
              </>
            )}
            {area === 'needs_claims' && (
              <>
                {gateLine && <StageLine marked={markOn === 'status'} className="mb-4" style={{ color: C.text }}>{gateLine}</StageLine>}
                <StageLine marked={markOn === 'first'} style={{ color: C.text }}>{needsClaimsLine(pricing.price, claimBalance)}</StageLine>
              </>
            )}
            {area === 'claim' && (
              <>
                {gateLine && <StageLine marked={markOn === 'status'} className="mb-4" style={{ color: C.text }}>{gateLine}</StageLine>}
                {claimButton()}
                <StageLine marked={markOn === 'cost'} className="mt-3" style={costStyle}>{costLine}</StageLine>
                {signedIn && balanceKnown && (
                  <p className="mt-1" style={costStyle}>You have {claimBalance} {claimBalance === 1 ? 'Claim' : 'Claims'}</p>
                )}
              </>
            )}
          </section>

          {/* Back this, Save: not on a rehearsal or a preview reward */}
          {!reward.is_rehearsal && !preview && (
            <RewardActions
              rewardId={reward.id}
              rewardName={reward.title}
              tierRequired={gate ? getTierDisplayName(gate) : 'Bronze'}
              claimable={area === 'claim'}
            />
          )}
        </div>
      </div>

      {/* 390: the claim button stays in reach. Above the bottom menu when signed in, and clear of the floating N button. */}
      {showClaimButton && (
        <div
          className={`fixed left-0 right-0 z-40 lg:hidden px-5 py-3 ${signedIn ? 'bottom-16 md:bottom-0 pr-[88px] md:pr-5' : 'bottom-0'}`}
          style={{ background: C.page, borderTop: `1px solid ${C.line}` }}
        >
          {claimButton()}
          <p className="mt-2" style={costStyle}>{costLine}</p>
        </div>
      )}

      <ClaimConfirmationDialog
        isOpen={showConfirmClaim || showClaimSuccess}
        onClose={() => {
          setShowConfirmClaim(false);
          setShowClaimSuccess(false);
          setClaimCode(null);
        }}
        onConfirm={handleClaim}
        rewardTitle={reward.title}
        isLoading={claiming}
        userTierName={tier?.display_name || getTierDisplayName(memberStatus ?? '')}
        userPrice={pricing.price}
        originalPrice={pricing.originalPrice}
        isFree={pricing.isFree}
        discount={pricing.discount}
        currentBalance={claimBalance}
        deliveryMethod={reward.delivery_method}
        showSuccess={showClaimSuccess}
        claimCode={claimCode}
        onViewClaims={() => {
          setShowClaimSuccess(false);
          setClaimCode(null);
          navigate('/claims');
        }}
      />

      <ClaimDeliveryModal
        open={showDeliveryModal}
        onClose={() => setShowDeliveryModal(false)}
        onComplete={handleDeliveryComplete}
        rewardTitle={reward.title}
        deliveryMethod={reward.delivery_method || 'email'}
        requiredFields={getRequiredFields()}
      />
    </Shell>
  );
}
