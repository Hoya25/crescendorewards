import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useUnifiedUser } from '@/contexts/UnifiedUserContext';
import { SEO } from '@/components/SEO';
import { LIST, RewardGrid, RewardListHeading, RewardListNote, RewardListShell, RewardTile } from '@/components/rewards/RewardTile';
import { isListedNow, type RewardListItem } from '@/lib/rewardCredit';

/** The reward fields a card reads. Row security decides which rewards come back. */
const TILE_FIELDS =
  'id, title, category, image_url, image_fit, cost, claims_required, status_tier_claims_cost, stock_quantity, claim_limit, total_claims, min_tier_required, early_access_statuses, opens_to_all_at, publish_at, unpublish_at, is_preview, sponsor_name, credit_kind, brands:brand_id(name, slug, accent_color, consent)';

export function FavoritesPage() {
  const { profile } = useUnifiedUser();
  const [favorites, setFavorites] = useState<RewardListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const profileId = profile?.id ?? null;

  useEffect(() => {
    if (!profileId) return;
    let live = true;
    (async () => {
      try {
        const { data, error } = await supabase
          .from('reward_wishlists')
          .select(`id, reward_id, created_at, rewards:reward_id (${TILE_FIELDS})`)
          .eq('user_id', profileId)
          .order('created_at', { ascending: false });
        if (error) throw error;
        // A saved reward the member may no longer see (closed, or private) comes back empty and is left out.
        const rows = ((data || []) as any[])
          // Same listing window as the rewards list.
          .filter((item) => item.rewards && isListedNow(item.rewards.publish_at, item.rewards.unpublish_at))
          .map((item) => {
            const { brands, ...reward } = item.rewards;
            const credited = brands && (reward.credit_kind !== 'direct' || brands.consent === true);
            return {
              ...reward,
              brand: credited ? { name: brands.name, slug: brands.slug, accent_color: brands.accent_color } : null,
            } as RewardListItem;
          });
        if (live) setFavorites(rows);
      } catch (error) {
        console.error('Error fetching favorites:', error);
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => { live = false; };
  }, [profileId]);

  return (
    <RewardListShell>
      <SEO title="Saved" description="The rewards you saved on Crescendo." />
      <RewardListHeading>Saved</RewardListHeading>

      <div className="mt-8">
        {loading ? (
          <RewardListNote status>Loading rewards</RewardListNote>
        ) : favorites.length === 0 ? (
          <>
            <RewardListNote>No saved rewards yet.</RewardListNote>
            <Link
              to="/rewards"
              className="mt-3 inline-block underline underline-offset-4 outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#EDEDE6]"
              style={{ fontFamily: "'DM Mono', monospace", fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase', color: LIST.secondary }}
            >
              Browse rewards
            </Link>
          </>
        ) : (
          <>
            <div className="mb-6">
              <RewardListNote>{favorites.length} {favorites.length === 1 ? 'reward' : 'rewards'} saved</RewardListNote>
            </div>
            <RewardGrid>
              {favorites.map((r) => <RewardTile key={r.id} reward={r} />)}
            </RewardGrid>
          </>
        )}
      </div>
    </RewardListShell>
  );
}
