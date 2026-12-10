import { useAuthContext } from '@/contexts/AuthContext';
import { useFavorites } from '@/hooks/useFavorites';
import { BackRewardButton, quietAction, quietActionClass } from '@/components/rewards/BackRewardButton';

interface Props {
  rewardId: string;
  rewardName: string;
  tierRequired?: string | null;
  claimable?: boolean;
}

/** "Save" / "Saved": the same saved list the cards' hearts wrote to. Signed out opens the Sign In window. */
function SaveRewardButton({ rewardId }: { rewardId: string }) {
  const { isAuthenticated, setShowAuthModal, setAuthMode } = useAuthContext();
  const { isFavorite, toggleFavorite } = useFavorites();
  const saved = isAuthenticated && isFavorite(rewardId);
  return (
    <button
      type="button"
      aria-pressed={saved}
      className={quietActionClass}
      style={{ ...quietAction, color: saved ? '#EDEDE6' : 'inherit', textDecoration: saved ? 'underline' : undefined, textUnderlineOffset: saved ? 4 : undefined }}
      onClick={() => {
        if (!isAuthenticated) {
          setAuthMode?.('signin');
          setShowAuthModal?.(true);
          return;
        }
        toggleFavorite(rewardId);
      }}
    >
      {saved ? 'Saved' : 'Save'}
    </button>
  );
}

/** The two quiet actions under the claim area: back this reward, and save it. */
export function RewardActions({ rewardId, rewardName, tierRequired, claimable }: Props) {
  return (
    <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2" style={{ color: '#C4C4BC' }}>
      <BackRewardButton rewardId={rewardId} rewardName={rewardName} tierRequired={tierRequired} claimable={claimable} />
      <SaveRewardButton rewardId={rewardId} />
    </div>
  );
}
