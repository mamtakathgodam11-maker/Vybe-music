import type { SketchTheme } from './sketchPreferences';

export type RgbTuple = [number, number, number];

export interface SongAccentTokens {
  accentHex: string;
  accentBrightHex: string;
  accentInkHex: string;
  onAccentHex: '#FFFFFF' | '#000000';
  accentSoft: string;
  heroWash: string;
  rgb: RgbTuple;
}

export const DEFAULT_DARK_ACCENT_HEX = '#E50914';
export const DEFAULT_LIGHT_ACCENT_HEX = '#D90429';

export const DEFAULT_THEME_ACCENTS: Record<SketchTheme, SongAccentTokens> = {
  dark: {
    accentHex: DEFAULT_DARK_ACCENT_HEX,
    accentBrightHex: '#FF2A36',
    accentInkHex: '#FF4D58',
    onAccentHex: '#FFFFFF',
    accentSoft: 'rgba(229, 9, 20, 0.18)',
    heroWash: 'linear-gradient(180deg, rgba(229, 9, 20, 0.25) 0%, rgba(16, 16, 18, 0) 300px)',
    rgb: [229, 9, 20],
  },
  light: {
    accentHex: DEFAULT_LIGHT_ACCENT_HEX,
    accentBrightHex: '#EF233C',
    accentInkHex: '#B80021',
    onAccentHex: '#FFFFFF',
    accentSoft: 'rgba(217, 4, 41, 0.12)',
    heroWash: 'linear-gradient(180deg, rgba(217, 4, 41, 0.16) 0%, rgba(255, 255, 255, 0) 270px)',
    rgb: [217, 4, 41],
  },
};

const GENERIC_PLACEHOLDER_ACCENTS = new Set([
  '#1ED760',
  '#1DB954',
  '#1FDF64',
  '#EF233C',
  '#D90429',
  '#E50914',
]);

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function clampByte(val: number): number {
  return Math.max(0, Math.min(255, Math.round(val)));
}

export function parseHexRgb(hex: string | null | undefined): RgbTuple | null {
  if (!hex) return null;
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = Number.parseInt(cleaned[0] + cleaned[0], 16);
    const g = Number.parseInt(cleaned[1] + cleaned[1], 16);
    const b = Number.parseInt(cleaned[2] + cleaned[2], 16);
    return [r, g, b];
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    const r = Number.parseInt(cleaned.slice(0, 2), 16);
    const g = Number.parseInt(cleaned.slice(2, 4), 16);
    const b = Number.parseInt(cleaned.slice(4, 6), 16);
    return [r, g, b];
  }
  return null;
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clampByte(n).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = clampByte(r) / 255;
  const gn = clampByte(g) / 255;
  const bn = clampByte(b) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return [0, 0, l];
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }
  return [h * 60, s, l];
}

export function hslToRgb(h: number, s: number, l: number): RgbTuple {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp01(s);
  const lig = clamp01(l);

  if (sat === 0) {
    const v = clampByte(lig * 255);
    return [v, v, v];
  }

  const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat;
  const p = 2 * lig - q;
  const hk = hue / 360;

  const hue2rgb = (t: number) => {
    let tc = t;
    if (tc < 0) tc += 1;
    if (tc > 1) tc -= 1;
    if (tc < 1 / 6) return p + (q - p) * 6 * tc;
    if (tc < 1 / 2) return q;
    if (tc < 2 / 3) return p + (q - p) * (2 / 3 - tc) * 6;
    return p;
  };

  return [
    clampByte(hue2rgb(hk + 1 / 3) * 255),
    clampByte(hue2rgb(hk) * 255),
    clampByte(hue2rgb(hk - 1 / 3) * 255),
  ];
}

