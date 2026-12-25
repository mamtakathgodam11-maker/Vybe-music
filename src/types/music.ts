export type Genre =
  | 'All'
  | 'Synthwave'
  | 'Lo-Fi'
  | 'Hip-Hop'
  | 'Indie'
  | 'Jazz'
  | 'Electronic'
  | 'Pop'
  | 'Rock'
  | 'R&B'
  | 'Bollywood'
  | 'Global';

export type TrackSource = 'curated' | 'remote' | 'local';

export type AudioQuality = '320kbps' | '160kbps';

export type CatalogLanguage = 'english,hindi' | 'english' | 'hindi' | 'punjabi';

export interface SynthRecipe {
  bpm: number;
  rootMidi: number;
  scale: number[];
  chords: number[][];
  bassPattern: number[];
  melodyPattern: number[];
  drumStyle: 'synthwave' | 'lofi' | 'hiphop' | 'acoustic' | 'jazz' | 'house';
  leadWave: 'sine' | 'triangle' | 'saw' | 'warm';
  swing: number;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  albumId: string;
  genre: Exclude<Genre, 'All'>;
  year: number;
  durationSec: number;
  coverUrl: string;
  coverScale?: boolean;
  accentHex: string;
  source: TrackSource;
  remoteAudioUrl?: string;
  remoteAudioUrlStandard?: string;
  hasLyrics?: boolean;
  language?: string;
  synthRecipe?: SynthRecipe;
  lyrics?: string[];
  playsCount?: number;
  releaseDate?: string;
}

export interface AlbumCollection {
  id: string;
  title: string;
  artist: string;
  subtitle: string;
  genre: Exclude<Genre, 'All'>;
  year: number;
  coverUrl: string;
  coverScale?: boolean;
  accentHex: string;
  description: string;
  isRemote?: boolean;
  songCount?: number;
}

export interface RemotePlaylistSummary {
  id: string;
  title: string;
  subtitle: string;
  coverUrl: string;
  songCount?: number;
  language?: string;
}

export interface RemoteArtistSummary {
  id: string;
  name: string;
  role: string;
  coverUrl: string;
}

export interface SearchSuggestionItem {
  id: string;
  kind: 'song' | 'artist' | 'album' | 'query';
  title: string;
  subtitle: string;
  coverUrl?: string;
  artistMeta?: RemoteArtistSummary;
  albumMeta?: AlbumCollection;
}

export type SearchFilterTab = 'all' | 'songs' | 'versions' | 'artists' | 'albums' | 'playlists';

export interface HomeFeedData {
  newReleases: Track[];
  newReleasesUpdatedAt?: string;
  trendingSongs: Track[];
  albums: AlbumCollection[];
  charts: RemotePlaylistSummary[];
  playlists: RemotePlaylistSummary[];
}

export interface SearchResultsBundle {
  songs: Track[];
  albums: AlbumCollection[];
  playlists: RemotePlaylistSummary[];
  artists: RemoteArtistSummary[];
  totalSongs: number;
  page: number;
  hasMoreSongs: boolean;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
  createdAt: number;
  coverUrl?: string;
}

export type RepeatMode = 'off' | 'all' | 'one';

export interface OfflineRecordMeta {
  trackId: string;
  sizeBytes: number;
  downloadedAt: number;
  trackSnapshot: Track;
}

export type NavDestination =
  | { type: 'home' }
  | { type: 'search'; initialQuery?: string; searchMode?: 'all' | 'lyrics'; openMic?: boolean }
  | { type: 'library' }
  | { type: 'offline' }
  | { type: 'liked' }
  | { type: 'playlists' }
  | { type: 'recent' }
  | { type: 'artists' }
  | { type: 'albums' }
  | { type: 'lyrics' }
  | { type: 'equalizer' }
  | { type: 'settings' }
  | { type: 'profile' }
  | { type: 'auth'; mode?: 'login' | 'signup' }
  | { type: 'download' }
  | { type: 'album'; albumId: string; albumMeta?: AlbumCollection }
  | { type: 'artist'; artistId: string; artistMeta?: RemoteArtistSummary }
  | { type: 'remote-playlist'; playlistId: string; playlistMeta?: RemotePlaylistSummary }
  | { type: 'playlist'; playlistId: string };
