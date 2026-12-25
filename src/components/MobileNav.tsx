import React from 'react';
import { Home, Library, Search, Settings, UserRound } from 'lucide-react';
import type { NavDestination } from '../types/music';

interface MobileNavProps {
  destination: NavDestination;
  onNavigate: (dest: NavDestination) => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({ destination, onNavigate }) => {
  const items: {
    type: 'home' | 'search' | 'library' | 'profile' | 'settings';
    label: string;
    icon: React.ReactNode;
  }[] = [
    { type: 'home', label: 'Home', icon: <Home className="w-5 h-5" aria-hidden="true" /> },
    { type: 'search', label: 'Search', icon: <Search className="w-5 h-5" aria-hidden="true" /> },
    { type: 'library', label: 'Library', icon: <Library className="w-5 h-5" aria-hidden="true" /> },
    { type: 'profile', label: 'Profile', icon: <UserRound className="w-5 h-5" aria-hidden="true" /> },
    { type: 'settings', label: 'Settings', icon: <Settings className="w-5 h-5" aria-hidden="true" /> },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden bg-[var(--bg-player)] border-t border-[var(--border-subtle)] grid grid-cols-5 gap-1 px-1.5 py-1.5 pb-[max(6px,env(safe-area-inset-bottom))] shrink-0 z-30 transition-colors duration-200"
    >
      {items.map((item) => {
        const active = destination.type === item.type;
        return (
          <button
            key={item.type}
            type="button"
            onClick={() => onNavigate({ type: item.type })}
            aria-current={active ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-lg transition-colors duration-150 ${
              active
                ? 'text-[var(--spotify-green)] font-bold'
                : 'text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)]'
            }`}
          >
            {item.icon}
            <span className="text-[10px] tracking-tight whitespace-nowrap">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