export function getRelativeLuminance(r: number, g: number, b: number): number {
  const channel = (c: number) => {
    const v = clampByte(c) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function pickContrastForeground(hex: string): '#FFFFFF' | '#000000' {
  const rgb = parseHexRgb(hex);
  if (!rgb) return '#FFFFFF';
  const lum = getRelativeLuminance(rgb[0], rgb[1], rgb[2]);
  return lum > 0.34 ? '#000000' : '#FFFFFF';
}

export function isGenericDefaultAccentHex(hex?: string | null): boolean {
  if (!hex) return true;
  return GENERIC_PLACEHOLDER_ACCENTS.has(hex.trim().toUpperCase());
}

/**
 * Tunes a raw album cover RGB color so it pops cleanly in Dark (Red & Black canvas)
 * or Light (White & Red canvas) mode while keeping accessible foreground contrast.
 */
export function tuneRgbForTheme(rgb: RgbTuple, theme: SketchTheme): SongAccentTokens {
  const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);

  // If cover art is purely grayscale, retain the crisp default red of the active theme
  if (s < 0.08) {
    return DEFAULT_THEME_ACCENTS[theme];
  }

  const tunedSat =
    theme === 'dark' ? Math.max(0.62, Math.min(0.92, s * 1.15)) : Math.max(0.6, Math.min(0.88, s * 1.1));
  const tunedLig =
    theme === 'dark' ? Math.max(0.5, Math.min(0.62, l)) : Math.max(0.35, Math.min(0.45, l));

  const mainRgb = hslToRgb(h, tunedSat, tunedLig);
  const accentHex = rgbToHex(mainRgb[0], mainRgb[1], mainRgb[2]);

  const brightRgb = hslToRgb(h, Math.min(0.95, tunedSat + 0.05), Math.min(0.68, tunedLig + 0.07));
  const accentBrightHex = rgbToHex(brightRgb[0], brightRgb[1], brightRgb[2]);

  const inkRgb =
    theme === 'dark'
      ? hslToRgb(h, tunedSat, Math.max(0.62, Math.min(0.72, tunedLig + 0.1)))
      : hslToRgb(h, tunedSat, Math.max(0.28, Math.min(0.38, tunedLig - 0.06)));
  const accentInkHex = rgbToHex(inkRgb[0], inkRgb[1], inkRgb[2]);

  const onAccentHex = pickContrastForeground(accentHex);
  const softAlpha = theme === 'dark' ? 0.2 : 0.12;
  const washAlpha = theme === 'dark' ? 0.28 : 0.17;
  const washEnd = theme === 'dark' ? 'rgba(16, 16, 18, 0) 300px' : 'rgba(255, 255, 255, 0) 270px';

  return {
    accentHex,
    accentBrightHex,
    accentInkHex,
    onAccentHex,
    accentSoft: `rgba(${mainRgb[0]}, ${mainRgb[1]}, ${mainRgb[2]}, ${softAlpha})`,
    heroWash: `linear-gradient(180deg, rgba(${mainRgb[0]}, ${mainRgb[1]}, ${mainRgb[2]}, ${washAlpha}) 0%, ${washEnd})`,
    rgb: mainRgb,
  };
}

/**
 * Extracts the most visually dominant vibrant color from sampled RGBA image pixels.
 */
export function extractDominantColorFromPixels(rgba: Uint8ClampedArray | number[]): RgbTuple | null {
  const bucketCount = 24; // 15-deg hue buckets
  const buckets = Array.from({ length: bucketCount }, () => ({
    weight: 0,
    rSum: 0,
    gSum: 0,
    bSum: 0,
  }));

  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const a = rgba[i + 3];
    if (a < 128) continue;

    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const [h, s, l] = rgbToHsl(r, g, b);

    // Ignore near-black, near-white, or desaturated neutral pixels
    if (l < 0.09 || l > 0.91 || s < 0.14) continue;

    const idx = Math.floor(((h % 360) + 360) % 360 / 15) % bucketCount;
    const midLumWeight = 1 - Math.abs(l - 0.52) * 0.7;
    const weight = (1 + s * 3.5) * Math.max(0.35, midLumWeight);

    buckets[idx].weight += weight;
    buckets[idx].rSum += r * weight;
    buckets[idx].gSum += g * weight;
    buckets[idx].bSum += b * weight;
  }

  let best = buckets[0];
  for (let i = 1; i < buckets.length; i++) {
    if (buckets[i].weight > best.weight) {
      best = buckets[i];
    }
  }

  if (best.weight <= 0) return null;

  return [
    clampByte(best.rSum / best.weight),
    clampByte(best.gSum / best.weight),
    clampByte(best.bSum / best.weight),
  ];
}

