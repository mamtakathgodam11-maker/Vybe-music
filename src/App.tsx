/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  Clock,
  CloudOff,
  Disc3,
  Mic,
  MonitorDown,
  Music2,
  Play,
  Quote,
  Search,
  Settings,
  TrendingUp,
  UserRound,
  Wifi,
  X,
} from 'lucide-react';
import { COVER_ART } from './data/catalog';
import type {
  AlbumCollection,
  AudioQuality,
  CatalogLanguage,
  HomeFeedData,
  NavDestination,
  OfflineRecordMeta,
  Playlist,
  RemoteArtistSummary,
  RemotePlaylistSummary,
  RepeatMode,
  SearchSuggestionItem,
  Track,
} from './types/music';
import {
  buildTopSearchedTracks,
  deduplicateTracks,
  fetchArtistSongsPage,
  fetchHomeFeed,
  fetchRemoteAlbumDetail,
  fetchRemotePlaylistDetail,
  fetchSearchSuggestions,
  getAudioProxyUrl,
  getPreferredRemoteAudioUrl,
  resolveTrackStreamUrl,
} from './services/musicCatalogApi';
import {
  clearAllOfflineTracks,
  deleteOfflineTrack,
  getOfflineTrackBlob,
  listOfflineTracks,
  loadCachedOfflineMeta,
  saveCachedOfflineMeta,
  saveOfflineTrack,
} from './storage/offlineDb';
import { loadLibraryState, saveLibraryState } from './storage/libraryStorage';
import {
  getNextTrackIndex,
  getPreviousTrackIndex,
  isTrackPlayable,
  toggleIdInList,
} from './utils/playerLogic';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWA';
import {
  DESKTOP_DOWNLOADS,
  isDesktopSessionActive,
  shouldShowDownloadPopup,
  validateDownloadedBinary,
  type DesktopDownloadId,
} from './utils/platformDetect';
import {
  applyEqPreset,
  applyThemeToDocument,
  DEFAULT_EQUALIZER_STATE,
  loadEqualizerState,
  loadSavedTheme,
  loadSketchSettings,
  loadUserProfile,
  saveEqualizerState,
  saveSketchSettings,
  saveThemePreference,
  saveUserProfile,
  toggleThemeValue,
  updateEqBand,
  type EqualizerState,
  type SketchSettings,
  type SketchTheme,
  type UserProfile,
} from './utils/sketchPreferences';
import {
  applySongAccentToDocument,
  extractDominantRgbFromCoverUrl,
  getCachedCoverRgb,
  isGenericDefaultAccentHex,
  parseHexRgb,
  tuneRgbForTheme,
} from './utils/dynamicThemeColor';
import { Sidebar } from './components/Sidebar';
import { PlayerBar } from './components/PlayerBar';
import { NowPlayingPanel } from './components/NowPlayingPanel';
import { CreatePlaylistModal } from './components/CreatePlaylistModal';
import { DownloadAppPopup } from './components/DownloadAppPopup';
import { MobileNav } from './components/MobileNav';
import { FullScreenPlayer, type FullScreenStageMode } from './components/FullScreenPlayer';
import { ThemeSwitcher } from './components/ThemeSwitcher';
import { SplashOverlay } from './components/SplashOverlay';
import { LyricsMicModal } from './components/LyricsMicModal';
import { HomeView } from './components/views/HomeView';
import { SearchView } from './components/views/SearchView';
import { OfflineLibraryView } from './components/views/OfflineLibraryView';
import { CollectionView } from './components/views/CollectionView';
import { DownloadView } from './components/views/DownloadView';
import { LibraryHubView } from './components/views/LibraryHubView';
import { BrowseGridView } from './components/views/BrowseGridView';
import { EqualizerView } from './components/views/EqualizerView';
import { LyricsView } from './components/views/LyricsView';
import { SettingsView } from './components/views/SettingsView';
import { ProfileAuthView } from './components/views/ProfileAuthView';

interface RemoteCollectionDetail {
  title: string;
  subtitle: string;
  description?: string;
  coverUrl?: string;
  accentHex?: string;
  tracks: Track[];
  totalTracksCount?: number;
  page?: number;
  hasMore?: boolean;
}

function probeAudioDuration(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? Math.round(audio.duration) : 60;
      URL.revokeObjectURL(url);
      resolve(dur);
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(60);
    };
    audio.src = url;
  });
}

