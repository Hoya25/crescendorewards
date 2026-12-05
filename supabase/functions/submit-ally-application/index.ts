import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { Resend } from 'https://esm.sh/resend@2.0.0';
import { brandKeyFrom } from './brandKey.ts';
import { ADMIN_FROM, REPLY_TO } from "../_shared/emailSender.ts";

const TYPES = ['brand', 'creator', 'employer', 'individual', 'nonprofit', 'organization'] as const;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const trimmed = (max: number, min = 0) => z.preprocess(
  (v) => (typeof v === 'string' ? v.trim() : v ?? ''),
  z.string().min(min).max(max),
);

const Body = z.object({
  type: z.enum(TYPES),
  company_name: trimmed(120, 1),
  contact_name: trimmed(120, 1),
  contact_email: trimmed(254, 1).pipe(z.string().email()),
  website_url: trimmed(300, 1).pipe(z.string().regex(/^https?:\/\//i)),
  description: trimmed(2000),
  intended_contribution: trimmed(2000),
  company_fax: z.preprocess((v) => (typeof v === 'string' ? v.trim() : ''), z.string()),
});

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  let raw: unknown;
  try { raw = await req.json(); } catch { return json({ error: 'invalid_body' }, 400); }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) return json({ error: 'invalid_fields', fields: Object.keys(parsed.error.flatten().fieldErrors) }, 400);
  const f = parsed.data;

  // Honeypot: same reply as a real submission, nothing stored.
  if (f.company_fax !== '') return json({ ok: true });

  const salt = Deno.env.get('ALLY_APPLICATION_SALT');
  if (!salt) { console.error('ALLY_APPLICATION_SALT not set'); return json({ error: 'unavailable' }, 503); }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  const emailHash = await sha256(`${salt}:${f.contact_email.toLowerCase()}`);
  const ipHash = await sha256(`${salt}:${ip}`);
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const [{ count: byEmail }, { count: byIp }] = await Promise.all([
    admin.from('ally_application_attempts').select('id', { count: 'exact', head: true }).eq('email_hash', emailHash).gte('created_at', since),
    admin.from('ally_application_attempts').select('id', { count: 'exact', head: true }).eq('ip_hash', ipHash).gte('created_at', since),
  ]);
  if ((byEmail ?? 0) >= 3 || (byIp ?? 0) >= 10) return json({ error: 'rate_limited' }, 429);

  const brandKey = brandKeyFrom(f.website_url);
  if (!brandKey) return json({ error: 'invalid_website' }, 400);

  let userId: string | null = null;
  const auth = req.headers.get('Authorization') ?? '';
  if (auth.startsWith('Bearer ')) {
    const token = auth.slice(7);
    const { data } = await admin.auth.getClaims(token);
    const sub = data?.claims?.sub;
    if (sub) {
      const { data: prof } = await admin.from('unified_profiles').select('id').eq('auth_user_id', sub).maybeSingle();
      userId = prof?.id ?? null;
    }
  }

  const { data: row, error } = await admin.from('sponsor_applications').insert({
    status: 'pending',
    type: f.type,
    company_name: f.company_name,
    contact_name: f.contact_name,
    contact_email: f.contact_email,
    website_url: f.website_url,
    description: f.description || null,
    intended_contribution: f.intended_contribution || null,
    brand_key: brandKey,
    user_id: userId,
  }).select('created_at').single();
  if (error) { console.error('insert failed', error.message); return json({ error: 'unavailable' }, 500); }

  await admin.from('ally_application_attempts').insert({ email_hash: emailHash, ip_hash: ipHash });

  try {
    const to = Deno.env.get('ADMIN_EMAIL');
    const key = Deno.env.get('RESEND_API_KEY');
    if (to && key) {
      const resend = new Resend(key);
      await resend.emails.send({
        from: ADMIN_FROM,
        reply_to: REPLY_TO,
        to: [to],
        subject: `New Ally Path application: ${f.company_name}`,
        text: [
          `company_name: ${f.company_name}`,
          `type: ${f.type}`,
          `website_url: ${f.website_url}`,
          `brand_key: ${brandKey}`,
          `contact_name: ${f.contact_name}`,
          `contact_email: ${f.contact_email}`,
          `created_at: ${row.created_at}`,
        ].join('\n'),
      });
    } else {
      console.log('Admin notice skipped: ADMIN_EMAIL or RESEND_API_KEY not set');
    }
  } catch (e) {
    console.error('Admin notice failed', e instanceof Error ? e.message : e);
  }

  return json({ ok: true });
});
