import test from 'node:test';
import assert from 'node:assert/strict';
import { synthesizeTrackWavBuffer } from './synthEngine';
import { CURATED_TRACKS } from '../data/catalog';

test('synthesizeTrackWavBuffer generates valid stereo 16-bit PCM WAV header and audible samples', () => {
  const recipe = CURATED_TRACKS[0].synthRecipe!;
  const buffer = synthesizeTrackWavBuffer(recipe, 6);
  const view = new DataView(buffer);

  const riff = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3)
  );
  const wave = String.fromCharCode(
    view.getUint8(8),
    view.getUint8(9),
    view.getUint8(10),
    view.getUint8(11)
  );
  assert.equal(riff, 'RIFF');
  assert.equal(wave, 'WAVE');
  assert.equal(view.getUint16(22, true), 2); // stereo
  assert.equal(view.getUint32(24, true), 22050); // 22050 Hz
  assert.equal(view.getUint16(34, true), 16); // 16-bit

  // Confirm non-silent audio data
  let peak = 0;
  for (let offset = 44; offset < Math.min(buffer.byteLength, 44 + 80000); offset += 2) {
    const sample = Math.abs(view.getInt16(offset, true));
    if (sample > peak) peak = sample;
  }
  assert.ok(peak > 2000, `Expected audible waveform peak > 2000, got ${peak}`);
});