export default function App() {
  const initialLibrary = useMemo(() => loadLibraryState(), []);
  const browserOnline = useOnlineStatus();
  const {
    isInstallable,
    isInstalled,
    isElectronDesktop,
    hasDownloaded,
    markDownloaded,
    isIOS,
    platform,
    install: installPWA,
  } = usePWAInstall();

  // Show Download App popup automatically on web visits unless running inside the installed app
  const [downloadPopupOpen, setDownloadPopupOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches ||
      window.matchMedia('(display-mode: window-controls-overlay)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    const isNativeDesktop =
      Boolean(window.vybeDesktop?.isDesktopApp) ||
      window.location.hostname === 'app.vybemusic.local';
    return shouldShowDownloadPopup({
      isInstalledPwa: isStandalone,
      isElectronDesktop: isNativeDesktop,
      isDesktopSession: isDesktopSessionActive(),
      hasDownloadedApp: false,
      searchParams: window.location.search,
    });
  });

  // Keep the standalone local Windows desktop runtime alive while the app window is open
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.location.hostname !== '127.0.0.1' || !isInstalled) return;
    const ping = () => {
      void fetch('/api/health', { cache: 'no-store' }).catch(() => {});
    };
    ping();
    const timer = window.setInterval(ping, 12000);
    return () => window.clearInterval(timer);
  }, [isInstalled]);

  // Persistent library state
  const [likedIds, setLikedIds] = useState<string[]>(initialLibrary.likedIds);
  const [playlists, setPlaylists] = useState<Playlist[]>(initialLibrary.playlists);
  const [recentIds, setRecentIds] = useState<string[]>(initialLibrary.recentIds);
  const [recentSearches, setRecentSearches] = useState<string[]>(initialLibrary.recentSearches);
  const [extraTracks, setExtraTracks] = useState<Track[]>(initialLibrary.extraTracks);
  const [offlineMode, setOfflineMode] = useState<boolean>(initialLibrary.offlineMode);
  const [volume, setVolume] = useState<number>(initialLibrary.volume);
  const [shuffle, setShuffle] = useState<boolean>(initialLibrary.shuffle);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(initialLibrary.repeatMode);
  const [audioQuality, setAudioQuality] = useState<AudioQuality>(initialLibrary.audioQuality);
  const [catalogLanguage, setCatalogLanguage] = useState<CatalogLanguage>(initialLibrary.catalogLanguage);

  // Live global music catalog state
  const [homeFeed, setHomeFeed] = useState<HomeFeedData | null>(null);
  const [feedLoading, setFeedLoading] = useState<boolean>(false);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [feedRetryNonce, setFeedRetryNonce] = useState<number>(0);
  const [liveTracks, setLiveTracks] = useState<Track[]>([]);
  const [remoteCollections, setRemoteCollections] = useState<Record<string, RemoteCollectionDetail>>({});
  const [remoteCollectionLoading, setRemoteCollectionLoading] = useState<boolean>(false);
  const [remoteCollectionLoadingMore, setRemoteCollectionLoadingMore] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchMode, setSearchMode] = useState<'all' | 'lyrics'>('all');
  const [lyricsMicOpen, setLyricsMicOpen] = useState<boolean>(false);
  const [lyricsAutoListen, setLyricsAutoListen] = useState<boolean>(false);
  const [searchFocused, setSearchFocused] = useState<boolean>(false);
  const [searchSuggestions, setSearchSuggestions] = useState<SearchSuggestionItem[]>([]);

  // Offline IndexedDB metadata (hydrated synchronously from lightweight cache, verified against IndexedDB on mount)
  const [offlineRecords, setOfflineRecords] = useState<Record<string, OfflineRecordMeta>>(() =>
    loadCachedOfflineMeta()
  );
  const [downloadingIds, setDownloadingIds] = useState<Set<string>>(new Set());

  // Theme, equalizer, profile & visual settings (persisted in localStorage)
  const [theme, setTheme] = useState<SketchTheme>(() => loadSavedTheme());
  const [eqState, setEqState] = useState<EqualizerState>(() => loadEqualizerState());
  const [userProfile, setUserProfile] = useState<UserProfile>(() => loadUserProfile());
  const [sketchSettings, setSketchSettings] = useState<SketchSettings>(() => loadSketchSettings());

  // Navigation & overlays
  const [destination, setDestination] = useState<NavDestination>({ type: 'home' });
  const [queueOpen, setQueueOpen] = useState<boolean>(false);
  const [fullScreenPlayerOpen, setFullScreenPlayerOpen] = useState<boolean>(false);
  const [fullScreenMode, setFullScreenMode] = useState<FullScreenStageMode>('stage');
  const lastNonLyricsDestRef = useRef<NavDestination>({ type: 'home' });
  const [createPlaylistOpen, setCreatePlaylistOpen] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Playback state
  const [queue, setQueue] = useState<Track[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [playingFromOfflineCache, setPlayingFromOfflineCache] = useState<boolean>(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const loadRequestIdRef = useRef<number>(0);
  const proxyFallbackReqIdRef = useRef<number>(-1);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const effectiveOfflineMode = offlineMode || !browserOnline;
  const likedSet = useMemo(() => new Set(likedIds), [likedIds]);
  const downloadedSet = useMemo(() => new Set(Object.keys(offlineRecords)), [offlineRecords]);

  // Combined track index (real live catalog + persisted library tracks + offline snapshots)
  const allTracks = useMemo(() => {
    const byId = new Map<string, Track>();
    for (const t of extraTracks) byId.set(t.id, t);
    for (const t of liveTracks) byId.set(t.id, t);
    for (const rec of Object.values(offlineRecords)) {
      if (!byId.has(rec.trackId)) {
        byId.set(rec.trackId, rec.trackSnapshot);
      }
    }
    return Array.from(byId.values());
  }, [extraTracks, liveTracks, offlineRecords]);

  const trackById = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of allTracks) map.set(t.id, t);
    return map;
  }, [allTracks]);

  const offlineTrackList = useMemo(() => {
    return Object.values(offlineRecords)
      .sort((a, b) => b.downloadedAt - a.downloadedAt)
      .map((rec) => trackById.get(rec.trackId) ?? rec.trackSnapshot);
  }, [offlineRecords, trackById]);

  const likedTracks = useMemo(
    () => likedIds.map((id) => trackById.get(id)).filter((t): t is Track => Boolean(t)),
    [likedIds, trackById]
  );

  const recentTracks = useMemo(
    () => recentIds.map((id) => trackById.get(id)).filter((t): t is Track => Boolean(t)),
    [recentIds, trackById]
  );

  const popularArtists = useMemo<RemoteArtistSummary[]>(() => {
    const pool = [
      ...(homeFeed?.trendingSongs ?? []),
      ...(homeFeed?.newReleases ?? []),
      ...allTracks,
    ];
    const seen = new Map<string, RemoteArtistSummary>();
    for (const track of pool) {
      const primary = track.artist
        .split(/,|&|\bfeat\.?\b|\bft\.?\b/i)[0]
        ?.trim();
      if (!primary || primary.toLowerCase() === 'local audio file' || primary.length < 2) {
        continue;
      }
      const key = primary.toLowerCase();
      if (!seen.has(key)) {
        const slug = key.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'artist';
        seen.set(key, {
          id: `search-artist-${slug}`,
          name: primary,
          role: 'Artist',
          coverUrl: track.coverUrl,
        });
      }
      if (seen.size >= 16) break;
    }
    return Array.from(seen.values());
  }, [homeFeed, allTracks]);

  const currentTrack = currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;

  // Apply and persist Dual Theme (Red & Black Dark <-> White & Red Light) without page reload
  useEffect(() => {
    applyThemeToDocument(theme);
    saveThemePreference(theme);
  }, [theme]);

  // Adapt UI accent palette live to the active song's cover artwork (or revert to theme default Red when idle)
  useEffect(() => {
    if (!currentTrack) {
      applySongAccentToDocument(null);
      return;
    }

    let cancelled = false;
    const coverUrl = currentTrack.coverUrl;
    const customFallbackRgb = !isGenericDefaultAccentHex(currentTrack.accentHex)
      ? parseHexRgb(currentTrack.accentHex)
      : null;

    const cachedRgb = getCachedCoverRgb(coverUrl);
    if (cachedRgb) {
      applySongAccentToDocument(tuneRgbForTheme(cachedRgb, theme));
      return;
    }

    if (customFallbackRgb) {
      applySongAccentToDocument(tuneRgbForTheme(customFallbackRgb, theme));
    } else if (cachedRgb === null) {
      applySongAccentToDocument(null);
      return;
    }

    if (!coverUrl) {
      if (!customFallbackRgb) applySongAccentToDocument(null);
      return;
    }

    void extractDominantRgbFromCoverUrl(coverUrl).then((sampledRgb) => {
      if (cancelled) return;
      if (sampledRgb) {
        applySongAccentToDocument(tuneRgbForTheme(sampledRgb, theme));
      } else if (customFallbackRgb) {
        applySongAccentToDocument(tuneRgbForTheme(customFallbackRgb, theme));
      } else {
        applySongAccentToDocument(null);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id, currentTrack?.coverUrl, currentTrack?.accentHex, theme]);

  useEffect(() => {
    saveEqualizerState(eqState);
  }, [eqState]);

  useEffect(() => {
    saveUserProfile(userProfile);
  }, [userProfile]);

  useEffect(() => {
    saveSketchSettings(sketchSettings);
  }, [sketchSettings]);

  const triggerThemeTransition = useCallback((next: SketchTheme) => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.add('theme-switching');
      window.setTimeout(() => {
        document.documentElement.classList.remove('theme-switching');
      }, 360);
    }
    setTheme(next);
  }, []);

  const handleToggleTheme = useCallback(() => {
    triggerThemeTransition(toggleThemeValue(theme));
  }, [theme, triggerThemeTransition]);

  const handleSetTheme = useCallback(
    (next: SketchTheme) => {
      if (next !== theme) {
        triggerThemeTransition(next);
      }
    },
    [theme, triggerThemeTransition]
  );

  const handleUpdateSketchSettings = useCallback((patch: Partial<SketchSettings>) => {
    setSketchSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleToggleEq = useCallback(() => {
    setEqState((prev) => ({ ...prev, enabled: !prev.enabled }));
  }, []);

  const handleSelectEqPreset = useCallback((presetId: string) => {
    setEqState((prev) => applyEqPreset(prev, presetId));
  }, []);

  const handleChangeEqBand = useCallback((index: number, gainDb: number) => {
    setEqState((prev) => updateEqBand(prev, index, gainDb));
  }, []);

  const handleResetEq = useCallback(() => {
    setEqState(DEFAULT_EQUALIZER_STATE);
  }, []);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
    }, 3200);
  }, []);

  const handleDownloadDesktop = useCallback(
    async (id: DesktopDownloadId): Promise<boolean> => {
      const spec = DESKTOP_DOWNLOADS[id];
      showNotice(`Preparing ${spec.title} (${spec.fileName})...`);
      try {
        const res = await fetch(`${spec.downloadUrl}?t=${Date.now()}`, {
          cache: 'no-store',
          credentials: 'same-origin',
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const contentType = res.headers.get('content-type') || '';
        const buf = await res.arrayBuffer();
        const bytes = new Uint8Array(buf);
        const check = validateDownloadedBinary(spec.fileName, bytes, contentType);
        if (!check.ok) {
          throw new Error(check.reason || 'Installer verification failed');
        }

        const lowerFile = spec.fileName.toLowerCase();
        const blobMime = lowerFile.endsWith('.deb')
          ? 'application/vnd.debian.binary-package'
          : lowerFile.endsWith('.apk')
            ? 'application/vnd.android.package-archive'
            : 'application/octet-stream';
        const blob = new Blob([bytes], { type: blobMime });
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = spec.fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);

        markDownloaded();
        showNotice(`Download ready: ${spec.fileName}`);
        return true;
      } catch {
        showNotice(`Could not verify ${spec.fileName}. Refresh the page and try again.`);
        return false;
      }
    },
    [markDownloaded, showNotice]
  );

  const registerLiveTracks = useCallback((tracks: Track[]) => {
    if (tracks.length === 0) return;
    setLiveTracks((prev) => {
      const byId = new Map<string, Track>();
      for (const t of prev) byId.set(t.id, t);
      for (const t of tracks) {
        const existing = byId.get(t.id);
        // Prefer hydrated track with remoteAudioUrl over unhydrated copy
        if (!existing || (!existing.remoteAudioUrl && t.remoteAudioUrl)) {
          byId.set(t.id, t);
        }
      }
      return Array.from(byId.values()).slice(-240);
    });
  }, []);

  const ensureTrackPersisted = useCallback(
    (trackId: string) => {
      const found = trackById.get(trackId);
      if (!found || found.source === 'curated') return;
      setExtraTracks((prev) => {
        if (prev.some((t) => t.id === found.id)) return prev;
        return [found, ...prev].slice(0, 150);
      });
    },
    [trackById]
  );

  const handleNavigate = useCallback((nextDest: NavDestination) => {
    if (nextDest.type === 'search') {
      if (typeof nextDest.initialQuery === 'string') {
        setSearchQuery(nextDest.initialQuery);
      }
      if (nextDest.searchMode) {
        setSearchMode(nextDest.searchMode);
      }
      if (nextDest.openMic) {
        setLyricsAutoListen(true);
        setLyricsMicOpen(true);
      }
    }
    setDestination(nextDest);
  }, []);

  // Load offline downloads from IndexedDB on mount
  useEffect(() => {
    let active = true;
    listOfflineTracks().then((records) => {
      if (active) setOfflineRecords(records);
    });
    return () => {
      active = false;
    };
  }, []);

  // Fetch live global home feed whenever language changes or user retries
  useEffect(() => {
    if (effectiveOfflineMode) {
      setFeedLoading(false);
      return;
    }

    const controller = new AbortController();
    setFeedLoading(true);
    setFeedError(null);

    fetchHomeFeed(catalogLanguage, controller.signal)
      .then((feed) => {
        setHomeFeed(feed);
        setFeedLoading(false);
        registerLiveTracks([...feed.trendingSongs, ...(feed.newReleases ?? [])]);
      })
      .catch((err) => {
        if ((err as Error).name === 'AbortError') return;
        setFeedError('Could not reach the live music catalog right now.');
        setFeedLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [catalogLanguage, effectiveOfflineMode, feedRetryNonce, registerLiveTracks]);

  // Fetch live search autocomplete suggestions for the top search bar
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!searchFocused || effectiveOfflineMode || trimmed.length < 2) {
      setSearchSuggestions([]);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const items = await fetchSearchSuggestions(trimmed, controller.signal);
        if (!controller.signal.aborted) {
          setSearchSuggestions(items);
        }
      } catch {
        // Ignore abort / transient suggestion errors
      }
    }, 150);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, searchFocused, effectiveOfflineMode]);

  // Close autocomplete dropdown on outside click
  useEffect(() => {
    if (!searchFocused) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [searchFocused]);

  // Fetch remote album, remote playlist, or artist discography when navigating into one
  useEffect(() => {
    const isRemoteAlbum =
      destination.type === 'album' &&
      (destination.albumId.startsWith('remote-alb-') || Boolean(destination.albumMeta?.isRemote));
    const isRemotePlaylist = destination.type === 'remote-playlist';
    const isArtist = destination.type === 'artist';

    if (!isRemoteAlbum && !isRemotePlaylist && !isArtist) {
      setRemoteCollectionLoading(false);
      return;
    }

    const cacheKey =
      destination.type === 'album'
        ? `album::${destination.albumId}`
        : destination.type === 'artist'
          ? `artist::${destination.artistId}`
          : `playlist::${destination.playlistId}`;

    if (remoteCollections[cacheKey]) {
      setRemoteCollectionLoading(false);
      return;
    }

    if (effectiveOfflineMode) {
      setRemoteCollectionLoading(false);
      return;
    }

    const controller = new AbortController();
    setRemoteCollectionLoading(true);

    const loadDetail = async () => {
      try {
        if (destination.type === 'album') {
          const { album, tracks } = await fetchRemoteAlbumDetail(destination.albumId, controller.signal);
          registerLiveTracks(tracks);
          const meta = album ?? destination.albumMeta;
          setRemoteCollections((prev) => ({
            ...prev,
            [cacheKey]: {
              title: meta?.title ?? 'Album',
              subtitle: meta
                ? `${meta.artist} · ${meta.genre} · ${meta.year}`
                : 'Full Album · Free & Ad-Free',
              description: meta?.description ?? 'Stream every track ad-free or save offline.',
              coverUrl: meta?.coverUrl ?? tracks[0]?.coverUrl,
              accentHex: meta?.accentHex ?? '#E50914',
              tracks,
            },
          }));
        } else if (destination.type === 'artist') {
          const { tracks, totalSongs, hasMore } = await fetchArtistSongsPage(
            destination.artistId,
            1,
            controller.signal
          );
          registerLiveTracks(tracks);
          const meta = destination.artistMeta;
          setRemoteCollections((prev) => ({
            ...prev,
            [cacheKey]: {
              title: meta?.name ?? 'Artist',
              subtitle: `${meta?.role ?? 'Artist'} · Complete Discography · Free & Ad-Free`,
              description: `Explore every song, collaboration, and hit by ${meta?.name ?? 'this artist'} with zero ads and instant offline downloads.`,
              coverUrl: meta?.coverUrl ?? tracks[0]?.coverUrl,
              accentHex: '#E50914',
              tracks,
              totalTracksCount: totalSongs,
              page: 2,
              hasMore,
            },
          }));
        } else if (destination.type === 'remote-playlist') {
          const { playlist, tracks } = await fetchRemotePlaylistDetail(
            destination.playlistId,
            controller.signal
          );
          registerLiveTracks(tracks);
          const meta = playlist ?? destination.playlistMeta;
          setRemoteCollections((prev) => ({
            ...prev,
            [cacheKey]: {
              title: meta?.title ?? 'Featured Playlist',
              subtitle: meta?.subtitle || 'Global Playlist · Free & Ad-Free',
              description: 'Full-length streaming with zero ads and one-click offline downloads.',
              coverUrl: meta?.coverUrl ?? tracks[0]?.coverUrl,
              accentHex: '#E50914',
              tracks,
            },
          }));
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          showNotice('Could not load tracks for this collection.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setRemoteCollectionLoading(false);
        }
      }
    };

    void loadDetail();
    return () => {
      controller.abort();
    };
  }, [destination, effectiveOfflineMode, remoteCollections, registerLiveTracks, showNotice]);

  // Sync offline metadata cache whenever records change
  useEffect(() => {
    saveCachedOfflineMeta(offlineRecords);
  }, [offlineRecords]);

  // Persist library preferences whenever changed
  useEffect(() => {
    saveLibraryState({
      likedIds,
      playlists,
      recentIds,
      recentSearches,
      extraTracks,
      offlineMode,
      volume,
      shuffle,
      repeatMode,
      audioQuality,
      catalogLanguage,
    });
  }, [
    likedIds,
    playlists,
    recentIds,
    recentSearches,
    extraTracks,
    offlineMode,
    volume,
    shuffle,
    repeatMode,
    audioQuality,
    catalogLanguage,
  ]);

  // Sync audio volume & muted state
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
      audioRef.current.muted = volume === 0;
    }
  }, [volume]);

  // Load & play a specific track (keeps audio.play() synchronous on user click whenever stream URL is already known)
  const loadAndPlayTrack = useCallback(
    async (track: Track, autoPlay: boolean) => {
      const audio = audioRef.current;
      if (!audio) return;

      if (!isTrackPlayable(track, effectiveOfflineMode, downloadedSet)) {
        showNotice(`"${track.title}" is not downloaded. Turn off Offline Mode or save it first.`);
        return;
      }

      const reqId = ++loadRequestIdRef.current;
      const effectiveVol = volume > 0 ? volume : 0.85;
      audio.muted = false;
      audio.volume = effectiveVol;

      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }

      const applyAndStart = (srcUrl: string, resolvedTrack: Track, fromOffline: boolean) => {
        setPlayingFromOfflineCache(fromOffline);
        setCurrentTime(0);
        setDuration(resolvedTrack.durationSec);

        audio.src = srcUrl;
        audio.muted = false;
        audio.volume = effectiveVol;
        audio.currentTime = 0;

        if ('mediaSession' in navigator) {
          try {
            navigator.mediaSession.metadata = new MediaMetadata({
              title: resolvedTrack.title,
              artist: resolvedTrack.artist,
              album: resolvedTrack.album,
              artwork: resolvedTrack.coverUrl
                ? [{ src: resolvedTrack.coverUrl, sizes: '512x512', type: 'image/jpeg' }]
                : [],
            });
          } catch {
            // MediaSession optional
          }
        }

        if (autoPlay) {
          audio
            .play()
            .then(() => {
              if (reqId === loadRequestIdRef.current) {
                setIsPlaying(true);
              }
            })
            .catch((err) => {
              if (reqId === loadRequestIdRef.current) {
                setIsPlaying(false);
                if ((err as Error)?.name === 'NotAllowedError') {
                  showNotice('Tap Play once to enable audio playback.');
                }
              }
            });
        }
      };

      // Fast synchronous path: remote track not yet downloaded with ready stream URL -> preserves browser user-gesture unlock!
      const directUrl =
        !downloadedSet.has(track.id) && track.source === 'remote'
          ? getPreferredRemoteAudioUrl(track, audioQuality)
          : undefined;
      if (directUrl) {
        applyAndStart(directUrl, track, false);
        return;
      }

      // Async path: offline IndexedDB copy or remote track needing hydration
      let srcUrl = '';
      let fromOffline = false;
      let resolvedTrack = track;

      const offlineBlob = await getOfflineTrackBlob(track.id);
      if (reqId !== loadRequestIdRef.current) return;

      if (offlineBlob) {
        srcUrl = URL.createObjectURL(offlineBlob);
        objectUrlRef.current = srcUrl;
        fromOffline = true;
      } else if (track.source === 'remote') {
        try {
          const resolved = await resolveTrackStreamUrl(track, audioQuality);
          if (reqId !== loadRequestIdRef.current) return;
          if (resolved.hydratedTrack) {
            resolvedTrack = resolved.hydratedTrack;
            registerLiveTracks([resolved.hydratedTrack]);
          }
          if (!resolved.url) {
            showNotice(`Stream unavailable for "${track.title}" right now.`);
            setIsPlaying(false);
            return;
          }
          srcUrl = resolved.url;
        } catch {
          if (reqId !== loadRequestIdRef.current) return;
          showNotice(`Could not load audio stream for "${track.title}".`);
          setIsPlaying(false);
          return;
        }
      } else {
        showNotice(`"${track.title}" is not available locally.`);
        setIsPlaying(false);
        return;
      }

      applyAndStart(srcUrl, resolvedTrack, fromOffline);
    },
    [effectiveOfflineMode, downloadedSet, audioQuality, showNotice, volume, registerLiveTracks]
  );

  // Play track within a context list
  const handlePlayTrack = useCallback(
    (track: Track, contextTracks: Track[]) => {
      if (currentTrack?.id === track.id) {
        const audio = audioRef.current;
        if (!audio) return;
        if (isPlaying) {
          audio.pause();
          setIsPlaying(false);
        } else {
          if (!isTrackPlayable(track, effectiveOfflineMode, downloadedSet)) {
            showNotice('Turn off Offline Mode or download this track to resume.');
            return;
          }
          audio
            .play()
            .then(() => setIsPlaying(true))
            .catch(() => setIsPlaying(false));
        }
        return;
      }

      if (!isTrackPlayable(track, effectiveOfflineMode, downloadedSet)) {
        showNotice(`"${track.title}" is not downloaded for Offline Mode.`);
        return;
      }

      const nextQueue = contextTracks.length > 0 ? contextTracks : [track];
      const idx = nextQueue.findIndex((t) => t.id === track.id);
      const resolvedIdx = idx >= 0 ? idx : 0;

      registerLiveTracks([track]);
      setQueue(nextQueue);
      setCurrentIndex(resolvedIdx);
      setRecentIds((prev) => [track.id, ...prev.filter((id) => id !== track.id)].slice(0, 20));
      void loadAndPlayTrack(track, true);
    },
    [
      currentTrack,
      isPlaying,
      effectiveOfflineMode,
      downloadedSet,
      showNotice,
      registerLiveTracks,
      loadAndPlayTrack,
    ]
  );

  const handlePlayAlbum = useCallback(
    async (album: AlbumCollection) => {
      const isRemote = Boolean(album.isRemote) || album.id.startsWith('remote-alb-');

      if (!isRemote) {
        const albumTracks = allTracks.filter((t) => t.albumId === album.id);
        if (albumTracks.length === 0) return;

        if (currentTrack && currentTrack.albumId === album.id) {
          const audio = audioRef.current;
          if (!audio) return;
          if (isPlaying) {
            audio.pause();
            setIsPlaying(false);
          } else {
            audio
              .play()
              .then(() => setIsPlaying(true))
              .catch(() => setIsPlaying(false));
          }
          return;
        }

        const firstPlayable = albumTracks.find((t) =>
          isTrackPlayable(t, effectiveOfflineMode, downloadedSet)
        );
        if (!firstPlayable) {
          showNotice('No tracks in this album are downloaded for Offline Mode.');
          return;
        }
        handlePlayTrack(firstPlayable, albumTracks);
        return;
      }

      if (effectiveOfflineMode) {
        showNotice('Disable Offline Mode to stream full albums from the global catalog.');
        return;
      }

      const cacheKey = `album::${album.id}`;
      let tracks = remoteCollections[cacheKey]?.tracks;

      if (!tracks) {
        try {
          const detail = await fetchRemoteAlbumDetail(album.id);
          tracks = detail.tracks;
          registerLiveTracks(tracks);
          const meta = detail.album ?? album;
          setRemoteCollections((prev) => ({
            ...prev,
            [cacheKey]: {
              title: meta.title,
              subtitle: `${meta.artist} · ${meta.genre} · ${meta.year}`,
              description: meta.description,
              coverUrl: meta.coverUrl ?? tracks?.[0]?.coverUrl,
              accentHex: meta.accentHex ?? '#E50914',
              tracks: tracks ?? [],
            },
          }));
        } catch {
          showNotice(`Could not load "${album.title}" right now.`);
          return;
        }
      }

      if (!tracks || tracks.length === 0) {
        showNotice(`No playable tracks found in "${album.title}".`);
        return;
      }

      handlePlayTrack(tracks[0], tracks);
    },
    [
      allTracks,
      currentTrack,
      isPlaying,
      effectiveOfflineMode,
      downloadedSet,
      remoteCollections,
      registerLiveTracks,
      showNotice,
      handlePlayTrack,
    ]
  );

  const handlePlayRemotePlaylist = useCallback(
    async (playlist: RemotePlaylistSummary) => {
      if (effectiveOfflineMode) {
        showNotice('Disable Offline Mode to stream global playlists.');
        return;
      }

      const cacheKey = `playlist::${playlist.id}`;
      let tracks = remoteCollections[cacheKey]?.tracks;

      if (!tracks) {
        try {
          const detail = await fetchRemotePlaylistDetail(playlist.id);
          tracks = detail.tracks;
          registerLiveTracks(tracks);
          const meta = detail.playlist ?? playlist;
          setRemoteCollections((prev) => ({
            ...prev,
            [cacheKey]: {
              title: meta.title,
              subtitle: meta.subtitle || 'Global Playlist · Free & Ad-Free',
              description: 'Full-length streaming with zero ads and one-click offline downloads.',
              coverUrl: meta.coverUrl ?? tracks?.[0]?.coverUrl,
              accentHex: '#E50914',
              tracks: tracks ?? [],
            },
          }));
        } catch {
          showNotice(`Could not load "${playlist.title}" right now.`);
          return;
        }
      }

      if (!tracks || tracks.length === 0) {
        showNotice(`No tracks found in "${playlist.title}".`);
        return;
      }

      handlePlayTrack(tracks[0], tracks);
    },
    [effectiveOfflineMode, remoteCollections, registerLiveTracks, showNotice, handlePlayTrack]
  );

  const handleTogglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!currentTrack) {
      const candidatePool =
        !effectiveOfflineMode && homeFeed?.trendingSongs.length
          ? homeFeed.trendingSongs
          : allTracks;
      const firstPlayable = candidatePool.find((t) =>
        isTrackPlayable(t, effectiveOfflineMode, downloadedSet)
      );
      if (firstPlayable) {
        handlePlayTrack(firstPlayable, candidatePool);
      } else {
        showNotice('Download a song or disable Offline Mode to play.');
      }
      return;
    }

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      if (!isTrackPlayable(currentTrack, effectiveOfflineMode, downloadedSet)) {
        showNotice('This track is unavailable in Offline Mode.');
        return;
      }
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  }, [
    currentTrack,
    homeFeed,
    allTracks,
    effectiveOfflineMode,
    downloadedSet,
    isPlaying,
    handlePlayTrack,
    showNotice,
  ]);

  const handleNext = useCallback(() => {
    if (queue.length === 0) return;
    const nextIdx = getNextTrackIndex({
      queueLength: queue.length,
      currentIndex,
      repeatMode,
      shuffle,
    });
    if (nextIdx === null) {
      setIsPlaying(false);
      return;
    }
    const candidate = queue[nextIdx];
    if (!candidate) return;
    if (!isTrackPlayable(candidate, effectiveOfflineMode, downloadedSet)) {
      const fallbackIdx = queue.findIndex((t) =>
        isTrackPlayable(t, effectiveOfflineMode, downloadedSet)
      );
      if (fallbackIdx === -1) {
        setIsPlaying(false);
        showNotice('No other downloaded tracks in queue.');
        return;
      }
      setCurrentIndex(fallbackIdx);
      void loadAndPlayTrack(queue[fallbackIdx], true);
      return;
    }
    setCurrentIndex(nextIdx);
    void loadAndPlayTrack(candidate, true);
  }, [queue, currentIndex, repeatMode, shuffle, effectiveOfflineMode, downloadedSet, loadAndPlayTrack, showNotice]);

  const handlePrevious = useCallback(() => {
    if (queue.length === 0) return;
    const prev = getPreviousTrackIndex({
      queueLength: queue.length,
      currentIndex,
      currentTimeSec: currentTime,
      repeatMode,
    });
    if (!prev) return;
    if (prev.restartCurrent && audioRef.current) {
      audioRef.current.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const candidate = queue[prev.index];
    if (!candidate) return;
    setCurrentIndex(prev.index);
    void loadAndPlayTrack(candidate, true);
  }, [queue, currentIndex, currentTime, repeatMode, loadAndPlayTrack]);

  const handleSeek = useCallback((timeSec: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = timeSec;
    setCurrentTime(timeSec);
  }, []);

  const handleCycleRepeat = useCallback(() => {
    setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  // Remember last non-lyrics route so the Lyrics button toggles cleanly like Spotify desktop
  useEffect(() => {
    if (destination.type !== 'lyrics') {
      lastNonLyricsDestRef.current = destination;
    }
  }, [destination]);

  const handleToggleLyricsView = useCallback(() => {
    setDestination((prev) =>
      prev.type === 'lyrics' ? lastNonLyricsDestRef.current : { type: 'lyrics' }
    );
  }, []);

  const handleOpenFullScreen = useCallback((mode: FullScreenStageMode = 'stage') => {
    setFullScreenMode(mode);
    setFullScreenPlayerOpen(true);
  }, []);

  // Spacebar shortcut for play/pause and F shortcut to open fullscreen player
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (
        (e.key === 'f' || e.key === 'F') &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !fullScreenPlayerOpen &&
        queue.length > 0 &&
        currentIndex >= 0
      ) {
        e.preventDefault();
        handleOpenFullScreen(destination.type === 'lyrics' ? 'lyrics' : 'stage');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, fullScreenPlayerOpen, queue.length, currentIndex, destination.type, handleOpenFullScreen]);

  // Download or remove a single track in IndexedDB
  const downloadSingleTrack = useCallback(
    async (track: Track): Promise<boolean> => {
      setDownloadingIds((prev) => new Set(prev).add(track.id));
      try {
        let blob: Blob;
        let trackToSave = track;

        if (track.source === 'remote') {
          const resolved = await resolveTrackStreamUrl(track, audioQuality);
          if (resolved.hydratedTrack) {
            trackToSave = resolved.hydratedTrack;
            registerLiveTracks([resolved.hydratedTrack]);
          }
          if (!resolved.url) {
            throw new Error('No audio stream URL available');
          }
          let resp: Response | null = null;
          try {
            resp = await fetch(resolved.url);
          } catch {
            resp = null;
          }
          if (!resp || !resp.ok) {
            const proxyUrl = getAudioProxyUrl(resolved.url);
            if (!proxyUrl) throw new Error(`Download failed (${resp?.status ?? 'network'})`);
            resp = await fetch(proxyUrl);
          }
          if (!resp.ok) throw new Error(`Download failed (${resp.status})`);
          blob = await resp.blob();
        } else {
          throw new Error('Track is already local or unavailable for download');
        }

        const meta = await saveOfflineTrack(trackToSave, blob);
        setOfflineRecords((prev) => ({ ...prev, [trackToSave.id]: meta }));
        return true;
      } catch {
        showNotice(`Could not download "${track.title}" for offline playback.`);
        return false;
      } finally {
        setDownloadingIds((prev) => {
          const next = new Set(prev);
          next.delete(track.id);
          return next;
        });
      }
    },
    [audioQuality, registerLiveTracks, showNotice]
  );

  const handleToggleDownload = useCallback(
    async (track: Track) => {
      if (downloadedSet.has(track.id)) {
        await deleteOfflineTrack(track.id);
        setOfflineRecords((prev) => {
          const next = { ...prev };
          delete next[track.id];
          return next;
        });
        if (track.source === 'local') {
          setExtraTracks((prev) => prev.filter((t) => t.id !== track.id));
        }
        showNotice(`Removed "${track.title}" from offline storage.`);
        return;
      }

      const ok = await downloadSingleTrack(track);
      if (ok) {
        showNotice(`Saved "${track.title}" (${audioQuality === '320kbps' ? '320 kbps' : '160 kbps'}) for offline listening.`);
      }
    },
    [downloadedSet, downloadSingleTrack, audioQuality, showNotice]
  );

  const handleDownloadTracks = useCallback(
    async (tracksToSave: Track[]) => {
      const pending = tracksToSave.filter((t) => !downloadedSet.has(t.id));
      if (pending.length === 0) {
        showNotice('All tracks in this collection are already saved offline.');
        return;
      }
      const batch = pending.slice(0, 12);
      if (pending.length > 12) {
        showNotice(`Downloading first 12 tracks for offline playback...`);
      }
      let saved = 0;
      for (const track of batch) {
        const ok = await downloadSingleTrack(track);
        if (ok) saved += 1;
      }
      if (saved > 0) {
        showNotice(`Saved ${saved} ${saved === 1 ? 'track' : 'tracks'} for offline listening.`);
      }
    },
    [downloadedSet, downloadSingleTrack, showNotice]
  );

  const handleClearAllDownloads = useCallback(async () => {
    await clearAllOfflineTracks();
    setOfflineRecords({});
    setExtraTracks((prev) => prev.filter((t) => t.source !== 'local'));
    showNotice('Cleared all offline downloads.');
  }, [showNotice]);

  // Import local audio files (MP3/WAV/OGG/M4A/FLAC) into IndexedDB offline library
  const handleImportLocalFiles = useCallback(
    async (files: FileList) => {
      const imported: Track[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(file.name)) {
          continue;
        }
        const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
        const durationSec = await probeAudioDuration(file);
        const track: Track = {
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          title: cleanTitle || 'Imported Track',
          artist: 'Local Audio File',
          album: 'Imported Library',
          albumId: 'local-imports',
          genre: 'Electronic',
          year: new Date().getFullYear(),
          durationSec,
          coverUrl: COVER_ART.velvetLofi,
          accentHex: '#E50914',
          source: 'local',
        };
        const meta = await saveOfflineTrack(track, file);
        setOfflineRecords((prev) => ({ ...prev, [track.id]: meta }));
        imported.push(track);
      }

      if (imported.length > 0) {
        setExtraTracks((prev) => [...imported, ...prev]);
        setDestination({ type: 'offline' });
        showNotice(`Imported ${imported.length} audio ${imported.length === 1 ? 'file' : 'files'} for offline playback.`);
      } else {
        showNotice('Select valid audio files (MP3, WAV, OGG, M4A, or FLAC).');
      }
    },
    [showNotice]
  );

  // Playlist & Library mutations
  const handleToggleLike = useCallback(
    (trackId: string) => {
      ensureTrackPersisted(trackId);
      setLikedIds((prev) => toggleIdInList(prev, trackId));
    },
    [ensureTrackPersisted]
  );

  const handleCreatePlaylist = useCallback(
    (name: string, description: string) => {
      const created: Playlist = {
        id: `pl-${Date.now()}`,
        name,
        description: description || 'Custom ad-free playlist.',
        trackIds: [],
        createdAt: Date.now(),
      };
      setPlaylists((prev) => [created, ...prev]);
      setDestination({ type: 'playlist', playlistId: created.id });
      showNotice(`Created playlist "${name}".`);
    },
    [showNotice]
  );

  const handleAddToPlaylist = useCallback(
    (playlistId: string, trackId: string) => {
      ensureTrackPersisted(trackId);
      let targetName = '';
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          targetName = pl.name;
          if (pl.trackIds.includes(trackId)) return pl;
          return { ...pl, trackIds: [...pl.trackIds, trackId] };
        })
      );
      if (targetName) {
        showNotice(`Added track to "${targetName}".`);
      }
    },
    [ensureTrackPersisted, showNotice]
  );

  const handleRemoveFromPlaylist = useCallback(
    (playlistId: string, trackId: string) => {
      setPlaylists((prev) =>
        prev.map((pl) =>
          pl.id === playlistId
            ? { ...pl, trackIds: pl.trackIds.filter((id) => id !== trackId) }
            : pl
        )
      );
      showNotice('Removed track from playlist.');
    },
    [showNotice]
  );

  const handleDeletePlaylist = useCallback(
    (playlistId: string) => {
      setPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
      setDestination({ type: 'home' });
      showNotice('Deleted playlist.');
    },
    [showNotice]
  );

  const handleAddToQueue = useCallback(
    (track: Track) => {
      registerLiveTracks([track]);
      setQueue((prev) => [...prev, track]);
      showNotice(`Added "${track.title}" to queue.`);
    },
    [registerLiveTracks, showNotice]
  );

  const handleSelectQueueIndex = useCallback(
    (idx: number) => {
      const target = queue[idx];
      if (!target) return;
      if (!isTrackPlayable(target, effectiveOfflineMode, downloadedSet)) {
        showNotice(`"${target.title}" is not downloaded for Offline Mode.`);
        return;
      }
      setCurrentIndex(idx);
      void loadAndPlayTrack(target, true);
    },
    [queue, effectiveOfflineMode, downloadedSet, showNotice, loadAndPlayTrack]
  );

  const handleRemoveQueueIndex = useCallback((idx: number) => {
    setQueue((prev) => prev.filter((_, i) => i !== idx));
  }, []);

  const handleToggleOfflineMode = useCallback(() => {
    setOfflineMode((prev) => {
      const next = !prev;
      showNotice(
        next
          ? 'Offline Mode enabled — playing downloaded tracks only.'
          : 'Offline Mode disabled — full streaming restored.'
      );
      return next;
    });
  }, [showNotice]);

  const handleChangeAudioQuality = useCallback(
    (nextQuality: AudioQuality) => {
      setAudioQuality(nextQuality);
      showNotice(
        nextQuality === '320kbps'
          ? 'Audio quality set to High (320 kbps).'
          : 'Audio quality set to Data Saver (160 kbps).'
      );
    },
    [showNotice]
  );

  const handleRecordSearch = useCallback((q: string) => {
    const clean = q.trim();
    if (clean.length < 2) return;
    setRecentSearches((prev) => [
      clean,
      ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase()),
    ].slice(0, 10));
  }, []);

  const handleRemoveRecentSearch = useCallback((q: string) => {
    setRecentSearches((prev) => prev.filter((item) => item.toLowerCase() !== q.toLowerCase()));
  }, []);

  // Wire Electron desktop global media keys & system tray controls
  useEffect(() => {
    const unsubscribe = window.vybeDesktop?.onMediaCommand?.((command) => {
      if (command === 'play-pause') handleTogglePlay();
      else if (command === 'next') handleNext();
      else if (command === 'previous') handlePrevious();
    });
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [handleTogglePlay, handleNext, handlePrevious]);

  // Wire native Android/iOS lock-screen & headphone MediaSession controls
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const safeSet = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Action unsupported in this browser
      }
    };
    safeSet('play', () => {
      if (!isPlaying) handleTogglePlay();
    });
    safeSet('pause', () => {
      if (isPlaying) handleTogglePlay();
    });
    safeSet('previoustrack', handlePrevious);
    safeSet('nexttrack', handleNext);
    safeSet('seekto', (details) => {
      if (typeof details.seekTime === 'number' && Number.isFinite(details.seekTime)) {
        handleSeek(details.seekTime);
      }
    });
    try {
      ms.playbackState = currentTrack ? (isPlaying ? 'playing' : 'paused') : 'none';
    } catch {
      // Optional
    }
    return () => {
      safeSet('play', null);
      safeSet('pause', null);
      safeSet('previoustrack', null);
      safeSet('nexttrack', null);
      safeSet('seekto', null);
    };
  }, [currentTrack, isPlaying, handleTogglePlay, handlePrevious, handleNext, handleSeek]);

  const handleLoadMoreArtistSongs = useCallback(
    async (artistId: string) => {
      const cacheKey = `artist::${artistId}`;
      const existing = remoteCollections[cacheKey];
      if (!existing || !existing.hasMore || remoteCollectionLoadingMore) return;

      const nextPage = (existing.page ?? 2) + 1;
      setRemoteCollectionLoadingMore(true);
      try {
        const res = await fetchArtistSongsPage(artistId, nextPage);
        registerLiveTracks(res.tracks);
        setRemoteCollections((prev) => {
          const current = prev[cacheKey];
          if (!current) return prev;
          return {
            ...prev,
            [cacheKey]: {
              ...current,
              tracks: deduplicateTracks([...current.tracks, ...res.tracks]),
              totalTracksCount: Math.max(current.totalTracksCount ?? 0, res.totalSongs),
              page: nextPage,
              hasMore: res.hasMore,
            },
          };
        });
      } catch {
        showNotice('Could not load more songs right now.');
      } finally {
        setRemoteCollectionLoadingMore(false);
      }
    },
    [remoteCollections, remoteCollectionLoadingMore, registerLiveTracks, showNotice]
  );

  const handleTopSearchChange = useCallback(
    (value: string) => {
      setSearchQuery(value);
      if (destination.type !== 'search') {
        setDestination({ type: 'search' });
      }
    },
    [destination.type]
  );

  const handleSelectSuggestion = useCallback(
    (item: SearchSuggestionItem) => {
      setSearchFocused(false);
      if (item.kind === 'artist' && item.artistMeta) {
        handleRecordSearch(item.artistMeta.name);
        setDestination({
          type: 'artist',
          artistId: item.artistMeta.id,
          artistMeta: item.artistMeta,
        });
        return;
      }
      if (item.kind === 'album' && item.albumMeta) {
        handleRecordSearch(item.albumMeta.title);
        setDestination({
          type: 'album',
          albumId: item.albumMeta.id,
          albumMeta: item.albumMeta,
        });
        return;
      }
      setSearchQuery(item.title);
      handleRecordSearch(item.title);
      setDestination({ type: 'search' });
    },
    [handleRecordSearch]
  );

  // View Title for Top Bar
  const viewBreadcrumb = useMemo(() => {
    switch (destination.type) {
      case 'home':
        return 'Home';
      case 'search':
        return 'Search';
      case 'library':
        return 'Your Library';
      case 'offline':
        return 'Offline Library';
      case 'liked':
        return 'Liked Songs';
      case 'playlists':
        return 'Playlists';
      case 'recent':
        return 'Recently Played';
      case 'artists':
        return 'Artists';
      case 'albums':
        return 'Albums';
      case 'lyrics':
        return 'Lyrics';
      case 'equalizer':
        return 'Equalizer';
      case 'settings':
        return 'Settings';
      case 'profile':
        return 'Your Profile';
      case 'auth':
        return destination.mode === 'signup' ? 'Create Account' : 'Sign In';
      case 'download':
        return 'Download App';
      case 'album': {
        const remoteKey = `album::${destination.albumId}`;
        return (
          remoteCollections[remoteKey]?.title ??
          destination.albumMeta?.title ??
          'Album'
        );
      }
      case 'artist': {
        const remoteKey = `artist::${destination.artistId}`;
        return (
          remoteCollections[remoteKey]?.title ??
          destination.artistMeta?.name ??
          'Artist'
        );
      }
      case 'remote-playlist': {
        const remoteKey = `playlist::${destination.playlistId}`;
        return (
          remoteCollections[remoteKey]?.title ??
          destination.playlistMeta?.title ??
          'Featured Playlist'
        );
      }
      case 'playlist':
        return playlists.find((p) => p.id === destination.playlistId)?.name ?? 'Playlist';
    }
  }, [destination, playlists, remoteCollections]);

  const topSearchedTracks = useMemo(
    () => buildTopSearchedTracks(homeFeed?.newReleases ?? [], homeFeed?.trendingSongs ?? [], 10),
    [homeFeed]
  );

  const profileInitials = useMemo(
    () =>
      (userProfile.name || 'VY')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('') || 'VY',
    [userProfile.name]
  );

  const renderMainContent = () => {
    if (destination.type === 'home') {
      return (
        <HomeView
          homeFeed={homeFeed}
          feedLoading={feedLoading}
          feedError={feedError}
          catalogLanguage={catalogLanguage}
          onChangeLanguage={setCatalogLanguage}
          onRetryFeed={() => setFeedRetryNonce((n) => n + 1)}
          fallbackAlbums={[]}
          fallbackTracks={offlineTrackList}
          recentTracks={recentTracks}
          popularArtists={popularArtists}
          playlists={playlists}
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          visualizerEnabled={sketchSettings.visualizerEnabled}
          likedIds={likedSet}
          downloadedIds={downloadedSet}
          downloadingIds={downloadingIds}
          offlineMode={effectiveOfflineMode}
          queueOpen={queueOpen}
          onNavigate={handleNavigate}
          onOpenCreatePlaylist={() => setCreatePlaylistOpen(true)}
          onPlayTrack={handlePlayTrack}
          onPlayAlbum={handlePlayAlbum}
          onPlayRemotePlaylist={handlePlayRemotePlaylist}
          onDownloadTracks={handleDownloadTracks}
          onToggleLike={handleToggleLike}
          onToggleDownload={handleToggleDownload}
          onAddToQueue={handleAddToQueue}
          onAddToPlaylist={handleAddToPlaylist}
        />
      );
    }

    if (destination.type === 'search') {
      return (
        <SearchView
          query={searchQuery}
          onQueryChange={setSearchQuery}
          searchMode={searchMode}
          onSearchModeChange={setSearchMode}
          onOpenLyricsMic={(autoListen = true) => {
            setLyricsAutoListen(autoListen);
            setLyricsMicOpen(true);
          }}
          recentSearches={recentSearches}
          onRecordSearch={handleRecordSearch}
          onRemoveRecentSearch={handleRemoveRecentSearch}
          topSearchedTracks={topSearchedTracks}
          offlineTracks={offlineTrackList}
          playlists={playlists}
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          likedIds={likedSet}
          downloadedIds={downloadedSet}
          downloadingIds={downloadingIds}
          offlineMode={effectiveOfflineMode}
          browserOnline={browserOnline}
          onNavigate={handleNavigate}
          onPlayTrack={handlePlayTrack}
          onPlayAlbum={handlePlayAlbum}
          onPlayRemotePlaylist={handlePlayRemotePlaylist}
          onToggleLike={handleToggleLike}
          onToggleDownload={handleToggleDownload}
          onAddToQueue={handleAddToQueue}
          onAddToPlaylist={handleAddToPlaylist}
          onRegisterDiscoveredTracks={registerLiveTracks}
        />
      );
    }

    if (destination.type === 'offline') {
      return (
        <OfflineLibraryView
          offlineRecords={offlineRecords}
          allTracks={allTracks}
          curatedTracks={homeFeed?.trendingSongs ?? []}
          playlists={playlists}
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          likedIds={likedSet}
          downloadingIds={downloadingIds}
          offlineMode={effectiveOfflineMode}
          audioQuality={audioQuality}
          onChangeAudioQuality={handleChangeAudioQuality}
          onToggleOfflineMode={handleToggleOfflineMode}
          onPlayTrack={handlePlayTrack}
          onToggleLike={handleToggleLike}
          onToggleDownload={handleToggleDownload}
          onDownloadStarterPack={() => {
            const pack = !effectiveOfflineMode && homeFeed?.trendingSongs.length
              ? homeFeed.trendingSongs.slice(0, 4)
              : [];
            if (pack.length > 0) {
              void handleDownloadTracks(pack);
            } else {
              showNotice('Go online to download trending songs for offline listening.');
            }
          }}
          onClearAllDownloads={handleClearAllDownloads}
          onImportLocalFiles={handleImportLocalFiles}
          onAddToQueue={handleAddToQueue}
          onAddToPlaylist={handleAddToPlaylist}
        />
      );
    }

    if (destination.type === 'library') {
      return (
        <LibraryHubView
          likedTracks={likedTracks}
          offlineTracks={offlineTrackList}
          recentTracks={recentTracks}
          playlists={playlists}
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          likedIds={likedSet}
          downloadedIds={downloadedSet}
          downloadingIds={downloadingIds}
          offlineMode={effectiveOfflineMode}
          onNavigate={handleNavigate}
          onOpenCreatePlaylist={() => setCreatePlaylistOpen(true)}
          onImportLocalFiles={handleImportLocalFiles}
          onPlayTrack={handlePlayTrack}
          onToggleLike={handleToggleLike}
          onToggleDownload={handleToggleDownload}
          onAddToQueue={handleAddToQueue}
          onAddToPlaylist={handleAddToPlaylist}
        />
      );
    }

    if (
      destination.type === 'playlists' ||
      destination.type === 'recent' ||
      destination.type === 'artists' ||
      destination.type === 'albums'
    ) {
      return (
        <BrowseGridView
          kind={destination.type}
          playlists={playlists}
          editorialPlaylists={[...(homeFeed?.charts ?? []), ...(homeFeed?.playlists ?? [])]}
          recentTracks={recentTracks}
          artists={popularArtists}
          albums={homeFeed?.albums ?? []}
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          likedIds={likedSet}
          downloadedIds={downloadedSet}
          downloadingIds={downloadingIds}
          offlineMode={effectiveOfflineMode}
          onNavigate={handleNavigate}
          onOpenCreatePlaylist={() => setCreatePlaylistOpen(true)}
          onPlayTrack={handlePlayTrack}
          onPlayAlbum={handlePlayAlbum}
          onPlayRemotePlaylist={handlePlayRemotePlaylist}
          onToggleLike={handleToggleLike}
          onToggleDownload={handleToggleDownload}
          onAddToQueue={handleAddToQueue}
          onAddToPlaylist={handleAddToPlaylist}
        />
      );
    }

    if (destination.type === 'lyrics') {
      return (
        <LyricsView
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          currentTime={currentTime}
          visualizerEnabled={sketchSettings.visualizerEnabled}
          onTogglePlay={handleTogglePlay}
          onSeek={handleSeek}
          onOpenFullScreenLyrics={() => handleOpenFullScreen('lyrics')}
          onNavigate={handleNavigate}
        />
      );
    }

    if (destination.type === 'equalizer') {
      return (
        <EqualizerView
          eqState={eqState}
          isPlaying={isPlaying}
          currentTrackTitle={currentTrack?.title}
          onToggleEnabled={handleToggleEq}
          onSelectPreset={handleSelectEqPreset}
          onChangeBand={handleChangeEqBand}
          onReset={handleResetEq}
        />
      );
    }

    if (destination.type === 'settings') {
      return (
        <SettingsView
          theme={theme}
          audioQuality={audioQuality}
          catalogLanguage={catalogLanguage}
          offlineMode={offlineMode}
          offlineCount={downloadedSet.size}
          settings={sketchSettings}
          isInstalled={isInstalled}
          onSetTheme={handleSetTheme}
          onChangeAudioQuality={handleChangeAudioQuality}
          onChangeCatalogLanguage={setCatalogLanguage}
          onToggleOfflineMode={handleToggleOfflineMode}
          onUpdateSettings={handleUpdateSketchSettings}
          onClearAllDownloads={handleClearAllDownloads}
          onNavigate={handleNavigate}
        />
      );
    }

    if (destination.type === 'profile' || destination.type === 'auth') {
      return (
        <ProfileAuthView
          mode={destination.type === 'auth' ? (destination.mode ?? 'login') : 'profile'}
          profile={userProfile}
          likedCount={likedIds.length}
          offlineCount={downloadedSet.size}
          playlistsCount={playlists.length}
          recentCount={recentTracks.length}
          onUpdateProfile={setUserProfile}
          onNavigate={handleNavigate}
          onNotify={showNotice}
        />
      );
    }

    if (destination.type === 'liked') {
      return (
        <CollectionView
          kind="liked"
          title="Liked Songs"
          subtitle="Personal Library · Ad-Free"
          description="Every song you favorited across the global catalog and your personal library."
          tracks={likedTracks}
          playlists={playlists}
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          likedIds={likedSet}
          downloadedIds={downloadedSet}
          downloadingIds={downloadingIds}
          offlineMode={effectiveOfflineMode}
          onPlayTrack={handlePlayTrack}
          onDownloadAll={handleDownloadTracks}
          onToggleLike={handleToggleLike}
          onToggleDownload={handleToggleDownload}
          onAddToQueue={handleAddToQueue}
          onAddToPlaylist={handleAddToPlaylist}
          onBrowseCatalog={() => setDestination({ type: 'home' })}
        />
      );
    }

    if (destination.type === 'download') {
      return (
        <DownloadView
          platform={platform}
          isInstallable={isInstallable}
          isInstalled={isInstalled}
          isIOS={isIOS}
          onInstallPWA={installPWA}
          onDownloadDesktop={handleDownloadDesktop}
        />
      );
    }

    if (destination.type === 'album') {
      const isRemote =
        destination.albumId.startsWith('remote-alb-') || Boolean(destination.albumMeta?.isRemote);

      if (isRemote) {
        const cached = remoteCollections[`album::${destination.albumId}`];
        const meta = destination.albumMeta;
        return (
          <CollectionView
            kind="album"
            title={cached?.title ?? meta?.title ?? 'Album'}
            subtitle={
              cached?.subtitle ??
              (meta ? `${meta.artist} · ${meta.genre} · ${meta.year}` : 'Global Album · Ad-Free')
            }
            description={
              cached?.description ?? meta?.description ?? 'Full-length album streaming with zero ads.'
            }
            coverUrl={cached?.coverUrl ?? meta?.coverUrl}
            accentHex={cached?.accentHex ?? meta?.accentHex ?? '#E50914'}
            tracks={cached?.tracks ?? []}
            playlists={playlists}
            currentTrack={currentTrack}
            isPlaying={isPlaying}
            likedIds={likedSet}
            downloadedIds={downloadedSet}
            downloadingIds={downloadingIds}
            offlineMode={effectiveOfflineMode}
            loading={remoteCollectionLoading && !cached}
            onPlayTrack={handlePlayTrack}
            onDownloadAll={handleDownloadTracks}
            onToggleLike={handleToggleLike}
            onToggleDownload={handleToggleDownload}
            onAddToQueue={handleAddToQueue}
            onAddToPlaylist={handleAddToPlaylist}
            onBrowseCatalog={() => setDestination({ type: 'search' })}
          />
        );
      }

      return (
        <div className="py-16 text-center text-sm text-[var(--text-secondary)]">
          Album unavailable. Search for any album from the global catalog.
        </div>
      );
    }

    if (destination.type === 'artist') {
      const cached = remoteCollections[`artist::${destination.artistId}`];
      const meta = destination.artistMeta;
      return (
        <CollectionView
          kind="artist"
          title={cached?.title ?? meta?.name ?? 'Artist'}
          subtitle={cached?.subtitle ?? `${meta?.role ?? 'Artist'} · Complete Discography`}
          description={
            cached?.description ??
            'Stream every song by this artist ad-free or save tracks for offline listening.'
          }
          coverUrl={cached?.coverUrl ?? meta?.coverUrl}
          accentHex="#E50914"
          tracks={cached?.tracks ?? []}
          totalTracksCount={cached?.totalTracksCount}
          hasMore={Boolean(cached?.hasMore)}
          loadingMore={remoteCollectionLoadingMore}
          onLoadMore={() => void handleLoadMoreArtistSongs(destination.artistId)}
          playlists={playlists}
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          likedIds={likedSet}
          downloadedIds={downloadedSet}
          downloadingIds={downloadingIds}
          offlineMode={effectiveOfflineMode}
          loading={remoteCollectionLoading && !cached}
          onPlayTrack={handlePlayTrack}
          onDownloadAll={handleDownloadTracks}
          onToggleLike={handleToggleLike}
          onToggleDownload={handleToggleDownload}
          onAddToQueue={handleAddToQueue}
          onAddToPlaylist={handleAddToPlaylist}
          onBrowseCatalog={() => setDestination({ type: 'search' })}
        />
      );
    }

    if (destination.type === 'remote-playlist') {
      const cached = remoteCollections[`playlist::${destination.playlistId}`];
      const meta = destination.playlistMeta;
      return (
        <CollectionView
          kind="playlist"
          title={cached?.title ?? meta?.title ?? 'Featured Playlist'}
          subtitle={cached?.subtitle ?? meta?.subtitle ?? 'Global Playlist · Free & Ad-Free'}
          description={
            cached?.description ?? 'Stream every track ad-free or download for offline listening.'
          }
          coverUrl={cached?.coverUrl ?? meta?.coverUrl}
          accentHex={cached?.accentHex ?? '#E50914'}
          tracks={cached?.tracks ?? []}
          playlists={playlists}
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          likedIds={likedSet}
          downloadedIds={downloadedSet}
          downloadingIds={downloadingIds}
          offlineMode={effectiveOfflineMode}
          loading={remoteCollectionLoading && !cached}
          onPlayTrack={handlePlayTrack}
          onDownloadAll={handleDownloadTracks}
          onToggleLike={handleToggleLike}
          onToggleDownload={handleToggleDownload}
          onAddToQueue={handleAddToQueue}
          onAddToPlaylist={handleAddToPlaylist}
          onBrowseCatalog={() => setDestination({ type: 'home' })}
        />
      );
    }

    const activePlaylist = playlists.find((p) => p.id === destination.playlistId);
    if (!activePlaylist) {
      return (
        <div className="py-16 text-center text-sm text-[var(--text-secondary)]">
          Playlist not found.
        </div>
      );
    }

    const playlistTracks = activePlaylist.trackIds
      .map((id) => trackById.get(id))
      .filter((t): t is Track => Boolean(t));

    return (
      <CollectionView
        kind="playlist"
        title={activePlaylist.name}
        subtitle="Custom Playlist · Free & Ad-Free"
        description={activePlaylist.description}
        coverUrl={activePlaylist.coverUrl ?? playlistTracks[0]?.coverUrl}
        tracks={playlistTracks}
        playlists={playlists}
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        likedIds={likedSet}
        downloadedIds={downloadedSet}
        downloadingIds={downloadingIds}
        offlineMode={effectiveOfflineMode}
        onPlayTrack={handlePlayTrack}
        onDownloadAll={handleDownloadTracks}
        onToggleLike={handleToggleLike}
        onToggleDownload={handleToggleDownload}
        onAddToQueue={handleAddToQueue}
        onAddToPlaylist={handleAddToPlaylist}
        onRemoveFromPlaylist={(trackId) => handleRemoveFromPlaylist(activePlaylist.id, trackId)}
        onDeletePlaylist={() => handleDeletePlaylist(activePlaylist.id)}
        onBrowseCatalog={() => setDestination({ type: 'search' })}
      />
    );
  };

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden flex flex-col sketch-paper-bg text-[var(--text-primary)]">
      {/* Startup Splash Screen */}
      <SplashOverlay />

      {/* Hidden native HTML5 Audio Engine */}
      <audio
        ref={audioRef}
        preload="auto"
        onTimeUpdate={() => {
          if (audioRef.current) setCurrentTime(audioRef.current.currentTime);
        }}
        onLoadedMetadata={() => {
          if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
            setDuration(audioRef.current.duration);
          }
        }}
        onEnded={handleNext}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
        onError={() => {
          const audio = audioRef.current;
          const currentReq = loadRequestIdRef.current;
          if (audio && proxyFallbackReqIdRef.current !== currentReq) {
            const proxyUrl = getAudioProxyUrl(audio.currentSrc || audio.src);
            if (proxyUrl) {
              proxyFallbackReqIdRef.current = currentReq;
              audio.src = proxyUrl;
              audio.muted = false;
              audio.volume = volume > 0 ? volume : 0.85;
              audio.play().catch(() => setIsPlaying(false));
              return;
            }
          }
          setIsPlaying(false);
        }}
      />

      {/* Main Split Workspace — Spotify-Inspired Dual Surface Grid */}
      <div className="relative z-10 flex-1 min-h-0 flex overflow-hidden md:p-2 md:gap-2">
        <Sidebar
          destination={destination}
          onNavigate={handleNavigate}
          playlists={playlists}
          likedCount={likedIds.length}
          offlineCount={downloadedSet.size}
          recentCount={recentTracks.length}
          offlineMode={offlineMode}
          browserOnline={browserOnline}
          onToggleOfflineMode={handleToggleOfflineMode}
          onOpenCreatePlaylist={() => setCreatePlaylistOpen(true)}
          onImportLocalFiles={handleImportLocalFiles}
          onOpenDownloadPopup={() => setDownloadPopupOpen(true)}
        />

        {/* Scrollable Primary Viewport */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden bg-[var(--bg-surface)] md:rounded-lg md:border md:border-[var(--border-subtle)] spotify-viewport-wash">
          {/* Sleek Spotify Header Bar */}
          <header className="relative z-30 h-16 px-4 md:px-6 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              {destination.type !== 'home' ? (
                <button
                  type="button"
                  onClick={() => setDestination({ type: 'home' })}
                  aria-label="Back to Home"
                  className="w-8 h-8 rounded-full bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] flex items-center justify-center shrink-0 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setDestination({ type: 'home' })}
                  className="md:hidden inline-flex items-center gap-2 font-display text-lg font-extrabold tracking-tight text-[var(--text-primary)] whitespace-nowrap"
                >
                  <img
                    src="/vybe-logo.png?v=6"
                    alt=""
                    aria-hidden="true"
                    className="w-7 h-7 rounded-lg object-cover shrink-0 block shadow-sm"
                  />
                  <span>Vybe Music</span>
                </button>
              )}
              <span className="hidden lg:inline font-display text-base font-bold tracking-tight text-[var(--text-primary)] truncate max-w-[200px] leading-none">
                {destination.type === 'search' && searchMode === 'lyrics'
                  ? 'Lyrics Search'
                  : viewBreadcrumb}
              </span>
            </div>

            {/* Global Instant Search Pill + Inline Lyrics & Sing Recognition */}
            <div ref={searchBoxRef} className="hidden md:flex flex-1 max-w-xl relative items-center gap-2">
              <div className="relative flex-1 flex items-center">
                <Search
                  className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  role="searchbox"
                  value={searchQuery}
                  onChange={(e) => {
                    handleTopSearchChange(e.target.value);
                    setSearchFocused(true);
                  }}
                  onFocus={() => {
                    setSearchFocused(true);
                    if (searchQuery.trim().length > 0 && destination.type !== 'search') {
                      setDestination({ type: 'search', searchMode });
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setSearchFocused(false);
                    } else if (e.key === 'Enter') {
                      setSearchFocused(false);
                      if (searchQuery.trim().length >= 2) {
                        handleRecordSearch(searchQuery);
                        setDestination({ type: 'search', searchMode });
                      }
                    }
                  }}
                  placeholder={
                    searchMode === 'lyrics'
                      ? 'Type or sing any line of lyrics to find the song...'
                      : 'What do you want to play? (or search lyrics)'
                  }
                  aria-label="Search any song, artist, album, or lyrics"
                  className="w-full pl-10 pr-28 py-2 sketch-input text-xs font-medium text-[var(--text-primary)] placeholder-[var(--text-muted)]"
                />

                {/* Right-Inside-Search Quick Controls: Clear + Lyrics Mode + Sing/Mic */}
                <div className="absolute right-1.5 flex items-center gap-1">
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSearchSuggestions([]);
                      }}
                      aria-label="Clear search"
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      const nextMode = searchMode === 'lyrics' ? 'all' : 'lyrics';
                      setSearchMode(nextMode);
                      setSearchFocused(false);
                      setDestination({ type: 'search', searchMode: nextMode });
                    }}
                    aria-label="Search by lyrics"
                    aria-pressed={searchMode === 'lyrics'}
                    data-testid="header-lyrics-mode-btn"
                    title="Find songs by typing lyrics"
                    className={`h-7 px-2 rounded-full inline-flex items-center gap-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                      searchMode === 'lyrics'
                        ? 'bg-[var(--spotify-green)] text-[var(--text-on-accent)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)]'
                    }`}
                  >
                    <Quote className="w-3 h-3" aria-hidden="true" />
                    <span>Lyrics</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSearchFocused(false);
                      setLyricsAutoListen(true);
                      setLyricsMicOpen(true);
                    }}
                    aria-label="Sing or speak lyrics to find a song"
                    data-testid="header-sing-lyrics-btn"
                    title="Sing or speak lyrics"
                    className="w-7 h-7 rounded-full bg-[var(--bg-surface-2)] hover:bg-[var(--spotify-green)] text-[var(--text-secondary)] hover:text-[var(--text-on-accent)] flex items-center justify-center transition-colors"
                  >
                    <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Live Autocomplete, Recent & Top Searches Dropdown */}
              {searchFocused &&
                searchMode !== 'lyrics' &&
                !effectiveOfflineMode &&
                ((searchQuery.trim().length >= 2 && searchSuggestions.length > 0) ||
                  (searchQuery.trim().length < 2 &&
                    (recentSearches.length > 0 || topSearchedTracks.length > 0))) && (
                  <div
                    role="listbox"
                    aria-label="Search suggestions"
                    className="absolute left-0 right-0 top-full mt-2 rounded-xl border border-[var(--border-sketch-strong)] bg-[var(--bg-surface-2)] py-2 overflow-hidden z-50 max-h-[70vh] overflow-y-auto shadow-2xl"
                  >
                    {searchQuery.trim().length < 2 ? (
                      <>
                        {/* Quick Lyrics Search Callout inside dropdown */}
                        <div className="px-3 pb-2 mb-1.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-[var(--text-secondary)] truncate">
                            Know a lyric instead of the song title?
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSearchFocused(false);
                              setLyricsAutoListen(false);
                              setLyricsMicOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--spotify-green)] text-[var(--text-on-accent)] text-[11px] font-bold shrink-0"
                          >
                            <Mic className="w-3 h-3" aria-hidden="true" />
                            <span>Sing / Type Lyrics</span>
                          </button>
                        </div>

                        {recentSearches.length > 0 && (
                          <div className="pb-1.5">
                            <div className="px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                              Recent searches
                            </div>
                            {recentSearches.slice(0, 4).map((item) => (
                              <div
                                key={item}
                                className="flex items-center justify-between px-3.5 py-1.5 hover:bg-[var(--bg-surface-hover)] transition-colors"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSearchQuery(item);
                                    setSearchFocused(false);
                                    setDestination({ type: 'search' });
                                  }}
                                  className="flex items-center gap-2.5 text-left flex-1 min-w-0 text-xs font-medium text-[var(--text-primary)]"
                                >
                                  <Clock className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
                                  <span className="truncate">{item}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveRecentSearch(item)}
                                  aria-label={`Remove ${item}`}
                                  className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
                                >
                                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        {topSearchedTracks.length > 0 && (
                          <div
                            className={
                              recentSearches.length > 0
                                ? 'border-t border-[var(--border-subtle)] pt-1.5'
                                : ''
                            }
                          >
                            <div className="px-3.5 py-1.5 flex items-center justify-between">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-primary)]">
                                <TrendingUp className="w-3.5 h-3.5 text-[var(--spotify-green)]" aria-hidden="true" />
                                Top Searches
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setSearchFocused(false);
                                  setDestination({ type: 'search' });
                                }}
                                className="text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                              >
                                See all
                              </button>
                            </div>
                            {topSearchedTracks.slice(0, 5).map((track, idx) => (
                              <button
                                key={track.id}
                                type="button"
                                role="option"
                                aria-selected={false}
                                onClick={() => {
                                  setSearchFocused(false);
                                  handleRecordSearch(track.title);
                                  void handlePlayTrack(track, topSearchedTracks);
                                }}
                                className="w-full px-3.5 py-2 hover:bg-[var(--bg-surface-hover)] flex items-center gap-3 text-left transition-colors group"
                              >
                                <span className="w-4 text-center font-mono-tabular text-[11px] font-semibold text-[var(--text-muted)] shrink-0">
                                  {idx + 1}
                                </span>
                                <img
                                  src={track.coverUrl}
                                  alt=""
                                  className="w-8 h-8 rounded object-cover shrink-0 bg-[var(--bg-elevated)]"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                    {track.title}
                                  </div>
                                  <div className="text-[11px] text-[var(--text-secondary)] truncate">
                                    {track.artist}
                                  </div>
                                </div>
                                <span className="w-7 h-7 rounded-full bg-[var(--spotify-green)] text-[var(--text-on-accent)] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" aria-hidden="true" />
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      searchSuggestions.map((sug) => (
                        <button
                          key={sug.id}
                          type="button"
                          role="option"
                          aria-selected={false}
                          onClick={() => handleSelectSuggestion(sug)}
                          className="w-full px-3.5 py-2 hover:bg-[var(--bg-surface-hover)] flex items-center gap-3 text-left transition-colors"
                        >
                          {sug.coverUrl ? (
                            <img
                              src={sug.coverUrl}
                              alt=""
                              className={`w-8 h-8 object-cover shrink-0 bg-[var(--bg-elevated)] ${
                                sug.kind === 'artist' ? 'rounded-full' : 'rounded'
                              }`}
                            />
                          ) : (
                            <div className="w-8 h-8 rounded bg-[var(--bg-elevated)] flex items-center justify-center shrink-0 text-[var(--text-primary)]">
                              {sug.kind === 'artist' ? (
                                <UserRound className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : sug.kind === 'album' ? (
                                <Disc3 className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : sug.kind === 'song' ? (
                                <Music2 className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <Search className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                              {sug.title}
                            </div>
                            <div className="text-[11px] text-[var(--text-secondary)] truncate">
                              {sug.subtitle}
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                )}
            </div>

            {/* TOP-RIGHT HEADER CLUSTER */}
            <div className="flex items-center gap-2 shrink-0">
              {effectiveOfflineMode && (
                <button
                  type="button"
                  onClick={handleToggleOfflineMode}
                  className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 sketch-pill bg-[var(--pencil-yellow-soft)] text-[var(--pencil-yellow)] text-xs font-bold whitespace-nowrap"
                >
                  <CloudOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Offline</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setLyricsAutoListen(true);
                  setLyricsMicOpen(true);
                }}
                aria-label="Sing or search by lyrics"
                className="md:hidden w-9 h-9 rounded-full bg-[var(--bg-elevated)] text-[var(--text-primary)] flex items-center justify-center shrink-0"
              >
                <Mic className="w-4 h-4 text-[var(--spotify-green)]" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={handleToggleOfflineMode}
                aria-label={offlineMode ? 'Disable Offline Mode' : 'Enable Offline Mode'}
                className="md:hidden w-9 h-9 rounded-full bg-[var(--bg-elevated)] text-[var(--text-primary)] flex items-center justify-center shrink-0"
              >
                {effectiveOfflineMode ? (
                  <CloudOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Wifi className="w-4 h-4" aria-hidden="true" />
                )}
              </button>

              {!isInstalled && (
                <button
                  type="button"
                  onClick={() => setDownloadPopupOpen(true)}
                  aria-label="Open Download App popup"
                  className="sketch-pill inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)]"
                >
                  <MonitorDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden lg:inline">Install App</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setDestination({ type: 'settings' })}
                aria-label="Open Settings"
                title="Settings"
                className={`hidden sm:flex w-9 h-9 rounded-full items-center justify-center shrink-0 transition-colors ${
                  destination.type === 'settings'
                    ? 'bg-[var(--spotify-green)] text-[var(--text-on-accent)]'
                    : 'bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)]'
                }`}
              >
                <Settings className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setDestination({ type: 'profile' })}
                aria-label={`Open profile for ${userProfile.name}`}
                title={userProfile.name}
                className={`inline-flex items-center gap-2 pl-1 pr-1 sm:pr-2.5 py-1 sketch-pill shrink-0 ${
                  destination.type === 'profile' || destination.type === 'auth'
                    ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                    : 'bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)]'
                }`}
              >
                <span
                  className="w-6 h-6 rounded-full flex items-center justify-center font-display text-[11px] font-extrabold text-white shrink-0"
                  style={{ backgroundColor: userProfile.avatarColor }}
                >
                  {profileInitials}
                </span>
                <span className="hidden xl:inline text-xs font-semibold max-w-[96px] truncate">
                  {userProfile.name}
                </span>
              </button>

              <ThemeSwitcher theme={theme} onToggle={handleToggleTheme} />
            </div>
          </header>

          {/* Offline Mode Contextual Banner */}
          {effectiveOfflineMode && (
            <div
              role="status"
              data-testid="offline-mode-banner"
              className="px-4 md:px-6 py-2 border-b border-[var(--border-subtle)] bg-[var(--pencil-yellow-soft)] text-[var(--text-primary)] flex items-center justify-between gap-3 text-xs font-medium"
            >
              <span>
                {!browserOnline
                  ? 'No internet connection detected. Playing saved tracks from your Offline Library.'
                  : `Offline Mode is active. ${downloadedSet.size} downloaded ${
                      downloadedSet.size === 1 ? 'track is' : 'tracks are'
                    } ready to play without internet.`}
              </span>
              {browserOnline && (
                <button
                  type="button"
                  onClick={handleToggleOfflineMode}
                  className="font-semibold text-[var(--accent-ink)] hover:underline whitespace-nowrap shrink-0"
                >
                  Go Online
                </button>
              )}
            </div>
          )}

          {/* Main Scroll Container */}
          <main className="flex-1 overflow-y-auto px-4 md:px-6 pt-5">
            <div key={destination.type} className="max-w-7xl mx-auto">
              {renderMainContent()}
            </div>
          </main>
        </div>

        {/* Slide-Over Queue & Lyrics Panel */}
        <NowPlayingPanel
          open={queueOpen}
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          queue={queue}
          currentIndex={currentIndex}
          downloadedIds={downloadedSet}
          onClose={() => setQueueOpen(false)}
          onSelectQueueIndex={handleSelectQueueIndex}
          onRemoveQueueIndex={handleRemoveQueueIndex}
          onTogglePlay={handleTogglePlay}
          onToggleDownload={handleToggleDownload}
        />
      </div>

      {/* Persistent Artistic Music Player Bar */}
      <PlayerBar
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        volume={volume}
        shuffle={shuffle}
        repeatMode={repeatMode}
        isLiked={currentTrack ? likedSet.has(currentTrack.id) : false}
        isDownloaded={currentTrack ? downloadedSet.has(currentTrack.id) : false}
        isDownloading={currentTrack ? downloadingIds.has(currentTrack.id) : false}
        playingFromOfflineCache={playingFromOfflineCache}
        queueOpen={queueOpen}
        lyricsActive={destination.type === 'lyrics'}
        visualizerEnabled={sketchSettings.visualizerEnabled}
        onTogglePlay={handleTogglePlay}
        onNext={handleNext}
        onPrevious={handlePrevious}
        onSeek={handleSeek}
        onVolumeChange={setVolume}
        onToggleShuffle={() => setShuffle((prev) => !prev)}
        onCycleRepeat={handleCycleRepeat}
        onToggleLike={handleToggleLike}
        onToggleDownload={handleToggleDownload}
        onToggleQueue={() => setQueueOpen((prev) => !prev)}
        onOpenLyrics={handleToggleLyricsView}
        onOpenEqualizer={() => setDestination({ type: 'equalizer' })}
        onOpenFullScreen={() => handleOpenFullScreen('stage')}
      />

      {/* Artistic Full-Screen Player (Desktop & Mobile) */}
      <FullScreenPlayer
        open={fullScreenPlayerOpen && Boolean(currentTrack)}
        initialMode={fullScreenMode}
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        volume={volume}
        shuffle={shuffle}
        repeatMode={repeatMode}
        isLiked={currentTrack ? likedSet.has(currentTrack.id) : false}
        isDownloaded={currentTrack ? downloadedSet.has(currentTrack.id) : false}
        isDownloading={currentTrack ? downloadingIds.has(currentTrack.id) : false}
        playingFromOfflineCache={playingFromOfflineCache}
        visualizerEnabled={sketchSettings.visualizerEnabled}
        queue={queue}
        currentIndex={currentIndex}
        downloadedIds={downloadedSet}
        onClose={() => setFullScreenPlayerOpen(false)}
        onTogglePlay={handleTogglePlay}
        onNext={handleNext}
        onPrevious={handlePrevious}
        onSeek={handleSeek}
        onVolumeChange={setVolume}
        onToggleShuffle={() => setShuffle((prev) => !prev)}
        onCycleRepeat={handleCycleRepeat}
        onToggleLike={handleToggleLike}
        onToggleDownload={handleToggleDownload}
        onSelectQueueIndex={handleSelectQueueIndex}
        onRemoveQueueIndex={handleRemoveQueueIndex}
        onOpenEqualizer={() => {
          setFullScreenPlayerOpen(false);
          setDestination({ type: 'equalizer' });
        }}
        onOpenLyricsSearch={() => {
          handleNavigate({ type: 'search', searchMode: 'lyrics' });
        }}
      />

      {/* Mobile Bottom Tab Navigation */}
      <MobileNav destination={destination} onNavigate={handleNavigate} />

      {/* Create Playlist Dialog */}
      <CreatePlaylistModal
        open={createPlaylistOpen}
        existingNames={playlists.map((p) => p.name)}
        onClose={() => setCreatePlaylistOpen(false)}
        onCreate={handleCreatePlaylist}
      />

      {/* Arrival & On-Demand Download App Popup */}
      <DownloadAppPopup
        open={downloadPopupOpen}
        platform={platform}
        isInstallable={isInstallable}
        onInstallPWA={installPWA}
        onDownloadDesktop={handleDownloadDesktop}
        onOpenDownloadSection={() => setDestination({ type: 'download' })}
        onClose={() => setDownloadPopupOpen(false)}
      />

      {/* Sing / Type Lyrics Finder Modal */}
      <LyricsMicModal
        open={lyricsMicOpen}
        initialQuery={searchQuery}
        autoListen={lyricsAutoListen}
        onClose={() => setLyricsMicOpen(false)}
        onSearchLyrics={(phrase) => {
          setSearchQuery(phrase);
          setSearchMode('lyrics');
          setDestination({ type: 'search', searchMode: 'lyrics' });
        }}
      />

      {/* Non-intrusive Feedback Toast */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-28 md:bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[var(--spotify-green)] text-xs font-bold text-[var(--text-on-accent)] shadow-xl whitespace-nowrap max-w-[90vw] truncate"
        >
          {notice}
        </div>
      )}
    </div>
  );
}
