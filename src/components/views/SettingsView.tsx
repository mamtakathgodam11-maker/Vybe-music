import React from 'react';
import {
  CloudOff,
  MonitorDown,
  Sliders,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { AudioQuality, CatalogLanguage, NavDestination } from '../../types/music';
import type { SketchSettings, SketchTheme } from '../../utils/sketchPreferences';
import { SketchMoonIcon, SketchSunIcon } from '../SketchIcons';

interface SettingsViewProps {
  theme: SketchTheme;
  audioQuality: AudioQuality;
  catalogLanguage: CatalogLanguage;
  offlineMode: boolean;
  offlineCount: number;
  settings: SketchSettings;
  isInstalled: boolean;
  onSetTheme: (theme: SketchTheme) => void;
  onChangeAudioQuality: (q: AudioQuality) => void;
  onChangeCatalogLanguage: (lang: CatalogLanguage) => void;
  onToggleOfflineMode: () => void;
  onUpdateSettings: (patch: Partial<SketchSettings>) => void;
  onClearAllDownloads: () => void;
  onNavigate: (dest: NavDestination) => void;
}

const LANGUAGES: { id: CatalogLanguage; label: string }[] = [
  { id: 'english,hindi', label: 'All Mix' },
  { id: 'english', label: 'Global English' },
  { id: 'hindi', label: 'Hindi & Bollywood' },
  { id: 'punjabi', label: 'Punjabi' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  theme,
  audioQuality,
  catalogLanguage,
  offlineMode,
  offlineCount,
  settings,
  isInstalled,
  onSetTheme,
  onChangeAudioQuality,
  onChangeCatalogLanguage,
  onToggleOfflineMode,
  onUpdateSettings,
  onClearAllDownloads,
  onNavigate,
}) => {
  return (
    <div className="space-y-7 pb-12 max-w-4xl animate-sketch-reveal">
      {/* Header */}
      <section className="spotify-panel bg-[var(--bg-surface-2)] p-6 md:p-8">
        <span className="text-xs font-bold uppercase tracking-wider text-[var(--spotify-green)]">
          Preferences
        </span>
        <h1 className="mt-1 font-display text-3xl md:text-4xl font-extrabold tracking-tight text-[var(--text-primary)]">
          Settings
        </h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          Customize Light or Dark mode, streaming quality, regional charts, and offline storage.
        </p>
      </section>

      {/* Theme Appearance Cards */}
      <section className="spotify-panel bg-[var(--bg-surface-2)] p-6 space-y-4">
        <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
          Appearance
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => onSetTheme('dark')}
            aria-pressed={theme === 'dark'}
            className="rounded-xl p-5 text-left transition-all border-2"
            style={{
              backgroundColor: '#050506',
              color: '#FFFFFF',
              borderColor: theme === 'dark' ? '#E50914' : 'rgba(255,255,255,0.14)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-display text-lg font-bold">
                <SketchMoonIcon className="w-4 h-4 text-[#E50914]" />
                <span>Red &amp; Black (Dark)</span>
              </span>
              {theme === 'dark' && (
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#E50914] text-white">
                  Active
                </span>
              )}
            </div>
            <p className="mt-2 text-xs text-[#B4B4BC]">
              Deep obsidian black surfaces with bold red default accents that adapt live to each song&apos;s cover.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSetTheme('light')}
            aria-pressed={theme === 'light'}
            className="rounded-xl p-5 text-left transition-all border-2"
            style={{
              backgroundColor: '#FFFFFF',
              color: '#111113',
              borderColor: theme === 'light' ? '#D90429' : 'rgba(17,17,19,0.14)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-display text-lg font-bold">
                <SketchSunIcon className="w-4 h-4 text-[#D90429]" />
                <span>White &amp; Red (Light)</span>
              </span>
              {theme === 'light' && (
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#D90429] text-white">
                  Active
                </span>
              )}
            </div>
            <p className="mt-2 text-xs text-[#52525B]">
              Crisp pure white cards with crimson red default accents that dynamically tune to the playing track.
            </p>
          </button>
        </div>
      </section>

      {/* Audio & Streaming Settings */}
      <section className="spotify-panel bg-[var(--bg-surface-2)] p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Volume2 className="w-4 h-4 text-[var(--spotify-green)]" aria-hidden="true" />
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Audio &amp; Catalog
          </h2>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <div className="text-sm font-bold text-[var(--text-primary)]">Streaming &amp; Download Quality</div>
            <div className="text-xs text-[var(--text-secondary)]">
              Choose 320 kbps studio audio or 160 kbps data saver.
            </div>
          </div>
          <div className="inline-flex gap-2">
            {(['320kbps', '160kbps'] as AudioQuality[]).map((q) => (
              <button
                key={q}
                type="button"
                aria-pressed={audioQuality === q}
                onClick={() => onChangeAudioQuality(q)}
                className={`sketch-pill px-3.5 py-1.5 font-mono-tabular text-xs font-bold ${
                  audioQuality === q
                    ? 'bg-[var(--spotify-green)] text-[var(--text-on-accent)] border-[var(--spotify-green)]'
                    : 'bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
                }`}
              >
                {q === '320kbps' ? '320 kbps High' : '160 kbps Saver'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <div className="text-sm font-bold text-[var(--text-primary)]">Music Region &amp; Charts</div>
            <div className="text-xs text-[var(--text-secondary)]">
              Personalize Home trending songs, charts, and recommendations.
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {LANGUAGES.map((lang) => (
              <button
                key={lang.id}
                type="button"
                aria-pressed={catalogLanguage === lang.id}
                onClick={() => onChangeCatalogLanguage(lang.id)}
                className={`sketch-pill px-3.5 py-1.5 text-xs font-bold ${
                  catalogLanguage === lang.id
                    ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)] border-[var(--text-primary)]'
                    : 'bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-bold text-[var(--text-primary)]">5-Band Equalizer</div>
            <div className="text-xs text-[var(--text-secondary)]">
              Fine-tune bass, vocal clarity, and treble response.
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ type: 'equalizer' })}
            className="sketch-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)]"
          >
            <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Open Equalizer</span>
          </button>
        </div>
      </section>

      {/* Performance & Offline Storage */}
      <section className="spotify-panel bg-[var(--bg-surface-2)] p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[var(--spotify-green)]" aria-hidden="true" />
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Performance &amp; Storage
          </h2>
        </div>

        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <div className="text-sm font-bold text-[var(--text-primary)]">Audio Visualizer</div>
            <div className="text-xs text-[var(--text-secondary)]">
              Show lightweight equalizer bars in the player bar and full-screen player.
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.visualizerEnabled}
            onClick={() => onUpdateSettings({ visualizerEnabled: !settings.visualizerEnabled })}
            className={`sketch-pill px-4 py-1.5 text-xs font-bold ${
              settings.visualizerEnabled
                ? 'bg-[var(--spotify-green)] text-[var(--text-on-accent)] border-[var(--spotify-green)]'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
            }`}
          >
            {settings.visualizerEnabled ? 'On' : 'Off'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <div className="text-sm font-bold text-[var(--text-primary)]">Offline Mode</div>
            <div className="text-xs text-[var(--text-secondary)]">
              Play only saved device tracks ({offlineCount} stored offline).
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={offlineMode}
            onClick={onToggleOfflineMode}
            className={`sketch-pill inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold ${
              offlineMode
                ? 'bg-[var(--spotify-green)] text-[var(--text-on-accent)] border-[var(--spotify-green)]'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
            }`}
          >
            <CloudOff className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{offlineMode ? 'Offline On' : 'Offline Off'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {!isInstalled && (
            <button
              type="button"
              onClick={() => onNavigate({ type: 'download' })}
              className="sketch-btn inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-[var(--spotify-green)] text-[var(--text-on-accent)]"
            >
              <MonitorDown className="w-4 h-4" aria-hidden="true" />
              <span>Download Desktop / Mobile App</span>
            </button>
          )}

          {offlineCount > 0 && (
            <button
              type="button"
              onClick={onClearAllDownloads}
              className="sketch-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-rose-500 hover:bg-rose-500/10 border-rose-500/35"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear Offline Cache ({offlineCount})</span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