const COVER_RGB_CACHE = new Map<string, RgbTuple | null>();
const COVER_INFLIGHT = new Map<string, Promise<RgbTuple | null>>();

function sampleImageToRgb(src: string, useCors: boolean): Promise<RgbTuple | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      resolve(null);
      return;
    }

    const img = new Image();
    if (useCors) {
      img.crossOrigin = 'anonymous';
    }

    let settled = false;
    const finish = (rgb: RgbTuple | null) => {
      if (settled) return;
      settled = true;
      resolve(rgb);
    };

    const timer = window.setTimeout(() => finish(null), 5000);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const size = 24;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const imageData = ctx.getImageData(0, 0, size, size);
        finish(extractDominantColorFromPixels(imageData.data));
      } catch {
        finish(null);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      finish(null);
    };

    img.src = src;
  });
}

/**
 * Extracts and caches the dominant RGB color from a track's artwork URL.
 * Falls back cleanly to a CORS-enabled local artwork proxy if the host omits CORS headers.
 */
export async function extractDominantRgbFromCoverUrl(coverUrl: string): Promise<RgbTuple | null> {
  const cleanUrl = coverUrl.trim();
  if (!cleanUrl) return null;

  if (COVER_RGB_CACHE.has(cleanUrl)) {
    return COVER_RGB_CACHE.get(cleanUrl) ?? null;
  }

  const pending = COVER_INFLIGHT.get(cleanUrl);
  if (pending) return pending;

  const job = (async (): Promise<RgbTuple | null> => {
    let rgb = await sampleImageToRgb(cleanUrl, true);
    if (!rgb && /^https:\/\//i.test(cleanUrl)) {
      const proxyUrl = `/api/artwork/proxy?url=${encodeURIComponent(cleanUrl)}`;
      rgb = await sampleImageToRgb(proxyUrl, false);
    }
    COVER_RGB_CACHE.set(cleanUrl, rgb);
    return rgb;
  })().finally(() => {
    COVER_INFLIGHT.delete(cleanUrl);
  });

  COVER_INFLIGHT.set(cleanUrl, job);
  return job;
}

export function getCachedCoverRgb(coverUrl: string | undefined): RgbTuple | null | undefined {
  if (!coverUrl) return undefined;
  return COVER_RGB_CACHE.get(coverUrl.trim());
}

const DYNAMIC_ACCENT_CSS_VARS = [
  '--spotify-green',
  '--spotify-green-bright',
  '--brutal-primary',
  '--accent-ink',
  '--pencil-green',
  '--pencil-green-soft',
  '--play-btn-bg',
  '--play-btn-fg',
  '--text-on-accent',
  '--hero-wash',
] as const;

export function applySongAccentToDocument(tokens: SongAccentTokens | null): void {
  if (typeof document === 'undefined') return;
  const style = document.documentElement.style;

  if (!tokens) {
    for (const cssVar of DYNAMIC_ACCENT_CSS_VARS) {
      style.removeProperty(cssVar);
    }
    delete document.documentElement.dataset.songAccent;
    return;
  }

  style.setProperty('--spotify-green', tokens.accentHex);
  style.setProperty('--spotify-green-bright', tokens.accentBrightHex);
  style.setProperty('--brutal-primary', tokens.accentHex);
  style.setProperty('--accent-ink', tokens.accentInkHex);
  style.setProperty('--pencil-green', tokens.accentHex);
  style.setProperty('--pencil-green-soft', tokens.accentSoft);
  style.setProperty('--play-btn-bg', tokens.accentHex);
  style.setProperty('--play-btn-fg', tokens.onAccentHex);
  style.setProperty('--text-on-accent', tokens.onAccentHex);
  style.setProperty('--hero-wash', tokens.heroWash);
  document.documentElement.dataset.songAccent = tokens.accentHex;
}
