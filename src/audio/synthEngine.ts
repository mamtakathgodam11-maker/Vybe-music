import type { SynthRecipe, Track } from '../types/music';

const SAMPLE_RATE = 22050;
const NUM_CHANNELS = 2;

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function softClip(x: number): number {
  return Math.tanh(x);
}

function hashNoise(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

function sampleWave(phase: number, wave: SynthRecipe['leadWave']): number {
  const p = phase - Math.floor(phase);
  switch (wave) {
    case 'sine':
      return Math.sin(p * Math.PI * 2);
    case 'triangle':
      return 1 - 4 * Math.abs(Math.round(p - 0.25) - (p - 0.25));
    case 'saw': {
      // Band-limited style warm saw blend
      const fundamental = Math.sin(p * Math.PI * 2);
      const second = 0.5 * Math.sin(p * Math.PI * 4);
      const third = 0.28 * Math.sin(p * Math.PI * 6);
      const fourth = 0.16 * Math.sin(p * Math.PI * 8);
      return (fundamental + second + third + fourth) * 0.58;
    }
    case 'warm':
    default: {
      // Rhodes-like electric piano timbre
      const f1 = Math.sin(p * Math.PI * 2);
      const f2 = 0.35 * Math.sin(p * Math.PI * 4);
      const f3 = 0.12 * Math.sin(p * Math.PI * 6);
      return (f1 + f2 + f3) * 0.72;
    }
  }
}

export function synthesizeTrackWavBuffer(
  recipe: SynthRecipe,
  durationSec: number
): ArrayBuffer {
  const safeDuration = Math.max(4, Math.min(90, Math.round(durationSec)));
  const totalSamples = safeDuration * SAMPLE_RATE;
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const beatSec = 60 / recipe.bpm;
  const barSec = beatSec * 4;
  const stepSec = beatSec / 2; // eighth-note grid

  const totalBars = Math.ceil(safeDuration / barSec);

  // 1. Warm Stereo Pad Chords (per bar)
  for (let bar = 0; bar < totalBars; bar++) {
    const chord = recipe.chords[bar % recipe.chords.length];
    const barStartSec = bar * barSec;
    const startSample = Math.floor(barStartSec * SAMPLE_RATE);
    const endSample = Math.min(totalSamples, Math.floor((barStartSec + barSec) * SAMPLE_RATE));
    const len = endSample - startSample;
    if (len <= 0) continue;

    for (let nIdx = 0; nIdx < chord.length; nIdx++) {
      const midi = recipe.rootMidi + chord[nIdx];
      const freqL = midiToFreq(midi) * (1 - 0.0022 * ((nIdx % 2) * 2 - 1));
      const freqR = midiToFreq(midi) * (1 + 0.0022 * ((nIdx % 2) * 2 - 1));
      const voiceGain = 0.11 / Math.sqrt(chord.length);

      for (let i = 0; i < len; i++) {
        const t = i / SAMPLE_RATE;
        const attack = Math.min(1, t / 0.14);
        const release = Math.min(1, (len - i) / (SAMPLE_RATE * 0.25));
        const env = attack * release;

        const sigL = sampleWave(t * freqL, 'warm') * env * voiceGain;
        const sigR = sampleWave(t * freqR, 'warm') * env * voiceGain;
        left[startSample + i] += sigL;
        right[startSample + i] += sigR;
      }
    }
  }

  // 2. Bassline (8th note groove)
  const totalSteps = Math.ceil(safeDuration / stepSec);
  for (let step = 0; step < totalSteps; step++) {
    const bassOffset = recipe.bassPattern[step % recipe.bassPattern.length];
    if (bassOffset < 0) continue;

    const swingOffset = step % 2 === 1 ? recipe.swing * stepSec : 0;
    const stepStartSec = step * stepSec + swingOffset;
    const noteDur = stepSec * 0.88;
    const startSample = Math.floor(stepStartSec * SAMPLE_RATE);
    const endSample = Math.min(totalSamples, Math.floor((stepStartSec + noteDur) * SAMPLE_RATE));
    const len = endSample - startSample;
    if (len <= 0 || startSample >= totalSamples) continue;

    const bassMidi = recipe.rootMidi - 12 + bassOffset;
    const freq = midiToFreq(bassMidi);

    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      const attack = Math.min(1, t / 0.012);
      const decay = Math.exp(-t * 3.2);
      const release = Math.min(1, (len - i) / (SAMPLE_RATE * 0.04));
      const env = attack * (0.35 + 0.65 * decay) * release;
      const sub = Math.sin(2 * Math.PI * freq * t);
      const overtone = 0.28 * Math.sin(4 * Math.PI * freq * t) * Math.exp(-t * 6);
      const sample = (sub + overtone) * env * 0.28;
      left[startSample + i] += sample;
      right[startSample + i] += sample;
    }
  }

  // 3. Melodic Hook / Lead Voice (enters after first 2 bars for dynamic build, varies across sections)
  for (let step = 0; step < totalSteps; step++) {
    const barIndex = Math.floor(step / 8);
    // Subtle arrangement breathing room
    if (barIndex === 0 && step < 4) continue;
    const noteOffset = recipe.melodyPattern[step % recipe.melodyPattern.length];
    if (noteOffset < 0) continue;

    const swingOffset = step % 2 === 1 ? recipe.swing * stepSec : 0;
    const stepStartSec = step * stepSec + swingOffset;
    const noteDur = stepSec * 0.92;
    const startSample = Math.floor(stepStartSec * SAMPLE_RATE);
    const endSample = Math.min(totalSamples, Math.floor((stepStartSec + noteDur) * SAMPLE_RATE));
    const len = endSample - startSample;
    if (len <= 0 || startSample >= totalSamples) continue;

    // Subtle octave lift on chorus bars (bars 4..7, 12..15)
    const octaveShift = barIndex % 8 >= 4 ? 12 : 0;
    const freq = midiToFreq(recipe.rootMidi + noteOffset + (octaveShift === 12 ? 0 : 0));
    const pan = 0.5 + 0.18 * Math.sin(step * 0.7);
    const sectionGain = barIndex % 8 >= 4 ? 0.19 : 0.14;

    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      const attack = Math.min(1, t / 0.015);
      const decay = Math.exp(-t * 4.5);
      const release = Math.min(1, (len - i) / (SAMPLE_RATE * 0.05));
      const env = attack * (0.25 + 0.75 * decay) * release;
      const vibrato = 1 + 0.002 * Math.sin(2 * Math.PI * 5.2 * t);
      const sig = sampleWave(t * freq * vibrato, recipe.leadWave) * env * sectionGain;
      left[startSample + i] += sig * (1 - pan * 0.3);
      right[startSample + i] += sig * (0.7 + pan * 0.3);
    }
  }

  // 4. Drum Groove
  for (let step = 0; step < totalSteps; step++) {
    const stepInBar = step % 8;
    const swingOffset = step % 2 === 1 ? recipe.swing * stepSec : 0;
    const stepStartSec = step * stepSec + swingOffset;
    const startSample = Math.floor(stepStartSec * SAMPLE_RATE);
    if (startSample >= totalSamples) continue;

    const playKick =
      recipe.drumStyle === 'house'
        ? stepInBar % 2 === 0
        : recipe.drumStyle === 'synthwave'
          ? stepInBar === 0 || stepInBar === 3 || stepInBar === 4
          : recipe.drumStyle === 'hiphop'
            ? stepInBar === 0 || stepInBar === 3 || stepInBar === 5
            : recipe.drumStyle === 'lofi'
              ? stepInBar === 0 || stepInBar === 5
              : recipe.drumStyle === 'acoustic'
                ? stepInBar === 0 || stepInBar === 4
                : stepInBar === 0;

    const playSnare =
      recipe.drumStyle === 'house'
        ? stepInBar === 2 || stepInBar === 6
        : recipe.drumStyle === 'jazz'
          ? stepInBar === 2 || stepInBar === 6
          : stepInBar === 2 || stepInBar === 6;

    const playHat =
      recipe.drumStyle === 'house'
        ? stepInBar % 2 === 1
        : recipe.drumStyle === 'jazz'
          ? stepInBar === 0 || stepInBar === 2 || stepInBar === 3 || stepInBar === 4 || stepInBar === 6
          : true;

    if (playKick) {
      const kickLen = Math.min(totalSamples - startSample, Math.floor(0.22 * SAMPLE_RATE));
      const kickGain = recipe.drumStyle === 'jazz' || recipe.drumStyle === 'acoustic' ? 0.24 : 0.42;
      for (let i = 0; i < kickLen; i++) {
        const t = i / SAMPLE_RATE;
        const pitch = 46 + 110 * Math.exp(-t * 28);
        const env = Math.exp(-t * 13);
        const sig = Math.sin(2 * Math.PI * pitch * t) * env * kickGain;
        left[startSample + i] += sig;
        right[startSample + i] += sig;
      }
    }

    if (playSnare) {
      const snareLen = Math.min(totalSamples - startSample, Math.floor(0.16 * SAMPLE_RATE));
      const snareGain = recipe.drumStyle === 'jazz' ? 0.11 : recipe.drumStyle === 'lofi' ? 0.18 : 0.24;
      for (let i = 0; i < snareLen; i++) {
        const t = i / SAMPLE_RATE;
        const env = Math.exp(-t * 22);
        const body = Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 32) * 0.45;
        const noise = hashNoise(startSample + i) * env * 0.7;
        const sig = (body + noise) * snareGain;
        left[startSample + i] += sig;
        right[startSample + i] += sig;
      }
    }

    if (playHat) {
      const hatLen = Math.min(totalSamples - startSample, Math.floor(0.055 * SAMPLE_RATE));
      const hatGain = stepInBar % 2 === 0 ? 0.065 : 0.04;
      for (let i = 0; i < hatLen; i++) {
        const t = i / SAMPLE_RATE;
        const env = Math.exp(-t * 75);
        const sig = hashNoise(startSample + i * 3.1) * env * hatGain;
        left[startSample + i] += sig * 0.9;
        right[startSample + i] += sig * 1.1;
      }
    }
  }

  // 5. Gentle Fade In & Fade Out + Master Soft Limiting
  const fadeInSamples = Math.floor(0.25 * SAMPLE_RATE);
  const fadeOutSamples = Math.floor(1.5 * SAMPLE_RATE);
  for (let i = 0; i < totalSamples; i++) {
    let fade = 1;
    if (i < fadeInSamples) fade = i / fadeInSamples;
    if (i > totalSamples - fadeOutSamples) {
      fade = Math.min(fade, (totalSamples - i) / fadeOutSamples);
    }
    left[i] = softClip(left[i] * fade * 1.15);
    right[i] = softClip(right[i] * fade * 1.15);
  }

  // 6. Encode 16-bit Stereo PCM WAV
  const bytesPerSample = 2;
  const dataSize = totalSamples * NUM_CHANNELS * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, NUM_CHANNELS, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * NUM_CHANNELS * bytesPerSample, true);
  view.setUint16(32, NUM_CHANNELS * bytesPerSample, true);
  view.setUint16(34, 16, true); // bits per sample
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < totalSamples; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    offset += 2;
    view.setInt16(offset, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    offset += 2;
  }

  return buffer;
}

const memoryBlobCache = new Map<string, Blob>();

export function buildTrackAudioBlob(track: Track): Blob {
  const cached = memoryBlobCache.get(track.id);
  if (cached) return cached;

  const fallbackRecipe: SynthRecipe = {
    bpm: 100,
    rootMidi: 57,
    scale: [0, 2, 3, 5, 7, 8, 10],
    chords: [
      [0, 3, 7, 10],
      [5, 8, 12, 15],
      [7, 10, 14, 17],
      [3, 7, 10, 14],
    ],
    bassPattern: [0, 0, 5, 7],
    melodyPattern: [12, 10, 7, 10, 12, 15, 14, 12],
    drumStyle: 'lofi',
    leadWave: 'warm',
    swing: 0.08,
  };

  const wavBuffer = synthesizeTrackWavBuffer(
    track.synthRecipe ?? fallbackRecipe,
    track.durationSec || 45
  );
  const blob = new Blob([wavBuffer], { type: 'audio/wav' });
  memoryBlobCache.set(track.id, blob);
  return blob;
}
