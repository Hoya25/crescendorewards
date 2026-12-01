import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useNavigate } from "react-router-dom";
import { useUnifiedUser } from "@/contexts/UnifiedUserContext";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { Target, ArrowRight, Lock, TrendingUp, Crown, PlusCircle } from "lucide-react";

import { TIERS as CANONICAL_TIERS } from '@/constants/tiers';
import { useContributeAccess } from '@/hooks/useContributeAccess';

const TIER_COLORS: Record<string, string> = Object.fromEntries(
  CANONICAL_TIERS.map(t => [t.id, t.color]),
);

const TIER_THRESHOLDS = CANONICAL_TIERS.map(t => ({
  name: t.name,
  min: t.threshold,
}));

const BRONZE_THRESHOLD = CANONICAL_TIERS.find(t => t.id === 'bronze')?.threshold ?? 0;

function getTierForAmount(amount: number) {
  for (let i = TIER_THRESHOLDS.length - 1; i >= 0; i--) {
    if (amount >= TIER_THRESHOLDS[i].min) return TIER_THRESHOLDS[i].name;
  }
  return null;
}

export function YourNextStep() {
  const navigate = useNavigate();
  const { profile, tier, nextTier, total360Locked } = useUnifiedUser();
  const userId = profile?.id;
  const { canList } = useContributeAccess();

  // Use BH-synced nctr_earned_total as source of truth
  const totalEarned = Number((profile as any)?.nctr_earned_total) || 0;
  const tierName = (tier?.tier_name || "").toLowerCase();
  const locked = total360Locked || 0;

  // Auto-hide contributor card once the user has submitted any reward
  const { data: hasSubmissions } = useQuery({
    queryKey: ['has-reward-submissions', userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('reward_submissions')
        .select('id')
        .eq('user_id', userId as string)
        .limit(1);
      if (error) throw error;
      return (data?.length ?? 0) > 0;
    },
    enabled: !!userId,
  });

  // Fetch a featured bounty for Gold+ users
  const { data: featuredBounty } = useQuery({
    queryKey: ["featured-bounty-next-step"],
    queryFn: async () => {
      const { data } = await supabase
        .from("bounties")
        .select("id, title, nctr_reward, image_emoji")
        .eq("is_active", true)
        .eq("is_featured", true)
        .limit(1)
        .maybeSingle();
      return data;
    },
    enabled: tierName === "gold" || tierName === "platinum" || tierName === "diamond",
  });

  // Determine which condition to show
  const getCondition = () => {
    if (totalEarned === 0 && locked === 0) return 1;
    if (locked === 0) return 2;
    if (locked > 0 && locked < BRONZE_THRESHOLD) return 6;
    if (tierName === "bronze" && nextTier) return 3;
    if (tierName === "silver" && nextTier) return 4;
    if (tierName === "gold" || tierName === "platinum" || tierName === "diamond") return 5;
    return 1;
  };

  const condition = getCondition();
  const showContributorCard = userId && hasSubmissions === false && canList;

  return (
    <div className="space-y-4">
      {showContributorCard && (
        <Card className="overflow-hidden border-0 shadow-lg" style={{ background: "#1A1A2E" }}>
          <CardContent className="p-5 md:p-6">
            <StepLabel label="Contribute" />
            <h3 className="text-xl font-bold text-white mb-2 flex items-center gap-2">
              <PlusCircle className="w-5 h-5" style={{ color: "#C8FF00" }} />
              Have something to offer?
            </h3>
            <p className="text-sm text-white/70 mb-4">
              List a reward and earn NCTR when members claim it.
            </p>
            <Button
              onClick={() => navigate("/contribute")}
              className="gap-2 font-semibold"
              style={{ backgroundColor: "#C8FF00", color: "#1A1A2E" }}
            >
              <PlusCircle className="w-4 h-4" />
              List a Reward
            </Button>
          </CardContent>
        </Card>
      )}

      <Card className="overflow-hidden border-0 shadow-lg" style={{ background: "#1A1A2E" }}>
        <CardContent className="p-5 md:p-6">
          {condition === 1 && <Condition1 navigate={navigate} />}
          {condition === 2 && <Condition2 navigate={navigate} earned={totalEarned} />}
          {condition === 6 && <ConditionBronzeNext locked={locked} target={BRONZE_THRESHOLD} />}
          {condition === 3 && <Condition3 navigate={navigate} locked={locked} target={Number(nextTier?.min_nctr_360_locked) || 0} />}
          {condition === 4 && <Condition4 navigate={navigate} locked={locked} target={Number(nextTier?.min_nctr_360_locked) || 0} />}
          {condition === 5 && (
            <Condition5
              navigate={navigate}
              tierName={tierName}
              nextTier={nextTier}
              locked={locked}
              featuredBounty={featuredBounty}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function StepLabel({ label = "Your Next Step" }: { label?: string } = {}) {
  return (
    <span className="text-xs font-medium tracking-wider uppercase mb-2 block" style={{ color: "#C8FF00" }}>
      {label}
    </span>
  );
}

function Condition1({ navigate }: { navigate: (path: string) => void }) {
  return (
    <div>
      <StepLabel />
      <h3 className="text-xl font-bold text-white mb-2">Earn Your First NCTR</h3>
      <p className="text-sm text-white/70 mb-4">
        Build your status by completing the launch checklist or earning on Bounty Hunter.
      </p>
      <div className="flex flex-col sm:flex-row gap-3">
        <Button
          variant="outline"
          onClick={() => { window.location.href = "https://bountyhunter.nctr.live"; }}
          className="gap-2 border-white/20 text-white hover:bg-white/10 hover:text-white"
        >
          <Target className="w-4 h-4" />
          View Bounties
        </Button>
      </div>
    </div>
  );
}

function Condition2({ navigate, earned }: { navigate: (path: string) => void; earned: number }) {
  const wouldReach = getTierForAmount(earned);
  return (
    <div>
      <StepLabel />
      <h3 className="text-xl font-bold text-white mb-2">Commit Your NCTR with 360LOCK</h3>
      <p className="text-sm text-white/70 mb-3">
        You have <span className="font-semibold text-white">{earned.toLocaleString()} NCTR</span> earned.
        Commit it for 360 days to boost your rewards and start building your Crescendo status.
      </p>
      {wouldReach && (
        <div className="rounded-lg bg-white/5 border border-white/10 px-4 py-2.5 mb-4 text-sm text-white/80">
          <Lock className="w-4 h-4 inline mr-1.5 -mt-0.5" style={{ color: "#C8FF00" }} />
          {earned.toLocaleString()} NCTR committed = <span className="font-semibold text-white">{wouldReach}</span> status
        </div>
      )}
      <Button
        onClick={() => navigate("/membership")}
        className="gap-2 font-semibold"
        style={{ backgroundColor: "#C8FF00", color: "#1A1A2E" }}
      >
        Commit Now
        <ArrowRight className="w-4 h-4" />
      </Button>
    </div>
  );
}

function TierProgress({ locked, target, tierColor, tierName }: { locked: number; target: number; tierColor: string; tierName: string }) {
  const pct = Math.min(100, (locked / target) * 100);
  return (
    <div className="mb-4">
      <div className="flex justify-between text-xs text-white/60 mb-1.5">
        <span>{locked.toLocaleString()} NCTR committed</span>
        <span>{target.toLocaleString()} NCTR for {tierName}</span>
      </div>
      <div className="relative h-3 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${pct}%`, backgroundColor: tierColor }}
        />
      </div>
    </div>
  );
}

function ConditionBronzeNext({ locked, target }: { locked: number; target: number }) {
  const remaining = Math.max(0, target - locked);
  return (
    <div>
      <StepLabel label="Your Status" />
      <h3 className="text-xl font-bold text-white mb-2">Bronze is next.</h3>
      <TierProgress locked={locked} target={target} tierColor={TIER_COLORS.bronze} tierName="Bronze" />
      <p className="text-sm text-white/70 mb-4">
        Commit {remaining.toLocaleString()} more with 360LOCK to reach Bronze.
      </p>
    </div>
  );
}

function Condition3({ navigate, locked, target }: { navigate: (path: string) => void; locked: number; target: number }) {
  const remaining = Math.max(0, target - locked);
  return (
    <div>
      <StepLabel />
      <h3 className="text-xl font-bold text-white mb-2">
        You're Bronze! <span style={{ color: "#C0C0C0" }}>Silver</span> is Next.
      </h3>
      <TierProgress locked={locked} target={target} tierColor={TIER_COLORS.bronze} tierName="Silver" />
      <p className="text-sm text-white/70 mb-4">
        Commit <span className="font-semibold text-white">{remaining.toLocaleString()}</span> more NCTR to reach Silver
        and unlock Tier 2 bounties and better rewards.
      </p>
      <Button
        onClick={() => navigate("/brands")}
        className="gap-2 font-semibold"
        style={{ backgroundColor: "#C8FF00", color: "#1A1A2E" }}
      >
        <TrendingUp className="w-4 h-4" />
        Earn More NCTR
      </Button>
    </div>
  );
}

function Condition4({ navigate, locked, target }: { navigate: (path: string) => void; locked: number; target: number }) {
  const remaining = Math.max(0, target - locked);
  return (
    <div>
      <StepLabel label="Your Status" />
      <h3 className="text-xl font-bold text-white mb-2">
        Silver Member! <span style={{ color: "#FFD700" }}>Gold</span> is Next.
      </h3>
      <TierProgress locked={locked} target={target} tierColor={TIER_COLORS.silver} tierName="Gold" />
      <p className="text-sm text-white/70 mb-4">
        Commit <span className="font-semibold text-white">{remaining.toLocaleString()}</span> more NCTR to reach Gold.
      </p>
      <Button
        onClick={() => { window.location.href = "https://bountyhunter.nctr.live"; }}
        className="gap-2 font-semibold"
        style={{ backgroundColor: "#C8FF00", color: "#1A1A2E" }}
      >
        <TrendingUp className="w-4 h-4" />
        Keep Earning
      </Button>
    </div>
  );
}

function Condition5({
  navigate,
  tierName,
  nextTier,
  locked,
  featuredBounty,
}: {
  navigate: (path: string) => void;
  tierName: string;
  nextTier: any;
  locked: number;
  featuredBounty: any;
}) {
  const displayTier = tierName.charAt(0).toUpperCase() + tierName.slice(1);
  const tierColor = TIER_COLORS[tierName] || TIER_COLORS.gold;

  return (
    <div>
      <StepLabel label="Your Status" />
      <h3 className="text-xl font-bold text-white mb-2">
        <span style={{ color: tierColor }}>{displayTier}</span> Member
      </h3>
      <p className="text-sm text-white/70 mb-4">
        {nextTier
          ? `Keep committing to reach ${nextTier.display_name}.`
          : "You've reached the highest Crescendo status!"}
      </p>
      {featuredBounty && (
        <div
          className="rounded-lg bg-white/5 border border-white/10 px-4 py-3 mb-4 flex items-center justify-between cursor-pointer hover:bg-white/10 transition-colors"
          onClick={() => { window.location.href = "https://bountyhunter.nctr.live"; }}
        >
          <div className="flex items-center gap-3">
            <span className="text-2xl">{featuredBounty.image_emoji || "🎯"}</span>
            <div>
              <p className="text-sm font-semibold text-white">{featuredBounty.title}</p>
              <p className="text-xs text-white/60">{featuredBounty.nctr_reward.toLocaleString()} NCTR reward</p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-white/40" />
        </div>
      )}
      <Button
        onClick={() => navigate("/rewards")}
        className="gap-2 font-semibold"
        style={{ backgroundColor: "#C8FF00", color: "#1A1A2E" }}
      >
        <Crown className="w-4 h-4" />
        Browse Rewards
      </Button>
    </div>
  );
}
