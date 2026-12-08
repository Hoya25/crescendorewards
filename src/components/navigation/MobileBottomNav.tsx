import { Home, Gift, Zap, ShoppingBag, Lock } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";

const navItems = [
  { icon: Home, label: "Home", route: "/dashboard" },
  { icon: Gift, label: "Rewards", route: "/rewards" },
  { icon: Lock, label: "Status", route: "/membership" },
  { icon: ShoppingBag, label: "Merch", route: undefined, external: "https://merch.nctr.live" },
  { icon: Zap, label: "Earn", route: undefined, external: "https://bountyhunter.nctr.live" },
];

export function MobileBottomNav() {
  const location = useLocation();
  const navigate = useNavigate();

  const isActive = (route?: string) => {
    if (!route) return false;
    if (route === "/dashboard") return location.pathname === "/dashboard";
    return location.pathname.startsWith(route);
  };

  const handleClick = (item: typeof navItems[0]) => {
    if (item.external) {
      window.open(item.external, '_blank');
    } else if (item.route) {
      navigate(item.route);
    }
  };

  return (
    <nav 
      className="fixed bottom-0 left-0 right-0 z-50 md:hidden safe-area-inset-bottom"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)', background: '#0D0D0D', borderTop: '1px solid #2A2A2A' }}
    >
      <div className="flex items-center justify-around h-16">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.route);
          
          return (
            <button
              key={item.label}
              onClick={() => handleClick(item)}
              className="flex flex-col items-center justify-center gap-1 px-3 py-2 min-w-[60px] transition-colors"
            >
              <Icon size={20} strokeWidth={1.5} color={active ? '#E2FF6D' : '#D9D9D9'} aria-hidden="true" />
              <span className="text-xs font-medium" style={{ color: active ? '#E2FF6D' : '#D9D9D9' }}>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
