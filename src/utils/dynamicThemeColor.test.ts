import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DARK_ACCENT_HEX,
  DEFAULT_LIGHT_ACCENT_HEX,
  DEFAULT_THEME_ACCENTS,
  extractDominantColorFromPixels,
  isGenericDefaultAccentHex,
  parseHexRgb,
  pickContrastForeground,
  rgbToHex,
  rgbToHsl,
  tuneRgbForTheme,
} from './dynamicThemeColor';

test('default theme accents define Red & Black for dark mode and White & Red for light mode', () => {
  assert.equal(DEFAULT_THEME_ACCENTS.dark.accentHex, DEFAULT_DARK_ACCENT_HEX);
  assert.equal(DEFAULT_THEME_ACCENTS.light.accentHex, DEFAULT_LIGHT_ACCENT_HEX);
  assert.equal(DEFAULT_THEME_ACCENTS.dark.onAccentHex, '#FFFFFF');
  assert.equal(DEFAULT_THEME_ACCENTS.light.onAccentHex, '#FFFFFF');
});

test('pickContrastForeground returns white for dark/saturated reds and blues, black for bright yellow/cyan', () => {
  assert.equal(pickContrastForeground('#E50914'), '#FFFFFF');
  assert.equal(pickContrastForeground('#EF233C'), '#FFFFFF');
  assert.equal(pickContrastForeground('#D90429'), '#FFFFFF');
  assert.equal(pickContrastForeground('#2563EB'), '#FFFFFF');
  assert.equal(pickContrastForeground('#FACC15'), '#000000');
  assert.equal(pickContrastForeground('#38BDF8'), '#000000');
});

test('extractDominantColorFromPixels picks vibrant dominant hue and ignores neutral background pixels', () => {
  // 4 gray/black/white background pixels + 3 vibrant cobalt blue pixels
  const pixels = [
    12, 12, 12, 255,
    248, 248, 248, 255,
    128, 128, 128, 255,
    40, 120, 235, 255,
    45, 125, 240, 255,
    35, 115, 230, 255,
  ];
  const dominant = extractDominantColorFromPixels(pixels);
  assert.ok(dominant);
  assert.ok(dominant[2] > dominant[0] && dominant[2] > dominant[1], 'Expected blue channel to dominate');
});

test('extractDominantColorFromPixels returns null on purely neutral/grayscale artwork', () => {
  const neutralPixels = [
    0, 0, 0, 255,
    120, 120, 120, 255,
    255, 255, 255, 255,
  ];
  assert.equal(extractDominantColorFromPixels(neutralPixels), null);
});

test('tuneRgbForTheme keeps hue faithful while adapting brightness for dark vs light mode', () => {
  const amber = parseHexRgb('#F59E0B');
  assert.ok(amber);
  const darkTokens = tuneRgbForTheme(amber, 'dark');
  const lightTokens = tuneRgbForTheme(amber, 'light');

  const darkParsed = parseHexRgb(darkTokens.accentHex)!;
  const lightParsed = parseHexRgb(lightTokens.accentHex)!;
  const [, , darkL] = rgbToHsl(...darkParsed);
  const [, , lightL] = rgbToHsl(...lightParsed);

  assert.ok(darkL > lightL, 'Dark theme accent should be brighter than light theme accent');
  assert.equal(rgbToHex(239, 35, 60), '#EF233C');
});

test('tuneRgbForTheme falls back to theme default Red when color is grayscale', () => {
  const darkGray = tuneRgbForTheme([140, 140, 140], 'dark');
  const lightGray = tuneRgbForTheme([140, 140, 140], 'light');
  assert.equal(darkGray.accentHex, DEFAULT_DARK_ACCENT_HEX);
  assert.equal(lightGray.accentHex, DEFAULT_LIGHT_ACCENT_HEX);
  assert.equal(isGenericDefaultAccentHex('#1ED760'), true);
  assert.equal(isGenericDefaultAccentHex('#2563EB'), false);
});
