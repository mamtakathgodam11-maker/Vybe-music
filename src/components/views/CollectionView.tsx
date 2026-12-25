import React from 'react';
import { CheckCircle2, Download, Heart, Pause, Play, Trash2 } from 'lucide-react';
import type { Playlist, Track } from '../../types/music';
import { CoverArt } from '../CoverArt';
import { TrackRow } from '../TrackRow';
import {
  calculateTracksDuration,
  formatTotalDuration,
  isTrackPlayable,
} from '../../utils/playerLogic';

interface CollectionViewProps {
  kind: 'album' | 'playlist' | 'liked' | 'artist';
  title: string;
  subtitle: string;
  description?: string;
  coverUrl?: string;
  coverScale?: boolean;
  accentHex?: string;
  tracks: Track[];
  totalTracksCount?: number;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  playlists: Playlist[];
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: ReadonlySet<string>;
  downloadedIds: ReadonlySet<string>;
  downloadingIds: ReadonlySet<string>;
  offlineMode: boolean;
  loading?: boolean;
  onPlayTrack: (track: Track, contextTracks: Track[]) => void;
  onDownloadAll: (tracks: Track[]) => void;
  onToggleLike: (trackId: string) => void;
  onToggleDownload: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (playlistId: string, trackId: string) => void;
  onRemoveFromPlaylist?: (trackId: string) => void;
  onDeletePlaylist?: () => void;
  onBrowseCatalog: () => void;
}

