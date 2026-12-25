import React from 'react';
import { Clock, Disc3, ListMusic, Pause, Play, Plus, Search, UserRound } from 'lucide-react';
import type {
  AlbumCollection,
  NavDestination,
  Playlist,
  RemoteArtistSummary,
  RemotePlaylistSummary,
  Track,
} from '../../types/music';
import { CoverArt } from '../CoverArt';
import { TrackRow } from '../TrackRow';
import { isTrackPlayable } from '../../utils/playerLogic';

interface BrowseGridViewProps {
  kind: 'playlists' | 'recent' | 'artists' | 'albums';
  playlists: Playlist[];
  editorialPlaylists: RemotePlaylistSummary[];
  recentTracks: Track[];
  artists: RemoteArtistSummary[];
  albums: AlbumCollection[];
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: ReadonlySet<string>;
  downloadedIds: ReadonlySet<string>;
  downloadingIds: ReadonlySet<string>;
  offlineMode: boolean;
  onNavigate: (dest: NavDestination) => void;
  onOpenCreatePlaylist: () => void;
  onPlayTrack: (track: Track, contextTracks: Track[]) => void;
  onPlayAlbum: (album: AlbumCollection) => void;
  onPlayRemotePlaylist: (pl: RemotePlaylistSummary) => void;
  onToggleLike: (trackId: string) => void;
  onToggleDownload: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (playlistId: string, trackId: string) => void;
}

