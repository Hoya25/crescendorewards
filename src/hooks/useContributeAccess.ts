import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useUnifiedUser } from '@/contexts/UnifiedUserContext';
import { useAdminRole } from '@/hooks/useAdminRole';
import { useMemberContributeLive } from '@/hooks/useMemberContributeLive';

/** Who may see "List a Reward" entry points: admins, linked active sponsors, or everyone while member listing is live. */
export function useContributeAccess() {
  const { profile } = useUnifiedUser();
  const { isAdmin, isLoading: adminLoading } = useAdminRole();
  const { live, loading: liveLoading } = useMemberContributeLive();
  const [isLinkedSponsor, setIsLinkedSponsor] = useState(false);
  const [sponsorLoading, setSponsorLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    if (!profile?.id) { setIsLinkedSponsor(false); setSponsorLoading(false); return; }
    (async () => {
      const { data } = await supabase
        .from('sponsors')
        .select('id')
        .eq('user_id', profile.id)
        .eq('is_active', true)
        .maybeSingle();
      if (!cancelled) { setIsLinkedSponsor(!!data); setSponsorLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [profile?.id]);

  const loading = adminLoading || liveLoading || sponsorLoading;
  return { isAdmin, isLinkedSponsor, live, loading, canList: !loading && (isAdmin || isLinkedSponsor || live) };
}
