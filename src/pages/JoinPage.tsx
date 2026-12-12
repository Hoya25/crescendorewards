import { Navigate, useLocation, useParams } from 'react-router-dom';
import { useAuthContext } from '@/contexts/AuthContext';
import { SEO } from '@/components/SEO';
import { LandingHeader } from '@/components/landing/LandingHeader';
import { LandingFooter } from '@/components/landing/LandingFooter';
import { InlineNctrMark } from '@/components/landing/InlineNctrMark';
import { BH_SIGNUP_URL, barlow, darkButton, dmSans } from '@/components/landing/landingStyles';
import { buildJoinHref } from '@/lib/joinLink';

const STEPS = [
  'Join and confirm your email.',
  'Choose your engines.',
  'Invite someone.',
  'Shop an earning store.',
  'Commit your first 1,000 with 360LOCK.',
];

/** Public Join page for /join, /join/:slug, /ref/:code, /invite and /invite/:code. */
export default function JoinPage() {
  const { user, loading, setAuthMode, setShowAuthModal } = useAuthContext();
  const { pathname, search } = useLocation();
  const { slug, code } = useParams();

  if (loading) return null;
  if (user) return <Navigate to="/dashboard" replace />;

  const href = buildJoinHref(BH_SIGNUP_URL, { pathname, search, slug, code });
  const muted = { fontFamily: dmSans, fontSize: '14px', color: 'var(--landing-muted)' } as const;

  return (
    <div className="min-h-screen w-full overflow-x-hidden" style={{ backgroundColor: 'var(--landing-paper)', fontFamily: dmSans }}>
      <SEO
        title="Join the alliance"
        description="The Impact Engines are coming. Early members have the most time to build, learn and earn."
      />
      <LandingHeader />
      <section className="px-6 md:px-12 pt-10 md:pt-16 pb-12 md:pb-28">
        <div className="max-w-3xl text-left">
          <p style={{ fontFamily: barlow, fontWeight: 700, fontSize: '13px', letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--landing-muted)', lineHeight: 1.4, margin: '0 0 16px' }}>
            Join the alliance
          </p>
          <h1 style={{ fontFamily: barlow, fontWeight: 900, fontSize: 'clamp(3rem, 6vw, 5rem)', color: 'var(--landing-ink)', lineHeight: 1.0, margin: 0 }}>
            Get ready for launch.
          </h1>
          <p className="mt-6 max-w-[560px]" style={{ fontFamily: dmSans, fontSize: '18px', color: 'var(--landing-ink)', lineHeight: 1.6 }}>
            The Impact Engines are coming. Early members have the most time to build, learn and earn.
          </p>
          <ol className="mt-10 max-w-[560px]" style={{ listStyle: 'none', padding: 0, margin: '40px 0 0' }}>
            {STEPS.map((text, i) => (
              <li
                key={text}
                className="flex items-baseline gap-5 py-4"
                style={{ borderTop: i === 0 ? 'none' : '1px solid var(--landing-line)' }}
              >
                <span style={{ fontFamily: barlow, fontWeight: 700, fontSize: '20px', color: 'var(--landing-ink)', minWidth: '2ch' }}>
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span style={{ fontFamily: dmSans, fontSize: '18px', color: 'var(--landing-ink)', lineHeight: 1.5 }}>{text}</span>
              </li>
            ))}
          </ol>
          <a href={href} className="mt-8" style={darkButton}>
            Create your account
          </a>
          <p className="mt-4 max-w-[560px]" style={{ ...muted, lineHeight: 1.6 }}>
            Your alliance account is created on Bounty Hunter, where members earn. One account works across Crescendo and The Mall.
          </p>
          <p className="mt-4" style={muted}>
            Free to join. Your <InlineNctrMark surface="light" /> stays yours.
          </p>
          <p className="mt-2" style={muted}>
            Already a member?{' '}
            <button
              type="button"
              onClick={() => { setAuthMode('signin'); setShowAuthModal(true); }}
              style={{ color: 'var(--landing-ink)', textDecoration: 'underline', textUnderlineOffset: '3px', background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: 'inherit' }}
            >
              Sign in.
            </button>
          </p>
        </div>
      </section>
      <LandingFooter />
    </div>
  );
}
