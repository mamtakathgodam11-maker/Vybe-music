import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_EQUALIZER_STATE,
  DEFAULT_USER_PROFILE,
  applyEqPreset,
  buildProfileFromAuth,
  clampEqGain,
  resolveTheme,
  toggleThemeValue,
  updateEqBand,
  validateAuthForm,
} from './sketchPreferences';

test('theme defaults to dark chalkboard and toggles cleanly to light paper', () => {
  assert.equal(resolveTheme(null), 'dark');
  assert.equal(resolveTheme(undefined), 'dark');
  assert.equal(resolveTheme('invalid'), 'dark');
  assert.equal(resolveTheme('light'), 'light');
  assert.equal(toggleThemeValue('dark'), 'light');
  assert.equal(toggleThemeValue('light'), 'dark');
});

test('equalizer clamps band values and detects presets vs custom', () => {
  assert.equal(clampEqGain(20), 12);
  assert.equal(clampEqGain(-25), -12);
  assert.equal(clampEqGain(3.6), 4);
  assert.equal(clampEqGain(Number.NaN), 0);

  const bass = applyEqPreset(DEFAULT_EQUALIZER_STATE, 'bass');
  assert.equal(bass.presetId, 'bass');
  assert.deepEqual(bass.gains, [6, 4, 0, -1, 1]);

  const custom = updateEqBand(bass, 2, 5);
  assert.equal(custom.presetId, 'custom');
  assert.equal(custom.gains[2], 5);

  const backToFlat = applyEqPreset(custom, 'flat');
  assert.equal(backToFlat.presetId, 'flat');
  assert.deepEqual(backToFlat.gains, [0, 0, 0, 0, 0]);
});

test('auth form validation rejects invalid inputs and accepts valid login/signup', () => {
  const badEmail = validateAuthForm({ mode: 'login', email: 'not-an-email', password: 'secret123' });
  assert.equal(badEmail.valid, false);

  const shortPass = validateAuthForm({ mode: 'login', email: 'a@b.com', password: '123' });
  assert.equal(shortPass.valid, false);

  const missingName = validateAuthForm({
    mode: 'signup',
    name: 'A',
    email: 'artist@vybe.fm',
    password: 'password123',
  });
  assert.equal(missingName.valid, false);

  const validSignup = validateAuthForm({
    mode: 'signup',
    name: 'Maya Sketch',
    email: 'maya@vybe.fm',
    password: 'password123',
  });
  assert.equal(validSignup.valid, true);

  const profile = buildProfileFromAuth({
    mode: 'signup',
    name: 'Maya Sketch',
    email: 'maya@vybe.fm',
    current: DEFAULT_USER_PROFILE,
  });
  assert.equal(profile.isAuthenticated, true);
  assert.equal(profile.name, 'Maya Sketch');
  assert.equal(profile.handle, '@maya_sketch');
  assert.equal(profile.email, 'maya@vybe.fm');
});
