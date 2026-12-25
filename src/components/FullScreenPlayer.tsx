import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Disc3,
  Download,
  Heart,
  ListMusic,
  Maximize,
  Mic2,
  Minimize,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { RepeatMode, Track } from '../types/music';
import { CoverArt } from './CoverArt';
import { PencilVisualizer } from './PencilVisualizer';
import { SyncedLyricsList } from './SyncedLyricsList';
import { formatTime } from '../utils/playerLogic';
import { fetchTrackLyrics } from '../services/musicCatalogApi';
import type { TrackLyricsPayload } from '../utils/syncedLyrics';

export type FullScreenStageMode = 'stage' | 'lyrics' | 'queue';

interface FullScreenPlayerProps {
  open: boolean;
  initialMode?: FullScreenStageMode;
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  isLiked: boolean;
  isDownloaded: boolean;
  isDownloading: boolean;
  playingFromOfflineCache: boolean;
  visualizerEnabled: boolean;
  queue: Track[];
  currentIndex: number;
  downloadedIds: ReadonlySet<string>;
  onClose: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSeek: (timeSec: number) => void;
  onVolumeChange: (v: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: (trackId: string) => void;
  onToggleDownload: (track: Track) => void;
  onSelectQueueIndex: (idx: number) => void;
  onRemoveQueueIndex: (idx: number) => void;
  onOpenEqualizer: () => void;
  onOpenLyricsSearch?: () => void;
}

export const FullScreenPlayer: React.FC<FullScreenPlayerProps> = ({
  open,
  initialMode = 'stage',
  currentTrack,
  isPlaying,
  currentTime,
  duration,
  volume,
  shuffle,
  repeatMode,
  isLiked,
  isDownloaded,
  isDownloading,
  playingFromOfflineCache,
  visualizerEnabled,
  queue,
  currentIndex,
  downloadedIds,
  onClose,
  onTogglePlay,
  onNext,
  onPrevious,
  onSeek,
  onVolumeChange,
  onToggleShuffle,
  onCycleRepeat,
  onToggleLike,
  onToggleDownload,
  onSelectQueueIndex,
  onRemoveQueueIndex,
  onOpenEqualizer,
  onOpenLyricsSearch,
}) => {
  const [stageMode, setStageMode] = useState<FullScreenStageMode>(initialMode);
  const [sideTab, setSideTab] = useState<'lyrics' | 'queue'>('lyrics');
  const [lyricsPayload, setLyricsPayload] = useState<TrackLyricsPayload | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);

  // Sync stage mode whenever overlay opens with a specific mode
  useEffect(() => {
    if (open) {
      setStageMode(initialMode);
      if (initialMode === 'queue') setSideTab('queue');
      else setSideTab('lyrics');
    }
  }, [open, initialMode]);

  // Track browser / desktop app native fullscreen state
  useEffect(() => {
    const syncNativeFs = () => {
      setIsNativeFullscreen(Boolean(document.fullscreenElement));
    };
    syncNativeFs();
    document.addEventListener('fullscreenchange', syncNativeFs);
    return () => document.removeEventListener('fullscreenchange', syncNativeFs);
  }, []);

