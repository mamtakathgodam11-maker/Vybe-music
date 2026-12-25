import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CloudOff,
  Download,
  Heart,
  Mic,
  Pause,
  Play,
  Plus,
  Quote,
  Search,
  Sparkles,
  TrendingUp,
  UserRound,
  X,
} from 'lucide-react';
import type {
  AlbumCollection,
  NavDestination,
  Playlist,
  RemoteArtistSummary,
  RemotePlaylistSummary,
  SearchFilterTab,
  SearchResultsBundle,
  Track,
} from '../../types/music';
import {
  BROWSE_CATEGORIES,
  SPOTIFY_TOP_SEARCH_TERMS,
  fetchMoreSearchSongs,
  isRemixOrAlternateVersion,
  pickSpotifyTopResult,
  searchAllMusic,
  searchByLyrics,
  type LyricSearchMatch,
} from '../../services/musicCatalogApi';
import { CoverArt } from '../CoverArt';
import { TrackRow } from '../TrackRow';
import { filterTracks, formatTime, isTrackPlayable } from '../../utils/playerLogic';

interface SearchViewProps {
  query: string;
  onQueryChange: (q: string) => void;
  searchMode?: 'all' | 'lyrics';
  onSearchModeChange?: (mode: 'all' | 'lyrics') => void;
  onOpenLyricsMic?: (autoListen?: boolean) => void;
  recentSearches: string[];
  onRecordSearch: (q: string) => void;
  onRemoveRecentSearch: (q: string) => void;
  topSearchedTracks?: Track[];
  offlineTracks: Track[];
  playlists: Playlist[];
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: ReadonlySet<string>;
  downloadedIds: ReadonlySet<string>;
  downloadingIds: ReadonlySet<string>;
  offlineMode: boolean;
  browserOnline: boolean;
  onNavigate: (dest: NavDestination) => void;
  onPlayTrack: (track: Track, contextTracks: Track[]) => void;
  onPlayAlbum: (album: AlbumCollection) => void;
  onPlayRemotePlaylist: (playlist: RemotePlaylistSummary) => void;
  onToggleLike: (trackId: string) => void;
  onToggleDownload: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (playlistId: string, trackId: string) => void;
  onRegisterDiscoveredTracks: (tracks: Track[]) => void;
}

const VERSION_MODIFIERS = [
  { label: 'Remix', suffix: 'remix' },
  { label: 'Slowed & Reverb', suffix: 'slowed reverb' },
  { label: 'Acoustic', suffix: 'acoustic' },
  { label: 'Live', suffix: 'live' },
  { label: 'Lo-Fi', suffix: 'lofi' },
  { label: 'Instrumental', suffix: 'instrumental' },
];

const LYRIC_EXAMPLE_PROMPTS = [
  "I've been tryna call",
  'Kesariya tera ishq hai piya',
  'All the stars are closer',
  'Shape of you',
  'Tum hi ho',
];

const EMPTY_BUNDLE: SearchResultsBundle = {
  songs: [],
  albums: [],
  playlists: [],
  artists: [],
  totalSongs: 0,
  page: 1,
  hasMoreSongs: false,
};

