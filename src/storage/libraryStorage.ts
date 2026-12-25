import type { AudioQuality, CatalogLanguage, Playlist, RepeatMode, Track } from '../types/music';

const STORAGE_KEY = 'vybe_music_library_v2';

export interface PersistedLibraryState {
  likedIds: string[];
  playlists: Playlist[];
  recentIds: string[];
  recentSearches: string[];
  extraTracks: Track[];
  offlineMode: boolean;
  volume: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  audioQuality: AudioQuality;
  catalogLanguage: CatalogLanguage;
}

function isLegacyFakeTrackId(id: string): boolean {
  return /^trk-\d+$/i.test(id);
}

export const DEFAULT_LIBRARY_STATE: PersistedLibraryState = {
  likedIds: [],
  playlists: [],
  recentIds: [],
  recentSearches: [],
  extraTracks: [],
  offlineMode: false,
  volume: 0.85,
  shuffle: false,
  repeatMode: 'all',
  audioQuality: '320kbps',
  catalogLanguage: 'english,hindi',
};

export function loadLibraryState(): PersistedLibraryState {
  if (typeof window === 'undefined') return DEFAULT_LIBRARY_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LIBRARY_STATE;
    const parsed = JSON.parse(raw) as Partial<PersistedLibraryState>;
    const validLanguages: CatalogLanguage[] = ['english,hindi', 'english', 'hindi', 'punjabi'];
    return {
      likedIds: Array.isArray(parsed.likedIds)
        ? parsed.likedIds.filter((id) => typeof id === 'string' && !isLegacyFakeTrackId(id))
        : [],
      playlists: Array.isArray(parsed.playlists)
        ? parsed.playlists.map((pl) => ({
            ...pl,
            trackIds: Array.isArray(pl.trackIds)
              ? pl.trackIds.filter((id) => typeof id === 'string' && !isLegacyFakeTrackId(id))
              : [],
          }))
        : [],
      recentIds: Array.isArray(parsed.recentIds)
        ? parsed.recentIds.filter((id) => typeof id === 'string' && !isLegacyFakeTrackId(id))
        : [],
      recentSearches: Array.isArray(parsed.recentSearches)
        ? parsed.recentSearches.filter((s): s is string => typeof s === 'string').slice(0, 12)
        : [],
      extraTracks: Array.isArray(parsed.extraTracks)
        ? parsed.extraTracks.filter((t) => t && t.source !== 'curated' && !isLegacyFakeTrackId(t.id))
        : [],
      offlineMode: Boolean(parsed.offlineMode),
      volume:
        typeof parsed.volume === 'number' && parsed.volume > 0
          ? Math.max(0.05, Math.min(1, parsed.volume))
          : 0.85,
      shuffle: Boolean(parsed.shuffle),
      repeatMode:
        parsed.repeatMode === 'off' || parsed.repeatMode === 'all' || parsed.repeatMode === 'one'
          ? parsed.repeatMode
          : 'all',
      audioQuality:
        parsed.audioQuality === '160kbps' || parsed.audioQuality === '320kbps'
          ? parsed.audioQuality
          : '320kbps',
      catalogLanguage:
        parsed.catalogLanguage && validLanguages.includes(parsed.catalogLanguage)
          ? parsed.catalogLanguage
          : 'english,hindi',
    };
  } catch {
    return DEFAULT_LIBRARY_STATE;
  }
}

export function saveLibraryState(state: PersistedLibraryState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}
