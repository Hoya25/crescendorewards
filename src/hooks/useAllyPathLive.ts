import { useState, useEffect } from 'react';
import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from '@/lib/supabase';

/** Public check with only the publishable key, so a stale or expired saved session can't block it. */
async function fetchLiveAnon(): Promise<boolean> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/is_ally_path_live`, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
    body: '{}',
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`is_ally_path_live ${res.status}`);
  return (await res.json()) === true;
}

/** live is true only when is_ally_path_live() returns true; failed is true only when both the session and signed-out checks throw. */
export function useAllyPathLive() {
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let result = false;
      let bothFailed = false;
      try {
        const { data, error } = await (supabase.rpc as any)('is_ally_path_live');
        if (error) throw error;
        result = data === true;
      } catch (e) {
        console.warn('[ally-path] session check failed, retrying signed-out', e);
        try {
          result = await fetchLiveAnon();
        } catch (e2) {
          console.warn('[ally-path] signed-out check failed', e2);
          bothFailed = true;
        }
      }
      if (!cancelled) { setLive(result); setFailed(bothFailed); setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, []);

  return { live, loading, failed };
}
