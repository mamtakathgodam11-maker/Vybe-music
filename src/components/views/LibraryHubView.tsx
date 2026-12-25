import React from 'react';
import {
  Clock,
  Disc3,
  Download,
  Heart,
  ListMusic,
  Mic2,
  Play,
  Plus,
  Upload,
  UserRound,
} from 'lucide-react';
import type { NavDestination, Playlist, Track } from '../../types/music';
import { CoverArt } from '../CoverArt';
import { TrackRow } from '../TrackRow';
import { isTrackPlayable } from '../../utils/playerLogic';

interface LibraryHubViewProps {
  likedTracks: Track[];
  offlineTracks: Track[];
  recentTracks: Track[];
  playlists: Playlist[];
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: ReadonlySet<string>;
  downloadedIds: ReadonlySet<string>;
  downloadingIds: ReadonlySet<string>;
  offlineMode: boolean;
  onNavigate: (dest: NavDestination) => void;
  onOpenCreatePlaylist: () => void;
  onImportLocalFiles: (files: FileList) => void;
  onPlayTrack: (track: Track, contextTracks: Track[]) => void;
  onToggleLike: (trackId: string) => void;
  onToggleDownload: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (playlistId: string, trackId: string) => void;
}

export const LibraryHubView: React.FC<LibraryHubViewProps> = ({
  likedTracks,
  offlineTracks,
  recentTracks,
  playlists,
  currentTrack,
  isPlaying,
  likedIds,
  downloadedIds,
  downloadingIds,
  offlineMode,
  onNavigate,
  onOpenCreatePlaylist,
  onImportLocalFiles,
  onPlayTrack,
  onToggleLike,
  onToggleDownload,
  onAddToQueue,
  onAddToPlaylist,
}) => {
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onImportLocalFiles(e.target.files);
      e.target.value = '';
    }
  };

  const quickCards = [
    {
      id: 'liked',
      title: 'Liked Songs',
      subtitle: `${likedTracks.length} ${likedTracks.length === 1 ? 'track' : 'tracks'}`,
      color: 'var(--pencil-pink)',
      soft: 'var(--pencil-pink-soft)',
      icon: Heart,
      dest: { type: 'liked' } as NavDestination,
    },
    {
      id: 'offline',
      title: 'Offline Library',
      subtitle: `${offlineTracks.length} saved on device`,
      color: 'var(--spotify-green)',
      soft: 'var(--pencil-green-soft)',
      icon: Download,
      dest: { type: 'offline' } as NavDestination,
    },
    {
      id: 'playlists',
      title: 'Your Playlists',
      subtitle: `${playlists.length} custom ${playlists.length === 1 ? 'mix' : 'mixes'}`,
      color: 'var(--pencil-purple)',
      soft: 'var(--pencil-purple-soft)',
      icon: ListMusic,
      dest: { type: 'playlists' } as NavDestination,
    },
    {
      id: 'recent',
      title: 'Recently Played',
      subtitle: `${recentTracks.length} recent spins`,
      color: 'var(--pencil-cyan)',
      soft: 'var(--pencil-cyan-soft)',
      icon: Clock,
      dest: { type: 'recent' } as NavDestination,
    },
    {
      id: 'artists',
      title: 'Artists',
      subtitle: 'Browse saved & trending artists',
      color: 'var(--pencil-orange)',
      soft: 'var(--pencil-orange-soft)',
      icon: UserRound,
      dest: { type: 'artists' } as NavDestination,
    },
    {
      id: 'albums',
      title: 'Albums',
      subtitle: 'Full albums & curated picks',
      color: 'var(--pencil-yellow)',
      soft: 'var(--pencil-yellow-soft)',
      icon: Disc3,
      dest: { type: 'albums' } as NavDestination,
    },
  ];

  const featuredRecent =
    recentTracks.length > 0 ? recentTracks : offlineTracks.length > 0 ? offlineTracks : likedTracks;

  return (
    <div className="space-y-8 pb-12 animate-sketch-reveal">
      {/* Header Banner */}
      <section className="spotify-panel bg-[var(--bg-surface-2)] p-6 md:p-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--spotify-green)]">
            Personal Music Collection
          </span>
          <h1 className="mt-1 font-display text-3xl md:text-4xl font-extrabold tracking-tight text-[var(--text-primary)]">
            Your Library
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)] max-w-xl">
            Everything you have liked, saved offline, played recently, or organized into custom playlists — ready online or offline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenCreatePlaylist}
            className="sketch-btn inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold bg-[var(--spotify-green)] text-[var(--text-on-accent)] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>New Playlist</span>
          </button>

          <label className="sketch-pill inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] cursor-pointer whitespace-nowrap">
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>Import Audio</span>
            <input
              type="file"
              accept="audio/*"
              multiple
              onChange={handleFileUpload}
              className="sr-only"
            />
          </label>
        </div>
      </section>

      {/* Collection Tiles */}
      <section aria-labelledby="library-collections-heading">
        <h2
          id="library-collections-heading"
          className="font-display text-xl font-bold text-[var(--text-primary)] mb-4"
        >
          Collections
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {quickCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onNavigate(card.dest)}
                className="spotify-card p-4 text-left flex items-center gap-4 group"
              >
                <div
                  className="w-12 h-12 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105"
                  style={{
                    backgroundColor: card.soft,
                    color: card.color,
                  }}
                >
                  <Icon className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-display text-base font-bold text-[var(--text-primary)] truncate">
                    {card.title}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                    {card.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Your Playlists Quick Shelf */}
      <section aria-labelledby="library-playlists-heading">
        <div className="flex items-baseline justify-between mb-4">
          <h2
            id="library-playlists-heading"
            className="font-display text-xl font-bold text-[var(--text-primary)]"
          >
            Your Playlists
          </h2>
          <button
            type="button"
            onClick={() => onNavigate({ type: 'playlists' })}
            className="text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
          >
            See all playlists
          </button>
        </div>

        {playlists.length === 0 ? (
          <div className="spotify-panel p-8 text-center">
            <p className="font-display text-xl font-bold text-[var(--text-primary)]">
              Create your first playlist
            </p>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Group your favorite tracks into a personal mix for study, focus, or late-night drives.
            </p>
            <button
              type="button"
              onClick={onOpenCreatePlaylist}
              className="mt-4 sketch-btn inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold bg-[var(--spotify-green)] text-[var(--text-on-accent)]"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Create Playlist</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {playlists.slice(0, 5).map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => onNavigate({ type: 'playlist', playlistId: pl.id })}
                className="spotify-card p-3 text-left flex flex-col"
              >
                <CoverArt
                  src={pl.coverUrl}
                  alt={pl.name}
                  size="md"
                  className="w-full aspect-square rounded-md mb-3"
                />
                <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                  {pl.name}
                </div>
                <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                  {pl.trackIds.length} {pl.trackIds.length === 1 ? 'track' : 'tracks'}
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Jump Back In */}
      {featuredRecent.length > 0 && (
        <section aria-labelledby="library-recent-heading">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h2
              id="library-recent-heading"
              className="font-display text-xl font-bold text-[var(--text-primary)]"
            >
              Jump Back In
            </h2>
            <button
              type="button"
              onClick={() => onPlayTrack(featuredRecent[0], featuredRecent)}
              className="sketch-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[var(--spotify-green)] text-[var(--text-on-accent)]"
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>Play Mix</span>
            </button>
          </div>
          <div className="spotify-panel p-2 space-y-0.5">
            {featuredRecent.slice(0, 6).map((track, idx) => (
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
                onPlay={(t) => onPlayTrack(t, featuredRecent)}
                onToggleLike={onToggleLike}
                onToggleDownload={onToggleDownload}
                onAddToQueue={onAddToQueue}
                onAddToPlaylist={onAddToPlaylist}
              />
            ))}
          </div>
        </section>
      )}

      {/* Quick Studio Links */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => onNavigate({ type: 'lyrics' })}
          className="sketch-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)]"
        >
          <Mic2 className="w-3.5 h-3.5 text-[var(--spotify-green)]" aria-hidden="true" />
          <span>Open Lyrics View</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate({ type: 'equalizer' })}
          className="sketch-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)]"
        >
          <Disc3 className="w-3.5 h-3.5 text-[var(--spotify-green)]" aria-hidden="true" />
          <span>Tune 5-Band Equalizer</span>
        </button>
      </div>
    </div>
  );
};
