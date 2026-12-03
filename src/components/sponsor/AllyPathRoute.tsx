import { lazy, Suspense } from 'react';
import { useAllyPathLive } from '@/hooks/useAllyPathLive';
import { useAdminRole } from '@/hooks/useAdminRole';
import { BecomeASponsorPage } from '@/components/BecomeASponsorPage';

const AllyPathPage = lazy(() => import('./AllyPathPage'));

/** Preview gate: today's page shows only when the check succeeded and returned false for a non-admin; a failed check shows the Ally Path page. */
export function AllyPathRoute() {
  const { live, loading, failed } = useAllyPathLive();
  const { isAdmin, isLoading } = useAdminRole();
  if (loading || isLoading) return null;
  if (!failed && !live && !isAdmin) return <BecomeASponsorPage />;
  return (
    <Suspense fallback={null}>
      <AllyPathPage />
    </Suspense>
  );
}
