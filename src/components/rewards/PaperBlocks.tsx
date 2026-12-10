import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { InlineWordmark } from '@/components/rewards/InlineWordmark';
import { PAPER } from '@/lib/rewardCredit';

const HEAD = "'Barlow Condensed', sans-serif";
const MONO = "'DM Mono', monospace";

/** "Tell us how it went" on the paper half. With a reward, the story form opens on that reward. */
export function TellUsCard({ rewardId }: { rewardId?: string }) {
  const to = rewardId ? `/submit-content?reward_id=${rewardId}&type=review` : '/submit-content?type=review';
  return (
    <div className="p-6" style={{ background: PAPER.card, border: `1px solid ${PAPER.line}` }}>
      <h3 className="text-[24px]" style={{ fontFamily: HEAD, fontWeight: 800, textTransform: 'uppercase', lineHeight: 1, color: PAPER.ink }}>Tell us how it went</h3>
      <Link to={to} className="mt-3 inline-flex items-center gap-1 underline underline-offset-4" style={{ color: PAPER.ink }}>
        Share your story
        <ArrowUpRight size={16} strokeWidth={1.5} />
      </Link>
    </div>
  );
}

/** The quiet footer that ends the paper half. */
export function PaperFooter() {
  return (
    <footer className="mt-14" style={{ fontFamily: MONO, fontSize: 12, color: PAPER.quiet, lineHeight: 1.8 }}>
      <p>Crescendo is part of the <InlineWordmark fill={PAPER.quiet} /> Alliance.</p>
      <p>Build Together</p>
    </footer>
  );
}
