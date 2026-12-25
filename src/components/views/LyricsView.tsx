import React, { useEffect, useState } from 'react';
import { Maximize2, Mic2, Pause, Play, Search } from 'lucide-react';
import type { NavDestination, Track } from '../../types/music';
import { fetchTrackLyrics } from '../../services/musicCatalogApi';
import type { TrackLyricsPayload } from '../../utils/syncedLyrics';
import { CoverArt } from '../CoverArt';
import { PencilVisualizer } from '../PencilVisualizer';
import { SyncedLyricsList } from '../SyncedLyricsList';

interface LyricsViewProps {
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  visualizerEnabled: boolean;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onOpenFullScreenLyrics: () => void;
  onNavigate: (dest: NavDestination) => void;
}

export const LyricsView: React.FC<LyricsViewProps> = ({
  currentTrack,
  isPlaying,
  currentTime,
  visualizerEnabled,
  onTogglePlay,
  onSeek,
  onOpenFullScreenLyrics,
  onNavigate,
}) => {
  const [payload, setPayload] = useState<TrackLyricsPayload | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!currentTrack) {
      setPayload(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    fetchTrackLyrics(currentTrack, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setPayload(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setPayload(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [currentTrack]);

  if (!currentTrack) {
    return (
      <div className="space-y-6 pb-12 animate-sketch-reveal">
        <div className="spotify-panel bg-[var(--bg-surface-2)] p-10 text-center max-w-xl mx-auto mt-6">
          <Mic2 className="w-10 h-10 mx-auto mb-3 text-[var(--spotify-green)]" aria-hidden="true" />
          <h1 className="font-display text-3xl font-extrabold text-[var(--text-primary)]">
            Lyrics
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Play any song from Home or Search to follow along with time-synced lyrics.
          </p>
          <button
            type="button"
            onClick={() => onNavigate({ type: 'search', searchMode: 'lyrics' })}
            className="mt-5 sketch-btn inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold bg-[var(--spotify-green)] text-[var(--text-on-accent)]"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>Find a Song</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 animate-sketch-reveal max-w-5xl mx-auto" data-testid="lyrics-view">
      {/* Spotify-inspired Dynamic Header */}
      <section className="spotify-panel bg-[var(--bg-surface-2)] p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 spotify-viewport-wash">
        <div className="flex items-center gap-4 min-w-0">
          <CoverArt
            src={currentTrack.coverUrl}
            alt={currentTrack.title}
            scaleCrop={currentTrack.coverScale}
            accentHex={currentTrack.accentHex}
            size="md"
            className="w-16 h-16 rounded-lg shrink-0 shadow-md"
          />
          <div className="min-w-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--spotify-green)]">
              {payload?.isSynced ? 'Synced Lyrics · Click any line to jump' : 'Now Playing Lyrics'}
            </span>
            <h1 className="font-display text-2xl md:text-3xl font-extrabold text-[var(--text-primary)] truncate leading-tight">
              {currentTrack.title}
            </h1>
            <p className="text-xs text-[var(--text-secondary)] truncate">
              {currentTrack.artist} · {currentTrack.album}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <PencilVisualizer
            isPlaying={isPlaying}
            enabled={visualizerEnabled}
            bars={6}
            heightClass="h-6"
          />
          <button
            type="button"
            onClick={onOpenFullScreenLyrics}
            data-testid="lyrics-fullscreen-btn"
            aria-label="Open full-screen lyrics"
            className="sketch-pill inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Full Screen</span>
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            className="sketch-btn inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-[var(--spotify-green)] text-[var(--text-on-accent)]"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
            ) : (
              <Play className="w-4 h-4 fill-current translate-x-[1px]" aria-hidden="true" />
            )}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>
        </div>
      </section>

      {/* Spotify-Style Ambient Synced Lyrics Stage */}
      <section className="rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] p-6 md:p-10 min-h-[380px] spotify-viewport-wash">
        <SyncedLyricsList
          payload={payload}
          loading={loading}
          currentTime={currentTime}
          onSeek={onSeek}
          variant="standard"
          trackTitle={currentTrack.title}
          onOpenLyricsSearch={() => onNavigate({ type: 'search', searchMode: 'lyrics' })}
        />
      </section>
    </div>
  );
};
