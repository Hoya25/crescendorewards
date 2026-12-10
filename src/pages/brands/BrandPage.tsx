import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuthContext } from '@/contexts/AuthContext';
import { DataErrorState } from '@/components/DataErrorState';
import { PaperFooter, TellUsCard } from '@/components/rewards/PaperBlocks';
import { RewardGrid, RewardTile } from '@/components/rewards/RewardTile';
import NotFound from '@/pages/NotFound';
import {
  BRAND_PAGE_EYEBROW,
  CLAIM_BUTTON_TEXT,
  PAPER,
  STAGE,
  isJoinedBrand,
  stageEyebrowColor,
  visitButtonColour,
  type RewardBrand,
  type RewardListItem,
} from '@/lib/rewardCredit';

const HEAD = "'Barlow Condensed', sans-serif";
const BODY = "'DM Sans', sans-serif";
const MONO = "'DM Mono', monospace";
const monoLabel = { fontFamily: MONO, fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase' as const };
const BRAND_FIELDS = 'name, slug, accent_color, link, story, consent, hidden, tagline, logo_url, image_url';

/**
 * /brands/:slug: a joined brand's page, in the reward page's split design.
 * Any other slug shows the app's not-found page. No lime on this page.
 */
export function BrandPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const { user } = useAuthContext();
  const userId = user?.id ?? null;

  // Row security returns visible brands only; consent and slug are checked below.
  const brandQuery = useQuery({
    queryKey: ['brand-page', slug],
    queryFn: async () => {
      const { data, error } = await supabase.from('brands').select(BRAND_FIELDS).eq('slug', slug).maybeSingle();
      if (error) throw error;
      return (data ?? null) as unknown as RewardBrand | null;
    },
  });
  const brand = brandQuery.data && isJoinedBrand(brandQuery.data) ? brandQuery.data : null;

  // The same read, and the same cache, as /rewards; this page keeps the brand's rows.
  const rewardsQuery = useQuery({
    queryKey: ['rewards-list', userId],
    enabled: !!brand,
    queryFn: async () => {
      const { data: rows, error } = await supabase.rpc('get_rewards_list');
      if (error) throw error;
      return (rows ?? []) as unknown as RewardListItem[];
    },
  });
  const rewards = (rewardsQuery.data ?? []).filter((r) => r.brand?.slug === slug);

  if (brandQuery.isLoading) {
    return (
      <Shell>
        <p role="status" style={{ ...monoLabel, color: STAGE.quiet }}>Loading</p>
      </Shell>
    );
  }

  if (brandQuery.isError) {
    return (
      <Shell>
        <BackLink />
        <div className="mt-8">
          <DataErrorState
            title="Refresh to load this page"
            message="We couldn't load this page. Please try again."
            onRetry={() => brandQuery.refetch()}
            retrying={brandQuery.isFetching}
            variant="fullpage"
            showIcon={false}
          />
        </div>
      </Shell>
    );
  }

  if (!brand) return <NotFound />;

  const visitColour = visitButtonColour(brand);

  const paper = (
    <>
      {brand.story && (
        <section className="mb-14">
          <h2 className="text-[28px] lg:text-[36px]" style={{ fontFamily: HEAD, fontWeight: 800, textTransform: 'uppercase', lineHeight: 1, color: PAPER.ink }}>
            About {brand.name}
          </h2>
          <p className="mt-3 max-w-[720px]" style={{ color: PAPER.secondary, lineHeight: 1.6 }}>{brand.story}</p>
        </section>
      )}

      {rewards.length > 0 && (
        <section className="mb-14">
          <h2 className="text-[28px] lg:text-[36px]" style={{ fontFamily: HEAD, fontWeight: 800, textTransform: 'uppercase', lineHeight: 1, color: PAPER.ink }}>
            Rewards from {brand.name}
          </h2>
          <div className="mt-6">
            <RewardGrid>
              {rewards.map((r) => <RewardTile key={r.id} reward={r} />)}
            </RewardGrid>
          </div>
        </section>
      )}

      <section className="grid gap-4 md:grid-cols-2">
        <TellUsCard />
      </section>

      <PaperFooter />
    </>
  );

  return (
    <Shell paper={paper}>
      <BackLink />

      <div className="mt-6 lg:mt-8 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-x-12">
        <header className="lg:col-start-2 lg:row-start-1">
          <p style={{ ...monoLabel, color: stageEyebrowColor(brand.accent_color) }}>{BRAND_PAGE_EYEBROW}</p>
          <h1 className="mt-3">
            {brand.logo_url ? (
              // The brand's own logo, as supplied: not recoloured.
              <img src={brand.logo_url} alt={brand.name} className="block h-[44px] w-auto max-w-full lg:h-[72px]" />
            ) : (
              <span
                className="block text-[44px] lg:text-[72px]"
                style={{ fontFamily: HEAD, fontWeight: 900, textTransform: 'uppercase', lineHeight: 0.95, color: STAGE.text, overflowWrap: 'anywhere' }}
              >
                {brand.name}
              </span>
            )}
          </h1>
          {brand.tagline && (
            <p className="mt-4 text-[20px] lg:text-[22px]" style={{ color: STAGE.secondary, lineHeight: 1.3 }}>{brand.tagline}</p>
          )}
          {brand.link && (
            <a
              href={brand.link}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-8 flex min-h-[56px] w-full items-center justify-center text-base"
              style={{ background: visitColour, color: CLAIM_BUTTON_TEXT, fontFamily: BODY, fontWeight: 700 }}
            >
              Visit {brand.name}
            </a>
          )}
        </header>

        {/* A 16:9 frame at every width: the image fills it edge to edge, or the name on a panel. */}
        <div className="mt-8 lg:mt-0 lg:col-start-1 lg:row-start-1 lg:self-start">
          <div className="aspect-video w-full overflow-hidden" style={{ background: STAGE.panel }}>
            {brand.image_url ? (
              <img src={brand.image_url} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center p-8 text-center">
                <span
                  className="text-[48px] lg:text-[80px]"
                  style={{ fontFamily: HEAD, fontWeight: 900, textTransform: 'uppercase', lineHeight: 0.95, color: STAGE.text, overflowWrap: 'anywhere' }}
                >
                  {brand.name}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </Shell>
  );
}

/** The stage on top, the paper half under it: the reward page's frame and classes. */
function Shell({ children, paper }: { children: React.ReactNode; paper?: React.ReactNode }) {
  const endPad = 'pb-32 lg:pb-16';
  return (
    <div className="reward-dark reward-stage flex min-h-screen flex-col" style={{ background: STAGE.background, color: STAGE.text, fontFamily: BODY, fontSize: 16 }}>
      <div className={`mx-auto w-full max-w-[1200px] px-5 sm:px-8 pt-6 lg:pt-10 ${paper ? 'pb-12 lg:pb-16' : endPad}`}>{children}</div>
      {paper && (
        <div className="reward-paper flex-1" style={{ background: PAPER.background, color: PAPER.ink }}>
          <div className={`mx-auto w-full max-w-[1200px] px-5 sm:px-8 pt-12 lg:pt-16 ${endPad}`}>{paper}</div>
        </div>
      )}
    </div>
  );
}

function BackLink() {
  return (
    <Link to="/rewards" className="inline-flex items-center gap-2 hover:text-[#EDEDE6]" style={{ ...monoLabel, color: STAGE.quiet }}>
      <ArrowLeft size={16} strokeWidth={1.5} />
      Back to rewards
    </Link>
  );
}
