import { ReactNode, useState, useEffect } from 'react';
import { STAGE } from '@/lib/rewardCredit';
import { Footer } from '@/components/Footer';
import { LockCalloutBanner } from '@/components/navigation/LockCalloutBanner';
import { EcosystemSwitcher } from '@/components/navigation/EcosystemSwitcher';
import { Outlet, useNavigate } from 'react-router-dom';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/AppSidebar';
import { CrescendoLogo } from '@/components/CrescendoLogo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { NotificationsDropdown } from '@/components/NotificationsDropdown';
import { OnboardingTracker } from '@/components/onboarding/OnboardingTracker';

import { OnboardingFlow } from '@/components/onboarding/OnboardingFlow';
import { useNCTREarningDetection } from '@/hooks/useNCTREarningDetection';
import { useLockDecision } from '@/contexts/LockDecisionContext';
import { Button } from '@/components/ui/button';
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger 
} from '@/components/ui/dropdown-menu';
import { LogOut, User, Crown, ChevronDown, Trophy } from 'lucide-react';
import { MobileStatusBadge, MobileStatusContent } from '@/components/status/StatusBadgeWidget';
import { WingmanFAB } from '@/components/WingmanFAB';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { useAuthContext } from '@/contexts/AuthContext';
import { useUnifiedUser } from '@/contexts/UnifiedUserContext';
import { useSmartProfileLive } from '@/hooks/useSmartProfileLive';
import { useAdminRole } from '@/hooks/useAdminRole';
import { toast } from 'sonner';

interface AppLayoutProps {
  children?: ReactNode;
}

const BOUNTY_HUNTER_URL = "https://bountyhunter.nctr.live";

/**
 * Main application layout with sidebar and header navigation.
 * All authenticated pages should be wrapped with this layout.
 */
