import { useEffect, useState, type CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useAuthContext } from '@/contexts/AuthContext';
import { useUnifiedUser } from '@/contexts/UnifiedUserContext';
import { SPONSOR_TYPE_CONFIG, type SponsorType } from '@/types/sponsorship';
import { LandingHeader } from '@/components/landing/LandingHeader';
import { LandingFooter } from '@/components/landing/LandingFooter';
import { barlow, dmSans, sectionClass, sectionHeading, darkButton } from '@/components/landing/landingStyles';

const STEPS = [
  { n: '01', title: 'Tell us who you are.', body: 'Five questions. A few minutes.' },
  { n: '02', title: 'Pick your first reward.', body: 'One is enough to begin. Add more whenever you want.' },
  { n: '03', title: 'Approve it in writing.', body: 'You see the listing exactly as members will. Nothing goes up until you say yes.' },
  { n: '04', title: 'Your rewards go up.', body: 'They appear on "What your status opens" with your Founding Ally mark and the date you joined.' },
];
const WHY = [
  { lead: 'It reaches people who earned it.', text: 'Members commit to build their status. Your reward goes to people who chose to be here.' },
  { lead: 'You learn who wants you.', text: 'Members tell us which brands they want in the alliance. We count every one who names you, and we share that number with you.' },
  { lead: 'You are in the answer.', text: "When a member's AI assistant asks what their status opens, your reward is in the reply. A sponsored reward reaches an agent. Ads can't." },
  { lead: 'The alliance sponsors the brands that sponsor its members.', text: "As members shop, everyday commerce funds the alliance's sponsorship budget. That is the direction we are building." },
];
const STATUS_LINE: Record<string, string> = {
  applied: 'Your status: Applied.',
  submitted: 'Your status: Reward submitted.',
  listed: 'Your status: Reward listed.',
};

const TIMEOUT_MS = 10000;
const withTimeout = <T,>(p: Promise<T>) =>
  Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), TIMEOUT_MS))]);

const body: CSSProperties = { fontFamily: dmSans, fontSize: 16, color: 'var(--landing-ink)', lineHeight: 1.55, margin: 0 };
const labelStyle: CSSProperties = { fontFamily: dmSans, fontSize: 14, fontWeight: 600, color: 'var(--landing-ink)', display: 'block', marginBottom: 6 };
const fieldStyle: CSSProperties = {
  fontFamily: dmSans, fontSize: 16, color: 'var(--landing-ink)', backgroundColor: 'var(--landing-card)',
  border: '1px solid var(--landing-line)', borderRadius: 0, padding: '12px 14px', width: '100%', boxSizing: 'border-box',
};
const hint: CSSProperties = { fontFamily: dmSans, fontSize: 14, color: 'var(--landing-muted)', lineHeight: 1.5, margin: '0 0 8px' };
const h2: CSSProperties = { ...sectionHeading, marginTop: 72 };
const hidden: CSSProperties = { position: 'absolute', left: '-10000px', top: 'auto', width: 1, height: 1, overflow: 'hidden' };

