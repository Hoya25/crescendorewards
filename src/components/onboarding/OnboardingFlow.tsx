import { useTierBenefits } from '@/hooks/useTierBenefits';
import { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useUnifiedUser } from '@/contexts/UnifiedUserContext';
import { toast } from 'sonner';
import { track } from '@/lib/track';
import { motion, AnimatePresence } from 'framer-motion';
import { Lock } from 'lucide-react';
import { StepContribute } from './StepContribute';

const ONBOARDED_KEY = 'crescendo_onboarded';

interface OnboardingFlowProps {
  onComplete: () => void;
}

const ACCENT = '#E2FF6D';
const DARK_BG = '#323232';
const MID_GREY = '#5A5A58';

const tierLadder = [
  { emoji: '💎', name: 'Diamond' },
  { emoji: '🥇', name: 'Platinum' },
  { emoji: '🥈', name: 'Gold' },
  { emoji: '🥉', name: 'Silver' },
  { emoji: '🟫', name: 'Bronze' },
];

export function OnboardingFlow({ onComplete }: OnboardingFlowProps) {
  const [step, setStep] = useState(0);
  const navigate = useNavigate();
  const { profile, refreshUnifiedProfile } = useUnifiedUser();
  const totalSteps = 4;

  const completeOnboarding = useCallback(async () => {
    localStorage.setItem(ONBOARDED_KEY, 'true');
    localStorage.setItem('crescendo_onboarding_complete', 'true');

    // Shown only when the server says the bonus was granted now, with its number.
    let claimsGranted: number | null = null;

    if (profile) {
      try {
        await supabase
          .from('unified_profiles')
          .update({ has_completed_onboarding: true } as any)
          .eq('id', profile.id);

        // Signup bonus is granted server-side: idempotent, fixed at 25 NCTR + 5
        // Claims, and it also writes the ledger + activity rows.
        const { data: bonus } = await (supabase as any).rpc('claim_signup_bonus');
        if (bonus?.awarded) {
          track('first_token_earned', { source: 'crescendo', amount: 25 });
        }
        if (bonus?.success && bonus?.awarded && Number(bonus?.claims) > 0) {
          claimsGranted = Number(bonus.claims);
        }

        await refreshUnifiedProfile();
      } catch (err) {
        console.error('Error completing onboarding:', err);
      }
    }


    onComplete();
    if (claimsGranted) {
      toast.success(`Welcome! You received ${claimsGranted} free Claims 🎉`);
    }
  }, [profile, refreshUnifiedProfile, onComplete]);

  const next = () => step < totalSteps - 1 && setStep(s => s + 1);
  const prev = () => step > 0 && setStep(s => s - 1);

  const handleFinalAction = useCallback(async (path: string) => {
    await completeOnboarding();
    if (path.startsWith('http')) {
      window.open(path, '_blank');
      navigate('/dashboard');
    } else {
      navigate(path);
    }
  }, [completeOnboarding, navigate]);

  const stepButtons: Record<number, string> = {
    0: 'Show Me How →',
    1: 'What Else Can I Do? →',
    2: 'How Do I Level Up? →',
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center"
      style={{ backgroundColor: 'rgba(0,0,0,0.75)' }}
    >
      <div
        className="relative w-full sm:max-w-[480px] sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col h-full sm:h-auto sm:max-h-[90vh]"
        style={{ backgroundColor: DARK_BG }}
      >
        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 sm:px-8 pt-8 pb-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 60 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -60 }}
              transition={{ duration: 0.25, ease: 'easeInOut' }}
            >
              {step === 0 && <StepWelcome />}
              {step === 1 && <StepStatus />}
              {step === 2 && <StepContribute />}
              {step === 3 && <StepLock onAction={handleFinalAction} />}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Bottom: buttons + progress dots */}
        <div className="px-6 sm:px-8 pb-6 pt-2 space-y-4">
          {/* Step buttons */}
          {step < 3 ? (
            <button
              onClick={next}
              className="w-full py-3.5 rounded-xl font-bold text-base transition-all hover:brightness-110"
              style={{ backgroundColor: ACCENT, color: DARK_BG }}
            >
              {stepButtons[step]}
            </button>
          ) : null}

          {/* Progress dots */}
          <div className="flex items-center justify-center gap-2">
            {Array.from({ length: totalSteps }).map((_, i) => (
              <div
                key={i}
                className="h-2 rounded-full transition-all duration-300"
                style={{
                  width: i === step ? 24 : 8,
                  backgroundColor: i === step ? ACCENT : i < step ? `${ACCENT}88` : 'rgba(255,255,255,0.2)',
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Step 1: Welcome ─────────────────────────────────────────

function StepWelcome() {
  return (
    <div className="text-center space-y-5">
      <motion.div
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        className="text-5xl"
      >
        🎵
      </motion.div>
      <motion.h1
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-3xl font-bold text-white"
      >
        Welcome to Crescendo
      </motion.h1>
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.15 }}
        className="text-sm leading-relaxed max-w-sm mx-auto"
        style={{ color: '#ccc' }}
      >
        Crescendo is your status and rewards platform. Your status level — Bronze through Diamond — determines every reward, opportunity, and benefit available to you.
      </motion.p>
    </div>
  );
}

// ─── Step 2: Status Explained ────────────────────────────────

function StepStatus() {
  const { forTier } = useTierBenefits();
  return (
    <div className="text-center space-y-5">
      <motion.h1
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-2xl font-bold text-white"
      >
        Your Status Unlocks Everything
      </motion.h1>
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.1 }}
        className="text-sm max-w-sm mx-auto"
        style={{ color: '#ccc' }}
      >
        The higher your status, the more you access. Every tier opens new rewards, opportunities, and benefits.
      </motion.p>

      {/* Vertical tier ladder */}
      <div className="space-y-2 text-left">
        {tierLadder.map((t, i) => (
          <motion.div
            key={t.name}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.15 + i * 0.08 }}
            className="flex items-start gap-3 rounded-xl px-4 py-3"
            style={{
              background: i === tierLadder.length - 1 ? `${ACCENT}12` : 'rgba(255,255,255,0.04)',
              border: i === tierLadder.length - 1 ? `1px solid ${ACCENT}33` : '1px solid rgba(255,255,255,0.06)',
            }}
          >
            <span className="text-xl leading-none mt-0.5">{t.emoji}</span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white">{t.name}</p>
              <p className="text-xs" style={{ color: MID_GREY }}>{(() => { const b = forTier(t.name); return b ? `${b.earn} · ${b.say.label}` : null; })()}</p>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ─── Step 3: 360LOCK Explained ───────────────────────────────

function StepLock({ onAction }: { onAction: (path: string) => void }) {
  return (
    <div className="text-center space-y-5">
      <motion.div
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        className="text-5xl"
      >
        🔒
      </motion.div>
      <motion.h1
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-2xl font-bold text-white"
      >
        Level Up with 360LOCK
      </motion.h1>
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.15 }}
        className="text-sm leading-relaxed max-w-sm mx-auto"
        style={{ color: '#ccc' }}
      >
        Commit your NCTR for 360 days and your status activates instantly. The more NCTR you commit, the higher your tier. Earn today at NCTR Merch (merch.nctr.live).
      </motion.p>

      {/* Two buttons side by side */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25 }}
        className="flex flex-col sm:flex-row gap-3 pt-2"
      >
        <button
          onClick={() => onAction('/membership')}
          className="flex-1 py-3.5 rounded-xl font-bold text-sm transition-all hover:brightness-110"
          style={{ backgroundColor: ACCENT, color: DARK_BG }}
        >
          Check My Status →
        </button>
        <button
          onClick={() => onAction('https://merch.nctr.live')}
          className="flex-1 py-3.5 rounded-xl font-bold text-sm transition-all hover:brightness-110 border"
          style={{ backgroundColor: 'transparent', color: ACCENT, borderColor: `${ACCENT}66` }}
        >
          Shop NCTR Merch →
        </button>
      </motion.div>
    </div>
  );
}

export default OnboardingFlow;
