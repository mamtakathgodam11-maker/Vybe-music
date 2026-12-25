import React from 'react';
import type { SketchTheme } from '../utils/sketchPreferences';
import { SketchMoonIcon, SketchSunIcon } from './SketchIcons';

interface ThemeSwitcherProps {
  theme: SketchTheme;
  onToggle: () => void;
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({ theme, onToggle }) => {
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={onToggle}
      data-testid="theme-switcher"
      aria-label={isDark ? 'Switch to Light theme' : 'Switch to Dark theme'}
      aria-pressed={isDark}
      title={isDark ? 'Switch to Light mode' : 'Switch to Dark mode'}
      className="sketch-pill inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] text-xs font-semibold whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--spotify-green)] focus-visible:outline-offset-2"
    >
      {isDark ? (
        <SketchSunIcon className="w-3.5 h-3.5 text-[var(--spotify-green)]" />
      ) : (
        <SketchMoonIcon className="w-3.5 h-3.5 text-[var(--text-primary)]" />
      )}
      <span className="hidden sm:inline">{isDark ? 'Dark' : 'Light'}</span>
    </button>
  );
};