export function AppLayout({ children }: AppLayoutProps) {
  const navigate = useNavigate();
  const { signOut, user } = useAuthContext();
  const { profile, tier, nextTier, progressToNextTier, total360Locked, bhFirstName, bhLastName } = useUnifiedUser();
  const { isAdmin } = useAdminRole();
  const { live: smartProfileLive } = useSmartProfileLive();
  const { pendingEarning, clearEarning } = useNCTREarningDetection(user?.id);
  const { showLockDecision, isOpen: isLockOpen } = useLockDecision();
  const [showOnboarding, setShowOnboarding] = useState(false);

  // Check if onboarding should be shown — DB flag is primary, localStorage is fallback
  useEffect(() => {
    if (!profile) return;

    // If DB says completed, sync localStorage and skip
    if (profile.has_completed_onboarding) {
      localStorage.setItem('crescendo_onboarded', 'true');
      localStorage.setItem('crescendo_onboarding_complete', 'true');
      return;
    }

    // If localStorage says completed (survives even if DB missed it), skip
    if (localStorage.getItem('crescendo_onboarded') === 'true' || localStorage.getItem('crescendo_onboarding_complete') === 'true') {
      return;
    }

    // Safety net: if user has any transaction history or signup bonus, treat as returning user
    const hasActivity = profile.signup_bonus_awarded || Number((profile as any)?.nctr_balance_points) > 0;
    if (hasActivity) {
      localStorage.setItem('crescendo_onboarded', 'true');
      return;
    }

    setShowOnboarding(true);
  }, [profile]);

  // When NCTR earning is detected, show the lock decision modal instead of the old celebration
  useEffect(() => {
    if (pendingEarning && pendingEarning.nctrEarned > 0 && !isLockOpen) {
      const triggerLockDecision = async () => {
        await showLockDecision({
          baseAmount: pendingEarning.nctrEarned,
          sourceType: 'shopping',
          sourceName: pendingEarning.brandName || 'The Mall',
        });
        clearEarning();
      };
      triggerLockDecision();
    }
  }, [pendingEarning, isLockOpen]);

  const userName = bhFirstName || (profile?.handle ? `@${profile.handle}` : profile?.display_name || profile?.email?.split('@')[0] || 'User');
  const userFullName = [bhFirstName, bhLastName].filter(Boolean).join(' ') || userName;

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
    toast.success("Signed out successfully");
  };

  return (
    <SidebarProvider className="app-frame" style={{ '--sidebar-background': '60 3.7% 10.6%', '--sidebar-foreground': '60 6.3% 75.3%', '--sidebar-accent': '60 2.8% 14.1%', '--sidebar-accent-foreground': '60 16.3% 91.6%', '--sidebar-border': '60 4.7% 21%', '--sidebar-ring': '60 16.3% 91.6%' } as React.CSSProperties}>
      <div className="min-h-screen w-full flex" style={{ background: STAGE.background }}>
        <AppSidebar />
        
        <div className="flex-1 flex flex-col min-w-0">
          {/* Navigation Header */}
          <nav className="frame-stage sticky top-0 z-40 border-b" style={{ background: STAGE.background, borderColor: STAGE.line, color: STAGE.secondary }}>
            <div className="max-w-7xl mx-auto px-3 md:px-4">
              <div className="py-1">
                <EcosystemSwitcher surface="stage" />
              </div>
              <div className="py-1 md:py-1.5 border-t border-[#383833]">
                {/* Mobile Layout */}
                <div className="flex flex-wrap items-center justify-between gap-2 md:hidden">
                  <div className="flex flex-wrap min-w-0 items-center gap-3">
                    <SidebarTrigger />
                    <button 
                      onClick={() => navigate('/dashboard')}
                      className="hover:opacity-80 transition-opacity"
                    >
                      <CrescendoLogo />
                    </button>
                    <button
                      type="button"
                      onClick={() => window.location.href = BOUNTY_HUNTER_URL}
                      className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                      aria-label="Back to Bounty Hunter"
                      title="Back to Bounty Hunter"
                    >
                      ←
                    </button>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 ml-auto">
                    <Popover>
                      <PopoverTrigger asChild>
                        <button className="focus:outline-none">
                          <MobileStatusBadge />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent align="end" className="frame-stage w-auto p-0">
                        <MobileStatusContent />
                      </PopoverContent>
                    </Popover>
                    <NotificationsDropdown />
                    <ThemeToggle />
                  </div>
                </div>
  
                {/* Desktop Layout */}
                <div className="hidden md:flex items-center justify-between gap-6">
                  <div className="flex items-center gap-4">
                    <SidebarTrigger />
                    <button
                      onClick={() => navigate('/dashboard')}
                      className="hover:opacity-80 transition-opacity cursor-pointer flex items-center"
                    >
                      <CrescendoLogo />
                    </button>
                    <button
                      type="button"
                      onClick={() => window.location.href = BOUNTY_HUNTER_URL}
                      className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                    >
                      ← Bounty Hunter
                    </button>
                  </div>
  
                  <div className="flex flex-wrap min-w-0 items-center gap-3">
                    <NotificationsDropdown />
                    <ThemeToggle />
                    
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" className="gap-2">
                          <div className="w-6 h-6 rounded-full bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center text-primary-foreground text-xs font-semibold">
                            {userName.charAt(0).toUpperCase()}
                          </div>
                          <span className="hidden lg:inline max-w-24 truncate">{userName}</span>
                          <ChevronDown className="w-4 h-4 text-muted-foreground" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="frame-stage w-48">
                        <DropdownMenuItem onClick={() => navigate('/membership')}>
                          <Trophy className="w-4 h-4 mr-2" />
                          Membership
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => navigate('/profile')}>
                          <User className="w-4 h-4 mr-2" />
                          My Account
                        </DropdownMenuItem>
                        {smartProfileLive && (
                          <DropdownMenuItem onClick={() => navigate('/profile/smart')}>
                            <User className="w-4 h-4 mr-2" />
                            Smart Profile
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onClick={() => navigate('/profile')}>
                          <Crown className="w-4 h-4 mr-2" />
                          Settings
                        </DropdownMenuItem>
                        {isAdmin && (
                          <DropdownMenuItem onClick={() => navigate('/admin')}>
                            <Crown className="w-4 h-4 mr-2 text-amber-600" />
                            Admin Panel
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onClick={handleSignOut} className="text-destructive">
                          <LogOut className="w-4 h-4 mr-2" />
                          Sign Out
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              </div>
            </div>
          </nav>

          {/* Onboarding Tracker - tracks page visits for onboarding progress */}
          <OnboardingTracker />

          {/* Lock Callout Banner */}
          <LockCalloutBanner />

          {/* Main Content */}
          <main className="flex-1 overflow-auto bg-neutral-50 dark:bg-neutral-950">
            {children || <Outlet />}
          </main>

          {/* Footer */}
          <Footer stage />
        </div>

        {/* First-time Onboarding Flow */}
        {showOnboarding && (
          <OnboardingFlow onComplete={() => setShowOnboarding(false)} />
        )}

        <WingmanFAB />
      </div>
    </SidebarProvider>
  );
}

export default AppLayout;
