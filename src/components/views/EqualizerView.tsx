import React from 'react';
import { RotateCcw, Sliders } from 'lucide-react';
import {
  EQ_BAND_META,
  EQUALIZER_PRESETS,
  type EqualizerState,
} from '../../utils/sketchPreferences';
import { PencilVisualizer } from '../PencilVisualizer';

interface EqualizerViewProps {
  eqState: EqualizerState;
  isPlaying: boolean;
  currentTrackTitle?: string;
  onToggleEnabled: () => void;
  onSelectPreset: (presetId: string) => void;
  onChangeBand: (index: number, gainDb: number) => void;
  onReset: () => void;
}

export const EqualizerView: React.FC<EqualizerViewProps> = ({
  eqState,
  isPlaying,
  currentTrackTitle,
  onToggleEnabled,
  onSelectPreset,
  onChangeBand,
  onReset,
}) => {
  const points = eqState.gains
    .map((g, idx) => {
      const x = 40 + idx * 130;
      const y = 70 - (eqState.enabled ? g : 0) * 4.2;
      return `${x},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="space-y-8 pb-12 animate-sketch-reveal">
      {/* Header */}
      <section className="spotify-panel bg-[var(--bg-surface-2)] p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--spotify-green)]">
            5-Band Audio Equalizer
          </span>
          <h1 className="mt-1 font-display text-3xl md:text-4xl font-extrabold tracking-tight text-[var(--text-primary)]">
            Equalizer
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)] max-w-xl">
            Fine-tune bass, vocal clarity, and treble response. Presets save automatically for every listening session.
            {currentTrackTitle ? ` Currently tuned for "${currentTrackTitle}".` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <PencilVisualizer isPlaying={isPlaying && eqState.enabled} bars={10} heightClass="h-8" />
          <button
            type="button"
            role="switch"
            aria-checked={eqState.enabled}
            onClick={onToggleEnabled}
            className={`sketch-btn px-4 py-2 text-xs font-bold whitespace-nowrap ${
              eqState.enabled
                ? 'bg-[var(--spotify-green)] text-[var(--text-on-accent)]'
                : 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
            }`}
          >
            {eqState.enabled ? 'EQ Active' : 'EQ Bypassed'}
          </button>
          <button
            type="button"
            onClick={onReset}
            className="sketch-pill inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)]"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </section>

      {/* Preset Chips */}
      <section aria-labelledby="eq-presets-heading">
        <div className="flex items-center gap-2 mb-3">
          <Sliders className="w-4 h-4 text-[var(--spotify-green)]" aria-hidden="true" />
          <h2 id="eq-presets-heading" className="font-display text-xl font-bold text-[var(--text-primary)]">
            Sound Presets
          </h2>
          {eqState.presetId === 'custom' && (
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--pencil-green-soft)] text-[var(--spotify-green)] text-[11px] font-bold">
              Custom
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {EQUALIZER_PRESETS.map((preset) => {
            const active = eqState.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectPreset(preset.id)}
                className={`sketch-pill px-4 py-2 text-xs font-bold whitespace-nowrap ${
                  active
                    ? 'bg-[var(--spotify-green)] text-[var(--text-on-accent)] border-[var(--spotify-green)]'
                    : 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
                }`}
              >
                {preset.name}
              </button>
            );
          })}
        </div>
      </section>

      {/* Frequency Curve & 5-Band Console */}
      <section className="spotify-panel bg-[var(--bg-surface-2)] p-5 md:p-7 space-y-6">
        <div className="w-full overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <svg
            viewBox="0 0 600 140"
            className="w-full h-28 md:h-36"
            role="img"
            aria-label="Equalizer frequency response curve"
          >
            <line
              x1="20"
              y1="20"
              x2="580"
              y2="20"
              stroke="var(--border-subtle)"
              strokeDasharray="4 4"
            />
            <line
              x1="20"
              y1="70"
              x2="580"
              y2="70"
              stroke="var(--border-sketch-strong)"
              strokeDasharray="6 4"
            />
            <line
              x1="20"
              y1="120"
              x2="580"
              y2="120"
              stroke="var(--border-subtle)"
              strokeDasharray="4 4"
            />
            <text x="6" y="24" fontSize="10" fontWeight="600" fill="var(--text-muted)">
              +12
            </text>
            <text x="10" y="73" fontSize="10" fontWeight="700" fill="var(--text-primary)">
              0
            </text>
            <text x="6" y="123" fontSize="10" fontWeight="600" fill="var(--text-muted)">
              -12
            </text>

            <polyline
              fill="none"
              stroke={eqState.enabled ? 'var(--spotify-green)' : 'var(--text-muted)'}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={points}
            />

            {eqState.gains.map((g, idx) => {
              const x = 40 + idx * 130;
              const y = 70 - (eqState.enabled ? g : 0) * 4.2;
              return (
                <circle
                  key={EQ_BAND_META[idx].id}
                  cx={x}
                  cy={y}
                  r="6"
                  fill={EQ_BAND_META[idx].colorVar}
                  stroke="var(--bg-surface)"
                  strokeWidth="2"
                />
              );
            })}
          </svg>
        </div>

        {/* 5 Interactive Band Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
          {EQ_BAND_META.map((band, idx) => {
            const gain = eqState.gains[idx];
            const pct = ((gain + 12) / 24) * 100;
            return (
              <div
                key={band.id}
                className="spotify-panel bg-[var(--bg-surface)] p-4 flex flex-col items-center gap-3"
              >
                <div
                  className={`font-mono-tabular text-xs font-bold px-2.5 py-0.5 rounded-full ${
                    band.id === 'treble' ? 'text-[var(--text-on-accent)]' : 'text-[#000000]'
                  }`}
                  style={{ backgroundColor: band.colorVar }}
                >
                  {gain > 0 ? `+${gain}` : gain} dB
                </div>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  value={gain}
                  disabled={!eqState.enabled}
                  onChange={(e) => onChangeBand(idx, Number(e.target.value))}
                  aria-label={`${band.label} equalizer band`}
                  className="vybe-slider w-full disabled:opacity-40"
                  style={{
                    background: `linear-gradient(to right, ${band.colorVar} 0%, ${band.colorVar} ${pct}%, var(--slider-track) ${pct}%, var(--slider-track) 100%)`,
                  }}
                />
                <div className="font-mono-tabular text-xs font-semibold text-[var(--text-primary)]">
                  {band.label}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
