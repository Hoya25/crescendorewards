import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuthContext } from '@/contexts/AuthContext';
import { useUnifiedUser } from '@/contexts/UnifiedUserContext';
import { useClaimBalance } from '@/hooks/useClaimBalance';
import { SEO } from '@/components/SEO';
import { RewardRequestSection } from '@/components/rewards/RewardRequestSection';
import { FoundingBrandBlock } from '@/components/rewards/FoundingBrandBlock';
import {
  LIST,
  RewardGrid,
  RewardListHeading,
  RewardListNote,
  RewardListShell,
  RewardTile,
} from '@/components/rewards/RewardTile';
import { NCTRNIcon } from '@/components/brand/NCTRLogos';
import { claimsCount, type RewardListItem } from '@/lib/rewardCredit';

const MONO = "'DM Mono', monospace";

/** /rewards: the rewards, and nothing else. One read; the server picks the rows and the fields. */
export function RewardsPage() {
  const { user } = useAuthContext();
  const { tier } = useUnifiedUser();
  const { claimBalance, balanceKnown } = useClaimBalance();
  const [params] = useSearchParams();
  const signedIn = !!user;
  const userId = user?.id ?? null;

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['rewards-list', userId],
    queryFn: async () => {
      const { data: rows, error } = await supabase.rpc('get_rewards_list');
      if (error) throw error;
      return (rows ?? []) as unknown as RewardListItem[];
    },
  });
  const rewards = data ?? [];

  // The brand rail shows only when two or more visible brands have a reward here.
  const brands = Array.from(
    new Map(rewards.filter((r) => r.brand).map((r) => [r.brand!.slug, r.brand!.name])).entries(),
  ).map(([slug, name]) => ({ slug, name }));
  const showRail = brands.length >= 2;
  const activeBrand = showRail ? params.get('brand') : null;
  const shown = activeBrand ? rewards.filter((r) => r.brand?.slug === activeBrand) : rewards;

  const statusLine = signedIn && balanceKnown
    ? [tier?.display_name, claimsCount(claimBalance)].filter(Boolean).join(' · ')
    : null;

  return (
    <RewardListShell>
      <SEO
        title="Rewards"
        description="Browse and claim exclusive rewards including experiences, merchandise, subscriptions, and more."
      />

      <RewardListHeading>Rewards</RewardListHeading>
      {signedIn && (
        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          {statusLine ? <div className="flex items-center gap-2"><span aria-hidden="true"><NCTRNIcon size={18} fill={LIST.lime} /></span><RewardListNote>{statusLine}</RewardListNote></div> : <span />}
          <Link
            to="/favorites"
            className="hover:underline underline-offset-4 outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#EDEDE6]"
            style={{ fontFamily: MONO, fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase', color: LIST.secondary }}
          >
            Saved
          </Link>
        </div>
      )}

      {showRail && (
        <nav aria-label="Brands" className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
          {brands.map((b) => {
            const active = b.slug === activeBrand;
            return (
              <Link
                key={b.slug}
                to={active ? '/rewards' : `/rewards?brand=${encodeURIComponent(b.slug)}`}
                aria-current={active ? 'true' : undefined}
                className="hover:underline underline-offset-4 outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#EDEDE6]"
                style={{ fontFamily: MONO, fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase', color: active ? LIST.text : LIST.secondary, textDecoration: active ? 'underline' : undefined }}
              >
                {b.name}
              </Link>
            );
          })}
        </nav>
      )}

      <div className="mt-8">
        {isLoading ? (
          <RewardListNote status>Loading rewards</RewardListNote>
        ) : isError ? (
          <div>
            <RewardListNote status>Refresh to load rewards.</RewardListNote>
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="mt-3 underline underline-offset-4"
              style={{ fontFamily: MONO, fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase', color: LIST.secondary }}
            >
              Try again
            </button>
          </div>
        ) : shown.length === 0 ? (
          <RewardListNote>No rewards are open right now.</RewardListNote>
        ) : (
          <RewardGrid>
            {shown.map((r) => <RewardTile key={r.id} reward={r} />)}
          </RewardGrid>
        )}
      </div>

      {!isLoading && !isError && rewards.length > 0 && (
        <>
          <div className="mt-14">
            <FoundingBrandBlock />
          </div>
          <div className="mt-14">
            <RewardRequestSection />
          </div>
        </>
      )}
    </RewardListShell>
  );
}

export default RewardsPage;
