import React from 'react';
import { Moon, Pause, Play, Sun } from 'lucide-react';

interface IconProps {
  className?: string;
}

export const SketchSunIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <Sun className={className} aria-hidden="true" />
);

export const SketchMoonIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <Moon className={className} aria-hidden="true" />
);

export const SketchPlayIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <Play className={`${className} fill-current`} aria-hidden="true" />
);

export const SketchPauseIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <Pause className={`${className} fill-current`} aria-hidden="true" />
);

/** Intentionally omitted in Spotify UI for clean geometric typography */
export const SketchUnderline: React.FC<{ className?: string; color?: string }> = () => null;

/** Intentionally omitted in Spotify UI for pure clean obsidian surfaces */
export const FloatingPencilParticles: React.FC<{ enabled: boolean }> = () => null;
