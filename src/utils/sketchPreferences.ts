export type SketchTheme = 'dark' | 'light';

export interface EqBand {
  id: string;
  label: string;
  freqHz: number;
  gainDb: number;
  colorVar: string;
}

export interface EqualizerPreset {
  id: string;
  name: string;
  gains: [number, number, number, number, number];
}

export interface EqualizerState {
  enabled: boolean;
  presetId: string;
  gains: [number, number, number, number, number];
}

export interface UserProfile {
  isAuthenticated: boolean;
  name: string;
  handle: string;
  email: string;
  bio: string;
  avatarColor: string;
  joinedAt: string;
}

export interface SketchSettings {
  particlesEnabled: boolean;
  visualizerEnabled: boolean;
  crossfadeSec: number;
}

export const THEME_STORAGE_KEY = 'vybe_theme_v1';
export const EQ_STORAGE_KEY = 'vybe_eq_v1';
export const PROFILE_STORAGE_KEY = 'vybe_user_profile_v1';
export const SETTINGS_STORAGE_KEY = 'vybe_sketch_settings_v1';

export const EQ_BAND_META: ReadonlyArray<Omit<EqBand, 'gainDb'>> = [
  { id: 'sub', label: '60 Hz', freqHz: 60, colorVar: 'var(--pencil-purple)' },
  { id: 'bass', label: '230 Hz', freqHz: 230, colorVar: 'var(--pencil-pink)' },
  { id: 'mid', label: '910 Hz', freqHz: 910, colorVar: 'var(--pencil-cyan)' },
  { id: 'highMid', label: '3.6 kHz', freqHz: 3600, colorVar: 'var(--pencil-orange)' },
  { id: 'treble', label: '14 kHz', freqHz: 14000, colorVar: 'var(--pencil-green)' },
];

export const EQUALIZER_PRESETS: ReadonlyArray<EqualizerPreset> = [
  { id: 'flat', name: 'Flat', gains: [0, 0, 0, 0, 0] },
  { id: 'bass', name: 'Bass Boost', gains: [6, 4, 0, -1, 1] },
  { id: 'acoustic', name: 'Acoustic', gains: [1, 2, 1, 3, 2] },
  { id: 'vocal', name: 'Vocal Booster', gains: [-2, 0, 4, 4, 1] },
  { id: 'pop', name: 'Pop', gains: [-1, 2, 4, 2, -1] },
  { id: 'rock', name: 'Rock', gains: [4, 2, -1, 3, 5] },
  { id: 'lofi', name: 'Late Night', gains: [3, 2, 1, -2, -4] },
];

export const AVATAR_PENCIL_COLORS = [
  '#E50914',
  '#D90429',
  '#38BDF8',
  '#FB923C',
  '#F472B6',
  '#A78BFA',
];

export const DEFAULT_EQUALIZER_STATE: EqualizerState = {
  enabled: true,
  presetId: 'flat',
  gains: [0, 0, 0, 0, 0],
};

export const DEFAULT_USER_PROFILE: UserProfile = {
  isAuthenticated: false,
  name: 'Vybe Listener',
  handle: '@vybe_listener',
  email: '',
  bio: 'Streaming ad-free music & custom playlists.',
  avatarColor: '#E50914',
  joinedAt: '2026',
};

export const DEFAULT_SKETCH_SETTINGS: SketchSettings = {
  particlesEnabled: true,
  visualizerEnabled: true,
  crossfadeSec: 0,
};

export function clampEqGain(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-12, Math.min(12, Math.round(value)));
}

export function resolveTheme(raw: string | null | undefined): SketchTheme {
  return raw === 'light' ? 'light' : 'dark';
}

export function toggleThemeValue(current: SketchTheme): SketchTheme {
  return current === 'dark' ? 'light' : 'dark';
}

export function loadSavedTheme(): SketchTheme {
  try {
    if (typeof window === 'undefined') return 'dark';
    return resolveTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'dark';
  }
}

export function saveThemePreference(theme: SketchTheme): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota errors
  }
}

export function applyThemeToDocument(theme: SketchTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#000000' : '#FFFFFF');
  }
}

export function applyEqPreset(state: EqualizerState, presetId: string): EqualizerState {
  const preset = EQUALIZER_PRESETS.find((p) => p.id === presetId);
  if (!preset) return state;
  return {
    ...state,
    enabled: true,
    presetId: preset.id,
    gains: [...preset.gains] as [number, number, number, number, number],
  };
}

