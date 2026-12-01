import { Link, useSearchParams } from 'react-router-dom';
import { useAdminRole } from '@/hooks/useAdminRole';
import { useSponsor } from '@/hooks/useSponsor';
import { useMemberContributeLive } from '@/hooks/useMemberContributeLive';
import { ContributeWizard } from './ContributeWizard';

/** Decides the /contribute mode before the wizard renders. */
export function ContributeEntry() {
  const [params] = useSearchParams();
  const editId = params.get('edit');
  const { isAdmin, isLoading: adminLoading } = useAdminRole();
  const { sponsor, loading: sponsorLoading } = useSponsor();
  const { live, loading: liveLoading } = useMemberContributeLive();

  if (adminLoading || sponsorLoading || liveLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-muted-foreground font-mono text-sm">
        Loading...
      </div>
    );
  }

  // Edit mode: the wizard loads the row and applies the same checks as resubmit_reward_submission.
  if (editId) return <ContributeWizard key={editId} editId={editId} />;
  if (isAdmin) return <ContributeWizard />;
  if (sponsor && sponsor.is_active) return <ContributeWizard brandMode />;
  if (sponsor && !sponsor.is_active) {
    return (
      <div className="max-w-2xl mx-auto px-6 py-16" data-testid="contribute-awaiting-sponsor">
        <p className="font-['DM_Sans'] text-lg text-foreground mb-4">Your application is with us. You can pick your first reward as soon as it is confirmed.</p>
        <Link to="/become-sponsor" className="font-['DM_Sans'] text-sm text-muted-foreground underline underline-offset-4">
          Back to the Ally Path
        </Link>
      </div>
    );
  }
  if (live) return <ContributeWizard />;

  return (
    <div className="max-w-2xl mx-auto px-6 py-16" data-testid="contribute-paused">
      <p className="font-['DM_Sans'] text-lg text-foreground mb-4">Listing your own reward is coming.</p>
      <Link to="/rewards" className="font-['DM_Sans'] text-sm text-muted-foreground underline underline-offset-4">
        See rewards
      </Link>
    </div>
  );
}
