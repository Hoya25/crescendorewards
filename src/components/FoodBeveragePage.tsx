import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { RewardGrid, RewardListHeading, RewardListNote, RewardListShell, RewardTile } from '@/components/rewards/RewardTile';
import { isListedNow, type RewardListItem } from '@/lib/rewardCredit';

/** The reward fields a card reads. Row security leaves out closed and private rewards. */
const TILE_FIELDS =
  'id, title, category, image_url, image_fit, cost, claims_required, status_tier_claims_cost, stock_quantity, claim_limit, total_claims, min_tier_required, early_access_statuses, opens_to_all_at, publish_at, unpublish_at, is_preview, sponsor_name, credit_kind, brands:brand_id(name, slug, accent_color, consent)';

export function FoodBeveragePage() {
  const [rewards, setRewards] = useState<RewardListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const { data, error } = await supabase
          .from('rewards')
          .select(TILE_FIELDS)
          .eq('is_active', true)
          .eq('category', 'gift_cards')
          .order('is_featured', { ascending: false })
          .order('cost', { ascending: true });
        if (error) throw error;
        // Same listing window as the rewards list.
        const rows = ((data || []) as any[]).filter((r) => isListedNow(r.publish_at, r.unpublish_at)).map(({ brands, ...reward }) => {
          const credited = brands && (reward.credit_kind !== 'direct' || brands.consent === true);
          return {
            ...reward,
            brand: credited ? { name: brands.name, slug: brands.slug, accent_color: brands.accent_color } : null,
          } as RewardListItem;
        });
        if (live) setRewards(rows);
      } catch (error) {
        console.error('Error fetching rewards:', error);
        if (live) setFailed(true);
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => { live = false; };
  }, []);

  return (
    <RewardListShell>
      <RewardListHeading>Food &amp; Beverage</RewardListHeading>
      <div className="mt-3"><RewardListNote>Gift cards and rewards from your favorite food spots</RewardListNote></div>

      <div className="mt-8">
        {loading ? (
          <RewardListNote status>Loading rewards</RewardListNote>
        ) : failed ? (
          <RewardListNote status>Refresh to load food &amp; beverage rewards</RewardListNote>
        ) : rewards.length === 0 ? (
          <RewardListNote>No rewards are open right now.</RewardListNote>
        ) : (
          <RewardGrid>
            {rewards.map((r) => <RewardTile key={r.id} reward={r} />)}
          </RewardGrid>
        )}
      </div>
    </RewardListShell>
  );
}
