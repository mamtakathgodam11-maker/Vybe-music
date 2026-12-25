import React from 'react';
import {
  CheckCircle2,
  CloudOff,
  Download,
  ListMusic,
  Pause,
  Play,
  Plus,
  RefreshCw,
  UserRound,
} from 'lucide-react';
import type {
  AlbumCollection,
  CatalogLanguage,
  HomeFeedData,
  NavDestination,
  Playlist,
  RemoteArtistSummary,
  RemotePlaylistSummary,
  Track,
} from '../../types/music';
import { CoverArt } from '../CoverArt';
import { TrackRow } from '../TrackRow';
import { PencilVisualizer } from '../PencilVisualizer';
import { isTrackPlayable } from '../../utils/playerLogic';

interface HomeViewProps {
  homeFeed: HomeFeedData | null;
  feedLoading: boolean;
  feedError: string | null;
  catalogLanguage: CatalogLanguage;
  onChangeLanguage: (lang: CatalogLanguage) => void;
  onRetryFeed: () => void;
  fallbackAlbums: AlbumCollection[];
  fallbackTracks: Track[];
  recentTracks: Track[];
  popularArtists: RemoteArtistSummary[];
  playlists: Playlist[];
  currentTrack: Track | null;
  isPlaying: boolean;
  visualizerEnabled: boolean;
  likedIds: ReadonlySet<string>;
  downloadedIds: ReadonlySet<string>;
  downloadingIds: ReadonlySet<string>;
  offlineMode: boolean;
  queueOpen: boolean;
  onNavigate: (dest: NavDestination) => void;
  onOpenCreatePlaylist: () => void;
  onPlayTrack: (track: Track, contextTracks: Track[]) => void;
  onPlayAlbum: (album: AlbumCollection) => void;
  onPlayRemotePlaylist: (playlist: RemotePlaylistSummary) => void;
  onDownloadTracks: (tracks: Track[]) => void;
  onToggleLike: (trackId: string) => void;
  onToggleDownload: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (playlistId: string, trackId: string) => void;
}

const LANGUAGE_TABS: { id: CatalogLanguage; label: string }[] = [
  { id: 'english,hindi', label: 'All Mix' },
  { id: 'english', label: 'Global English' },
  { id: 'hindi', label: 'Hindi & Bollywood' },
  { id: 'punjabi', label: 'Punjabi' },
];

