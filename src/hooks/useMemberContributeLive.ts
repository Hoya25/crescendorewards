import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';

/** True only when is_member_contribute_live() returns true; false while loading or on error. */
export function useMemberContributeLive() {
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let result = false;
      try {
        const { data, error } = await (supabase.rpc as any)('is_member_contribute_live');
        if (error) throw error;
        result = data === true;
      } catch (e) {
        console.warn('[member-contribute] live check failed', e);
      }
      if (!cancelled) { setLive(result); setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, []);

  return { live, loading };
}
