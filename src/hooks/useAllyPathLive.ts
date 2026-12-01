import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';

/** True only when is_ally_path_live() returns true; false on error or while loading. */
export function useAllyPathLive() {
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await (supabase.rpc as any)('is_ally_path_live');
        if (!cancelled) setLive(!error && data === true);
      } catch {
        if (!cancelled) setLive(false);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return { live, loading };
}
