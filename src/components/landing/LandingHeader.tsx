import { useNavigate } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import { MobileNav } from "../MobileNav";
import { EcosystemSwitcher } from "../navigation/EcosystemSwitcher";
import { BH_SIGNUP_URL } from "./landingStyles";

const barlow = "'Barlow Condensed', sans-serif";
const hoverCurve = 'cubic-bezier(0.4,0,0.2,1)';

/** Signed-out site header. Without onHowItWorks it scrolls to #how-it-works on the current page. */
export function LandingHeader({ onHowItWorks }: { onHowItWorks?: () => void }) {
  const navigate = useNavigate();
  const { setShowAuthModal, setAuthMode } = useAuthContext();
  const handleJoin = () => { window.location.href = BH_SIGNUP_URL; };
  const handleSignIn = () => { setAuthMode('signin'); setShowAuthModal(true); };
  const howItWorks = onHowItWorks ?? (() => document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));

  return (
    <>
      {/* Navigation */}
      <nav
        className="sticky top-0 z-20 px-6 md:px-12 py-4 md:py-5 w-full max-w-7xl mx-auto"
        style={{ backgroundColor: 'var(--landing-paper)' }}
      >
        <div className="w-full flex flex-col gap-3">
          <div className="flex justify-center">
            <EcosystemSwitcher surface="light" />
          </div>

          <div className="flex items-center justify-between">
            <div
              className="flex items-center cursor-pointer"
              onClick={() => navigate('/')}
            >
              <span
                style={{
                  fontFamily: barlow,
                  fontWeight: 900,
                  fontSize: '26px',
                  color: 'var(--landing-ink)',
                  letterSpacing: '-0.02em',
                  textTransform: 'uppercase',
                }}
              >
                CRESCENDO
              </span>
              <span
                style={{
                  fontSize: '9px',
                  letterSpacing: '1px',
                  color: 'var(--landing-muted)',
                  border: '1px solid var(--landing-badge-border)',
                  backgroundColor: 'transparent',
                  padding: '2px 8px',
                  borderRadius: '0px',
                  fontFamily: barlow,
                  fontWeight: 600,
                  marginLeft: '8px',
                }}
              >
                BETA
              </span>
            </div>

            <div className="hidden md:flex items-center gap-5">
              <button
                style={{
                  fontFamily: "'DM Sans', sans-serif",
                  fontSize: '14px',
                  color: 'var(--landing-muted)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  transition: `color 300ms ${hoverCurve}`,
                }}
                onClick={() => navigate('/rewards')}
                onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--landing-ink)')}
                onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--landing-muted)')}
              >
                Rewards
              </button>
              <button
                style={{
                  fontFamily: "'DM Sans', sans-serif",
                  fontSize: '14px',
                  color: 'var(--landing-muted)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  transition: `color 300ms ${hoverCurve}`,
                }}
                onClick={howItWorks}
                onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--landing-ink)')}
                onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--landing-muted)')}
              >
                How It Works
              </button>
              <button
                style={{
                  fontFamily: "'DM Sans', sans-serif",
                  fontSize: '14px',
                  color: 'var(--landing-ink)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  transition: `color 300ms ${hoverCurve}`,
                }}
                onClick={handleSignIn}
              >
                Sign In
              </button>
              <button
                onClick={handleJoin}
                style={{
                  fontFamily: barlow,
                  fontWeight: 700,
                  fontSize: '13px',
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  backgroundColor: 'var(--landing-ink)',
                  color: 'var(--landing-card)',
                  border: 'none',
                  borderRadius: '0px',
                  padding: '10px 24px',
                  cursor: 'pointer',
                  marginLeft: '8px',
                  transition: `background-color 300ms ${hoverCurve}`,
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--landing-button-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'var(--landing-ink)')}
              >
                Get ready for launch
              </button>
            </div>

            <MobileNav
              onViewRewards={() => navigate('/rewards')}
              onSignIn={handleSignIn}
              onJoin={handleJoin}
              onHowItWorks={onHowItWorks}
            />
          </div>
        </div>
      </nav>
    </>
  );
}