export const HomeView: React.FC<HomeViewProps> = ({
  homeFeed,
  feedLoading,
  feedError,
  catalogLanguage,
  onChangeLanguage,
  onRetryFeed,
  fallbackAlbums,
  fallbackTracks,
  recentTracks,
  popularArtists,
  playlists,
  currentTrack,
  isPlaying,
  visualizerEnabled,
  likedIds,
  downloadedIds,
  downloadingIds,
  offlineMode,
  queueOpen,
  onNavigate,
  onOpenCreatePlaylist,
  onPlayTrack,
  onPlayAlbum,
  onPlayRemotePlaylist,
  onDownloadTracks,
  onToggleLike,
  onToggleDownload,
  onAddToQueue,
  onAddToPlaylist,
}) => {
  const hasLiveFeed =
    !offlineMode &&
    homeFeed !== null &&
    (homeFeed.trendingSongs.length > 0 || homeFeed.charts.length > 0);

  const trendingSongs = hasLiveFeed ? homeFeed.trendingSongs : fallbackTracks;
  const featuredCharts = hasLiveFeed ? homeFeed.charts.slice(0, 6) : [];
  const featuredAlbums =
    hasLiveFeed && homeFeed.albums.length > 0 ? homeFeed.albums : fallbackAlbums;
  const editorialPlaylists = hasLiveFeed ? homeFeed.playlists.slice(0, 6) : [];
  const newReleases = hasLiveFeed ? homeFeed.newReleases.slice(0, 6) : [];

  const spotlightTrack = trendingSongs[0] ?? null;
  const spotlightChart = featuredCharts[0] ?? null;

  const spotlightPlaying =
    isPlaying &&
    currentTrack !== null &&
    (spotlightTrack ? currentTrack.id === spotlightTrack.id : false);

  const spotlightTopTracks = trendingSongs.slice(0, 5);
  const spotlightSaved =
    spotlightTopTracks.length > 0 && spotlightTopTracks.every((t) => downloadedIds.has(t.id));

  const madeForYouItems = featuredCharts.length > 0 ? featuredCharts : editorialPlaylists;
  const dailyMixItems =
    editorialPlaylists.length > 0
      ? editorialPlaylists
      : featuredCharts.slice(0, 6);

  const cardGridCols = queueOpen
    ? 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-6'
    : 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-6';

  return (
    <div className="space-y-9 pb-12 animate-sketch-reveal">
      {/* Category Filter Pills */}
      {!offlineMode && (
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div
            role="group"
            aria-label="Music catalog region"
            className="flex items-center gap-2 flex-wrap"
          >
            {LANGUAGE_TABS.map((tab) => {
              const active = catalogLanguage === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeLanguage(tab.id)}
                  aria-pressed={active}
                  className={`sketch-pill px-4 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)] border-[var(--text-primary)]'
                      : 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {feedError && (
            <button
              type="button"
              onClick={onRetryFeed}
              className="sketch-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[var(--pencil-orange-soft)] text-[var(--pencil-orange)] text-xs font-bold"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry live catalog</span>
            </button>
          )}
        </div>
      )}

      {/* 1. MADE FOR YOU — Spotify Quick-Pick 2x3 Banner Strip */}
      {madeForYouItems.length > 0 && (
        <section aria-labelledby="made-for-you-heading">
          <div className="flex items-baseline justify-between mb-3.5">
            <h2
              id="made-for-you-heading"
              className="font-display text-2xl font-extrabold tracking-tight text-[var(--text-primary)]"
            >
              Made For You
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ type: 'playlists' })}
              className="text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
            >
              Show all
            </button>
          </div>

          <div
            className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${
              queueOpen ? '2xl:grid-cols-3' : 'lg:grid-cols-3'
            }`}
          >
            {madeForYouItems.slice(0, 6).map((chart) => (
              <div
                key={chart.id}
                className="group relative spotify-card flex items-center overflow-hidden min-h-[64px]"
              >
                <button
                  type="button"
                  onClick={() =>
                    onNavigate({
                      type: 'remote-playlist',
                      playlistId: chart.id,
                      playlistMeta: chart,
                    })
                  }
                  className="flex items-center gap-3.5 min-w-0 flex-1 pr-14 text-left"
                >
                  <CoverArt
                    src={chart.coverUrl}
                    alt={`${chart.title} artwork`}
                    size="sm"
                    className="w-16 h-16 shrink-0"
                  />
                  <div className="min-w-0 py-1.5">
                    <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                      {chart.title}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                      {chart.subtitle}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onPlayRemotePlaylist(chart)}
                  aria-label={`Play ${chart.title}`}
                  className="sketch-btn absolute right-3 w-10 h-10 bg-[var(--spotify-green)] text-[var(--text-on-accent)] flex items-center justify-center opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 focus-visible:opacity-100 transition-all duration-200"
                >
                  <Play className="w-4 h-4 fill-current translate-x-[1px]" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 2. FEATURED SPOTLIGHT BANNER */}
      {feedLoading && !homeFeed && !offlineMode ? (
        <div
          className="spotify-panel bg-[var(--bg-surface-2)] p-6 md:p-7 animate-pulse flex flex-col md:flex-row gap-6"
          aria-busy="true"
          aria-label="Loading featured spotlight"
        >
          <div className="w-36 h-36 md:w-44 md:h-44 rounded-lg bg-[var(--bg-elevated)] shrink-0" />
          <div className="flex-1 space-y-3 py-2">
            <div className="h-4 w-36 rounded bg-[var(--bg-elevated)]" />
            <div className="h-10 w-72 rounded bg-[var(--bg-elevated)]" />
            <div className="h-4 w-full max-w-lg rounded bg-[var(--bg-elevated)]" />
            <div className="pt-3 flex gap-3">
              <div className="h-10 w-32 rounded-full bg-[var(--bg-elevated)]" />
              <div className="h-10 w-40 rounded-full bg-[var(--bg-elevated)]" />
            </div>
          </div>
        </div>
      ) : (
        <section
          aria-label="Featured spotlight"
          className="relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-5 md:p-7"
          style={{
            backgroundImage:
              'linear-gradient(125deg, color-mix(in srgb, var(--spotify-green) 18%, transparent) 0%, transparent 58%)',
          }}
        >
          <div className="relative flex flex-col md:flex-row md:items-center gap-6 md:gap-8">
            <div className="shrink-0 self-start md:self-center">
              <CoverArt
                src={spotlightChart?.coverUrl ?? spotlightTrack?.coverUrl ?? '/vybe-logo.png?v=6'}
                alt={
                  spotlightChart
                    ? `${spotlightChart.title} cover`
                    : spotlightTrack
                      ? `${spotlightTrack.title} cover`
                      : 'Vybe Music'
                }
                size="lg"
                className="w-36 h-36 md:w-44 md:h-44 rounded-lg shadow-xl"
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="brutal-stamp">
                  {offlineMode ? 'Offline Library · On Device' : 'Featured Pick · Ad-Free'}
                </span>
                <PencilVisualizer
                  isPlaying={isPlaying}
                  enabled={visualizerEnabled}
                  bars={8}
                  heightClass="h-4"
                  barWidthClass="w-[3px]"
                />
              </div>

              <h1 className="mt-2 font-display text-3xl md:text-5xl font-extrabold tracking-tight text-[var(--text-primary)] leading-[1.06]">
                {spotlightChart ? spotlightChart.title : spotlightTrack?.title ?? 'Vybe Music'}
              </h1>

              <p className="mt-2.5 text-sm text-[var(--text-secondary)] max-w-2xl leading-relaxed">
                {offlineMode
                  ? 'Streaming is paused. Enjoy your saved offline tracks without internet or toggle back online anytime.'
                  : spotlightTrack
                    ? `Featuring "${spotlightTrack.title}" by ${spotlightTrack.artist} alongside ${Math.max(
                        1,
                        trendingSongs.length - 1
                      )} full-length tracks ready to stream or save offline.`
                    : 'Stream millions of full-length songs free with zero ads, or save any song for offline playback.'}
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (spotlightChart && !offlineMode) {
                      onPlayRemotePlaylist(spotlightChart);
                    } else if (spotlightTrack) {
                      onPlayTrack(spotlightTrack, trendingSongs);
                    }
                  }}
                  className="sketch-btn inline-flex items-center gap-2 px-6 py-2.5 bg-[var(--spotify-green)] text-sm font-bold text-[var(--text-on-accent)] whitespace-nowrap shrink-0"
                >
                  {spotlightPlaying ? (
                    <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                  ) : (
                    <Play className="w-4 h-4 fill-current translate-x-[1px]" aria-hidden="true" />
                  )}
                  <span>{spotlightPlaying ? 'Pause' : 'Play'}</span>
                </button>

                {!offlineMode && spotlightTopTracks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onDownloadTracks(spotlightTopTracks)}
                    className="sketch-pill inline-flex items-center gap-2 px-4 py-2.5 bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-bold text-[var(--text-primary)] whitespace-nowrap shrink-0"
                  >
                    {spotlightSaved ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-[var(--spotify-green)]" aria-hidden="true" />
                        <span>Top 5 Saved Offline</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4" aria-hidden="true" />
                        <span>Save Top 5 Offline</span>
                      </>
                    )}
                  </button>
                )}

                {spotlightChart && !offlineMode ? (
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({
                        type: 'remote-playlist',
                        playlistId: spotlightChart.id,
                        playlistMeta: spotlightChart,
                      })
                    }
                    className="px-2 py-2 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline whitespace-nowrap shrink-0"
                  >
                    Open playlist
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate({ type: 'offline' })}
                    className="px-2 py-2 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline whitespace-nowrap shrink-0"
                  >
                    Open offline library
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 3. CONTINUE LISTENING / RECENTLY PLAYED */}
      {recentTracks.length > 0 && (
        <section aria-labelledby="continue-listening-heading">
          <div className="flex items-baseline justify-between mb-3.5">
            <h2
              id="continue-listening-heading"
              className="font-display text-2xl font-extrabold tracking-tight text-[var(--text-primary)]"
            >
              Recently Played · Continue Listening
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ type: 'recent' })}
              className="text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
            >
              Show all
            </button>
          </div>

          <div className={`grid gap-4 ${cardGridCols}`}>
            {recentTracks.slice(0, 6).map((track) => {
              const isCurrent = currentTrack?.id === track.id;
              const isTrackPlaying = isCurrent && isPlaying;
              return (
                <div key={track.id} className="group spotify-card p-3 flex flex-col">
                  <div className="relative aspect-square rounded-md overflow-hidden bg-[var(--bg-elevated)] mb-3">
                    <CoverArt
                      src={track.coverUrl}
                      alt={`${track.title} by ${track.artist}`}
                      size="md"
                      className="w-full h-full"
                    />
                    <button
                      type="button"
                      onClick={() => onPlayTrack(track, recentTracks)}
                      aria-label={isTrackPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                      className={`sketch-btn absolute right-2 bottom-2 w-11 h-11 bg-[var(--spotify-green)] text-[var(--text-on-accent)] flex items-center justify-center transition-all duration-200 focus-visible:opacity-100 ${
                        isCurrent
                          ? 'opacity-100 translate-y-0'
                          : 'opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0'
                      }`}
                    >
                      {isTrackPlaying ? (
                        <Pause className="w-5 h-5 fill-current" aria-hidden="true" />
                      ) : (
                        <Play className="w-5 h-5 fill-current translate-x-[1px]" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPlayTrack(track, recentTracks)}
                    className="text-left min-w-0 flex-1"
                  >
                    <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                      {track.title}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                      {track.artist}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. DAILY MIX */}
      {dailyMixItems.length > 0 && (
        <section aria-labelledby="daily-mix-heading">
          <div className="flex items-baseline justify-between mb-3.5">
            <h2
              id="daily-mix-heading"
              className="font-display text-2xl font-extrabold tracking-tight text-[var(--text-primary)]"
            >
              Daily Mix
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ type: 'playlists' })}
              className="text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
            >
              Show all
            </button>
          </div>

          <div className={`grid gap-4 ${cardGridCols}`}>
            {dailyMixItems.slice(0, 6).map((mix, idx) => (
              <div key={`mix-${mix.id}`} className="group spotify-card p-3 flex flex-col">
                <div className="relative mb-3">
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({
                        type: 'remote-playlist',
                        playlistId: mix.id,
                        playlistMeta: mix,
                      })
                    }
                    className="block w-full rounded-md overflow-hidden"
                    aria-label={`Open Daily Mix ${idx + 1}: ${mix.title}`}
                  >
                    <CoverArt
                      src={mix.coverUrl}
                      alt={mix.title}
                      size="md"
                      className="w-full aspect-square"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlayRemotePlaylist(mix)}
                    aria-label={`Play ${mix.title}`}
                    className="sketch-btn absolute bottom-2 right-2 w-11 h-11 bg-[var(--spotify-green)] text-[var(--text-on-accent)] flex items-center justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 focus-visible:opacity-100 transition-all duration-200"
                  >
                    <Play className="w-5 h-5 fill-current translate-x-[1px]" aria-hidden="true" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onNavigate({
                      type: 'remote-playlist',
                      playlistId: mix.id,
                      playlistMeta: mix,
                    })
                  }
                  className="text-left min-w-0"
                >
                  <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                    Daily Mix 0{idx + 1} · {mix.title}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                    {mix.subtitle}
                  </div>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 5. TRENDING SONGS */}
      <section aria-labelledby="trending-tracks-heading">
        <div className="flex items-baseline justify-between mb-3.5">
          <h2
            id="trending-tracks-heading"
            className="font-display text-2xl font-extrabold tracking-tight text-[var(--text-primary)]"
          >
            Trending Songs
          </h2>
          <button
            type="button"
            onClick={() => onNavigate({ type: 'search' })}
            className="text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
          >
            Show all
          </button>
        </div>

        {offlineMode && downloadedIds.size === 0 && (
          <div className="mb-4 spotify-panel bg-[var(--pencil-yellow-soft)] border-[var(--pencil-yellow)] p-4 flex items-center gap-3 text-xs font-semibold text-[var(--text-primary)]">
            <CloudOff className="w-4 h-4 shrink-0 text-[var(--pencil-yellow)]" aria-hidden="true" />
            <span>
              You are in Offline Mode with no downloaded tracks yet. Disable Offline Mode to search and download songs.
            </span>
          </div>
        )}

        <div className="spotify-panel p-2">
          <div className="border-b border-[var(--border-subtle)] px-3 pb-2 mb-1.5 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <span className="w-8 text-center">#</span>
            <span className="flex-1">Title</span>
            <span className="hidden lg:block w-44">Album</span>
            <span className="hidden xl:block w-20 text-right">Plays</span>
            <span className="w-[144px] sm:w-[190px] text-right pr-10">Time</span>
          </div>

          {feedLoading && !homeFeed && !offlineMode ? (
            <div className="space-y-1.5 py-2 px-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-14 rounded-md bg-[var(--bg-elevated)] animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="space-y-0.5">
              {trendingSongs.slice(0, 10).map((track, idx) => (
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
                  showAlbum
                  showPlays
                  onPlay={(t) => onPlayTrack(t, trendingSongs)}
                  onToggleLike={onToggleLike}
                  onToggleDownload={onToggleDownload}
                  onAddToQueue={onAddToQueue}
                  onAddToPlaylist={onAddToPlaylist}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 6. NEW RELEASES */}
      {newReleases.length > 0 && (
        <section aria-labelledby="new-releases-heading">
          <div className="flex items-baseline justify-between mb-3.5">
            <h2
              id="new-releases-heading"
              className="font-display text-2xl font-extrabold tracking-tight text-[var(--text-primary)]"
            >
              New Releases
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ type: 'search' })}
              className="text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
            >
              Explore more
            </button>
          </div>

          <div className={`grid gap-4 ${cardGridCols}`}>
            {newReleases.map((track) => {
              const isCurrent = currentTrack?.id === track.id;
              const isTrackPlaying = isCurrent && isPlaying;
              return (
                <div key={`nr-${track.id}`} className="group spotify-card p-3 flex flex-col">
                  <div className="relative aspect-square rounded-md overflow-hidden bg-[var(--bg-elevated)] mb-3">
                    <CoverArt
                      src={track.coverUrl}
                      alt={`${track.title} by ${track.artist}`}
                      size="md"
                      className="w-full h-full"
                    />
                    <button
                      type="button"
                      onClick={() => onPlayTrack(track, newReleases)}
                      aria-label={isTrackPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                      className={`sketch-btn absolute right-2 bottom-2 w-11 h-11 bg-[var(--spotify-green)] text-[var(--text-on-accent)] flex items-center justify-center transition-all duration-200 focus-visible:opacity-100 ${
                        isCurrent
                          ? 'opacity-100 translate-y-0'
                          : 'opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0'
                      }`}
                    >
                      {isTrackPlaying ? (
                        <Pause className="w-5 h-5 fill-current" aria-hidden="true" />
                      ) : (
                        <Play className="w-5 h-5 fill-current translate-x-[1px]" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPlayTrack(track, newReleases)}
                    className="text-left min-w-0 flex-1"
                  >
                    <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                      {track.title}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                      {track.artist}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 7. POPULAR ARTISTS */}
      {popularArtists.length > 0 && (
        <section aria-labelledby="popular-artists-heading">
          <div className="flex items-baseline justify-between mb-3.5">
            <h2
              id="popular-artists-heading"
              className="font-display text-2xl font-extrabold tracking-tight text-[var(--text-primary)]"
            >
              Popular Artists
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ type: 'artists' })}
              className="text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
            >
              Show all
            </button>
          </div>

          <div className={`grid gap-4 ${cardGridCols}`}>
            {popularArtists.slice(0, 6).map((artist) => (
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
                className="group spotify-card p-3.5 flex flex-col items-center text-center"
              >
                <div className="w-24 h-24 rounded-full overflow-hidden bg-[var(--bg-elevated)] shadow-md flex items-center justify-center shrink-0">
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
                    <UserRound className="w-10 h-10 text-[var(--text-muted)]" aria-hidden="true" />
                  )}
                </div>
                <div className="mt-3 text-sm font-bold text-[var(--text-primary)] truncate w-full">
                  {artist.name}
                </div>
                <div className="text-xs text-[var(--text-secondary)] truncate w-full mt-0.5">
                  Artist
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 8. RECOMMENDED ALBUMS */}
      {featuredAlbums.length > 0 && (
        <section aria-labelledby="recommended-albums-heading">
          <div className="flex items-baseline justify-between mb-3.5">
            <h2
              id="recommended-albums-heading"
              className="font-display text-2xl font-extrabold tracking-tight text-[var(--text-primary)]"
            >
              Recommended Albums
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ type: 'albums' })}
              className="text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
            >
              Show all
            </button>
          </div>

          <div className={`grid gap-4 ${cardGridCols}`}>
            {featuredAlbums.slice(0, 6).map((album) => {
              const albumActive = currentTrack?.albumId === album.id && isPlaying;
              return (
                <div key={`card-${album.id}`} className="group spotify-card p-3 flex flex-col">
                  <div className="relative">
                    <button
                      type="button"
                      aria-label={`Open ${album.title} album`}
                      onClick={() =>
                        onNavigate({ type: 'album', albumId: album.id, albumMeta: album })
                      }
                      className="block w-full text-left rounded-md overflow-hidden"
                    >
                      <CoverArt
                        src={album.coverUrl}
                        alt={`${album.title} album cover`}
                        scaleCrop={album.coverScale}
                        accentHex={album.accentHex}
                        size="md"
                        className="w-full aspect-square"
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => onPlayAlbum(album)}
                      aria-label={albumActive ? `Pause ${album.title}` : `Play ${album.title}`}
                      className={`sketch-btn absolute bottom-2 right-2 w-11 h-11 bg-[var(--spotify-green)] text-[var(--text-on-accent)] flex items-center justify-center transition-all duration-200 focus-visible:opacity-100 ${
                        albumActive
                          ? 'opacity-100 translate-y-0'
                          : 'opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0'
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
                    <div className="mt-0.5 text-xs text-[var(--text-secondary)] truncate">
                      {album.artist} · {album.year}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 9. YOUR PLAYLISTS */}
      <section aria-labelledby="your-playlists-home-heading">
        <div className="flex items-baseline justify-between mb-3.5">
          <h2
            id="your-playlists-home-heading"
            className="font-display text-2xl font-extrabold tracking-tight text-[var(--text-primary)]"
          >
            Your Playlists
          </h2>
          <button
            type="button"
            onClick={onOpenCreatePlaylist}
            className="text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Create Playlist</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          <button
            type="button"
            onClick={onOpenCreatePlaylist}
            className="spotify-card p-4 flex flex-col items-center justify-center text-center min-h-[180px] group border border-dashed border-[var(--border-sketch-strong)]"
          >
            <div className="w-12 h-12 rounded-full flex items-center justify-center bg-[var(--spotify-green)] text-[var(--text-on-accent)] transition-transform group-hover:scale-105">
              <Plus className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="mt-3 text-sm font-bold text-[var(--text-primary)]">
              New Playlist
            </div>
            <div className="text-xs text-[var(--text-secondary)] mt-0.5">
              Start a fresh mix
            </div>
          </button>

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
              <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5 inline-flex items-center gap-1">
                <ListMusic className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{pl.trackIds.length} songs</span>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