export const CollectionView: React.FC<CollectionViewProps> = ({
  kind,
  title,
  subtitle,
  description,
  coverUrl,
  coverScale,
  accentHex = '#E50914',
  tracks,
  totalTracksCount,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  playlists,
  currentTrack,
  isPlaying,
  likedIds,
  downloadedIds,
  downloadingIds,
  offlineMode,
  loading = false,
  onPlayTrack,
  onDownloadAll,
  onToggleLike,
  onToggleDownload,
  onAddToQueue,
  onAddToPlaylist,
  onRemoveFromPlaylist,
  onDeletePlaylist,
  onBrowseCatalog,
}) => {
  const totalSec = calculateTracksDuration(tracks);
  const allDownloaded = tracks.length > 0 && tracks.every((t) => downloadedIds.has(t.id));
  const playableTracks = tracks.filter((t) => isTrackPlayable(t, offlineMode, downloadedIds));
  const isPlayingCollection =
    isPlaying && currentTrack !== null && tracks.some((t) => t.id === currentTrack.id);

  return (
    <div className="space-y-6 pb-12 animate-sketch-reveal">
      {/* Spotify Collection Hero */}
      <section
        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-6 md:p-8 flex flex-col sm:flex-row sm:items-end gap-6"
        style={{
          backgroundImage:
            kind === 'liked'
              ? 'linear-gradient(135deg, rgba(124, 58, 237, 0.28) 0%, transparent 65%)'
              : 'linear-gradient(135deg, color-mix(in srgb, var(--spotify-green) 18%, transparent) 0%, transparent 65%)',
        }}
      >
        {kind === 'liked' ? (
          <div
            className="w-36 h-36 md:w-44 md:h-44 rounded-lg flex items-center justify-center shrink-0 shadow-xl"
            style={{ background: 'linear-gradient(135deg, #450af5 0%, #c4efd9 100%)' }}
          >
            <Heart className="w-16 h-16 fill-current text-white" aria-hidden="true" />
          </div>
        ) : (
          <CoverArt
            src={coverUrl ?? tracks[0]?.coverUrl}
            alt={`${title} cover`}
            scaleCrop={coverScale}
            accentHex={accentHex}
            size="lg"
            className={`w-36 h-36 md:w-44 md:h-44 shadow-xl shrink-0 ${
              kind === 'artist' ? 'rounded-full' : 'rounded-lg'
            }`}
          />
        )}

        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold uppercase tracking-wider text-[var(--spotify-green)]">
            {subtitle}
          </div>
          <h1 className="mt-1.5 font-display text-3xl md:text-5xl font-extrabold tracking-tight text-[var(--text-primary)] leading-[1.05]">
            {title}
          </h1>
          {description && (
            <p className="mt-2.5 text-sm text-[var(--text-secondary)] max-w-2xl leading-relaxed">
              {description}
            </p>
          )}
          <div className="mt-2.5 font-mono-tabular text-xs text-[var(--text-muted)]">
            {loading
              ? 'Loading tracks...'
              : totalTracksCount && totalTracksCount > tracks.length
                ? `${totalTracksCount.toLocaleString()} total tracks · Showing ${tracks.length} loaded · ${formatTotalDuration(totalSec)}`
                : `${tracks.length} ${tracks.length === 1 ? 'song' : 'songs'} · ${formatTotalDuration(totalSec)}`}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={loading || playableTracks.length === 0}
              onClick={() => {
                if (playableTracks.length > 0) {
                  onPlayTrack(playableTracks[0], playableTracks);
                }
              }}
              className="sketch-btn inline-flex items-center gap-2 px-6 py-2.5 bg-[var(--spotify-green)] text-[var(--text-on-accent)] disabled:opacity-40 text-sm font-bold whitespace-nowrap"
            >
              {isPlayingCollection ? (
                <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
              ) : (
                <Play className="w-4 h-4 fill-current translate-x-[1px]" aria-hidden="true" />
              )}
              <span>{isPlayingCollection ? 'Pause' : 'Play'}</span>
            </button>

            {tracks.length > 0 && !loading && (
              <button
                type="button"
                onClick={() => onDownloadAll(tracks)}
                className="sketch-pill inline-flex items-center gap-2 px-4 py-2.5 bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-bold text-[var(--text-primary)] whitespace-nowrap"
              >
                {allDownloaded ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[var(--spotify-green)]" aria-hidden="true" />
                    <span>All Saved Offline</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" aria-hidden="true" />
                    <span>Download All</span>
                  </>
                )}
              </button>
            )}

            {onDeletePlaylist && (
              <button
                type="button"
                onClick={onDeletePlaylist}
                className="sketch-pill inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-rose-500 hover:bg-rose-500/10 border-rose-500/35 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Delete Playlist</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Tracks Table / Skeleton / Empty */}
      {loading ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading tracks">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-14 rounded-lg bg-[var(--bg-surface-2)] animate-pulse" />
          ))}
        </div>
      ) : tracks.length === 0 ? (
        <div className="spotify-panel px-6 py-12 text-center">
          <p className="font-display text-2xl font-bold text-[var(--text-primary)]">
            {kind === 'liked' ? 'Songs you like will appear here' : 'No songs found here yet'}
          </p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {kind === 'liked'
              ? 'Tap the heart button on any song to save it.'
              : 'Use the search bar to find any track, album, or artist.'}
          </p>
          <button
            type="button"
            onClick={onBrowseCatalog}
            className="mt-5 sketch-btn px-5 py-2.5 bg-[var(--spotify-green)] text-sm font-bold text-[var(--text-on-accent)]"
          >
            Find songs
          </button>
        </div>
      ) : (
        <section className="space-y-4">
          <div className="spotify-panel p-2">
            <div className="border-b border-[var(--border-subtle)] px-3 pb-2 mb-1 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <span className="w-8 text-center">#</span>
              <span className="flex-1">Title</span>
              {kind !== 'album' && <span className="hidden lg:block w-44">Album</span>}
              <span className="w-[144px] sm:w-[190px] text-right pr-10">Time</span>
            </div>
            <div className="space-y-0.5">
              {tracks.map((track, idx) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  index={idx}
                  isCurrent={currentTrack?.id === track.id}
                  isPlaying={isPlaying}
                  isLiked={likedIds.has(track.id)}
                  isDownloaded={downloadedIds.has(track.id)}
                  isDownloading={downloadingIds.has(track.id)}
                  isPlayable={isTrackPlayable(track, offlineMode, downloadedIds)}
                  playlists={playlists}
                  showAlbum={kind !== 'album'}
                  onPlay={(t) => onPlayTrack(t, tracks)}
                  onToggleLike={onToggleLike}
                  onToggleDownload={onToggleDownload}
                  onAddToQueue={onAddToQueue}
                  onAddToPlaylist={onAddToPlaylist}
                  onRemoveFromPlaylist={onRemoveFromPlaylist}
                />
              ))}
            </div>
          </div>

          {hasMore && onLoadMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={onLoadMore}
                className="sketch-pill inline-flex items-center gap-2 px-6 py-2.5 bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-sm font-bold text-[var(--text-primary)] disabled:opacity-50"
              >
                <span>{loadingMore ? 'Loading more songs...' : 'Load More Songs'}</span>
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
