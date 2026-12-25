import React from 'react';
import {
  CheckCircle2,
  Download,
  Heart,
  Laptop,
  ListMusic,
  Loader2,
  Maximize2,
  Mic2,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { RepeatMode, Track } from '../types/music';
import { CoverArt } from './CoverArt';
import { PencilVisualizer } from './PencilVisualizer';
import { SketchPauseIcon, SketchPlayIcon } from './SketchIcons';
import { formatTime } from '../utils/playerLogic';

interface PlayerBarProps {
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
  queueOpen: boolean;
  lyricsActive?: boolean;
  visualizerEnabled: boolean;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSeek: (timeSec: number) => void;
  onVolumeChange: (volume: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: (trackId: string) => void;
  onToggleDownload: (track: Track) => void;
  onToggleQueue: () => void;
  onOpenLyrics: () => void;
  onOpenEqualizer: () => void;
  onOpenFullScreen: () => void;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({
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
  queueOpen,
  lyricsActive = false,
  visualizerEnabled,
  onTogglePlay,
  onNext,
  onPrevious,
  onSeek,
  onVolumeChange,
  onToggleShuffle,
  onCycleRepeat,
  onToggleLike,
  onToggleDownload,
  onToggleQueue,
  onOpenLyrics,
  onOpenEqualizer,
  onOpenFullScreen,
}) => {
  const safeDuration = duration > 0 ? duration : currentTrack?.durationSec ?? 0;
  const progressPct = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;

  return (
    <footer
      aria-label="Audio playback controls"
      data-testid="player-bar"
      className={`${
        currentTrack ? 'block' : 'hidden md:block'
      } bg-[var(--bg-player)] border-t border-[var(--border-subtle)] px-3 md:px-4 py-2 shrink-0 z-30 transition-colors duration-200`}
    >
      {/* Desktop Spotify Player Bar */}
      <div className="hidden md:grid md:grid-cols-[minmax(220px,1fr)_minmax(340px,1.5fr)_minmax(240px,1fr)] items-center gap-4">
        {/* Left: Track Info + Like + Offline Save */}
        <div className="flex items-center gap-3 min-w-0">
          {currentTrack ? (
            <div key={currentTrack.id} className="flex items-center gap-3 min-w-0 flex-1 animate-track-swap">
              <button
                type="button"
                onClick={onOpenFullScreen}
                aria-label="Open full-screen player"
                className="relative shrink-0 rounded-md overflow-hidden group focus-visible:outline-2 focus-visible:outline-[var(--spotify-green)]"
              >
                <CoverArt
                  src={currentTrack.coverUrl}
                  alt={`${currentTrack.title} album art`}
                  scaleCrop={currentTrack.coverScale}
                  accentHex={currentTrack.accentHex}
                  size="sm"
                  className="w-13 h-13 rounded-md"
                />
              </button>

              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={onOpenFullScreen}
                  className="text-left block w-full hover:underline"
                >
                  <div className="text-[13.5px] font-semibold text-[var(--text-primary)] truncate leading-snug">
                    {currentTrack.title}
                  </div>
                </button>
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] truncate">
                  <span className="truncate">{currentTrack.artist}</span>
                  {(playingFromOfflineCache || isDownloaded) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="shrink-0 text-[10px] font-semibold text-[var(--accent-ink)]">
                        {playingFromOfflineCache ? 'Offline' : 'Saved'}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <PencilVisualizer
                isPlaying={isPlaying}
                enabled={visualizerEnabled}
                bars={4}
                heightClass="h-4"
                barWidthClass="w-[3px]"
                className="hidden xl:inline-flex shrink-0"
              />

              <button
                type="button"
                onClick={() => onToggleLike(currentTrack.id)}
                aria-label={isLiked ? 'Unlike current song' : 'Like current song'}
                aria-pressed={isLiked}
                className={`w-8 h-8 flex items-center justify-center rounded-full transition-colors ${
                  isLiked
                    ? 'text-[var(--spotify-green)] animate-heart-pop'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} aria-hidden="true" />
              </button>

              <button
                type="button"
                disabled={isDownloading}
                onClick={() => onToggleDownload(currentTrack)}
                aria-label={
                  isDownloaded
                    ? 'Remove current song from offline storage'
                    : 'Download current song for offline listening'
                }
                title={isDownloaded ? 'Saved offline' : 'Download offline'}
                className={`w-8 h-8 flex items-center justify-center rounded-full transition-colors ${
                  isDownloaded
                    ? 'text-[var(--spotify-green)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {isDownloading ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : isDownloaded ? (
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Download className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 text-xs font-medium text-[var(--text-muted)]">
              <span className="inline-block w-2 h-2 rounded-full bg-[var(--spotify-green)]" />
              <span>Select any song to start listening</span>
            </div>
          )}
        </div>

        {/* Center: Transport + Thin Progress Scrubber */}
        <div className="flex flex-col items-center gap-1.5 w-full max-w-[600px] mx-auto">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
              aria-pressed={shuffle}
              className={`relative w-8 h-8 flex items-center justify-center rounded-full transition-colors ${
                shuffle
                  ? 'text-[var(--spotify-green)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Shuffle className="w-4 h-4" aria-hidden="true" />
              {shuffle && (
                <span className="absolute bottom-0.5 w-1 h-1 rounded-full bg-[var(--spotify-green)]" />
              )}
            </button>

            <button
              type="button"
              onClick={onPrevious}
              disabled={!currentTrack}
              aria-label="Previous track"
              className="w-8 h-8 flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-35 transition-colors"
            >
              <SkipBack className="w-[18px] h-[18px] fill-current" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              disabled={!currentTrack}
              aria-label={isPlaying ? 'Pause playback' : 'Resume playback'}
              className="w-9 h-9 rounded-full bg-[var(--text-primary)] text-[var(--bg-canvas)] flex items-center justify-center hover:scale-105 active:scale-95 transition-transform duration-150 disabled:opacity-40"
            >
              {isPlaying ? (
                <SketchPauseIcon className="w-4 h-4" />
              ) : (
                <SketchPlayIcon className="w-4 h-4 translate-x-[1px]" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              disabled={!currentTrack}
              aria-label="Next track"
              className="w-8 h-8 flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-35 transition-colors"
            >
              <SkipForward className="w-[18px] h-[18px] fill-current" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label={`Repeat mode: ${repeatMode}`}
              className={`relative w-8 h-8 flex items-center justify-center rounded-full transition-colors ${
                repeatMode !== 'off'
                  ? 'text-[var(--spotify-green)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Repeat className="w-4 h-4" aria-hidden="true" />
              )}
              {repeatMode !== 'off' && (
                <span className="absolute bottom-0.5 w-1 h-1 rounded-full bg-[var(--spotify-green)]" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-2 w-full">
            <span
              data-testid="player-current-time"
              className="font-mono-tabular text-[11px] text-[var(--text-muted)] w-9 text-right shrink-0"
            >
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={safeDuration || 1}
              step={0.1}
              value={Math.min(currentTime, safeDuration || 1)}
              disabled={!currentTrack}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Seek track position"
              className="vybe-slider w-full"
              style={{
                background: `linear-gradient(to right, var(--spotify-green) 0%, var(--spotify-green) ${progressPct}%, var(--slider-track) ${progressPct}%, var(--slider-track) 100%)`,
              }}
            />
            <span
              data-testid="player-duration"
              className="font-mono-tabular text-[11px] text-[var(--text-muted)] w-9 shrink-0"
            >
              {formatTime(safeDuration)}
            </span>
          </div>
        </div>

        {/* Right: Lyrics, Equalizer, Queue, Device, Volume, Fullscreen */}
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={onOpenLyrics}
            data-testid="player-lyrics-btn"
            aria-label={lyricsActive ? 'Close Lyrics' : 'Open Lyrics'}
            aria-pressed={lyricsActive}
            title={lyricsActive ? 'Close Lyrics' : 'Lyrics'}
            className={`relative w-8 h-8 flex items-center justify-center rounded-full transition-colors ${
              lyricsActive
                ? 'text-[var(--spotify-green)] bg-[var(--pencil-green-soft)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)]'
            }`}
          >
            <Mic2 className="w-4 h-4" aria-hidden="true" />
            {lyricsActive && (
              <span className="absolute bottom-0.5 w-1 h-1 rounded-full bg-[var(--spotify-green)]" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenEqualizer}
            aria-label="Open 5-Band Equalizer"
            title="Equalizer"
            className="w-8 h-8 flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] transition-colors"
          >
            <Sliders className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onToggleQueue}
            aria-label={queueOpen ? 'Close queue panel' : 'Open queue panel'}
            aria-expanded={queueOpen}
            title="Queue"
            className={`w-8 h-8 flex items-center justify-center rounded-full transition-colors ${
              queueOpen
                ? 'text-[var(--spotify-green)] bg-[var(--pencil-green-soft)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)]'
            }`}
          >
            <ListMusic className="w-4 h-4" aria-hidden="true" />
          </button>

          <span
            title={playingFromOfflineCache ? 'Playing from Local Device' : 'Playing on This Device'}
            className="hidden lg:inline-flex w-8 h-8 items-center justify-center text-[var(--spotify-green)]"
          >
            <Laptop className="w-4 h-4" aria-hidden="true" />
          </span>

          <button
            type="button"
            onClick={() => onVolumeChange(volume > 0 ? 0 : 0.8)}
            aria-label={volume === 0 ? 'Unmute audio' : 'Mute audio'}
            className="w-8 h-8 flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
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
            aria-label="Playback volume"
            className="vybe-slider w-20 lg:w-24"
            style={{
              background: `linear-gradient(to right, var(--spotify-green) 0%, var(--spotify-green) ${volume * 100}%, var(--slider-track) ${volume * 100}%, var(--slider-track) 100%)`,
            }}
          />

          <button
            type="button"
            disabled={!currentTrack}
            onClick={onOpenFullScreen}
            data-testid="player-fullscreen-btn"
            aria-label="Expand full-screen player"
            title="Full-Screen Player (F)"
            className="w-8 h-8 flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] disabled:opacity-35 transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Mobile Compact Spotify Mini Player */}
      <div className="md:hidden">
        <div className="flex items-center gap-2">
          {currentTrack ? (
            <>
              <button
                type="button"
                onClick={onOpenFullScreen}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left py-0.5"
                aria-label={`Expand full-screen player for ${currentTrack.title}`}
              >
                <CoverArt
                  src={currentTrack.coverUrl}
                  alt={`${currentTrack.title} cover`}
                  scaleCrop={currentTrack.coverScale}
                  accentHex={currentTrack.accentHex}
                  size="sm"
                  className="w-10 h-10 rounded-md shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    {currentTrack.title}
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)] truncate">
                    {currentTrack.artist}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => onToggleLike(currentTrack.id)}
                aria-label={isLiked ? 'Unlike song' : 'Like song'}
                className={`w-9 h-9 flex items-center justify-center shrink-0 ${
                  isLiked ? 'text-[var(--spotify-green)] animate-heart-pop' : 'text-[var(--text-secondary)]'
                }`}
              >
                <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="w-9 h-9 rounded-full bg-[var(--text-primary)] text-[var(--bg-canvas)] flex items-center justify-center shrink-0 active:scale-95 transition-transform"
              >
                {isPlaying ? (
                  <SketchPauseIcon className="w-4 h-4" />
                ) : (
                  <SketchPlayIcon className="w-4 h-4 translate-x-[1px]" />
                )}
              </button>
              <button
                type="button"
                onClick={onNext}
                aria-label="Next song"
                className="w-8 h-9 flex items-center justify-center text-[var(--text-primary)] shrink-0"
              >
                <SkipForward className="w-4 h-4 fill-current" aria-hidden="true" />
              </button>
            </>
          ) : (
            <div className="py-1 text-xs font-medium text-[var(--text-muted)]">
              Tap any track to play ad-free
            </div>
          )}
        </div>
        {currentTrack && (
          <div className="mt-1.5 h-[3px] w-full rounded-full bg-[var(--slider-track)] overflow-hidden">
            <div
              className="h-full bg-[var(--spotify-green)] transition-[width] duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
      </div>
    </footer>
  );
};
