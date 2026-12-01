import { lazy, Suspense } from 'react';
import { useAllyPathLive } from '@/hooks/useAllyPathLive';
import { useAdminRole } from '@/hooks/useAdminRole';
import { BecomeASponsorPage } from '@/components/BecomeASponsorPage';

const AllyPathPage = lazy(() => import('./AllyPathPage'));

/** Preview gate: the Ally Path page shows when ally_path_live is true, or to admins; otherwise today's page. */
export function AllyPathRoute() {
  const { live, loading } = useAllyPathLive();
  const { isAdmin, isLoading } = useAdminRole();
  if (loading || isLoading) return null;
  if (!live && !isAdmin) return <BecomeASponsorPage />;
  return (
    <Suspense fallback={null}>
      <AllyPathPage />
    </Suspense>
  );
}
