import { useEffect, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useAuthContext } from '@/contexts/AuthContext';
import { useUnifiedUser } from '@/contexts/UnifiedUserContext';
import { SPONSOR_TYPE_CONFIG, type SponsorType } from '@/types/sponsorship';
import { barlow, dmSans, sectionClass, sectionHeading, darkButton } from '@/components/landing/landingStyles';

const STEPS = [
  { n: '01', title: 'Tell us who you are.', body: 'Your brand. Your site. The part of life you serve.' },
  { n: '02', title: 'Pick one reward.', body: 'Something people already love. You choose it, and you choose the status that opens it.' },
  { n: '03', title: 'Approve it in writing.', body: 'You see it the way members will. We publish what you approve.' },
  { n: '04', title: 'Join the board.', body: 'Your reward goes up with your Founding Ally mark.' },
];
const COMES_BACK = ['People who chose you.', 'Everyone who asked for you.', 'A founding date that stays yours.'];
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
const hidden: CSSProperties = { position: 'absolute', left: '-10000px', top: 'auto', width: 1, height: 1, overflow: 'hidden' };

export default function AllyPathPage() {
  const { user } = useAuthContext();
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
    <div style={{ backgroundColor: 'var(--landing-paper)', fontFamily: dmSans, color: 'var(--landing-ink)' }} className="min-h-screen text-left">
      <section className={sectionClass}>
        <div className="max-w-3xl">
          <h1 style={{ fontFamily: barlow, fontWeight: 900, fontSize: 'clamp(2.75rem, 6vw, 4.5rem)', lineHeight: 1, margin: 0, color: 'var(--landing-ink)' }}>
            Sponsor life. Start with one reward.
          </h1>
          <p style={{ ...body, fontSize: 18, marginTop: 20 }}>
            The people who buy from you are already building your brand. Put something in their hands, and we build the rest together.
          </p>

          {status && STATUS_LINE[status] && (
            <p style={{ ...body, color: '#323232', marginTop: 28 }} data-testid="ally-status-line">
              {STATUS_LINE[status]}
              {status === 'applied' && (
                <> <Link to="/contribute" style={{ textDecoration: 'underline' }}>Pick your reward</Link></>
              )}
            </p>
          )}

          <ol className="list-none p-0 mt-14 space-y-10">
            {STEPS.map((s) => (
              <li key={s.n} className="flex gap-6 items-start">
                <span style={{ fontFamily: barlow, fontWeight: 900, fontSize: 64, lineHeight: 0.9, minWidth: '1.6em' }}>{s.n}</span>
                <div>
                  <h2 style={{ fontFamily: barlow, fontWeight: 700, fontSize: 24, margin: 0 }}>{s.title}</h2>
                  <p style={{ ...body, marginTop: 6 }}>{s.body}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-16" id="ally-step-01">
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
                  <label htmlFor="ally-description" style={labelStyle}>The part of life you serve</label>
                  <textarea id="ally-description" rows={3} maxLength={2000} value={form.description} onChange={set('description')} style={fieldStyle} />
                </div>
                <div>
                  <label htmlFor="ally-contribution" style={labelStyle}>What would you put in members' hands?</label>
                  <textarea id="ally-contribution" rows={3} maxLength={2000} value={form.intended_contribution} onChange={set('intended_contribution')} style={fieldStyle} />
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

          <div className="mt-20">
            <h2 style={sectionHeading}>What comes back.</h2>
            <ul className="list-none p-0 mt-6 space-y-2">
              {COMES_BACK.map((l) => <li key={l} style={body}>{l}</li>)}
            </ul>
          </div>

          <p style={{ fontFamily: barlow, fontWeight: 700, fontSize: 24, marginTop: 64, marginBottom: 0 }}>
            Listing a reward is free. We build it and own it together.
          </p>
        </div>
      </section>
    </div>
  );
}
