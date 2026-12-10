import { STAGE } from '@/lib/rewardCredit';

const KROMA_LOGO =
  'https://yhwcaodofmbusjurawhp.supabase.co/storage/v1/object/public/reward-images/kroma/kroma-logo.webp';

/** Kroma's presence on /rewards: name, logo and link, in the list system. No claims are attributed to it. */
export function FoundingBrandBlock() {
  return (
    <section
      className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center"
      style={{ background: STAGE.panel, border: `1px solid ${STAGE.line}`, borderRadius: 0 }}
    >
      <img src={KROMA_LOGO} alt="Kroma Wellness" className="h-auto w-20 shrink-0 invert" />
      <div className="flex-1">
        <div style={{ fontFamily: "'DM Mono', monospace", fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase', color: STAGE.quiet }}>
          Founding brand
        </div>
        <h2 className="mt-1" style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: 24, lineHeight: 1.05, textTransform: 'uppercase', color: STAGE.text }}>
          KROMA WELLNESS
        </h2>
      </div>
      <a
        href="https://kromawellness.com"
        target="_blank"
        rel="noopener noreferrer"
        className="shrink-0 hover:underline underline-offset-4 outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#EDEDE6]"
        style={{ fontFamily: "'DM Mono', monospace", fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase', color: STAGE.secondary }}
      >
        Visit Kroma Wellness
      </a>
    </section>
  );
}