export const BrowseGridView: React.FC<BrowseGridViewProps> = ({
  kind,
  playlists,
  editorialPlaylists,
  recentTracks,
  artists,
  albums,
  currentTrack,
  isPlaying,
  likedIds,
  downloadedIds,
  downloadingIds,
  offlineMode,
  onNavigate,
  onOpenCreatePlaylist,
  onPlayTrack,
  onPlayAlbum,
  onPlayRemotePlaylist,
  onToggleLike,
  onToggleDownload,
  onAddToQueue,
  onAddToPlaylist,
}) => {
  if (kind === 'recent') {
    return (
      <div className="space-y-7 pb-12 animate-sketch-reveal">
        <section className="spotify-panel bg-[var(--bg-surface-2)] p-6 md:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--spotify-green)]">
              Listening History
            </span>
            <h1 className="mt-1 font-display text-3xl md:text-4xl font-extrabold tracking-tight text-[var(--text-primary)]">
              Recently Played
            </h1>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
              Pick right back up where you left off.
            </p>
          </div>
          {recentTracks.length > 0 && (
            <button
              type="button"
              onClick={() => onPlayTrack(recentTracks[0], recentTracks)}
              className="sketch-btn inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold bg-[var(--spotify-green)] text-[var(--text-on-accent)] self-start sm:self-auto"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>Resume Recent</span>
            </button>
          )}
        </section>

        {recentTracks.length === 0 ? (
          <div className="spotify-panel p-10 text-center">
            <Clock className="w-9 h-9 mx-auto mb-3 text-[var(--spotify-green)]" aria-hidden="true" />
            <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
              No recent songs yet
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)] max-w-md mx-auto">
              Start playing any track from Home or Search and it will appear right here automatically.
            </p>
            <button
              type="button"
              onClick={() => onNavigate({ type: 'home' })}
              className="mt-5 sketch-btn px-5 py-2.5 text-xs font-bold bg-[var(--spotify-green)] text-[var(--text-on-accent)]"
            >
              Explore Home
            </button>
          </div>
        ) : (
          <div className="spotify-panel p-2 space-y-0.5">
            {recentTracks.map((track, idx) => (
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
                onPlay={(t) => onPlayTrack(t, recentTracks)}
                onToggleLike={onToggleLike}
                onToggleDownload={onToggleDownload}
                onAddToQueue={onAddToQueue}
                onAddToPlaylist={onAddToPlaylist}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  if (kind === 'playlists') {
    return (
      <div className="space-y-8 pb-12 animate-sketch-reveal">
        <section className="spotify-panel bg-[var(--bg-surface-2)] p-6 md:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--spotify-green)]">
              Mixes &amp; Curated Charts
            </span>
            <h1 className="mt-1 font-display text-3xl md:text-4xl font-extrabold tracking-tight text-[var(--text-primary)]">
              Playlists
            </h1>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
              Your personal playlists alongside curated global mixes.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCreatePlaylist}
            className="sketch-btn inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold bg-[var(--spotify-green)] text-[var(--text-on-accent)] self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>New Playlist</span>
          </button>
        </section>

        <section>
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)] mb-4">
            Your Playlists ({playlists.length})
          </h2>
          {playlists.length === 0 ? (
            <div className="spotify-panel p-8 text-center">
              <ListMusic className="w-8 h-8 mx-auto mb-2 text-[var(--spotify-green)]" aria-hidden="true" />
              <p className="text-sm text-[var(--text-secondary)]">
                You haven&apos;t created a playlist yet. Click &ldquo;New Playlist&rdquo; to start one.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {playlists.map((pl) => (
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

        {editorialPlaylists.length > 0 && (
          <section>
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)] mb-4">
              Featured Global Playlists
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {editorialPlaylists.map((pl) => (
                <div key={pl.id} className="group spotify-card p-3 flex flex-col">
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate({
                          type: 'remote-playlist',
                          playlistId: pl.id,
                          playlistMeta: pl,
                        })
                      }
                      className="block w-full"
                    >
                      <CoverArt
                        src={pl.coverUrl}
                        alt={pl.title}
                        size="md"
                        className="w-full aspect-square rounded-md"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onPlayRemotePlaylist(pl)}
                      aria-label={`Play ${pl.title}`}
                      className="sketch-btn absolute bottom-2 right-2 w-11 h-11 bg-[var(--spotify-green)] text-[var(--text-on-accent)] flex items-center justify-center opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0 focus-visible:opacity-100 transition-all duration-200"
                    >
                      <Play className="w-5 h-5 fill-current translate-x-[1px]" aria-hidden="true" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({
                        type: 'remote-playlist',
                        playlistId: pl.id,
                        playlistMeta: pl,
                      })
                    }
                    className="mt-3 text-left"
                  >
                    <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                      {pl.title}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                      {pl.subtitle}
                    </div>
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  if (kind === 'artists') {
    return (
      <div className="space-y-7 pb-12 animate-sketch-reveal">
        <section className="spotify-panel bg-[var(--bg-surface-2)] p-6 md:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--spotify-green)]">
              Featured Creators
            </span>
            <h1 className="mt-1 font-display text-3xl md:text-4xl font-extrabold tracking-tight text-[var(--text-primary)]">
              Artists
            </h1>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
              Tap any artist to open their full discography or search for any creator worldwide.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ type: 'search' })}
            className="sketch-btn inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold bg-[var(--spotify-green)] text-[var(--text-on-accent)] self-start sm:self-auto"
          >
            <Search className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Find Any Artist</span>
          </button>
        </section>

        {artists.length === 0 ? (
          <div className="spotify-panel p-10 text-center">
            <UserRound className="w-9 h-9 mx-auto mb-3 text-[var(--spotify-green)]" aria-hidden="true" />
            <p className="font-display text-2xl font-bold text-[var(--text-primary)]">
              Discover artists in Search
            </p>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Go online or search your favorite singer to explore their full discography.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {artists.map((artist) => (
              <button
                key={`${artist.id}-${artist.name}`}
                type="button"
                onClick={() => {
                  if (artist.id.startsWith('search-artist-')) {
                    onNavigate({ type: 'search', initialQuery: artist.name });
                  } else {
                    onNavigate({
                      type: 'artist',
                      artistId: artist.id,
                      artistMeta: artist,
                    });
                  }
                }}
                className="group spotify-card p-4 flex flex-col items-center text-center"
              >
                <div className="w-24 h-24 rounded-full overflow-hidden shadow-md flex items-center justify-center bg-[var(--bg-elevated)] shrink-0">
                  {artist.coverUrl ? (
                    <img
                      src={artist.coverUrl}
                      alt={artist.name}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  ) : (
                    <UserRound className="w-9 h-9 text-[var(--text-muted)]" aria-hidden="true" />
                  )}
                </div>
                <div className="mt-3 text-sm font-bold text-[var(--text-primary)] truncate w-full">
                  {artist.name}
                </div>
                <div className="text-xs text-[var(--text-secondary)] truncate w-full mt-0.5">
                  {artist.role}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-7 pb-12 animate-sketch-reveal">
      <section className="spotify-panel bg-[var(--bg-surface-2)] p-6 md:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--spotify-green)]">
            Album Releases
          </span>
          <h1 className="mt-1 font-display text-3xl md:text-4xl font-extrabold tracking-tight text-[var(--text-primary)]">
            Albums
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            Recommended albums and fresh global releases ready to play front to back.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate({ type: 'search' })}
          className="sketch-btn inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold bg-[var(--spotify-green)] text-[var(--text-on-accent)] self-start sm:self-auto"
        >
          <Search className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Search Albums</span>
        </button>
      </section>

      {albums.length === 0 ? (
        <div className="spotify-panel p-10 text-center">
          <Disc3 className="w-9 h-9 mx-auto mb-3 text-[var(--spotify-green)]" aria-hidden="true" />
          <p className="font-display text-2xl font-bold text-[var(--text-primary)]">
            No albums loaded yet
          </p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Go online or search for any album title to browse full tracklists.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {albums.map((album) => {
            const albumActive = currentTrack?.albumId === album.id && isPlaying;
            return (
              <div key={album.id} className="group spotify-card p-3 flex flex-col">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({ type: 'album', albumId: album.id, albumMeta: album })
                    }
                    className="block w-full"
                    aria-label={`Open ${album.title} album`}
                  >
                    <CoverArt
                      src={album.coverUrl}
                      alt={`${album.title} cover`}
                      scaleCrop={album.coverScale}
                      accentHex={album.accentHex}
                      size="md"
                      className="w-full aspect-square rounded-md"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlayAlbum(album)}
                    aria-label={albumActive ? `Pause ${album.title}` : `Play ${album.title}`}
                    className={`sketch-btn absolute bottom-2 right-2 w-11 h-11 bg-[var(--spotify-green)] text-[var(--text-on-accent)] flex items-center justify-center transition-all duration-200 focus-visible:opacity-100 ${
                      albumActive
                        ? 'opacity-100 translate-y-0'
                        : 'opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0'
                    }`}
                  >
                    {albumActive ? (
                      <Pause className="w-5 h-5 fill-current" aria-hidden="true" />
                    ) : (
                      <Play className="w-5 h-5 fill-current translate-x-[1px]" aria-hidden="true" />
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onNavigate({ type: 'album', albumId: album.id, albumMeta: album })
                  }
                  className="mt-3 text-left"
                >
                  <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                    {album.title}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                    {album.artist} · {album.year}
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
