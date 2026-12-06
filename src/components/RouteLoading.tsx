import { useEffect, useState, type CSSProperties } from 'react';
import { AUTH_RECOVERY_PROMPT_MS, useAuthContext } from '@/contexts/AuthContext';
import { NCTRWordmark } from '@/components/brand/NCTRLogos';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';
import nctrIconDark from '@/assets/nctr-grey.png';
import nctrIconLight from '@/assets/nctr-yellow.png';

interface RouteLoadingProps {
  message?: string;
}

export function RouteLoading({ message = 'Loading...' }: RouteLoadingProps) {
  return (
    <div className="flex items-center justify-center min-h-[60vh] bg-background">
      <div className="text-center">
        <img src={nctrIconDark} alt="NCTR" className="block dark:hidden w-10 h-10 mx-auto mb-2" />
        <img src={nctrIconLight} alt="NCTR" className="hidden dark:block w-10 h-10 mx-auto mb-2" />
        <Loader2 className="w-10 h-10 text-primary animate-spin mx-auto mb-4" />
        <p className="text-muted-foreground text-sm">{message}</p>
      </div>
    </div>
  );
}

export function PageLoading() {
  const { recoverToSignIn } = useAuthContext();
  const [showRecovery, setShowRecovery] = useState(false);

  useEffect(() => {
    const recoveryTimer = setTimeout(() => setShowRecovery(true), AUTH_RECOVERY_PROMPT_MS);
    return () => clearTimeout(recoveryTimer);
  }, []);

  return (
    <div
      className="flex items-center justify-center min-h-screen bg-background text-foreground px-4"
      style={{
        '--background': '0 0% 5.0980392156862745%',
        '--foreground': '0 0% 85.09803921568627%',
        '--border': '0 0% 22.745098039215687%',
        '--ring': '72.32876712328768 100% 71.37254901960785%',
      } as CSSProperties}
    >
      <div className="text-center">
        <NCTRWordmark fill="var(--nctr-lime)" height={24} className="mx-auto mb-6" aria-label="NCTR" />
        <div
          className="w-16 h-16 border-4 border-border border-t-[var(--nctr-lime)] rounded-full animate-spin motion-reduce:animate-none mx-auto mb-4"
          aria-hidden="true"
        />
        <p className="text-sm" role="status">Loading...</p>
        {showRecovery && (
          <div className="mt-6">
            <p className="text-sm" role="status">This is taking longer than usual.</p>
            <div className="flex justify-center gap-3 mt-4">
              <Button
                type="button"
                className="rounded-none bg-[var(--nctr-lime)] text-[var(--nctr-charcoal)] hover:bg-[var(--nctr-lime)]"
                onClick={() => window.location.reload()}
              >
                Reload
              </Button>
              <Button
                type="button"
                variant="outline"
                className="rounded-none border-border bg-transparent text-foreground hover:bg-transparent hover:text-foreground"
                onClick={recoverToSignIn}
              >
                Sign in again
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
