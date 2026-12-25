import React, { useState, useRef, useEffect } from 'react';
import {
  CheckCircle2,
  Download,
  Heart,
  Loader2,
  ListPlus,
  MoreHorizontal,
  Trash2,
} from 'lucide-react';
import type { Playlist, Track } from '../types/music';
import { CoverArt } from './CoverArt';
import { PencilVisualizer } from './PencilVisualizer';
import { SketchPauseIcon, SketchPlayIcon } from './SketchIcons';
import { formatBytes, formatPlays, formatTime } from '../utils/playerLogic';

interface TrackRowProps {
  track: Track;
  index: number;
  isCurrent: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  isDownloaded: boolean;
  isDownloading: boolean;
  isPlayable: boolean;
  offlineSizeBytes?: number;
  playlists: Playlist[];
  showAlbum?: boolean;
  showPlays?: boolean;
  showSize?: boolean;
  onPlay: (track: Track) => void;
  onToggleLike: (trackId: string) => void;
  onToggleDownload: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (playlistId: string, trackId: string) => void;
  onRemoveFromPlaylist?: (trackId: string) => void;
}

export const TrackRow: React.FC<TrackRowProps> = ({
  track,
  index,
  isCurrent,
  isPlaying,
  isLiked,
  isDownloaded,
  isDownloading,
  isPlayable,
  offlineSizeBytes,
  playlists,
  showAlbum = true,
  showPlays = false,
  showSize = false,
  onPlay,
  onToggleLike,
  onToggleDownload,
  onAddToQueue,
  onAddToPlaylist,
  onRemoveFromPlaylist,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  return (
    <div
      data-testid={`track-row-${track.id}`}
      className={`group flex items-center gap-3 px-3 py-2 rounded-lg transition-colors duration-150 ${
        isCurrent
          ? 'bg-[var(--bg-surface-hover)]'
          : 'hover:bg-[var(--bg-surface-hover)]'
      } ${!isPlayable ? 'opacity-50' : ''}`}
    >
      {/* Index / Playing Bars / Play */}
      <div className="w-7 flex items-center justify-center shrink-0">
        <button
          type="button"
          disabled={!isPlayable}
          onClick={() => onPlay(track)}
          aria-label={
            isCurrent && isPlaying
              ? `Pause ${track.title}`
              : !isPlayable
                ? `${track.title} unavailable in offline mode`
                : `Play ${track.title}`
          }
          className="w-7 h-7 flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed"
        >
          {isCurrent && isPlaying ? (
            <>
              <span className="group-hover:hidden">
                <PencilVisualizer isPlaying={true} bars={3} heightClass="h-3.5" barWidthClass="w-[2.5px]" />
              </span>
              <SketchPauseIcon className="w-4 h-4 hidden group-hover:block text-[var(--spotify-green)]" />
            </>
          ) : (
            <>
              <span
                className={`font-mono-tabular text-xs group-hover:hidden ${
                  isCurrent ? 'text-[var(--spotify-green)] font-bold' : 'text-[var(--text-muted)]'
                }`}
              >
                {index + 1}
              </span>
              <SketchPlayIcon className="w-4 h-4 hidden group-hover:block text-[var(--text-primary)]" />
            </>
          )}
        </button>
      </div>

      {/* Cover + Title + Artist */}
      <button
        type="button"
        disabled={!isPlayable}
        onClick={() => onPlay(track)}
        className="flex items-center gap-3 min-w-0 flex-1 text-left disabled:cursor-not-allowed"
      >
        <CoverArt
          src={track.coverUrl}
          alt={`${track.title} cover`}
          scaleCrop={track.coverScale}
          accentHex={track.accentHex}
          size="sm"
          className="w-10 h-10 rounded-md shrink-0"
        />
        <div className="min-w-0 flex-1">
          <div
            className={`text-sm font-semibold truncate ${
              isCurrent ? 'text-[var(--spotify-green)]' : 'text-[var(--text-primary)]'
            }`}
          >
            {track.title}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] truncate">
            <span className="truncate">{track.artist}</span>
            {isDownloaded && (
              <>
                <span aria-hidden="true">·</span>
                <span className="shrink-0 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[var(--pencil-green-soft)] text-[var(--accent-ink)]">
                  Offline
                </span>
              </>
            )}
            {!isPlayable && (
              <>
                <span aria-hidden="true">·</span>
                <span className="shrink-0 font-semibold text-rose-500">Not downloaded</span>
              </>
            )}
          </div>
        </div>
      </button>

      {/* Album */}
      {showAlbum && (
        <div className="hidden lg:block w-44 text-xs text-[var(--text-secondary)] truncate shrink-0">
          {track.album}
        </div>
      )}

      {/* Plays */}
      {showPlays && (
        <div className="hidden xl:block w-20 text-right font-mono-tabular text-xs text-[var(--text-muted)] shrink-0">
          {formatPlays(track.playsCount)}
        </div>
      )}

      {/* Offline Size */}
      {showSize && (
        <div className="hidden sm:block w-20 text-right font-mono-tabular text-xs text-[var(--text-muted)] shrink-0">
          {offlineSizeBytes ? formatBytes(offlineSizeBytes) : '—'}
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => onToggleLike(track.id)}
          aria-label={isLiked ? `Remove ${track.title} from liked songs` : `Like ${track.title}`}
          aria-pressed={isLiked}
          className={`w-8 h-8 flex items-center justify-center rounded-full transition-colors ${
            isLiked
              ? 'text-[var(--spotify-green)] animate-heart-pop'
              : 'text-[var(--text-secondary)] opacity-75 group-hover:opacity-100 hover:text-[var(--text-primary)]'
          }`}
        >
          <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} aria-hidden="true" />
        </button>

        <button
          type="button"
          disabled={isDownloading}
          onClick={() => onToggleDownload(track)}
          aria-label={
            isDownloaded
              ? `Remove offline download for ${track.title}`
              : `Download ${track.title} for offline listening`
          }
          title={isDownloaded ? 'Saved offline — click to remove' : 'Download for offline listening'}
          className={`w-8 h-8 flex items-center justify-center rounded-full transition-colors ${
            isDownloaded
              ? 'text-[var(--spotify-green)]'
              : 'text-[var(--text-secondary)] opacity-75 group-hover:opacity-100 hover:text-[var(--text-primary)]'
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

        <span className="w-11 text-right font-mono-tabular text-xs text-[var(--text-muted)] hidden sm:inline-block">
          {formatTime(track.durationSec)}
        </span>

        {/* Overflow Menu */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={`More options for ${track.title}`}
            aria-expanded={menuOpen}
            className="w-8 h-8 flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
          >
            <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-10 z-40 w-52 rounded-xl border border-[var(--border-sketch-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] py-1.5 text-sm shadow-xl"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onAddToQueue(track);
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
              >
                <ListPlus className="w-4 h-4 text-[var(--text-muted)]" aria-hidden="true" />
                <span>Add to queue</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onToggleDownload(track);
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
              >
                <Download className="w-4 h-4 text-[var(--text-muted)]" aria-hidden="true" />
                <span>{isDownloaded ? 'Remove offline copy' : 'Download offline'}</span>
              </button>

              {playlists.length > 0 && (
                <div className="my-1 border-t border-[var(--border-subtle)] pt-1">
                  <div className="px-3.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Add to playlist
                  </div>
                  {playlists.map((pl) => (
                    <button
                      key={pl.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onAddToPlaylist(pl.id, track.id);
                        setMenuOpen(false);
                      }}
                      className="w-full px-3.5 py-1.5 text-left text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] truncate"
                    >
                      {pl.name}
                    </button>
                  ))}
                </div>
              )}

              {onRemoveFromPlaylist && (
                <div className="mt-1 border-t border-[var(--border-subtle)] pt-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onRemoveFromPlaylist(track.id);
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left font-semibold text-rose-500 hover:bg-rose-500/10"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>Remove from playlist</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