export function updateEqBand(
  state: EqualizerState,
  bandIndex: number,
  gainDb: number
): EqualizerState {
  if (bandIndex < 0 || bandIndex > 4) return state;
  const nextGains = [...state.gains] as [number, number, number, number, number];
  nextGains[bandIndex] = clampEqGain(gainDb);
  const matching = EQUALIZER_PRESETS.find((p) =>
    p.gains.every((val, idx) => val === nextGains[idx])
  );
  return {
    ...state,
    enabled: true,
    presetId: matching ? matching.id : 'custom',
    gains: nextGains,
  };
}

export function loadEqualizerState(): EqualizerState {
  try {
    if (typeof window === 'undefined') return DEFAULT_EQUALIZER_STATE;
    const raw = window.localStorage.getItem(EQ_STORAGE_KEY);
    if (!raw) return DEFAULT_EQUALIZER_STATE;
    const parsed = JSON.parse(raw) as Partial<EqualizerState>;
    const gains = Array.isArray(parsed.gains) && parsed.gains.length === 5
      ? (parsed.gains.map((g) => clampEqGain(Number(g))) as [number, number, number, number, number])
      : DEFAULT_EQUALIZER_STATE.gains;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      presetId: typeof parsed.presetId === 'string' ? parsed.presetId : 'flat',
      gains,
    };
  } catch {
    return DEFAULT_EQUALIZER_STATE;
  }
}

export function saveEqualizerState(state: EqualizerState): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(EQ_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function validateAuthForm(input: {
  mode: 'login' | 'signup';
  name?: string;
  email: string;
  password: string;
}): { valid: boolean; error?: string } {
  const email = input.email.trim();
  if (input.mode === 'signup') {
    const name = (input.name ?? '').trim();
    if (name.length < 2) {
      return { valid: false, error: 'Please enter a display name (at least 2 characters).' };
    }
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }
  if (input.password.length < 6) {
    return { valid: false, error: 'Password must be at least 6 characters.' };
  }
  return { valid: true };
}

export function buildProfileFromAuth(input: {
  mode: 'login' | 'signup';
  name?: string;
  email: string;
  current: UserProfile;
}): UserProfile {
  const cleanEmail = input.email.trim().toLowerCase();
  const fallbackName = cleanEmail.split('@')[0]?.replace(/[._-]+/g, ' ') || 'Music Lover';
  const displayName =
    input.mode === 'signup' && input.name?.trim()
      ? input.name.trim()
      : input.current.email.toLowerCase() === cleanEmail && input.current.name
        ? input.current.name
        : fallbackName
            .split(' ')
            .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
            .join(' ');
  const handleBase = displayName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  return {
    ...input.current,
    isAuthenticated: true,
    name: displayName,
    handle: `@${handleBase || 'vybe_listener'}`,
    email: cleanEmail,
    joinedAt: input.current.joinedAt || String(new Date().getFullYear()),
  };
}

export function loadUserProfile(): UserProfile {
  try {
    if (typeof window === 'undefined') return DEFAULT_USER_PROFILE;
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return DEFAULT_USER_PROFILE;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    return {
      isAuthenticated: Boolean(parsed.isAuthenticated),
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name : DEFAULT_USER_PROFILE.name,
      handle: typeof parsed.handle === 'string' && parsed.handle.trim() ? parsed.handle : DEFAULT_USER_PROFILE.handle,
      email: typeof parsed.email === 'string' ? parsed.email : '',
      bio: typeof parsed.bio === 'string' ? parsed.bio : DEFAULT_USER_PROFILE.bio,
      avatarColor: typeof parsed.avatarColor === 'string' ? parsed.avatarColor : DEFAULT_USER_PROFILE.avatarColor,
      joinedAt: typeof parsed.joinedAt === 'string' ? parsed.joinedAt : DEFAULT_USER_PROFILE.joinedAt,
    };
  } catch {
    return DEFAULT_USER_PROFILE;
  }
}

export function saveUserProfile(profile: UserProfile): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage errors
  }
}

export function loadSketchSettings(): SketchSettings {
  try {
    if (typeof window === 'undefined') return DEFAULT_SKETCH_SETTINGS;
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SKETCH_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<SketchSettings>;
    return {
      particlesEnabled:
        typeof parsed.particlesEnabled === 'boolean'
          ? parsed.particlesEnabled
          : DEFAULT_SKETCH_SETTINGS.particlesEnabled,
      visualizerEnabled:
        typeof parsed.visualizerEnabled === 'boolean'
          ? parsed.visualizerEnabled
          : DEFAULT_SKETCH_SETTINGS.visualizerEnabled,
      crossfadeSec:
        typeof parsed.crossfadeSec === 'number' && Number.isFinite(parsed.crossfadeSec)
          ? Math.max(0, Math.min(12, Math.round(parsed.crossfadeSec)))
          : 0,
    };
  } catch {
    return DEFAULT_SKETCH_SETTINGS;
  }
}

export function saveSketchSettings(settings: SketchSettings): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}
