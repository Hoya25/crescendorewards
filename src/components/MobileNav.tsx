import { useState } from 'react';
import { Menu, X, Gift, LogIn, UserPlus, Sparkles } from 'lucide-react';
import { Button } from './ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from './ui/sheet';
import { CrescendoLogo } from './CrescendoLogo';
import { ThemeToggle } from './ThemeToggle';
import { useNavigate } from 'react-router-dom';

interface MobileNavProps {
  onViewRewards: () => void;
  onSignIn: () => void;
  onJoin: () => void;
  onHowItWorks?: () => void;
}

export function MobileNav({ onViewRewards, onSignIn, onJoin, onHowItWorks }: MobileNavProps) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  const handleNavAction = (action: () => void) => {
    setOpen(false);
    action();
  };

  const handleNavigate = (path: string) => {
    setOpen(false);
    navigate(path);
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu">
          <Menu className="h-6 w-6" />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full sm:w-80 p-0 font-['DM_Sans',_sans-serif]">
        <SheetHeader className="p-4 border-b">
          <SheetTitle className="text-left flex items-center justify-between">
            <CrescendoLogo />
            <ThemeToggle />
          </SheetTitle>
        </SheetHeader>
        <nav className="flex flex-col p-4 gap-2">
          <Button
            variant="ghost"
            className="w-full justify-start gap-3 h-12 text-base"
            onClick={() => handleNavAction(onViewRewards)}
          >
            <Gift className="w-5 h-5" />
            Rewards
          </Button>
          <Button
            variant="ghost"
            className="w-full justify-start gap-3 h-12 text-base"
            onClick={() => { setOpen(false); setTimeout(() => onHowItWorks ? onHowItWorks() : document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350); }}
          >
            <Sparkles className="w-5 h-5" />
            How It Works
          </Button>
          <Button
            variant="ghost"
            className="w-full justify-start gap-3 h-12 text-base"
            onClick={() => handleNavAction(onSignIn)}
          >
            <LogIn className="w-5 h-5" />
            Sign In
          </Button>
          <div className="pt-4 border-t mt-2">
            <Button
              className="w-full bg-cta hover:bg-cta/90 text-cta-foreground h-12 text-base gap-2 rounded-full font-semibold"
              onClick={() => handleNavAction(onJoin)}
            >
              <UserPlus className="w-5 h-5" />
              Get ready for launch
            </Button>
          </div>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