export default function AllyPathPage() {
  const { user } = useAuthContext();
  const navigate = useNavigate();
  const { profile } = useUnifiedUser();
  const [status, setStatus] = useState<string | null>(null);
  const [form, setForm] = useState({
    type: '' as SponsorType | '',
    company_name: '',
    contact_name: profile?.display_name || '',
    contact_email: profile?.email || '',
    website_url: '',
    description: '',
    intended_contribution: '',
    company_fax: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setForm((f) => ({
      ...f,
      contact_name: f.contact_name || profile.display_name || '',
      contact_email: f.contact_email || profile.email || '',
    }));
  }, [profile]);

  useEffect(() => {
    if (!user) { setStatus(null); return; }
    let cancelled = false;
    (async () => {
      try {
        await withTimeout((supabase.rpc as any)('claim_sponsor_by_email'));
        const { data } = await withTimeout((supabase.rpc as any)('my_ally_path_status')) as { data: string | null };
        if (!cancelled) setStatus(typeof data === 'string' ? data : null);
      } catch {
        if (!cancelled) setStatus(null);
      }
    })();
    return () => { cancelled = true; };
  }, [user]);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { data, error: fnError } = await withTimeout(
        supabase.functions.invoke('submit-ally-application', { body: form }),
      );
      if (fnError || !data?.ok) {
        const ctx = (fnError as any)?.context;
        const code = ctx?.status;
        setError(code === 429 ? 'We already have a few applications from you today. Write to hello@butterflystudios.live and we will pick it up from there.'
          : 'That did not go through. Please try again, or write to hello@butterflystudios.live.');
        return;
      }
      setSentTo(form.contact_email.trim());
    } catch {
      setError('That did not go through. Please try again, or write to hello@butterflystudios.live.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ backgroundColor: 'var(--landing-paper)', fontFamily: dmSans, color: 'var(--landing-ink)' }} className="min-h-screen w-full overflow-x-hidden text-left">
      {!user && <LandingHeader onHowItWorks={() => navigate('/#how-it-works')} />}
      <section className={sectionClass}>
        <div className="mx-auto w-full" style={{ maxWidth: 640 }}>
          <p style={{ fontFamily: barlow, fontWeight: 600, fontSize: 13, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--landing-muted)', margin: '0 0 16px' }}>
            For brands · The Ally Path
          </p>
          <h1 className="w-full text-[44px] md:text-[64px] md:relative md:left-1/2 md:-translate-x-1/2 md:w-[min(960px,calc(100vw-96px))]" style={{ fontFamily: barlow, fontWeight: 900, lineHeight: 1, margin: 0, color: 'var(--landing-ink)' }}>
            <span className="block [text-wrap:balance]">Sponsor life.</span>
            <span className="block [text-wrap:balance]">One reward is enough to start.</span>
          </h1>
          <p style={{ ...body, fontSize: 18, marginTop: 20 }}>
            The people who buy from you are already building your brand. Here, you put something back in their hands.
          </p>
          <p style={{ ...body, fontSize: 18, marginTop: 16 }}>
            NCTR Alliance members build status by shopping and taking part. Status opens rewards: real products and experiences from the brands in the alliance. Yours can be one of them.
          </p>

          {status && STATUS_LINE[status] && (
            <p style={{ ...body, color: '#323232', marginTop: 28 }} data-testid="ally-status-line">
              {STATUS_LINE[status]}
              {status === 'applied' && (
                <> <Link to="/contribute" style={{ textDecoration: 'underline' }}>Pick your reward</Link></>
              )}
            </p>
          )}

          <h2 style={h2}>What a reward is.</h2>
          <p style={{ ...body, marginTop: 20 }}>Something you already make. Something you want to promote. Something only you could offer.</p>
          <p style={{ ...body, marginTop: 16 }}>A first order. A month of your subscription. The new product you want people to try. A seat at your event. An hour with your founder.</p>
          <p style={{ ...body, marginTop: 16 }}>Start with one. Bring as many as you like, and get creative. You choose each one, and you choose the status that opens it.</p>

          <h2 style={h2}>Build a ladder.</h2>
          <p style={{ ...body, marginTop: 20 }}>Some allies offer one reward. Others build a ladder: something small that every member can reach, something rare at the top. The more generous the ladder, the more reasons members have to choose you.</p>

          <h2 style={h2}>Why brands do it.</h2>
          <ul className="list-none p-0 mt-6">
            {WHY.map((w, i) => (
              <li key={w.lead} style={{ ...body, marginTop: i ? 28 : 0 }}>
                <strong className="block text-lg font-bold mb-2">{w.lead}</strong>
                <p style={body}>{w.text}</p>
              </li>
            ))}
          </ul>

          <h2 style={h2}>The four steps.</h2>
          <ol className="list-none p-0 mt-8 space-y-8">
            {STEPS.map((s) => (
              <li key={s.n} className="flex gap-5 items-start">
                <span style={{ fontFamily: barlow, fontWeight: 900, fontSize: 48, lineHeight: 0.9, minWidth: '1.5em' }}>{s.n}</span>
                <div className="min-w-0">
                  <h3 style={{ fontFamily: barlow, fontWeight: 700, fontSize: 24, margin: 0 }}>{s.title}</h3>
                  <p style={{ ...body, marginTop: 6 }}>{s.body}</p>
                </div>
              </li>
            ))}
          </ol>

          <h2 style={h2}>What it costs, and when.</h2>
          <p style={{ ...body, marginTop: 20 }}>The products you contribute. Listing is free.</p>
          <p style={{ ...body, marginTop: 16 }}>This is early. We plan to introduce the alliance to members in early 2027, and Founding Allies are on the board when they arrive.</p>

          <div style={{ marginTop: 72 }} id="ally-step-01">
            <h2 style={{ fontFamily: barlow, fontWeight: 700, fontSize: 24, margin: 0 }}>01 Tell us who you are.</h2>
            {sentTo ? (
              <p style={{ ...body, marginTop: 16 }} role="status">
                Received. We read every application ourselves and will reply to {sentTo}.
              </p>
            ) : (
              <form onSubmit={onSubmit} className="mt-6 space-y-5" noValidate={false}>
                <div>
                  <label htmlFor="ally-type" style={labelStyle}>You are</label>
                  <select id="ally-type" required value={form.type} onChange={set('type')} style={fieldStyle}>
                    <option value="" disabled>Choose one</option>
                    {(Object.keys(SPONSOR_TYPE_CONFIG) as SponsorType[]).map((t) => (
                      <option key={t} value={t}>{SPONSOR_TYPE_CONFIG[t].label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="ally-company" style={labelStyle}>Brand name</label>
                  <input id="ally-company" required maxLength={120} value={form.company_name} onChange={set('company_name')} style={fieldStyle} />
                </div>
                <div className="grid gap-5 md:grid-cols-2">
                  <div>
                    <label htmlFor="ally-contact-name" style={labelStyle}>Your name</label>
                    <input id="ally-contact-name" required maxLength={120} value={form.contact_name} onChange={set('contact_name')} style={fieldStyle} />
                  </div>
                  <div>
                    <label htmlFor="ally-contact-email" style={labelStyle}>Your email</label>
                    <input id="ally-contact-email" type="email" required maxLength={254} value={form.contact_email} onChange={set('contact_email')} style={fieldStyle} />
                  </div>
                </div>
                <div>
                  <label htmlFor="ally-site" style={labelStyle}>Website</label>
                  <input id="ally-site" type="url" required maxLength={300} placeholder="https://" value={form.website_url} onChange={set('website_url')} style={fieldStyle} />
                </div>
                <div>
                  <label htmlFor="ally-description" style={labelStyle}>What do your customers come to you for?</label>
                  <p id="ally-description-hint" style={hint}>Wellness, shows, riding, the outdoors, the trades, sport, or your own words.</p>
                  <textarea id="ally-description" rows={3} maxLength={2000} value={form.description} aria-describedby="ally-description-hint" onChange={set('description')} style={fieldStyle} />
                </div>
                <div>
                  <label htmlFor="ally-contribution" style={labelStyle}>What could your rewards be?</label>
                  <p id="ally-contribution-hint" style={hint}>A product, a subscription, a ticket, something new you want to promote, something only you could offer. Rough ideas are enough.</p>
                  <textarea id="ally-contribution" rows={3} maxLength={2000} value={form.intended_contribution} aria-describedby="ally-contribution-hint" onChange={set('intended_contribution')} style={fieldStyle} />
                </div>
                <div style={hidden} aria-hidden="true">
                  <label htmlFor="company_fax">Company fax</label>
                  <input id="company_fax" name="company_fax" tabIndex={-1} autoComplete="off" value={form.company_fax} onChange={set('company_fax')} />
                </div>
                {error && <p style={{ ...body, color: '#9B1C1C' }} role="alert">{error}</p>}
                <button type="submit" disabled={submitting} style={{ ...darkButton, opacity: submitting ? 0.6 : 1 }}>
                  Start the Ally Path
                </button>
              </form>
            )}
          </div>

        </div>
      </section>
      <section className="w-full px-6 md:px-12 py-24 md:py-32" style={{ backgroundColor: 'var(--nctr-charcoal)' }} data-testid="ally-closing-band">
        <p className="text-center" style={{ fontFamily: barlow, fontWeight: 700, fontSize: '20px', lineHeight: 1.15, color: 'var(--landing-band-text)', margin: 0 }}>
          We build it and own it together.
        </p>
      </section>
      {!user && <LandingFooter />}
    </div>
  );
}
