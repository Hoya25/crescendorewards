import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuthContext } from '@/contexts/AuthContext';

/**
 * The member's Claims balance, read from profiles.claim_balance: the same
 * stored value the claim debit uses. 0 while loading or signed out.
 */
export function useClaimBalance() {
  const { user } = useAuthContext();
  const userId = user?.id ?? null;

  const { data, refetch } = useQuery({
    queryKey: ['claim-balance', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('claim_balance')
        .eq('id', userId as string)
        .maybeSingle();
      if (error) throw error;
      return data?.claim_balance ?? 0;
    },
  });

  return { claimBalance: userId ? data ?? 0 : 0, balanceKnown: !!userId && data !== undefined, refetch };
}