  const toggleNativeFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Silently stay in expanded in-app fullscreen overlay if browser/iframe blocks native Fullscreen API
    }
  }, []);

  // Handle Escape (close) and F (toggle native fullscreen) inside full-screen player
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => {});
        } else {
          onClose();
        }
      } else if ((e.key === 'f' || e.key === 'F') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        void toggleNativeFullscreen();
      } else if ((e.key === 'l' || e.key === 'L') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setStageMode((prev) => (prev === 'lyrics' ? 'stage' : 'lyrics'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, toggleNativeFullscreen]);

  // Exit native fullscreen automatically when closing the overlay
  const handleClose = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open || !currentTrack) return;
    const controller = new AbortController();
    setLyricsLoading(true);
    fetchTrackLyrics(currentTrack, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setLyricsPayload(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLyricsPayload(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLyricsLoading(false);
      });
    return () => controller.abort();
  }, [open, currentTrack]);

  if (!open || !currentTrack) return null;

  const safeDuration = duration > 0 ? duration : currentTrack.durationSec;
  const progressPct = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;
  const upNext = queue
    .map((track, idx) => ({ track, idx }))
    .filter(({ idx }) => idx > currentIndex);

  const renderQueueItems = () =>
    upNext.length === 0 ? (
      <div className="py-10 text-center text-sm text-[var(--text-secondary)]">
        Queue is clear. Pick any playlist or album to line up more tracks.
      </div>
    ) : (
      <div className="space-y-1">
        {upNext.map(({ track, idx }) => (
          <div
            key={`${track.id}-${idx}`}
            className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-[var(--bg-surface-hover)] transition-colors"
          >
            <button
              type="button"
              onClick={() => onSelectQueueIndex(idx)}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
            >
              <CoverArt
                src={track.coverUrl}
                alt={track.title}
                size="sm"
                className="w-10 h-10 rounded-md shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                  {track.title}
                </div>
                <div className="text-[11px] text-[var(--text-secondary)] truncate">
                  {track.artist}
                  {downloadedIds.has(track.id) ? ' · Offline' : ''}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onRemoveQueueIndex(idx)}
              aria-label={`Remove ${track.title} from queue`}
              className="p-1.5 text-[var(--text-muted)] hover:text-rose-500"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Full-screen player for ${currentTrack.title}`}
      data-testid="fullscreen-player"
      data-mode={stageMode}
      className="fixed inset-0 z-50 flex flex-col bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden animate-sketch-reveal spotify-viewport-wash"
    >
      {/* Top Bar */}
      <header className="px-4 md:px-8 pt-[max(14px,env(safe-area-inset-top))] pb-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close full-screen player"
          className="sketch-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)]"
        >
          <ChevronDown className="w-4 h-4" aria-hidden="true" />
          <span>Back</span>
        </button>

        {/* Center Mode Switch (Desktop & Mobile) */}
        <div
          className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]"
          role="tablist"
          aria-label="Full-screen view mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={stageMode === 'stage'}
            onClick={() => setStageMode('stage')}
            data-testid="fs-mode-stage"
            className={`rounded-full px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
              stageMode === 'stage'
                ? 'bg-[var(--spotify-green)] text-[var(--text-on-accent)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Disc3 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Now Playing</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={stageMode === 'lyrics'}
            onClick={() => setStageMode('lyrics')}
            data-testid="fs-mode-lyrics"
            className={`rounded-full px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
              stageMode === 'lyrics'
                ? 'bg-[var(--spotify-green)] text-[var(--text-on-accent)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Mic2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Lyrics</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={stageMode === 'queue'}
            onClick={() => setStageMode('queue')}
            data-testid="fs-mode-queue"
            className={`rounded-full px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 transition-colors lg:hidden ${
              stageMode === 'queue'
                ? 'bg-[var(--spotify-green)] text-[var(--text-on-accent)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <ListMusic className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Queue</span>
          </button>
        </div>

        {/* Right Header Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              handleClose();
              onOpenEqualizer();
            }}
            className="sketch-pill inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)]"
          >
            <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Equalizer</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleNativeFullscreen()}
            data-testid="fs-native-toggle"
            aria-label={isNativeFullscreen ? 'Exit browser fullscreen' : 'Enter browser fullscreen'}
            title={isNativeFullscreen ? 'Exit Fullscreen (F)' : 'Desktop Fullscreen (F)'}
            className="sketch-pill inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)]"
          >
            {isNativeFullscreen ? (
              <Minimize className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Maximize className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span className="hidden md:inline">
              {isNativeFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            </span>
          </button>
        </div>
      </header>

      {/* Main Content Stage */}
      {stageMode === 'lyrics' ? (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div
            data-lyrics-scroll-container="true"
            className="flex-1 min-h-0 overflow-y-auto px-5 md:px-12 py-6"
          >
            <div className="max-w-4xl mx-auto">
              <div className="flex items-center justify-center gap-3 mb-2 text-center">
                <CoverArt
                  src={currentTrack.coverUrl}
                  alt={currentTrack.title}
                  scaleCrop={currentTrack.coverScale}
                  accentHex={currentTrack.accentHex}
                  size="sm"
                  className="w-10 h-10 rounded-md shrink-0 shadow-md"
                />
                <div className="min-w-0 text-left">
                  <div className="font-display text-sm font-extrabold text-[var(--text-primary)] truncate">
                    {currentTrack.title}
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)] truncate">
                    {currentTrack.artist}
                    {lyricsPayload?.isSynced ? ' · Synced lyrics' : ''}
                  </div>
                </div>
              </div>

              <SyncedLyricsList
                payload={lyricsPayload}
                loading={lyricsLoading}
                currentTime={currentTime}
                onSeek={onSeek}
                variant="cinema"
                trackTitle={currentTrack.title}
                onOpenLyricsSearch={
                  onOpenLyricsSearch
                    ? () => {
                        handleClose();
                        onOpenLyricsSearch();
                      }
                    : undefined
                }
              />
            </div>
          </div>

          {/* Compact Cinema Transport Footer */}
          <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-player)] px-4 md:px-10 py-3">
            <div className="max-w-4xl mx-auto space-y-2">
              <div className="flex items-center gap-3">
                <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)] w-9 text-right shrink-0">
                  {formatTime(currentTime)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={safeDuration || 1}
                  step={0.2}
                  value={Math.min(currentTime, safeDuration || 1)}
                  onChange={(e) => onSeek(Number(e.target.value))}
                  aria-label="Seek full-screen lyrics timeline"
                  className="vybe-slider w-full"
                  style={{
                    background: `linear-gradient(to right, var(--spotify-green) 0%, var(--spotify-green) ${progressPct}%, var(--slider-track) ${progressPct}%, var(--slider-track) 100%)`,
                  }}
                />
                <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)] w-9 shrink-0">
                  {formatTime(safeDuration)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => onToggleLike(currentTrack.id)}
                    aria-label={isLiked ? 'Unlike song' : 'Like song'}
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                      isLiked ? 'text-[var(--spotify-green)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} aria-hidden="true" />
                  </button>
                  <span className="hidden sm:inline text-[11px] text-[var(--text-muted)]">
                    Press F for fullscreen · L for stage view
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onPrevious}
                    aria-label="Previous song"
                    className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                  >
                    <SkipBack className="w-4 h-4 fill-current" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={onTogglePlay}
                    aria-label={isPlaying ? 'Pause song' : 'Play song'}
                    className="sketch-btn w-11 h-11 flex items-center justify-center bg-[var(--spotify-green)] text-[var(--text-on-accent)]"
                  >
                    {isPlaying ? (
                      <Pause className="w-5 h-5 fill-current" aria-hidden="true" />
                    ) : (
                      <Play className="w-5 h-5 fill-current translate-x-[1px]" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onNext}
                    aria-label="Next song"
                    className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                  >
                    <SkipForward className="w-4 h-4 fill-current" aria-hidden="true" />
                  </button>
                </div>

                <div className="hidden sm:flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onVolumeChange(volume > 0 ? 0 : 0.85)}
                    aria-label={volume === 0 ? 'Unmute' : 'Mute'}
                    className="p-1.5 text-[var(--text-primary)]"
                  >
                    {volume === 0 ? (
                      <VolumeX className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={volume}
                    onChange={(e) => onVolumeChange(Number(e.target.value))}
                    aria-label="Full-screen lyrics volume"
                    className="vybe-slider w-20"
                    style={{
                      background: `linear-gradient(to right, var(--spotify-green) 0%, var(--spotify-green) ${volume * 100}%, var(--slider-track) ${volume * 100}%, var(--slider-track) 100%)`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : stageMode === 'queue' ? (
        <div className="flex-1 min-h-0 overflow-y-auto px-4 md:px-10 py-6 max-w-2xl w-full mx-auto">
          <h2 className="font-display text-xl font-extrabold text-[var(--text-primary)] mb-4">
            Up Next ({upNext.length})
          </h2>
          {renderQueueItems()}
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto px-4 md:px-10 py-6 md:py-8">
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Stage */}
            <div className="lg:col-span-7 flex flex-col items-center">
              <div className="spotify-panel bg-[var(--bg-surface-2)] p-4 w-full max-w-[380px] shadow-xl">
                <CoverArt
                  src={currentTrack.coverUrl}
                  alt={`${currentTrack.title} album artwork`}
                  scaleCrop={currentTrack.coverScale}
                  accentHex={currentTrack.accentHex}
                  size="lg"
                  className="w-full aspect-square rounded-lg"
                />
                <div className="mt-3.5 flex items-center justify-center">
                  <PencilVisualizer
                    isPlaying={isPlaying}
                    enabled={visualizerEnabled}
                    bars={20}
                    heightClass="h-7"
                    barWidthClass="w-1"
                  />
                </div>
              </div>

              <div className="mt-6 w-full max-w-lg text-center">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--spotify-green)]">
                  {playingFromOfflineCache ? 'Offline Library' : currentTrack.album}
                </span>
                <h2 className="mt-1 font-display text-2xl md:text-4xl font-extrabold tracking-tight text-[var(--text-primary)] leading-tight">
                  {currentTrack.title}
                </h2>
                <p className="mt-1 text-sm md:text-base text-[var(--text-secondary)]">
                  {currentTrack.artist}
                </p>
              </div>

              {/* Scrubber */}
              <div className="mt-6 w-full max-w-lg space-y-2">
                <input
                  type="range"
                  min={0}
                  max={safeDuration || 1}
                  step={0.2}
                  value={Math.min(currentTime, safeDuration || 1)}
                  onChange={(e) => onSeek(Number(e.target.value))}
                  aria-label="Seek full-screen player timeline"
                  className="vybe-slider w-full"
                  style={{
                    background: `linear-gradient(to right, var(--spotify-green) 0%, var(--spotify-green) ${progressPct}%, var(--slider-track) ${progressPct}%, var(--slider-track) 100%)`,
                  }}
                />
                <div className="flex items-center justify-between font-mono-tabular text-xs text-[var(--text-secondary)]">
                  <span>{formatTime(currentTime)}</span>
                  <span>{formatTime(safeDuration)}</span>
                </div>
              </div>

              {/* Transport Row */}
              <div className="mt-5 flex items-center justify-center gap-3 md:gap-5">
                <button
                  type="button"
                  onClick={onToggleShuffle}
                  aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
                  aria-pressed={shuffle}
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                    shuffle
                      ? 'text-[var(--spotify-green)] bg-[var(--pencil-green-soft)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Shuffle className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={onPrevious}
                  aria-label="Previous song"
                  className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
                >
                  <SkipBack className="w-5 h-5 fill-current" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pause song' : 'Play song'}
                  className="sketch-btn w-16 h-16 flex items-center justify-center bg-[var(--spotify-green)] text-[var(--text-on-accent)]"
                >
                  {isPlaying ? (
                    <Pause className="w-7 h-7 fill-current" aria-hidden="true" />
                  ) : (
                    <Play className="w-7 h-7 fill-current translate-x-[1px]" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Next song"
                  className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
                >
                  <SkipForward className="w-5 h-5 fill-current" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={onCycleRepeat}
                  aria-label={`Repeat mode: ${repeatMode}`}
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                    repeatMode !== 'off'
                      ? 'text-[var(--spotify-green)] bg-[var(--pencil-green-soft)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {repeatMode === 'one' ? (
                    <Repeat1 className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Repeat className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              {/* Bottom Utilities */}
              <div className="mt-6 w-full max-w-lg flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[var(--border-subtle)]">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onToggleLike(currentTrack.id)}
                    aria-pressed={isLiked}
                    className={`sketch-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold ${
                      isLiked
                        ? 'bg-[var(--spotify-green)] text-[var(--text-on-accent)] border-[var(--spotify-green)]'
                        : 'bg-[var(--bg-surface-2)] text-[var(--text-primary)]'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} aria-hidden="true" />
                    <span>{isLiked ? 'Liked' : 'Like'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isDownloading}
                    onClick={() => onToggleDownload(currentTrack)}
                    className={`sketch-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold ${
                      isDownloaded
                        ? 'bg-[var(--spotify-green)] text-[var(--text-on-accent)] border-[var(--spotify-green)]'
                        : 'bg-[var(--bg-surface-2)] text-[var(--text-primary)]'
                    }`}
                  >
                    {isDownloaded ? (
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Download className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>
                      {isDownloading ? 'Saving...' : isDownloaded ? 'Offline Saved' : 'Save Offline'}
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onVolumeChange(volume > 0 ? 0 : 0.85)}
                    aria-label={volume === 0 ? 'Unmute' : 'Mute'}
                    className="p-1.5 text-[var(--text-primary)]"
                  >
                    {volume === 0 ? (
                      <VolumeX className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={volume}
                    onChange={(e) => onVolumeChange(Number(e.target.value))}
                    aria-label="Full-screen volume"
                    className="vybe-slider w-24"
                    style={{
                      background: `linear-gradient(to right, var(--spotify-green) 0%, var(--spotify-green) ${volume * 100}%, var(--slider-track) ${volume * 100}%, var(--slider-track) 100%)`,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Right Stage: Synced Lyrics & Queue */}
            <div className="lg:col-span-5 spotify-panel bg-[var(--bg-surface-2)] p-5 flex flex-col max-h-[580px]">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] mb-4">
                <button
                  type="button"
                  onClick={() => setSideTab('lyrics')}
                  className={`rounded-full py-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    sideTab === 'lyrics'
                      ? 'bg-[var(--spotify-green)] text-[var(--text-on-accent)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Mic2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Lyrics</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSideTab('queue')}
                  className={`rounded-full py-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    sideTab === 'queue'
                      ? 'bg-[var(--spotify-green)] text-[var(--text-on-accent)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <ListMusic className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Up Next ({upNext.length})</span>
                </button>
              </div>

              <div data-lyrics-scroll-container="true" className="flex-1 overflow-y-auto pr-1">
                {sideTab === 'lyrics' ? (
                  <SyncedLyricsList
                    payload={lyricsPayload}
                    loading={lyricsLoading}
                    currentTime={currentTime}
                    onSeek={onSeek}
                    variant="compact"
                    trackTitle={currentTrack.title}
                    onOpenLyricsSearch={
                      onOpenLyricsSearch
                        ? () => {
                            handleClose();
                            onOpenLyricsSearch();
                          }
                        : undefined
                    }
                  />
                ) : (
                  renderQueueItems()
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