export const SearchView: React.FC<SearchViewProps> = ({
  query,
  onQueryChange,
  searchMode = 'all',
  onSearchModeChange,
  onOpenLyricsMic,
  recentSearches,
  onRecordSearch,
  onRemoveRecentSearch,
  topSearchedTracks = [],
  offlineTracks,
  playlists,
  currentTrack,
  isPlaying,
  likedIds,
  downloadedIds,
  downloadingIds,
  offlineMode,
  browserOnline,
  onNavigate,
  onPlayTrack,
  onPlayAlbum,
  onPlayRemotePlaylist,
  onToggleLike,
  onToggleDownload,
  onAddToQueue,
  onAddToPlaylist,
  onRegisterDiscoveredTracks,
}) => {
  const [results, setResults] = useState<SearchResultsBundle>(EMPTY_BUNDLE);
  const [lyricMatches, setLyricMatches] = useState<LyricSearchMatch[]>([]);
  const [activeTab, setActiveTab] = useState<SearchFilterTab>('all');
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [heartAnimId, setHeartAnimId] = useState<string | null>(null);

  const trimmed = query.trim();
  const offlineMatches = filterTracks(offlineTracks, trimmed, 'All');

  useEffect(() => {
    setActiveTab('all');
  }, [trimmed, searchMode]);

  // Catalog or Lyrics Search Effect
  useEffect(() => {
    if (offlineMode || !browserOnline || trimmed.length < 2) {
      setResults(EMPTY_BUNDLE);
      setLyricMatches([]);
      setLoading(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const timer = window.setTimeout(async () => {
      try {
        if (searchMode === 'lyrics') {
          const resp = await searchByLyrics(trimmed, controller.signal);
          setLyricMatches(resp.matches);
          const playableSongs = resp.matches.map((m) => m.track);
          if (playableSongs.length > 0) {
            onRegisterDiscoveredTracks(playableSongs);
            onRecordSearch(trimmed);
          }
        } else {
          const bundle = await searchAllMusic(trimmed, controller.signal);
          setResults(bundle);
          if (bundle.songs.length > 0) {
            onRegisterDiscoveredTracks(bundle.songs);
            onRecordSearch(trimmed);
          }
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setResults(EMPTY_BUNDLE);
          setLyricMatches([]);
          setError('Unable to reach the catalog right now. Please try again in a moment.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, searchMode, offlineMode, browserOnline, onRegisterDiscoveredTracks, onRecordSearch]);

  const remixTracks = useMemo(
    () => results.songs.filter((t) => isRemixOrAlternateVersion(t)),
    [results.songs]
  );

  const lyricTracksPool = useMemo(() => lyricMatches.map((m) => m.track), [lyricMatches]);

  const handleLoadMoreSongs = async () => {
    if (loadingMore || !results.hasMoreSongs || trimmed.length < 2) return;
    setLoadingMore(true);
    try {
      const next = await fetchMoreSearchSongs(trimmed, results.page + 1, results.songs);
      setResults((prev) => ({
        ...prev,
        songs: next.allSongs,
        page: next.page,
        hasMoreSongs: next.hasMoreSongs,
      }));
      if (next.allSongs.length > 0) {
        onRegisterDiscoveredTracks(next.allSongs);
      }
    } finally {
      setLoadingMore(false);
    }
  };

  const applyVersionModifier = (suffix: string) => {
    const base = trimmed
      .replace(
        /\b(remix|slowed\s*reverb|slowed|reverb|acoustic|live|lofi|lo-fi|instrumental)\b/gi,
        ''
      )
      .trim();
    const nextQ = `${base || trimmed} ${suffix}`.trim();
    onQueryChange(nextQ);
  };

  const topResult = useMemo(
    () => pickSpotifyTopResult(trimmed, results.songs, results.artists),
    [trimmed, results.songs, results.artists]
  );
  const topSong = results.songs[0] ?? null;
  const topSongActive = topSong !== null && currentTrack?.id === topSong.id && isPlaying;

  const filterTabs: { id: SearchFilterTab; label: string; count?: number }[] = [
    { id: 'all', label: 'All' },
    { id: 'songs', label: 'Songs', count: results.songs.length },
    { id: 'versions', label: 'Remixes & Covers', count: remixTracks.length },
    { id: 'artists', label: 'Artists', count: results.artists.length },
    { id: 'albums', label: 'Albums', count: results.albums.length },
    { id: 'playlists', label: 'Playlists', count: results.playlists.length },
  ];

  const hasAnyResults =
    results.songs.length > 0 ||
    results.artists.length > 0 ||
    results.albums.length > 0 ||
    results.playlists.length > 0;

  return (
    <div className="space-y-7 pb-12 animate-sketch-reveal">
      {/* Header + Search Mode Pills + Mobile Input */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl md:text-4xl font-extrabold tracking-tight text-[var(--text-primary)] leading-tight">
              {searchMode === 'lyrics' ? 'Find Songs by Lyrics' : 'Search'}
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {searchMode === 'lyrics'
                ? 'Type remembered lines or sing into your mic to identify and play the exact song.'
                : 'Find any full-length song, artist, album, or remix — free, ad-free, and offline-ready.'}
            </p>
          </div>

          {/* Search Mode Switch + Sing Mic CTA */}
          {!offlineMode && (
            <div className="flex items-center gap-2 flex-wrap">
              <div
                role="tablist"
                aria-label="Search mode"
                className="inline-flex items-center p-1 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={searchMode === 'all'}
                  onClick={() => onSearchModeChange?.('all')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors whitespace-nowrap ${
                    searchMode === 'all'
                      ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  All Music
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={searchMode === 'lyrics'}
                  data-testid="searchview-lyrics-tab"
                  onClick={() => onSearchModeChange?.('lyrics')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors whitespace-nowrap ${
                    searchMode === 'lyrics'
                      ? 'bg-[var(--spotify-green)] text-[var(--text-on-accent)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Quote className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>By Lyrics</span>
                </button>
              </div>

              {onOpenLyricsMic && (
                <button
                  type="button"
                  data-testid="searchview-sing-mic-btn"
                  onClick={() => onOpenLyricsMic(true)}
                  className="sketch-pill inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--spotify-green)] text-[var(--text-on-accent)] border-[var(--spotify-green)] text-xs font-bold whitespace-nowrap"
                >
                  <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sing / Speak Lyrics</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Mobile Search Bar with Clear + Sing Mic */}
        <div className="relative max-w-2xl md:hidden">
          <Search
            className="w-4 h-4 text-[var(--text-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            role="searchbox"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={
              searchMode === 'lyrics'
                ? 'Type lyrics you remember...'
                : 'What do you want to listen to?'
            }
            aria-label={
              searchMode === 'lyrics'
                ? 'Search songs by typing lyrics'
                : 'Search songs, artists, or albums'
            }
            className="sketch-input w-full pl-11 pr-20 py-3 text-sm"
          />
          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {query && (
              <button
                type="button"
                onClick={() => onQueryChange('')}
                aria-label="Clear search query"
                className="w-8 h-8 flex items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {onOpenLyricsMic && !offlineMode && (
              <button
                type="button"
                onClick={() => onOpenLyricsMic(true)}
                aria-label="Sing or speak lyrics to find a song"
                className="w-8 h-8 flex items-center justify-center rounded-full bg-[var(--spotify-green)] text-[var(--text-on-accent)]"
              >
                <Mic className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Top Searched Pills or Example Lyric Lines */}
        {!offlineMode && trimmed.length < 2 && (
          <div className="flex items-center gap-2 flex-wrap">
            {searchMode === 'lyrics' ? (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--spotify-green)] mr-1">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  Try lyric lines:
                </span>
                {LYRIC_EXAMPLE_PROMPTS.map((line) => (
                  <button
                    key={line}
                    type="button"
                    onClick={() => onQueryChange(line)}
                    className="sketch-pill px-3.5 py-1.5 bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap"
                  >
                    &ldquo;{line}&rdquo;
                  </button>
                ))}
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--spotify-green)] mr-1">
                  <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                  Top Searches:
                </span>
                {SPOTIFY_TOP_SEARCH_TERMS.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => onQueryChange(term)}
                    className="sketch-pill px-3.5 py-1.5 bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap"
                  >
                    {term}
                  </button>
                ))}
              </>
            )}
          </div>
        )}

        {/* Version Modifiers (Regular Search Mode) */}
        {!offlineMode && searchMode === 'all' && trimmed.length >= 2 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs text-[var(--text-muted)] mr-1">Versions:</span>
            {VERSION_MODIFIERS.map((mod) => (
              <button
                key={mod.suffix}
                type="button"
                onClick={() => applyVersionModifier(mod.suffix)}
                className="sketch-pill px-3 py-1 bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap"
              >
                + {mod.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Offline Mode Search */}
      {offlineMode || !browserOnline ? (
        <section className="space-y-4">
          <div className="spotify-panel p-4 flex items-center gap-3 text-sm text-[var(--text-secondary)]">
            <CloudOff className="w-5 h-5 shrink-0 text-[var(--pencil-orange)]" aria-hidden="true" />
            <span>
              Offline Mode is active. Searching your downloaded and local library ({offlineMatches.length}{' '}
              {offlineMatches.length === 1 ? 'track' : 'tracks'} available offline).
            </span>
          </div>
          {offlineMatches.length > 0 ? (
            <div className="spotify-panel p-2 space-y-0.5">
              {offlineMatches.map((track, idx) => (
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
                  onPlay={(t) => onPlayTrack(t, offlineMatches)}
                  onToggleLike={onToggleLike}
                  onToggleDownload={onToggleDownload}
                  onAddToQueue={onAddToQueue}
                  onAddToPlaylist={onAddToPlaylist}
                />
              ))}
            </div>
          ) : (
            <div className="spotify-panel py-12 text-center text-sm text-[var(--text-secondary)]">
              No downloaded tracks match &ldquo;{trimmed}&rdquo;.
            </div>
          )}
        </section>
      ) : trimmed.length < 2 ? (
        /* Empty Query: Recent Searches + Top Searches + Browse All Grid */
        <div className="space-y-8">
          {recentSearches.length > 0 && (
            <section>
              <h2 className="font-display text-xl font-bold text-[var(--text-primary)] mb-3">
                Recent searches
              </h2>
              <div className="flex flex-wrap gap-2">
                {recentSearches.map((item) => (
                  <div
                    key={item}
                    className="inline-flex items-center rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => onQueryChange(item)}
                      className="inline-flex items-center gap-2 pl-3.5 pr-2 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
                    >
                      <Clock className="w-3.5 h-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                      <span>{item}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveRecentSearch(item)}
                      aria-label={`Remove ${item} from recent searches`}
                      className="pr-2.5 pl-1 py-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {searchMode === 'lyrics' && (
            <section className="spotify-panel bg-[var(--bg-surface-2)] p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="max-w-xl">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--spotify-green)]">
                  <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sing or Type Lyrics</span>
                </span>
                <h2 className="mt-2 font-display text-2xl font-extrabold text-[var(--text-primary)]">
                  Got a chorus stuck in your head?
                </h2>
                <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                  Type a few words from any verse or tap Sing / Speak Lyrics above to capture it with your microphone and play the full song instantly.
                </p>
              </div>
              {onOpenLyricsMic && (
                <button
                  type="button"
                  onClick={() => onOpenLyricsMic(true)}
                  className="sketch-btn inline-flex items-center gap-2 px-6 py-3 bg-[var(--spotify-green)] text-[var(--text-on-accent)] text-sm font-bold whitespace-nowrap self-start md:self-auto"
                >
                  <Mic className="w-4 h-4" aria-hidden="true" />
                  <span>Start Singing</span>
                </button>
              )}
            </section>
          )}

          {topSearchedTracks.length > 0 && searchMode === 'all' && (
            <section>
              <div className="flex items-center justify-between gap-3 mb-3">
                <div>
                  <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                    Trending searches
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Most-played global and regional hits right now
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onPlayTrack(topSearchedTracks[0], topSearchedTracks)}
                  className="sketch-btn inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--spotify-green)] text-xs font-bold text-[var(--text-on-accent)] whitespace-nowrap shrink-0"
                >
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>Play Top Hits</span>
                </button>
              </div>
              <div className="spotify-panel p-2 space-y-0.5">
                {topSearchedTracks.slice(0, 10).map((track, idx) => (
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
                    onPlay={(t) => onPlayTrack(t, topSearchedTracks)}
                    onToggleLike={onToggleLike}
                    onToggleDownload={onToggleDownload}
                    onAddToQueue={onAddToQueue}
                    onAddToPlaylist={onAddToPlaylist}
                  />
                ))}
              </div>
            </section>
          )}

          <section>
            <h2 className="font-display text-2xl font-bold text-[var(--text-primary)] mb-4">
              Browse all
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {BROWSE_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    onSearchModeChange?.('all');
                    onQueryChange(cat.query);
                  }}
                  className="relative h-28 rounded-lg p-4 text-left overflow-hidden group transition-transform duration-200 hover:-translate-y-0.5"
                  style={{
                    backgroundColor: cat.accentHex,
                    backgroundImage: `linear-gradient(155deg, ${cat.accentHex} 0%, rgba(0,0,0,0.42) 125%)`,
                  }}
                >
                  <span className="font-display text-xl font-extrabold text-white tracking-tight block max-w-[80%] leading-snug">
                    {cat.label}
                  </span>
                  <div
                    className="w-16 h-16 rounded-md bg-black/25 border border-white/20 shadow-lg absolute -right-2 -bottom-2 rotate-[22deg] group-hover:rotate-[14deg] group-hover:scale-105 transition-transform duration-200"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </section>
        </div>
      ) : loading ? (
        /* Lightweight Skeleton Loading */
        <div className="space-y-6" aria-busy="true" aria-label="Loading search results">
          <div className="h-4 w-56 rounded bg-[var(--bg-elevated)] animate-pulse" />
          {searchMode === 'lyrics' ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-24 rounded-lg bg-[var(--bg-surface-2)] animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 h-56 rounded-lg bg-[var(--bg-surface-2)] animate-pulse" />
              <div className="lg:col-span-7 space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-14 rounded-lg bg-[var(--bg-surface-2)] animate-pulse" />
                ))}
              </div>
            </div>
          )}
        </div>
      ) : error ? (
        <div className="spotify-panel py-12 px-6 text-center">
          <p className="font-display text-xl font-bold text-[var(--text-primary)]">{error}</p>
        </div>
      ) : searchMode === 'lyrics' ? (
        /* LYRICS SEARCH RESULTS */
        lyricMatches.length === 0 ? (
          <div className="spotify-panel py-12 px-6 text-center space-y-4">
            <Quote className="w-8 h-8 mx-auto text-[var(--text-muted)]" aria-hidden="true" />
            <div>
              <p className="font-display text-2xl font-bold text-[var(--text-primary)]">
                No lyric matches found for &ldquo;{trimmed}&rdquo;
              </p>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Try another distinctive line from the chorus, or search the regular catalog instead.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {onSearchModeChange && (
                <button
                  type="button"
                  onClick={() => onSearchModeChange('all')}
                  className="sketch-btn px-5 py-2.5 bg-[var(--spotify-green)] text-[var(--text-on-accent)] text-xs font-bold"
                >
                  Search All Music for &ldquo;{trimmed}&rdquo;
                </button>
              )}
              {onOpenLyricsMic && (
                <button
                  type="button"
                  onClick={() => onOpenLyricsMic(true)}
                  className="sketch-pill inline-flex items-center gap-1.5 px-4 py-2.5 bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs font-bold text-[var(--text-primary)]"
                >
                  <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sing Again</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <section className="space-y-4" data-testid="lyrics-search-results">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                  Songs matched by lyrics
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Showing {lyricMatches.length} {lyricMatches.length === 1 ? 'song' : 'songs'} matching &ldquo;{trimmed}&rdquo;
                </p>
              </div>
              <button
                type="button"
                onClick={() => onPlayTrack(lyricMatches[0].track, lyricTracksPool)}
                className="sketch-btn inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--spotify-green)] text-xs font-bold text-[var(--text-on-accent)] whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>Play Top Match</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {lyricMatches.map((match) => {
                const track = match.track;
                const isCurrent = currentTrack?.id === track.id;
                const active = isCurrent && isPlaying;
                const isLiked = likedIds.has(track.id);
                const isDownloaded = downloadedIds.has(track.id);
                const isDownloading = downloadingIds.has(track.id);

                return (
                  <div
                    key={match.id}
                    data-testid="lyric-match-card"
                    className={`group spotify-card p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      isCurrent ? 'bg-[var(--bg-surface-hover)] border-[var(--spotify-green)]' : ''
                    }`}
                  >
                    <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onPlayTrack(track, lyricTracksPool)}
                        aria-label={active ? `Pause ${track.title}` : `Play ${track.title}`}
                        className="relative shrink-0 rounded-md overflow-hidden"
                      >
                        <CoverArt
                          src={track.coverUrl}
                          alt={track.title}
                          size="md"
                          className="w-16 h-16 rounded-md"
                        />
                        <span
                          className={`absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity ${
                            active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          {active ? (
                            <Pause className="w-5 h-5 text-white fill-current" aria-hidden="true" />
                          ) : (
                            <Play className="w-5 h-5 text-white fill-current translate-x-[1px]" aria-hidden="true" />
                          )}
                        </span>
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => onPlayTrack(track, lyricTracksPool)}
                            className={`text-left font-display text-base font-bold truncate hover:underline ${
                              isCurrent ? 'text-[var(--spotify-green)]' : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {track.title}
                          </button>
                          <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                            {formatTime(track.durationSec)}
                          </span>
                        </div>
                        <div className="text-xs text-[var(--text-secondary)] truncate">
                          {track.artist} · {track.album}
                        </div>

                        {/* Matched Lyric Quote */}
                        <div className="mt-2 inline-flex items-start gap-1.5 px-2.5 py-1 rounded-md bg-[var(--pencil-green-soft)] border border-[var(--spotify-green)]/25 max-w-full">
                          <Quote className="w-3 h-3 text-[var(--spotify-green)] shrink-0 mt-0.5" aria-hidden="true" />
                          <span className="text-xs font-medium text-[var(--text-primary)] line-clamp-2">
                            {match.matchedSnippet}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Row Actions */}
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => {
                          setHeartAnimId(track.id);
                          window.setTimeout(() => setHeartAnimId((p) => (p === track.id ? null : p)), 260);
                          onToggleLike(track.id);
                        }}
                        aria-label={isLiked ? `Remove ${track.title} from liked` : `Like ${track.title}`}
                        className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                          heartAnimId === track.id ? 'animate-heart-pop' : ''
                        } ${
                          isLiked
                            ? 'text-[var(--spotify-green)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        disabled={isDownloading}
                        onClick={() => onToggleDownload(track)}
                        aria-label={isDownloaded ? `${track.title} saved offline` : `Download ${track.title}`}
                        className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                          isDownloaded
                            ? 'text-[var(--spotify-green)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {isDownloaded ? (
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Download className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onAddToQueue(track)}
                        aria-label={`Add ${track.title} to queue`}
                        className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onPlayTrack(track, lyricTracksPool)}
                        aria-label={active ? `Pause ${track.title}` : `Play ${track.title}`}
                        className="sketch-btn w-10 h-10 bg-[var(--spotify-green)] text-[var(--text-on-accent)] flex items-center justify-center"
                      >
                        {active ? (
                          <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                        ) : (
                          <Play className="w-4 h-4 fill-current translate-x-[1px]" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )
      ) : !hasAnyResults ? (
        <div className="spotify-panel py-12 px-6 text-center space-y-4">
          <div>
            <p className="font-display text-2xl font-bold text-[var(--text-primary)]">
              No results found for &ldquo;{trimmed}&rdquo;
            </p>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Try another song title, artist name, or switch to By Lyrics if you only remember a line.
            </p>
          </div>
          {onSearchModeChange && (
            <button
              type="button"
              onClick={() => onSearchModeChange('lyrics')}
              className="sketch-pill inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs font-bold text-[var(--text-primary)]"
            >
              <Quote className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Search &ldquo;{trimmed}&rdquo; in Lyrics</span>
            </button>
          )}
        </div>
      ) : (
        /* REGULAR MUSIC SEARCH RESULTS */
        <div className="space-y-8">
          {/* Summary + Filter Tabs */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                {results.totalSongs > results.songs.length
                  ? `${results.totalSongs.toLocaleString()}+ songs available · Showing ${results.songs.length} full-length songs`
                  : `${results.songs.length} full-length ${results.songs.length === 1 ? 'song' : 'songs'} loaded`}
              </div>
              {results.songs.length > 0 && (
                <button
                  type="button"
                  onClick={() => onPlayTrack(results.songs[0], results.songs)}
                  className="sketch-btn inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--spotify-green)] text-xs font-bold text-[var(--text-on-accent)] whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>Play All Results</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap" role="tablist" aria-label="Filter search results">
              {filterTabs.map((tab) => {
                const active = activeTab === tab.id;
                const disabled = tab.id !== 'all' && (tab.count ?? 0) === 0;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    disabled={disabled}
                    onClick={() => setActiveTab(tab.id)}
                    className={`sketch-pill px-3.5 py-1.5 text-xs font-bold whitespace-nowrap disabled:opacity-35 ${
                      active
                        ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)] border-[var(--text-primary)]'
                        : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {tab.label}
                    {typeof tab.count === 'number' && tab.count > 0 ? ` (${tab.count})` : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ALL TAB: Spotify Top Result + Songs Split */}
          {activeTab === 'all' && topResult && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5">
                <h2 className="font-display text-xl font-bold text-[var(--text-primary)] mb-3">
                  Top result
                </h2>
                {topResult.kind === 'artist' ? (
                  <div className="group spotify-card p-5 flex flex-col justify-between min-h-[224px]">
                    <div>
                      <div className="w-24 h-24 rounded-full overflow-hidden bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-muted)] shadow-lg">
                        {topResult.artist.coverUrl || topSong?.coverUrl ? (
                          <img
                            src={topResult.artist.coverUrl || topSong?.coverUrl}
                            alt={topResult.artist.name}
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <UserRound className="w-10 h-10" aria-hidden="true" />
                        )}
                      </div>
                      <div className="mt-4 font-display text-2xl md:text-3xl font-extrabold text-[var(--text-primary)] truncate leading-tight">
                        {topResult.artist.name}
                      </div>
                      <div className="mt-1 inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-primary)] font-bold">
                          Artist
                        </span>
                        <span>Top Discography</span>
                      </div>
                    </div>
                    <div className="mt-5 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate({
                            type: 'artist',
                            artistId: topResult.artist.id,
                            artistMeta: topResult.artist,
                          })
                        }
                        className="sketch-pill inline-flex items-center gap-1.5 px-3.5 py-2 bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)]"
                      >
                        <UserRound className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>View Artist</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (topSong) {
                            onPlayTrack(topSong, results.songs);
                          } else {
                            onNavigate({
                              type: 'artist',
                              artistId: topResult.artist.id,
                              artistMeta: topResult.artist,
                            });
                          }
                        }}
                        aria-label={topSongActive ? 'Pause' : 'Play'}
                        className="sketch-btn w-12 h-12 bg-[var(--spotify-green)] text-[var(--text-on-accent)] flex items-center justify-center"
                      >
                        {topSongActive ? (
                          <Pause className="w-5 h-5 fill-current" aria-hidden="true" />
                        ) : (
                          <Play className="w-5 h-5 fill-current translate-x-[1px]" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="group spotify-card p-5 flex flex-col justify-between min-h-[224px]">
                    <div>
                      <CoverArt
                        src={topResult.song.coverUrl}
                        alt={`${topResult.song.title} cover`}
                        size="md"
                        className="w-24 h-24 rounded-lg shadow-lg"
                      />
                      <div className="mt-4 font-display text-2xl md:text-3xl font-extrabold text-[var(--text-primary)] truncate leading-tight">
                        {topResult.song.title}
                      </div>
                      <div className="mt-1 text-sm text-[var(--text-secondary)] truncate">
                        Song · <span className="text-[var(--text-primary)] font-semibold">{topResult.song.artist}</span> ·{' '}
                        <span className="font-mono-tabular">{formatTime(topResult.song.durationSec)}</span>
                      </div>
                    </div>
                    <div className="mt-5 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onToggleDownload(topResult.song)}
                        disabled={downloadingIds.has(topResult.song.id)}
                        className="sketch-pill inline-flex items-center gap-1.5 px-3.5 py-2 bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)]"
                      >
                        {downloadedIds.has(topResult.song.id) ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-[var(--spotify-green)]" aria-hidden="true" />
                            <span>Saved Offline</span>
                          </>
                        ) : (
                          <>
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Download</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onPlayTrack(topResult.song, results.songs)}
                        aria-label={topSongActive ? `Pause ${topResult.song.title}` : `Play ${topResult.song.title}`}
                        className="sketch-btn w-12 h-12 bg-[var(--spotify-green)] text-[var(--text-on-accent)] flex items-center justify-center"
                      >
                        {topSongActive ? (
                          <Pause className="w-5 h-5 fill-current" aria-hidden="true" />
                        ) : (
                          <Play className="w-5 h-5 fill-current translate-x-[1px]" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-7">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Songs</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('songs')}
                    className="text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
                  >
                    Show all ({results.songs.length})
                  </button>
                </div>
                <div className="spotify-panel p-2 space-y-0.5">
                  {results.songs.slice(0, 4).map((track, idx) => (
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
                      showAlbum={false}
                      onPlay={(t) => onPlayTrack(t, results.songs)}
                      onToggleLike={onToggleLike}
                      onToggleDownload={onToggleDownload}
                      onAddToQueue={onAddToQueue}
                      onAddToPlaylist={onAddToPlaylist}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Artists Strip */}
          {(activeTab === 'all' || activeTab === 'artists') && results.artists.length > 0 && (
            <section>
              <h2 className="font-display text-xl font-bold text-[var(--text-primary)] mb-3">
                Artists
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {(activeTab === 'artists' ? results.artists : results.artists.slice(0, 6)).map(
                  (artist: RemoteArtistSummary) => (
                    <button
                      key={artist.id}
                      type="button"
                      onClick={() =>
                        onNavigate({
                          type: 'artist',
                          artistId: artist.id,
                          artistMeta: artist,
                        })
                      }
                      className="group spotify-card p-3.5 text-center flex flex-col items-center"
                    >
                      <div className="w-24 h-24 rounded-full overflow-hidden bg-[var(--bg-elevated)] shrink-0 flex items-center justify-center text-[var(--text-muted)] shadow-md">
                        {artist.coverUrl ? (
                          <img
                            src={artist.coverUrl}
                            alt={artist.name}
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                          />
                        ) : (
                          <UserRound className="w-10 h-10" aria-hidden="true" />
                        )}
                      </div>
                      <div className="mt-3 font-display text-sm font-bold text-[var(--text-primary)] truncate w-full">
                        {artist.name}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] truncate w-full mt-0.5">
                        Artist
                      </div>
                    </button>
                  )
                )}
              </div>
            </section>
          )}

          {/* Full Songs List */}
          {(activeTab === 'all' || activeTab === 'songs' || activeTab === 'versions') && (
            <section className="space-y-4">
              {(() => {
                const listTracks =
                  activeTab === 'versions'
                    ? remixTracks
                    : activeTab === 'all'
                      ? results.songs.slice(4)
                      : results.songs;
                const startIdx = activeTab === 'all' ? 4 : 0;
                const sectionHeading =
                  activeTab === 'versions'
                    ? `Remixes & Alternate Versions (${remixTracks.length})`
                    : activeTab === 'songs'
                      ? `All Matching Songs (${results.songs.length})`
                      : `More Songs`;

                if (listTracks.length === 0) {
                  if (activeTab === 'versions') {
                    return (
                      <div className="spotify-panel py-10 px-6 text-center space-y-3">
                        <p className="text-sm text-[var(--text-secondary)]">
                          No remix or alternate versions in this batch yet.
                        </p>
                        <button
                          type="button"
                          onClick={() => applyVersionModifier('remix')}
                          className="sketch-btn px-4 py-2 bg-[var(--spotify-green)] text-xs font-bold text-[var(--text-on-accent)]"
                        >
                          Search &ldquo;{trimmed} remix&rdquo;
                        </button>
                      </div>
                    );
                  }
                  return null;
                }

                return (
                  <>
                    <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
                      {sectionHeading}
                    </h2>
                    <div className="spotify-panel p-2 space-y-0.5">
                      {listTracks.map((track, idx) => (
                        <TrackRow
                          key={track.id}
                          track={track}
                          index={startIdx + idx}
                          isCurrent={currentTrack?.id === track.id}
                          isPlaying={isPlaying}
                          isLiked={likedIds.has(track.id)}
                          isDownloaded={downloadedIds.has(track.id)}
                          isDownloading={downloadingIds.has(track.id)}
                          isPlayable={isTrackPlayable(track, offlineMode, downloadedIds)}
                          playlists={playlists}
                          onPlay={(t) =>
                            onPlayTrack(t, activeTab === 'versions' ? remixTracks : results.songs)
                          }
                          onToggleLike={onToggleLike}
                          onToggleDownload={onToggleDownload}
                          onAddToQueue={onAddToQueue}
                          onAddToPlaylist={onAddToPlaylist}
                        />
                      ))}
                    </div>

                    {results.hasMoreSongs && (
                      <div className="flex justify-center pt-2">
                        <button
                          type="button"
                          disabled={loadingMore}
                          onClick={() => void handleLoadMoreSongs()}
                          className="sketch-pill inline-flex items-center gap-2 px-6 py-2.5 bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-sm font-bold text-[var(--text-primary)] disabled:opacity-50"
                        >
                          <span>
                            {loadingMore
                              ? 'Loading 40 more songs...'
                              : `Load More Songs (${results.songs.length} loaded)`}
                          </span>
                        </button>
                      </div>
                    )}
                  </>
                );
              })()}
            </section>
          )}

          {/* Matching Albums */}
          {(activeTab === 'all' || activeTab === 'albums') && results.albums.length > 0 && (
            <section>
              <h2 className="font-display text-xl font-bold text-[var(--text-primary)] mb-3">
                Albums
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                {(activeTab === 'albums' ? results.albums : results.albums.slice(0, 6)).map(
                  (album) => (
                    <div key={album.id} className="group spotify-card p-3">
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate({ type: 'album', albumId: album.id, albumMeta: album })
                          }
                          aria-label={`Open ${album.title} album`}
                          className="block w-full"
                        >
                          <CoverArt
                            src={album.coverUrl}
                            alt={`${album.title} cover`}
                            size="lg"
                            className="w-full aspect-square rounded-md"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => onPlayAlbum(album)}
                          aria-label={`Play ${album.title}`}
                          className="sketch-btn w-11 h-11 bg-[var(--spotify-green)] text-[var(--text-on-accent)] flex items-center justify-center absolute right-2 bottom-2 opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0 focus-visible:opacity-100 transition-all duration-200"
                        >
                          <Play className="w-5 h-5 fill-current translate-x-[1px]" aria-hidden="true" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate({ type: 'album', albumId: album.id, albumMeta: album })
                        }
                        className="mt-2.5 text-left block w-full"
                      >
                        <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                          {album.title}
                        </div>
                        <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                          {album.artist} · {album.year}
                        </div>
                      </button>
                    </div>
                  )
                )}
              </div>
            </section>
          )}

          {/* Matching Playlists */}
          {(activeTab === 'all' || activeTab === 'playlists') && results.playlists.length > 0 && (
            <section>
              <h2 className="font-display text-xl font-bold text-[var(--text-primary)] mb-3">
                Playlists
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                {(activeTab === 'playlists' ? results.playlists : results.playlists.slice(0, 6)).map(
                  (pl) => (
                    <div key={pl.id} className="group spotify-card p-3">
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
                          aria-label={`Open ${pl.title} playlist`}
                          className="block w-full"
                        >
                          <CoverArt
                            src={pl.coverUrl}
                            alt={`${pl.title} cover`}
                            size="lg"
                            className="w-full aspect-square rounded-md"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => onPlayRemotePlaylist(pl)}
                          aria-label={`Play ${pl.title}`}
                          className="sketch-btn w-11 h-11 bg-[var(--spotify-green)] text-[var(--text-on-accent)] flex items-center justify-center absolute right-2 bottom-2 opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0 focus-visible:opacity-100 transition-all duration-200"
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
                        className="mt-2.5 text-left block w-full"
                      >
                        <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                          {pl.title}
                        </div>
                        <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                          {pl.subtitle}
                        </div>
                      </button>
                    </div>
                  )
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
