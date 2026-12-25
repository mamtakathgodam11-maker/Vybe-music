import type {
  AlbumCollection,
  AudioQuality,
  CatalogLanguage,
  Genre,
  HomeFeedData,
  RemoteArtistSummary,
  RemotePlaylistSummary,
  SearchResultsBundle,
  SearchSuggestionItem,
  Track,
} from '../types/music';
import { COVER_ART } from '../data/catalog';

import {
  buildTrackLyricsPayload,
  type TrackLyricsPayload,
} from '../utils/syncedLyrics';

const PRIMARY_API = '/api/saavn';
const SOUNDCLOUD_API = '/api/soundcloud';
const AUDIUS_API = 'https://api.audius.co/v1';

const SEARCH_CACHE = new Map<string, SearchResultsBundle>();
const SUGGESTIONS_CACHE = new Map<string, SearchSuggestionItem[]>();
const MAX_SEARCH_CACHE = 40;
const MAX_SUGGESTION_CACHE = 60;

interface RawMediaLink {
  quality?: string;
  link?: string;
  url?: string;
}

interface RawArtistRef {
  id?: string;
  name?: string;
}

interface RawSaavnSong {
  id?: string;
  name?: string;
  title?: string;
  album?: { id?: string; name?: string } | string;
  year?: string | number;
  duration?: string | number;
  primaryArtists?: string | RawArtistRef[];
  artists?: { primary?: RawArtistRef[] };
  artist?: string;
  language?: string;
  playCount?: string | number;
  hasLyrics?: string | boolean;
  image?: RawMediaLink[] | string;
  downloadUrl?: RawMediaLink[];
}

interface RawSaavnAlbum {
  id?: string;
  name?: string;
  title?: string;
  year?: string | number;
  language?: string;
  songCount?: string | number;
  primaryArtists?: string | RawArtistRef[];
  artists?: RawArtistRef[] | { primary?: RawArtistRef[] };
  artist?: string | RawArtistRef[];
  image?: RawMediaLink[] | string;
  songs?: RawSaavnSong[];
}

interface RawSaavnPlaylist {
  id?: string;
  title?: string;
  name?: string;
  subtitle?: string;
  description?: string;
  songCount?: string | number;
  language?: string;
  image?: RawMediaLink[] | string;
  songs?: RawSaavnSong[];
}

interface RawSaavnArtist {
  id?: string;
  name?: string;
  title?: string;
  role?: string;
  description?: string;
  image?: RawMediaLink[] | string;
}

function setLruCache<K, V>(cache: Map<K, V>, key: K, value: V, maxSize: number): void {
  if (cache.has(key)) {
    cache.delete(key);
  }
  cache.set(key, value);
  if (cache.size > maxSize) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
}

export function decodeHtmlEntities(input?: string | null): string {
  if (!input) return '';
  return input
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&apos;/g, "'")
    .replace(/&#039;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickBestImage(images?: RawMediaLink[] | string): string {
  if (!images) return COVER_ART.pulseClub;
  if (typeof images === 'string') return images;
  if (!Array.isArray(images) || images.length === 0) return COVER_ART.pulseClub;
  const preferred =
    images.find((i) => i.quality === '500x500') ??
    images[images.length - 1] ??
    images[0];
  return preferred?.link || preferred?.url || COVER_ART.pulseClub;
}

function pickAudioUrls(downloads?: RawMediaLink[]): {
  high?: string;
  standard?: string;
} {
  if (!Array.isArray(downloads) || downloads.length === 0) return {};
  const byQuality = (q: string) =>
    downloads.find((d) => d.quality === q)?.link ||
    downloads.find((d) => d.quality === q)?.url;

  const q320 = byQuality('320kbps');
  const q160 = byQuality('160kbps');
  const q96 = byQuality('96kbps');
  const last = downloads[downloads.length - 1]?.link || downloads[downloads.length - 1]?.url;

  return {
    high: q320 || q160 || last,
    standard: q160 || q96 || q320 || last,
  };
}

function extractArtistNames(
  primaryArtists?: string | RawArtistRef[],
  artists?: RawArtistRef[] | { primary?: RawArtistRef[] },
  fallbackArtist?: string | RawArtistRef[]
): string {
  if (typeof primaryArtists === 'string' && primaryArtists.trim()) {
    return decodeHtmlEntities(primaryArtists);
  }
  if (Array.isArray(primaryArtists) && primaryArtists.length > 0) {
    const joined = primaryArtists
      .map((a) => decodeHtmlEntities(a.name))
      .filter(Boolean)
      .join(', ');
    if (joined) return joined;
  }
  if (artists && !Array.isArray(artists) && Array.isArray(artists.primary) && artists.primary.length > 0) {
    const joined = artists.primary
      .map((a) => decodeHtmlEntities(a.name))
      .filter(Boolean)
      .join(', ');
    if (joined) return joined;
  }
  if (Array.isArray(artists) && artists.length > 0) {
    const joined = artists
      .map((a) => decodeHtmlEntities(a.name))
      .filter(Boolean)
      .join(', ');
    if (joined) return joined;
  }
  if (typeof fallbackArtist === 'string' && fallbackArtist.trim()) {
    return decodeHtmlEntities(fallbackArtist);
  }
  if (Array.isArray(fallbackArtist) && fallbackArtist.length > 0) {
    const joined = fallbackArtist
      .map((a) => decodeHtmlEntities(a.name))
      .filter(Boolean)
      .join(', ');
    if (joined) return joined;
  }
  return 'Various Artists';
}

function inferGenreFromLanguage(lang?: string): Exclude<Genre, 'All'> {
  const lower = (lang ?? '').toLowerCase();
  if (lower.includes('hindi') || lower.includes('punjabi') || lower.includes('tamil') || lower.includes('telugu')) {
    return 'Bollywood';
  }
  return 'Pop';
}

export function normalizeSaavnSong(raw: RawSaavnSong): Track | null {
  if (!raw?.id) return null;
  const title = decodeHtmlEntities(raw.name || raw.title);
  if (!title) return null;

  const artist = extractArtistNames(raw.primaryArtists, raw.artists, raw.artist);
  const albumName =
    typeof raw.album === 'string'
      ? decodeHtmlEntities(raw.album)
      : decodeHtmlEntities(raw.album?.name) || 'Single';
  const albumId =
    typeof raw.album === 'object' && raw.album?.id
      ? `remote-alb-${raw.album.id}`
      : `remote-alb-${raw.id}`;

  const durationNum = Number(raw.duration);
  const yearNum = Number(raw.year);
  const playsNum = Number(raw.playCount);
  const { high, standard } = pickAudioUrls(raw.downloadUrl);

  return {
    id: `saavn-${raw.id}`,
    title,
    artist,
    album: albumName,
    albumId,
    genre: inferGenreFromLanguage(raw.language),
    year: Number.isFinite(yearNum) && yearNum > 1900 ? yearNum : 2026,
    durationSec: Number.isFinite(durationNum) && durationNum > 0 ? Math.round(durationNum) : 210,
    coverUrl: pickBestImage(raw.image),
    accentHex: '#E50914',
    source: 'remote',
    remoteAudioUrl: high,
    remoteAudioUrlStandard: standard,
    hasLyrics: raw.hasLyrics === true || raw.hasLyrics === 'true',
    language: raw.language,
    playsCount: Number.isFinite(playsNum) && playsNum > 0 ? playsNum : undefined,
  };
}

export function normalizeSaavnAlbum(raw: RawSaavnAlbum): AlbumCollection | null {
  if (!raw?.id) return null;
  const title = decodeHtmlEntities(raw.name || raw.title);
  if (!title) return null;
  const artist = extractArtistNames(raw.primaryArtists, raw.artists, raw.artist);
  const yearNum = Number(raw.year);
  const countNum = Number(raw.songCount);
  const langLabel = raw.language
    ? raw.language.charAt(0).toUpperCase() + raw.language.slice(1)
    : 'Album';

  return {
    id: `remote-alb-${raw.id}`,
    title,
    artist,
    subtitle: `${langLabel} Album · ${Number.isFinite(yearNum) && yearNum > 1900 ? yearNum : 2026}`,
    genre: inferGenreFromLanguage(raw.language),
    year: Number.isFinite(yearNum) && yearNum > 1900 ? yearNum : 2026,
    coverUrl: pickBestImage(raw.image),
    accentHex: '#E50914',
    description: `Full-length ad-free album by ${artist}. Stream every track or download for offline listening.`,
    isRemote: true,
    songCount: Number.isFinite(countNum) && countNum > 0 ? countNum : undefined,
  };
}

export function normalizeSaavnPlaylist(raw: RawSaavnPlaylist): RemotePlaylistSummary | null {
  if (!raw?.id) return null;
  const title = decodeHtmlEntities(raw.title || raw.name);
  if (!title) return null;
  const countNum = Number(raw.songCount);
  const rawSub = decodeHtmlEntities(raw.subtitle || raw.description);
  const cleanedSub =
    rawSub && !rawSub.toLowerCase().includes('jiosaavn')
      ? rawSub
      : countNum > 0
        ? `${countNum} songs · Ad-free`
        : 'Curated Mix · Ad-free';

  return {
    id: `remote-pl-${raw.id}`,
    title,
    subtitle: cleanedSub,
    coverUrl: pickBestImage(raw.image),
    songCount: Number.isFinite(countNum) && countNum > 0 ? countNum : undefined,
    language: raw.language,
  };
}

export function normalizeSaavnArtist(raw: RawSaavnArtist): RemoteArtistSummary | null {
  if (!raw?.id) return null;
  const name = decodeHtmlEntities(raw.name || raw.title);
  if (!name) return null;
  const role = decodeHtmlEntities(raw.role || raw.description) || 'Artist';
  const rawImg = pickBestImage(raw.image);
  const coverUrl =
    rawImg.includes('artist-default') || rawImg.includes('/_i/3.0/') ? '' : rawImg;
  return {
    id: `remote-art-${raw.id}`,
    name,
    role: role.charAt(0).toUpperCase() + role.slice(1),
    coverUrl,
  };
}

const VERSION_PATTERN =
  /\b(remix|slowed|reverb|lo-?fi|acoustic|unplugged|live|instrumental|karaoke|cover|sped\s*up|nightcore|mashup|extended|edit|flip|bootleg|club\s*mix|vip\s*mix|piano\s*version|reprise|orchestral)\b/i;

const PARTIAL_CLIP_TITLE_PATTERN =
  /\b(verse|snippet|teaser|ringtone|reel|reels|trending\s*version|short\s*version|short\s*clip|clip|dialogue|preview|promo|status|whatsapp|caller\s*tune|part\s*\d+)\b/i;

const ALWAYS_PARTIAL_TITLE_PATTERN =
  /\b(verse|snippet|teaser|ringtone|preview|caller\s*tune|dialogue)\b/i;

const EXPLICIT_CLIP_QUERY_PATTERN =
  /\b(verse|snippet|teaser|ringtone|reel|reels|short|clip|dialogue|preview|promo|intro|outro|interlude)\b/i;

const EXPLICIT_LONG_MIX_QUERY_PATTERN =
  /\b(mashup|jukebox|non[- ]?stop|mix|megamix|dj\s*set|hour|medley)\b/i;

const COMPILATION_ALBUM_PATTERN =
  /\b(vibes|hits|mix|revisited|best of|top romantic|love songs|diaries|coffee house|through the years|special|non[- ]?stop|jukebox|collection|essential|chill|monsoon|drive|party|wedding|aaram se)\b/i;

export const MIN_FULL_SONG_DURATION_SEC = 95;
export const MAX_STANDARD_SONG_DURATION_SEC = 540;

export function isRemixOrAlternateVersion(track: Pick<Track, 'id' | 'title' | 'album'>): boolean {
  if (track.id.startsWith('audius-')) return true;
  return VERSION_PATTERN.test(track.title) || VERSION_PATTERN.test(track.album);
}

/**
 * Returns true if a track is only a short excerpt, single verse, 60-second reel/trending cut,
 * ringtone, teaser, or preview rather than a complete full-length song.
 */
export function isShortClipOrPartialTrack(
  track: Pick<Track, 'title' | 'album' | 'durationSec'>
): boolean {
  if (ALWAYS_PARTIAL_TITLE_PATTERN.test(track.title)) {
    return true;
  }
  if (!Number.isFinite(track.durationSec) || track.durationSec <= 0) {
    return false;
  }
  if (track.durationSec < MIN_FULL_SONG_DURATION_SEC) {
    return true;
  }
  if (
    track.durationSec < 125 &&
    (PARTIAL_CLIP_TITLE_PATTERN.test(track.title) || PARTIAL_CLIP_TITLE_PATTERN.test(track.album))
  ) {
    return true;
  }
  return false;
}

/**
 * Filters out partial clips, single-verse cuts, 60s reels, teasers, and ringtones so users
 * always get complete full-length songs (unless they explicitly searched for a clip/verse).
 */
export function filterFullLengthTracks(tracks: readonly Track[], query = ''): Track[] {
  if (query && EXPLICIT_CLIP_QUERY_PATTERN.test(query)) {
    return [...tracks];
  }
  const fullSongs = tracks.filter((t) => !isShortClipOrPartialTrack(t));
  return fullSongs.length > 0 ? fullSongs : [...tracks];
}

function normalizeSearchText(input: string): string {
  return input
    .toLowerCase()
    .replace(/['"`’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractNormalizedArtistSet(artistText: string): Set<string> {
  const parts = artistText
    .split(/[,&/]|\bfeat\.?\b|\bft\.?\b/i)
    .map((part) => normalizeSearchText(part))
    .filter((part) => part.length > 1 && part !== 'various artists');
  return new Set(parts);
}

function artistsOverlap(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size === 0 || b.size === 0) return true;
  for (const name of a) {
    if (b.has(name)) return true;
  }
  return false;
}

function scoreCanonicalCopy(track: Track): number {
  let score = 0;
  if (track.remoteAudioUrl) score += 1e12;
  if (!COMPILATION_ALBUM_PATTERN.test(track.album)) score += 5e10;
  const normTitle = normalizeSearchText(track.title);
  const normAlbum = normalizeSearchText(track.album);
  if (normAlbum && (normTitle.includes(normAlbum) || normAlbum.includes(normTitle))) {
    score += 1e11;
  }
  score += track.playsCount ?? 0;
  return score;
}

/**
 * Deduplicates exact duplicate copies — including the same recording re-released across dozens
 * of compilation albums with reordered artist credits — while preserving distinct artists,
 * remixes, slowed/reverb, acoustic, live, lo-fi, covers, and extended edits.
 */
export function deduplicateTracks(tracks: readonly Track[]): Track[] {
  const seenIds = new Set<string>();
  const bucketsByTitle = new Map<
    string,
    { index: number; track: Track; artists: Set<string> }[]
  >();
  const output: Track[] = [];

  for (const track of tracks) {
    if (seenIds.has(track.id)) continue;
    seenIds.add(track.id);

    const normTitle = normalizeSearchText(track.title);
    const artistSet = extractNormalizedArtistSet(track.artist);
    const candidates = bucketsByTitle.get(normTitle) ?? [];

    const duplicate = candidates.find(
      (entry) =>
        Math.abs(entry.track.durationSec - track.durationSec) <= 4 &&
        artistsOverlap(entry.artists, artistSet)
    );

    if (duplicate) {
      if (scoreCanonicalCopy(track) > scoreCanonicalCopy(duplicate.track)) {
        output[duplicate.index] = track;
        duplicate.track = track;
        duplicate.artists = artistSet;
      }
      continue;
    }

    const idx = output.length;
    output.push(track);
    candidates.push({ index: idx, track, artists: artistSet });
    bucketsByTitle.set(normTitle, candidates);
  }
  return output;
}

/**
 * Checks whether a community track genuinely matches the user's search words
 * (prevents false-positive substring noise like Spanish "Pa'l" matching "pal pal").
 */
export function matchesQueryWordRelevance(
  track: Pick<Track, 'title' | 'artist'>,
  query: string
): boolean {
  const queryWords = Array.from(
    new Set(normalizeSearchText(query).split(' ').filter((w) => w.length >= 2))
  );
  if (queryWords.length === 0) return true;

  // Keep apostrophes as separators so "Pa'l" becomes ["pa", "l"] instead of "pal"
  const rawCombined = `${track.title} ${track.artist}`
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ');
  const trackWords = new Set(rawCombined.split(/\s+/).filter(Boolean));

  const matched = queryWords.filter((qw) => trackWords.has(qw)).length;
  return matched >= Math.max(1, Math.ceil(queryWords.length * 0.6));
}

/**
 * Ranks tracks for a search query so complete full-length official songs appear first,
 * followed by remixes, acoustic/live versions, covers, and related artist hits.
 */
export function rankSearchTracks(tracks: readonly Track[], query: string): Track[] {
  const normQuery = normalizeSearchText(query);
  if (!normQuery) return [...tracks];
  const tokens = normQuery.split(' ').filter((t) => t.length > 0);
  const queryWantsClip = EXPLICIT_CLIP_QUERY_PATTERN.test(query);

  const scored = tracks.map((track, originalIdx) => {
    const normTitle = normalizeSearchText(track.title);
    const normArtist = normalizeSearchText(track.artist);
    const normAlbum = normalizeSearchText(track.album);
    const combined = `${normTitle} ${normArtist} ${normAlbum}`;

    let score = 0;

    const isRemix = isRemixOrAlternateVersion(track);

    if (normTitle === normQuery) score += 150;
    else if (normTitle.startsWith(normQuery)) score += isRemix ? 42 : 92;
    else if (normTitle.includes(normQuery)) score += isRemix ? 20 : 60;

    if (normArtist === normQuery) score += isRemix ? 60 : 145;
    else if (normArtist.includes(normQuery)) score += isRemix ? 24 : 52;

    // Only award album bonus when title is not already an exact match (prevents obscure self-titled covers beating iconic album tracks)
    if (normTitle !== normQuery && normAlbum.includes(normQuery)) score += 15;

    let matchedTokens = 0;
    for (const token of tokens) {
      if (normTitle.includes(token)) {
        matchedTokens += 1;
        score += isRemix ? 8 : 18;
      } else if (combined.includes(token)) {
        matchedTokens += 1;
        score += 11;
      }
    }
    if (tokens.length > 1 && matchedTokens === tokens.length) {
      score += isRemix ? 18 : 45;
    }

    // Strongly favor complete full-length songs and demote partial clips/verses/snippets
    if (isShortClipOrPartialTrack(track)) {
      if (!queryWantsClip) {
        score -= 220;
      }
    } else if (track.durationSec >= 120) {
      score += 32;
    } else if (track.durationSec >= MIN_FULL_SONG_DURATION_SEC) {
      score += 10;
    }

    // Strong logarithmic popularity signal so the iconic hit always leads over obscure tracks
    if (track.playsCount && track.playsCount > 0) {
      score += Math.min(96, Math.log10(track.playsCount + 1) * 11.5);
    }

    // Official-studio boost so original studio versions lead over fan remixes
    if (!isRemix) {
      score += 24;
      if (track.id.startsWith('saavn-')) {
        score += 4;
      }
    }

    // Light tie-breaker for original catalog ordering without overriding real popularity
    if (originalIdx < 10) {
      score += (10 - originalIdx) * 0.5;
    } else {
      score -= originalIdx * 0.03;
    }

    return { track, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.map((item) => item.track);
}

export type SpotifyTopResult =
  | { kind: 'artist'; artist: RemoteArtistSummary }
  | { kind: 'song'; song: Track };

/**
 * Picks the Spotify-style Top Result card for a query:
 * - Returns an Artist card when the query directly matches an artist's name (e.g. "The Weeknd", "Arijit Singh")
 * - Returns the top ranked Song otherwise (e.g. "Die With A Smile", "Blinding Lights", "Pal Pal")
 */
export function pickSpotifyTopResult(
  query: string,
  songs: readonly Track[],
  artists: readonly RemoteArtistSummary[]
): SpotifyTopResult | null {
  const normQuery = normalizeSearchText(query);
  const topSong = songs[0] ?? null;
  const normTopSongTitle = topSong ? normalizeSearchText(topSong.title) : '';
  const hasExactSongTitleMatch = Boolean(normQuery && normTopSongTitle === normQuery);

  const normTopSongArtist = topSong ? normalizeSearchText(topSong.artist) : '';
  const topSongIsByQueriedArtist = Boolean(normQuery && normTopSongArtist.includes(normQuery));

  if (normQuery && artists.length > 0) {
    const exactArtist = artists.find((a) => normalizeSearchText(a.name) === normQuery);
    if (exactArtist && (!hasExactSongTitleMatch || topSongIsByQueriedArtist)) {
      return { kind: 'artist', artist: exactArtist };
    }

    const queryTokens = normQuery.split(' ').filter((t) => t.length >= 2);
    if (!hasExactSongTitleMatch && queryTokens.length > 0) {
      const strongArtist = artists.find((a) => {
        const normName = normalizeSearchText(a.name);
        if (!normName) return false;
        if (normQuery.length >= 4 && normName.startsWith(normQuery)) return true;
        return (
          queryTokens.every((tok) => normName.includes(tok)) &&
          normName.length <= normQuery.length + 10
        );
      });

      if (strongArtist) {
        const songTitleMatchesDirectly = Boolean(
          normTopSongTitle &&
            (normTopSongTitle.startsWith(normQuery) || normTopSongTitle.includes(normQuery))
        );
        if (!songTitleMatchesDirectly) {
          return { kind: 'artist', artist: strongArtist };
        }
      }
    }
  }

  if (topSong) {
    return { kind: 'song', song: topSong };
  }
  if (artists[0]) {
    return { kind: 'artist', artist: artists[0] };
  }
  return null;
}

/**
 * Builds the live Spotify-style Top Searches chart list by interleaving
 * real-time global & regional chart hits with trending full-length tracks.
 */
export function buildTopSearchedTracks(
  newReleases: readonly Track[],
  trendingSongs: readonly Track[],
  limit = 10
): Track[] {
  const interleaved: Track[] = [];
  const maxLen = Math.max(newReleases.length, trendingSongs.length);
  for (let i = 0; i < maxLen; i += 1) {
    if (newReleases[i]) interleaved.push(newReleases[i]);
    if (trendingSongs[i]) interleaved.push(trendingSongs[i]);
  }
  return filterFullLengthTracks(deduplicateTracks(interleaved)).slice(0, limit);
}

export const SPOTIFY_TOP_SEARCH_TERMS: readonly string[] = [
  'Die With A Smile',
  'APT.',
  'Birds of a Feather',
  'Pal Pal',
  'Blinding Lights',
  'Espresso',
  'Luther',
  'Not Like Us',
  'The Weeknd',
  'Arijit Singh',
  'Taylor Swift',
  'Billie Eilish',
  'Kendrick Lamar',
  'Sabrina Carpenter',
];

interface RawSoundCloudSearchItem {
  id?: string;
  title?: string;
  uploader?: string;
  durationSec?: number;
  playsCount?: number;
  genre?: string;
  year?: number;
  artworkUrl?: string;
}

const SC_NOISE_TAG_PATTERN =
  /\s*[\(\[]\s*(official\s*(music\s*)?(audio|video|lyric\s*video|visualizer)|full\s*song|hd|hq|4k|audio|lyrics?|free\s*download|\d+)\s*[\)\]]/gi;

const SC_PROD_PATTERN = /\bprod\.?\s*(?:by\s*)?@?([a-zA-Z0-9_.-]{2,32})/i;

/**
 * Parses clean Spotify-style Title & Artist metadata from a full-length SoundCloud track title
 * (e.g. "Afusic - Pal Pal" -> title: "Pal Pal", artist: "Afusic";
 * "Pal Pal - Talwiinder | Extended version" -> title: "Pal Pal (Extended Version)", artist: "Talwiinder").
 */
export function parseSoundCloudTrackMeta(
  rawTitle: string,
  uploader: string,
  query = ''
): { title: string; artist: string } {
  let working = decodeHtmlEntities(rawTitle)
    .replace(/\.(mp3|wav|m4a|flac)\b/gi, '')
    .replace(SC_NOISE_TAG_PATTERN, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Extract optional producer credit like "Prod. @AliSoomromusic"
  let producer = '';
  const prodMatch = working.match(SC_PROD_PATTERN);
  if (prodMatch?.[1]) {
    producer = prodMatch[1].trim();
    working = working.replace(SC_PROD_PATTERN, '').replace(/[-|·\s]+$/g, '').trim();
  }

  // Handle pipe-separated edition tags like "Pal Pal - Talwiinder | Extended version"
  let editionSuffix = '';
  if (working.includes('|')) {
    const pipeParts = working
      .split('|')
      .map((p) => p.trim())
      .filter(Boolean);
    if (pipeParts.length >= 2) {
      working = pipeParts[0];
      const second = pipeParts[1];
      if (second.length <= 28 && !/\b(jukebox|subscribe|channel)\b/i.test(second)) {
        editionSuffix = second.charAt(0).toUpperCase() + second.slice(1);
      }
    }
  }

  const cleanUploader =
    decodeHtmlEntities(uploader)
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
      .trim() || 'Independent Artist';

  let title = working || decodeHtmlEntities(rawTitle);
  let artist = cleanUploader;

  const dashMatch = working.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (dashMatch) {
    const left = dashMatch[1].trim();
    const right = dashMatch[2].trim();
    const normQuery = normalizeSearchText(query);
    const normLeft = normalizeSearchText(left);
    const normRight = normalizeSearchText(right);

    const leftMatchesQuery =
      Boolean(normQuery) &&
      (normLeft === normQuery || normLeft.startsWith(normQuery) || normLeft.includes(normQuery));
    const rightMatchesQuery =
      Boolean(normQuery) &&
      (normRight === normQuery || normRight.startsWith(normQuery) || normRight.includes(normQuery));

    const normUploader = normalizeSearchText(cleanUploader);
    const leftIsLikelyArtist =
      /^(the|dj|lil|mc|dr)\s+/i.test(left) ||
      (Boolean(normUploader) && (normLeft === normUploader || normUploader.includes(normLeft)));
    const shouldFlipToTitleDashArtist =
      !leftIsLikelyArtist &&
      leftMatchesQuery &&
      !rightMatchesQuery &&
      (Boolean(editionSuffix) || (Boolean(normUploader) && normRight === normUploader));

    if (shouldFlipToTitleDashArtist) {
      title = left;
      artist = right;
    } else {
      artist = left;
      title = right;
    }
  }

  if (editionSuffix && !title.toLowerCase().includes(editionSuffix.toLowerCase())) {
    title = `${title} (${editionSuffix})`;
  }

  if (producer && !artist.toLowerCase().includes(producer.toLowerCase())) {
    artist = `${artist}, ${producer}`;
  }

  return {
    title: title.trim() || decodeHtmlEntities(rawTitle),
    artist: artist.trim() || cleanUploader,
  };
}

export function normalizeSoundCloudTrack(
  raw: RawSoundCloudSearchItem,
  query = ''
): Track | null {
  if (!raw.id || !raw.title) return null;
  const durationSec = Number(raw.durationSec);
  if (!Number.isFinite(durationSec) || durationSec < MIN_FULL_SONG_DURATION_SEC) return null;

  const wantsLongMix = Boolean(query) && EXPLICIT_LONG_MIX_QUERY_PATTERN.test(query);
  if (!wantsLongMix && durationSec > MAX_STANDARD_SONG_DURATION_SEC) return null;

  const { title, artist } = parseSoundCloudTrackMeta(
    raw.title,
    raw.uploader || 'Independent Artist',
    query
  );

  // Guard against unrelated tracks that only matched an uploader's username (e.g. "Chale Aana" by uploader "Aman Pal")
  if (query && !matchesQueryWordRelevance({ title: raw.title, artist: '' }, query)) {
    return null;
  }

  return {
    id: `sc-${raw.id}`,
    title,
    artist,
    album: 'Single',
    albumId: `sc-alb-${raw.id}`,
    genre: raw.genre ? inferGenreFromLanguage(raw.genre) : 'Pop',
    year: Number.isFinite(Number(raw.year)) && Number(raw.year) > 1900 ? Number(raw.year) : 2025,
    durationSec: Math.round(durationSec),
    coverUrl: raw.artworkUrl || COVER_ART.pulseClub,
    accentHex: '#E50914',
    source: 'remote',
    remoteAudioUrl: `${SOUNDCLOUD_API}/stream/${raw.id}`,
    remoteAudioUrlStandard: `${SOUNDCLOUD_API}/stream/${raw.id}`,
    playsCount: typeof raw.playsCount === 'number' && raw.playsCount > 0 ? raw.playsCount : undefined,
  };
}

interface RawSoundCloudV2Track {
  id?: number;
  title?: string;
  duration?: number;
  policy?: string;
  playback_count?: number;
  genre?: string;
  created_at?: string;
  artwork_url?: string | null;
  user?: {
    username?: string;
    avatar_url?: string | null;
  };
  media?: {
    transcodings?: Array<{
      url?: string;
      snipped?: boolean;
      format?: { protocol?: string; mime_type?: string };
    }>;
  };
}

function adaptRawSoundCloudCollection(collection: RawSoundCloudV2Track[]): RawSoundCloudSearchItem[] {
  return collection
    .filter((t) => {
      if (!t.id || !t.title) return false;
      if (t.policy && t.policy !== 'ALLOW') return false;
      if ((t.duration ?? 0) < 95000) return false;
      const transcodings = t.media?.transcodings;
      if (!Array.isArray(transcodings)) return false;
      return transcodings.some(
        (tr) =>
          Boolean(tr.url) &&
          tr.snipped !== true &&
          (tr.format?.mime_type?.includes('mp4') || tr.format?.mime_type?.includes('mpeg'))
      );
    })
    .map((t) => {
      const rawArt = t.artwork_url || t.user?.avatar_url || '';
      const artworkUrl = rawArt
        ? rawArt.replace(/-large\./i, '-t500x500.').replace(/-t50x50\./i, '-t500x500.')
        : '';
      const year = t.created_at ? new Date(t.created_at).getFullYear() : 2025;
      return {
        id: String(t.id),
        title: t.title || '',
        uploader: t.user?.username || 'Independent Artist',
        durationSec: Math.round((t.duration ?? 180000) / 1000),
        playsCount: typeof t.playback_count === 'number' ? t.playback_count : 0,
        genre: t.genre || '',
        year: Number.isFinite(year) && year > 1900 ? year : 2025,
        artworkUrl,
      };
    });
}

async function searchSoundCloudTracks(
  query: string,
  limit = 20,
  offset = 0,
  signal?: AbortSignal
): Promise<Track[]> {
  try {
    const data = await fetchJson<{
      results?: RawSoundCloudSearchItem[];
      collection?: RawSoundCloudV2Track[];
    }>(
      `${SOUNDCLOUD_API}/search?q=${encodeURIComponent(query)}&limit=${limit}&offset=${offset}`,
      signal
    );
    const items = Array.isArray(data.results)
      ? data.results
      : Array.isArray(data.collection)
        ? adaptRawSoundCloudCollection(data.collection)
        : [];
    return items
      .map((item) => normalizeSoundCloudTrack(item, query))
      .filter((t): t is Track => Boolean(t));
  } catch {
    return [];
  }
}

export function getPreferredRemoteAudioUrl(track: Track, quality: AudioQuality): string | undefined {
  if (quality === '160kbps') {
    return track.remoteAudioUrlStandard || track.remoteAudioUrl;
  }
  return track.remoteAudioUrl || track.remoteAudioUrlStandard;
}

export function getAudioProxyUrl(url: string): string | null {
  if (!url.startsWith('https://')) return null;
  try {
    const parsed = new URL(url);
    if (parsed.hostname === 'aac.saavncdn.com' || parsed.hostname === 'api.audius.co') {
      return `/api/audio/proxy?url=${encodeURIComponent(url)}`;
    }
    return null;
  } catch {
    return null;
  }
}

const DIRECT_SAAVN_API = 'https://jiosaavn-api-privatecvc2.vercel.app';

function isNativeDesktopHost(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.hostname === 'app.vybemusic.local' ||
    window.location.search.includes('native=1')
  );
}

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  // Inside the native Windows desktop app (https://app.vybemusic.local), try Chromium's
  // native HTTP/2 stack directly for CORS-enabled catalog APIs first, falling back to
  // the in-process WinHTTP proxy if direct access is blocked by the user's network.
  if (isNativeDesktopHost() && url.startsWith(`${PRIMARY_API}/`)) {
    const directUrl = `${DIRECT_SAAVN_API}${url.slice(PRIMARY_API.length)}`;
    try {
      const directRes = await fetch(directUrl, { signal });
      if (directRes.ok) {
        return (await directRes.json()) as T;
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') throw err;
      // Fall through to in-process WinHTTP proxy
    }
  }

  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Catalog API returned ${response.status}`);
  }
  return (await response.json()) as T;
}

export async function hydrateSaavnSongsByIds(
  rawIds: string[],
  signal?: AbortSignal
): Promise<Track[]> {
  const uniqueIds = Array.from(new Set(rawIds.filter(Boolean))).slice(0, 20);
  if (uniqueIds.length === 0) return [];

  const data = await fetchJson<{ data?: RawSaavnSong[] }>(
    `${PRIMARY_API}/songs?id=${encodeURIComponent(uniqueIds.join(','))}`,
    signal
  );
  const rows = Array.isArray(data.data) ? data.data : [];
  return rows.map(normalizeSaavnSong).filter((t): t is Track => Boolean(t));
}

export interface RawGlobalCatalogItem {
  id?: string;
  title?: string;
  artist?: string;
  album?: string;
  albumId?: string;
  durationSec?: number;
  year?: number;
  releaseDate?: string;
  genre?: string;
  artworkUrl?: string;
}

export function normalizeGlobalCatalogItem(raw: RawGlobalCatalogItem): Track | null {
  if (!raw.id || !raw.title || !raw.artist) return null;
  const durationSec =
    typeof raw.durationSec === 'number' && Number.isFinite(raw.durationSec) && raw.durationSec >= 60
      ? Math.round(raw.durationSec)
      : 195;
  return {
    id: raw.id.startsWith('global-') ? raw.id : `global-${raw.id}`,
    title: decodeHtmlEntities(raw.title),
    artist: decodeHtmlEntities(raw.artist),
    album: decodeHtmlEntities(raw.album) || 'Single',
    albumId: raw.albumId || `global-alb-${raw.id}`,
    genre: raw.genre ? inferGenreFromLanguage(raw.genre) : 'Global',
    year: typeof raw.year === 'number' && raw.year > 1950 ? raw.year : new Date().getFullYear(),
    durationSec,
    coverUrl: raw.artworkUrl || COVER_ART.pulseClub,
    accentHex: '#E50914',
    source: 'remote',
    releaseDate: raw.releaseDate || undefined,
  };
}

export async function fetchLiveNewReleases(
  language: CatalogLanguage = 'english,hindi',
  signal?: AbortSignal
): Promise<{ tracks: Track[]; updatedAt?: string }> {
  try {
    const region =
      language === 'english' ? 'global' : language === 'hindi' || language === 'punjabi' ? 'india' : 'all';

    if (isNativeDesktopHost()) {
      const storefronts = region === 'india' ? ['in'] : region === 'global' ? ['us'] : ['us', 'in'];
      const collected: RawGlobalCatalogItem[] = [];
      const seen = new Set<string>();
      for (const sf of storefronts) {
        try {
          const upstream = `https://rss.marketingtools.apple.com/api/v2/${sf}/music/most-played/35/songs.json`;
          const payload = await fetchJson<{
            feed?: {
              results?: Array<{
                id?: string;
                name?: string;
                artistName?: string;
                releaseDate?: string;
                artworkUrl100?: string;
                genres?: Array<{ name?: string }>;
              }>;
            };
          }>(`/api/desktop/fetch?url=${encodeURIComponent(upstream)}`, signal);
          for (const item of payload.feed?.results ?? []) {
            if (!item.id || !item.name || !item.artistName || seen.has(item.id)) continue;
            seen.add(item.id);
            const year = item.releaseDate ? parseInt(item.releaseDate.slice(0, 4), 10) : new Date().getFullYear();
            collected.push({
              id: `apple-${item.id}`,
              title: item.name,
              artist: item.artistName,
              album: 'Single',
              year: Number.isFinite(year) ? year : new Date().getFullYear(),
              releaseDate: item.releaseDate,
              genre: item.genres?.[0]?.name || (sf === 'in' ? 'Bollywood' : 'Global'),
              artworkUrl: item.artworkUrl100 ? item.artworkUrl100.replace(/100x100/g, '500x500') : undefined,
            });
          }
        } catch {
          // Continue if offline or one storefront fails
        }
      }
      const tracks = collected.map(normalizeGlobalCatalogItem).filter((t): t is Track => Boolean(t));
      return { tracks, updatedAt: new Date().toISOString() };
    }

    const data = await fetchJson<{ results?: RawGlobalCatalogItem[]; updatedAt?: string }>(
      `/api/catalog/new-releases?region=${region}`,
      signal
    );
    const tracks = (Array.isArray(data.results) ? data.results : [])
      .map(normalizeGlobalCatalogItem)
      .filter((t): t is Track => Boolean(t));
    return { tracks, updatedAt: data.updatedAt };
  } catch {
    return { tracks: [] };
  }
}

async function searchGlobalLabelCatalog(
  query: string,
  limit = 18,
  signal?: AbortSignal
): Promise<Track[]> {
  try {
    if (isNativeDesktopHost()) {
      const upstream = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song&limit=${limit}`;
      type ItunesResp = {
        results?: Array<{
          trackId?: number;
          trackName?: string;
          artistName?: string;
          collectionName?: string;
          collectionId?: number;
          trackTimeMillis?: number;
          releaseDate?: string;
          primaryGenreName?: string;
          artworkUrl100?: string;
        }>;
      };
      let payload: ItunesResp | null = null;
      try {
        const directRes = await fetch(upstream, { signal });
        if (directRes.ok) {
          payload = (await directRes.json()) as ItunesResp;
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') throw err;
      }
      if (!payload) {
        payload = await fetchJson<ItunesResp>(
          `/api/desktop/fetch?url=${encodeURIComponent(upstream)}`,
          signal
        );
      }
      return (payload.results ?? [])
        .map((item) =>
          normalizeGlobalCatalogItem({
            id: item.trackId ? `itunes-${item.trackId}` : undefined,
            title: item.trackName,
            artist: item.artistName,
            album: item.collectionName,
            albumId: item.collectionId ? `itunes-alb-${item.collectionId}` : undefined,
            durationSec: item.trackTimeMillis ? Math.round(item.trackTimeMillis / 1000) : 195,
            year: item.releaseDate ? parseInt(item.releaseDate.slice(0, 4), 10) : new Date().getFullYear(),
            releaseDate: item.releaseDate ? item.releaseDate.slice(0, 10) : undefined,
            genre: item.primaryGenreName,
            artworkUrl: item.artworkUrl100 ? item.artworkUrl100.replace(/100x100/g, '500x500') : undefined,
          })
        )
        .filter((t): t is Track => Boolean(t));
    }

    const data = await fetchJson<{ results?: RawGlobalCatalogItem[] }>(
      `/api/catalog/global-search?q=${encodeURIComponent(query)}&limit=${limit}`,
      signal
    );
    return (Array.isArray(data.results) ? data.results : [])
      .map(normalizeGlobalCatalogItem)
      .filter((t): t is Track => Boolean(t));
  } catch {
    return [];
  }
}

export async function resolveTrackStreamUrl(
  track: Track,
  quality: AudioQuality = '320kbps'
): Promise<{ url?: string; hydratedTrack?: Track }> {
  const existing = getPreferredRemoteAudioUrl(track, quality);
  if (existing) {
    return { url: existing };
  }
  if (track.id.startsWith('saavn-')) {
    const rawId = track.id.replace(/^saavn-/, '');
    const hydrated = await hydrateSaavnSongsByIds([rawId]);
    if (hydrated[0]) {
      return {
        url: getPreferredRemoteAudioUrl(hydrated[0], quality),
        hydratedTrack: hydrated[0],
      };
    }
  }
  // Automatic on-demand full-length audio resolution for global / brand-new releases
  try {
    if (isNativeDesktopHost()) {
      const q = `${track.title} ${track.artist}`.trim();
      const saavnData = await fetchJson<{ data?: { results?: RawSaavnSong[] } }>(
        `${PRIMARY_API}/search/songs?query=${encodeURIComponent(q)}&limit=8`
      );
      const candidates = (saavnData.data?.results ?? [])
        .map(normalizeSaavnSong)
        .filter((t): t is Track => Boolean(t && t.remoteAudioUrl));
      const best = candidates[0];
      if (best?.remoteAudioUrl) {
        const hydratedTrack: Track = {
          ...track,
          remoteAudioUrl: best.remoteAudioUrl,
          remoteAudioUrlStandard: best.remoteAudioUrlStandard || best.remoteAudioUrl,
          durationSec: best.durationSec > 60 ? best.durationSec : track.durationSec,
        };
        return {
          url: getPreferredRemoteAudioUrl(hydratedTrack, quality),
          hydratedTrack,
        };
      }
      return {};
    }

    const resolved = await fetchJson<{
      audioUrl?: string;
      audioUrlStandard?: string;
      durationSec?: number;
    }>(
      `/api/catalog/resolve-audio?title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artist)}`
    );
    if (resolved.audioUrl) {
      const hydratedTrack: Track = {
        ...track,
        remoteAudioUrl: resolved.audioUrl,
        remoteAudioUrlStandard: resolved.audioUrlStandard || resolved.audioUrl,
        durationSec:
          resolved.durationSec && resolved.durationSec > 60 ? resolved.durationSec : track.durationSec,
      };
      return {
        url: getPreferredRemoteAudioUrl(hydratedTrack, quality),
        hydratedTrack,
      };
    }
  } catch {
    // Unable to resolve full-length audio
  }
  return {};
}

export async function fetchHomeFeed(
  language: CatalogLanguage = 'english,hindi',
  signal?: AbortSignal
): Promise<HomeFeedData> {
  const [modulesRes, hitsRes, viralScHits, liveReleases] = await Promise.all([
    fetchJson<{
      data?: {
        trending?: { songs?: RawSaavnSong[]; albums?: RawSaavnAlbum[] };
        albums?: RawSaavnAlbum[];
        charts?: RawSaavnPlaylist[];
        playlists?: RawSaavnPlaylist[];
      };
    }>(`${PRIMARY_API}/modules?language=${encodeURIComponent(language)}`, signal).catch(() => ({
      data: undefined,
    })),
    fetchJson<{ data?: { results?: RawSaavnSong[] } }>(
      `${PRIMARY_API}/search/songs?query=${encodeURIComponent(
        language === 'hindi'
          ? 'arijit singh top hits'
          : language === 'punjabi'
            ? 'diljit dosanjh ap dhillon hits'
            : language === 'english'
              ? 'the weeknd taylor swift billie eilish hits'
              : 'the weeknd arijit singh top hits'
      )}&limit=18`,
      signal
    ).catch(() => ({ data: { results: [] } })),
    language === 'english,hindi' || language === 'hindi'
      ? searchSoundCloudTracks('pal pal afusic', 3, 0, signal)
      : Promise.resolve([]),
    fetchLiveNewReleases(language, signal),
  ]);

  const rawTrendingSongs = modulesRes.data?.trending?.songs ?? [];
  const rawTrendingIds = rawTrendingSongs
    .map((s) => s.id)
    .filter((id): id is string => Boolean(id));

  let hydratedTrending: Track[] = [];
  if (rawTrendingIds.length > 0) {
    try {
      hydratedTrending = await hydrateSaavnSongsByIds(rawTrendingIds, signal);
    } catch {
      hydratedTrending = rawTrendingSongs
        .map(normalizeSaavnSong)
        .filter((t): t is Track => Boolean(t));
    }
  }

  const extraHits = (hitsRes.data?.results ?? [])
    .map(normalizeSaavnSong)
    .filter((t): t is Track => Boolean(t));

  const topViral = viralScHits.filter((t) => (t.playsCount ?? 0) >= 1_000_000).slice(0, 1);

  const trendingSongs = filterFullLengthTracks(
    deduplicateTracks([...topViral, ...hydratedTrending, ...extraHits])
  ).slice(0, 18);

  const rawAlbums = [
    ...(modulesRes.data?.trending?.albums ?? []),
    ...(modulesRes.data?.albums ?? []),
  ];
  const seenAlb = new Set<string>();
  const albums: AlbumCollection[] = [];
  for (const raw of rawAlbums) {
    const norm = normalizeSaavnAlbum(raw);
    if (norm && !seenAlb.has(norm.id)) {
      seenAlb.add(norm.id);
      albums.push(norm);
    }
    if (albums.length >= 12) break;
  }

  const charts = (modulesRes.data?.charts ?? [])
    .map(normalizeSaavnPlaylist)
    .filter((p): p is RemotePlaylistSummary => Boolean(p))
    .slice(0, 8);

  const playlists = (modulesRes.data?.playlists ?? [])
    .map(normalizeSaavnPlaylist)
    .filter((p): p is RemotePlaylistSummary => Boolean(p))
    .slice(0, 12);

  let finalTrending = trendingSongs;
  if (finalTrending.length === 0) {
    const fallbackQuery =
      language === 'hindi'
        ? 'arijit singh'
        : language === 'punjabi'
          ? 'diljit dosanjh'
          : 'the weeknd';
    finalTrending = await searchGlobalLabelCatalog(fallbackQuery, 16, signal).catch(() => []);
  }

  const newReleases = deduplicateTracks(liveReleases.tracks).slice(0, 16);
  if (finalTrending.length === 0 && charts.length === 0 && newReleases.length === 0) {
    throw new Error('Could not reach live music catalog');
  }

  return {
    newReleases,
    newReleasesUpdatedAt: liveReleases.updatedAt,
    trendingSongs: finalTrending,
    albums,
    charts,
    playlists,
  };
}

interface RawAudiusTrack {
  id?: string;
  title?: string;
  duration?: number;
  genre?: string;
  play_count?: number;
  release_date?: string;
  user?: { name?: string };
  artwork?: { '480x480'?: string; '1000x1000'?: string };
}

async function searchAudiusTracks(
  query: string,
  limit = 16,
  signal?: AbortSignal
): Promise<Track[]> {
  try {
    const data = await fetchJson<{ data?: RawAudiusTrack[] }>(
      `${AUDIUS_API}/tracks/search?query=${encodeURIComponent(query)}&app_name=VybeMusic&limit=${limit}`,
      signal
    );
    const items = Array.isArray(data.data) ? data.data : [];
    const mapped = items
      .filter((item) => item.id && item.title)
      .map((item) => {
        const year = item.release_date ? new Date(item.release_date).getFullYear() : 2025;
        return {
          id: `audius-${item.id}`,
          title: decodeHtmlEntities(item.title),
          artist: decodeHtmlEntities(item.user?.name) || 'Independent Artist',
          album: item.genre ? `${item.genre} · Community Mix` : 'Remix & Community',
          albumId: `audius-alb-${item.id}`,
          genre: 'Electronic' as const,
          year: Number.isFinite(year) && year > 1900 ? year : 2025,
          durationSec: item.duration && item.duration > 0 ? Math.round(item.duration) : 180,
          coverUrl: item.artwork?.['480x480'] || item.artwork?.['1000x1000'] || COVER_ART.pulseClub,
          accentHex: '#E50914',
          source: 'remote' as const,
          remoteAudioUrl: `${AUDIUS_API}/tracks/${item.id}/stream?app_name=VybeMusic`,
          playsCount: item.play_count,
        };
      });

    return mapped.filter(
      (track) =>
        matchesQueryWordRelevance(track, query) &&
        (EXPLICIT_CLIP_QUERY_PATTERN.test(query) || !isShortClipOrPartialTrack(track))
    );
  } catch {
    return [];
  }
}

/**
 * Exhaustive multi-source parallel search inspired by YouTube Music:
 * Queries pages 1 & 2 of the global catalog (up to 80 official songs + versions),
 * Audius community remixes/lo-fi/covers in parallel, plus matching Artists, Albums, and Playlists.
 */
export async function searchAllMusic(
  query: string,
  signal?: AbortSignal
): Promise<SearchResultsBundle> {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    return {
      songs: [],
      albums: [],
      playlists: [],
      artists: [],
      totalSongs: 0,
      page: 1,
      hasMoreSongs: false,
    };
  }

  const cacheKey = trimmed.toLowerCase();
  const cached = SEARCH_CACHE.get(cacheKey);
  if (cached) {
    return cached;
  }

  const encoded = encodeURIComponent(trimmed);

  const [songsPage1Res, songsPage2Res, artistsRes, albumsRes, playlistsRes, soundCloudSongs, globalCatalogSongs] =
    await Promise.all([
      fetchJson<{ data?: { total?: number; results?: RawSaavnSong[] } }>(
        `${PRIMARY_API}/search/songs?query=${encoded}&page=1&limit=40`,
        signal
      ).catch(() => ({ data: { total: 0, results: [] } })),
      fetchJson<{ data?: { total?: number; results?: RawSaavnSong[] } }>(
        `${PRIMARY_API}/search/songs?query=${encoded}&page=2&limit=40`,
        signal
      ).catch(() => ({ data: { total: 0, results: [] } })),
      fetchJson<{ data?: { results?: RawSaavnArtist[] } }>(
        `${PRIMARY_API}/search/artists?query=${encoded}&limit=8`,
        signal
      ).catch(() => ({ data: { results: [] } })),
      fetchJson<{ data?: { results?: RawSaavnAlbum[] } }>(
        `${PRIMARY_API}/search/albums?query=${encoded}&limit=12`,
        signal
      ).catch(() => ({ data: { results: [] } })),
      fetchJson<{ data?: { results?: RawSaavnPlaylist[] } }>(
        `${PRIMARY_API}/search/playlists?query=${encoded}&limit=12`,
        signal
      ).catch(() => ({ data: { results: [] } })),
      searchSoundCloudTracks(trimmed, 20, 0, signal),
      searchGlobalLabelCatalog(trimmed, 18, signal),
    ]);

  const page1Songs = (songsPage1Res.data?.results ?? [])
    .map(normalizeSaavnSong)
    .filter((t): t is Track => Boolean(t));
  const page2Songs = (songsPage2Res.data?.results ?? [])
    .map(normalizeSaavnSong)
    .filter((t): t is Track => Boolean(t));

  const rawTotal = Number(songsPage1Res.data?.total ?? 0);
  let loadedPage = 2;
  let extraSaavnSongs: Track[] = [];

  // If compilation duplicates + partial clips collapsed pages 1 & 2 into a small set of unique
  // full-length songs, automatically fetch pages 3 & 4 in parallel so real full songs surface immediately.
  const initialUniqueFull = filterFullLengthTracks(
    deduplicateTracks([...page1Songs, ...page2Songs]),
    trimmed
  );
  if (initialUniqueFull.length < 24 && (rawTotal > 80 || page2Songs.length >= 25)) {
    const [songsPage3Res, songsPage4Res] = await Promise.all([
      fetchJson<{ data?: { total?: number; results?: RawSaavnSong[] } }>(
        `${PRIMARY_API}/search/songs?query=${encoded}&page=3&limit=40`,
        signal
      ).catch(() => ({ data: { total: 0, results: [] } })),
      fetchJson<{ data?: { total?: number; results?: RawSaavnSong[] } }>(
        `${PRIMARY_API}/search/songs?query=${encoded}&page=4&limit=40`,
        signal
      ).catch(() => ({ data: { total: 0, results: [] } })),
    ]);
    const p3 = (songsPage3Res.data?.results ?? [])
      .map(normalizeSaavnSong)
      .filter((t): t is Track => Boolean(t));
    const p4 = (songsPage4Res.data?.results ?? [])
      .map(normalizeSaavnSong)
      .filter((t): t is Track => Boolean(t));
    extraSaavnSongs = [...p3, ...p4];
    loadedPage = 4;
  }

  const combinedSongs = deduplicateTracks([
    ...page1Songs,
    ...soundCloudSongs,
    ...page2Songs,
    ...extraSaavnSongs,
    ...globalCatalogSongs,
  ]);
  const fullLengthSongs = filterFullLengthTracks(combinedSongs, trimmed);
  const rankedSongs = rankSearchTracks(fullLengthSongs, trimmed);

  const totalSongs = Math.max(
    rankedSongs.length,
    Number.isFinite(rawTotal) ? rawTotal + soundCloudSongs.length + globalCatalogSongs.length : 0
  );

  let artists = (artistsRes.data?.results ?? [])
    .map(normalizeSaavnArtist)
    .filter((a): a is RemoteArtistSummary => Boolean(a));

  // If user searched a song title (e.g. "blinding lights"), resolve the top song's primary artist
  // (e.g. "The Weeknd") and place them first so users can jump straight into their complete catalog!
  const topArtistName = rankedSongs[0]?.artist?.split(',')[0]?.trim();
  if (
    topArtistName &&
    topArtistName.toLowerCase() !== 'various artists' &&
    !artists.some((a) => a.name.toLowerCase() === topArtistName.toLowerCase())
  ) {
    try {
      const resolvedArtistRes = await fetchJson<{ data?: { results?: RawSaavnArtist[] } }>(
        `${PRIMARY_API}/search/artists?query=${encodeURIComponent(topArtistName)}&limit=2`,
        signal
      );
      const topArtists = (resolvedArtistRes.data?.results ?? [])
        .map(normalizeSaavnArtist)
        .filter((a): a is RemoteArtistSummary => Boolean(a));
      if (topArtists.length > 0) {
        const existingIds = new Set(topArtists.map((a) => a.id));
        artists = [...topArtists, ...artists.filter((a) => !existingIds.has(a.id))].slice(0, 8);
      }
    } catch {
      // Optional artist enrichment
    }
  }

  const queryWantsClip = EXPLICIT_CLIP_QUERY_PATTERN.test(trimmed);
  const albums = (albumsRes.data?.results ?? [])
    .map(normalizeSaavnAlbum)
    .filter((a): a is AlbumCollection => Boolean(a))
    .filter((a) => queryWantsClip || !ALWAYS_PARTIAL_TITLE_PATTERN.test(a.title));

  const playlists = (playlistsRes.data?.results ?? [])
    .map(normalizeSaavnPlaylist)
    .filter((p): p is RemotePlaylistSummary => Boolean(p));

  const bundle: SearchResultsBundle = {
    songs: rankedSongs,
    albums,
    playlists,
    artists,
    totalSongs,
    page: loadedPage,
    hasMoreSongs: rawTotal > loadedPage * 40 || (loadedPage === 2 && page2Songs.length >= 20),
  };

  setLruCache(SEARCH_CACHE, cacheKey, bundle, MAX_SEARCH_CACHE);
  return bundle;
}

/**
 * Loads the next batch of 40 songs for an active search query so users can explore
 * hundreds of versions, remixes, live takes, covers, and related songs like YouTube.
 */
export async function fetchMoreSearchSongs(
  query: string,
  nextPage: number,
  existingTracks: readonly Track[],
  signal?: AbortSignal
): Promise<{
  allSongs: Track[];
  addedCount: number;
  page: number;
  hasMoreSongs: boolean;
}> {
  const trimmed = query.trim();
  const encoded = encodeURIComponent(trimmed);

  const [saavnPrimary, saavnVariant, scMore] = await Promise.all([
    fetchJson<{ data?: { total?: number; results?: RawSaavnSong[] } }>(
      `${PRIMARY_API}/search/songs?query=${encoded}&page=${nextPage}&limit=40`,
      signal
    ).catch(() => ({ data: { total: 0, results: [] } })),
    nextPage <= 5 && !VERSION_PATTERN.test(trimmed)
      ? fetchJson<{ data?: { total?: number; results?: RawSaavnSong[] } }>(
          `${PRIMARY_API}/search/songs?query=${encodeURIComponent(`${trimmed} remix acoustic`)}&page=1&limit=20`,
          signal
        ).catch(() => ({ data: { total: 0, results: [] } }))
      : Promise.resolve({ data: { total: 0, results: [] } }),
    searchSoundCloudTracks(trimmed, 15, (nextPage - 1) * 15, signal),
  ]);

  const primaryPageResults = (saavnPrimary?.data?.results ?? [])
    .map(normalizeSaavnSong)
    .filter((t): t is Track => Boolean(t));
  const variantResults = (saavnVariant?.data?.results ?? [])
    .map(normalizeSaavnSong)
    .filter((t): t is Track => Boolean(t));

  const filteredNew = filterFullLengthTracks(
    [...primaryPageResults, ...scMore, ...variantResults],
    trimmed
  );
  const merged = deduplicateTracks([...existingTracks, ...filteredNew]);
  const addedCount = Math.max(0, merged.length - existingTracks.length);
  const rawTotal = Number(saavnPrimary?.data?.total ?? 0);
  const hasMoreSongs =
    (rawTotal > nextPage * 40 || primaryPageResults.length >= 25 || scMore.length >= 10) &&
    nextPage < 15;

  // Update cached bundle with expanded list
  const cacheKey = trimmed.toLowerCase();
  const cached = SEARCH_CACHE.get(cacheKey);
  if (cached) {
    SEARCH_CACHE.set(cacheKey, {
      ...cached,
      songs: merged,
      page: nextPage,
      hasMoreSongs,
    });
  }

  return {
    allSongs: merged,
    addedCount,
    page: nextPage,
    hasMoreSongs,
  };
}

/**
 * Fast live autocomplete suggestions (Songs, Artists, Albums, and smart YouTube version queries).
 */
export async function fetchSearchSuggestions(
  query: string,
  signal?: AbortSignal
): Promise<SearchSuggestionItem[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const cacheKey = trimmed.toLowerCase();
  const cached = SUGGESTIONS_CACHE.get(cacheKey);
  if (cached) return cached;

  const [data, scSuggestions, globalSuggestions] = await Promise.all([
    fetchJson<{
      data?: {
        songs?: { results?: RawSaavnSong[] };
        artists?: { results?: RawSaavnArtist[] };
        albums?: { results?: RawSaavnAlbum[] };
      };
    }>(`${PRIMARY_API}/search/all?query=${encodeURIComponent(trimmed)}`, signal).catch(() => ({
      data: undefined,
    })),
    searchSoundCloudTracks(trimmed, 5, 0, signal),
    searchGlobalLabelCatalog(trimmed, 4, signal),
  ]);

  const suggestions: SearchSuggestionItem[] = [];
  const seenLabels = new Set<string>();

  const queryWantsClip = EXPLICIT_CLIP_QUERY_PATTERN.test(trimmed);

  // Include top live global chart / label catalog matches (e.g. "Die With A Smile", "APT.", "Luther")
  for (const globalTrack of globalSuggestions.slice(0, 2)) {
    const key = `song:${normalizeSearchText(globalTrack.title)}`;
    if (seenLabels.has(key)) continue;
    seenLabels.add(key);
    suggestions.push({
      id: `sug-${globalTrack.id}`,
      kind: 'song',
      title: globalTrack.title,
      subtitle: `Song · ${globalTrack.artist}`,
      coverUrl: globalTrack.coverUrl,
    });
  }

  // Include top viral full-length SoundCloud match when it's an exact high-play hit (e.g. "Afusic - Pal Pal")
  for (const scTrack of scSuggestions.slice(0, 2)) {
    const key = `song:${normalizeSearchText(scTrack.title)}`;
    if (seenLabels.has(key)) continue;
    seenLabels.add(key);
    suggestions.push({
      id: `sug-${scTrack.id}`,
      kind: 'song',
      title: scTrack.title,
      subtitle: `Song · ${scTrack.artist}`,
      coverUrl: scTrack.coverUrl,
    });
  }

  const artists = (data.data?.artists?.results ?? [])
    .map(normalizeSaavnArtist)
    .filter((a): a is RemoteArtistSummary => Boolean(a))
    .slice(0, 2);

  for (const art of artists) {
    const key = `artist:${art.name.toLowerCase()}`;
    if (seenLabels.has(key)) continue;
    seenLabels.add(key);
    suggestions.push({
      id: `sug-${art.id}`,
      kind: 'artist',
      title: art.name,
      subtitle: 'Artist · View all songs',
      coverUrl: art.coverUrl,
      artistMeta: art,
    });
  }

  const rawSongs = (data.data?.songs?.results ?? []).slice(0, 5);
  for (const raw of rawSongs) {
    const title = decodeHtmlEntities(raw.title || raw.name);
    if (!title) continue;
    if (!queryWantsClip && PARTIAL_CLIP_TITLE_PATTERN.test(title)) continue;
    const artist = extractArtistNames(raw.primaryArtists, raw.artists, raw.artist);
    const key = `song:${normalizeSearchText(title)}`;
    if (seenLabels.has(key)) continue;
    seenLabels.add(key);
    suggestions.push({
      id: `sug-song-${raw.id || title}`,
      kind: 'song',
      title,
      subtitle: `Full Song · ${artist}`,
      coverUrl: pickBestImage(raw.image),
    });
  }

  const albums = (data.data?.albums?.results ?? [])
    .map(normalizeSaavnAlbum)
    .filter((a): a is AlbumCollection => Boolean(a))
    .filter((a) => queryWantsClip || !ALWAYS_PARTIAL_TITLE_PATTERN.test(a.title))
    .slice(0, 2);

  for (const alb of albums) {
    const key = `album:${normalizeSearchText(alb.title)}`;
    if (seenLabels.has(key)) continue;
    seenLabels.add(key);
    suggestions.push({
      id: `sug-${alb.id}`,
      kind: 'album',
      title: alb.title,
      subtitle: `Album · ${alb.artist}`,
      coverUrl: alb.coverUrl,
      albumMeta: alb,
    });
  }

  // Add smart YouTube-style version query refinements when user hasn't already specified one
  if (!VERSION_PATTERN.test(trimmed)) {
    const modifiers = ['remix', 'slowed reverb', 'acoustic'];
    for (const mod of modifiers) {
      const qTitle = `${trimmed} ${mod}`;
      suggestions.push({
        id: `sug-q-${mod}`,
        kind: 'query',
        title: qTitle,
        subtitle: 'Search all matching versions',
      });
    }
  }

  const finalSuggestions = suggestions.slice(0, 9);
  setLruCache(SUGGESTIONS_CACHE, cacheKey, finalSuggestions, MAX_SUGGESTION_CACHE);
  return finalSuggestions;
}

export async function fetchArtistSongsPage(
  artistId: string,
  page = 1,
  signal?: AbortSignal
): Promise<{
  tracks: Track[];
  totalSongs: number;
  hasMore: boolean;
}> {
  const rawId = artistId.replace(/^remote-art-/, '');
  // Fetch 2 pages in parallel on page 1 so artist view immediately opens with ~20 top songs
  if (page === 1) {
    const [p1, p2] = await Promise.all([
      fetchJson<{ data?: { total?: number; results?: RawSaavnSong[] } }>(
        `${PRIMARY_API}/artists/${encodeURIComponent(rawId)}/songs?page=1`,
        signal
      ).catch(() => ({ data: { total: 0, results: [] } })),
      fetchJson<{ data?: { total?: number; results?: RawSaavnSong[] } }>(
        `${PRIMARY_API}/artists/${encodeURIComponent(rawId)}/songs?page=2`,
        signal
      ).catch(() => ({ data: { total: 0, results: [] } })),
    ]);

    const t1 = (p1.data?.results ?? [])
      .map(normalizeSaavnSong)
      .filter((t): t is Track => Boolean(t));
    const t2 = (p2.data?.results ?? [])
      .map(normalizeSaavnSong)
      .filter((t): t is Track => Boolean(t));

    const tracks = filterFullLengthTracks(deduplicateTracks([...t1, ...t2]));
    const total = Math.max(tracks.length, Number(p1.data?.total ?? 0));
    return {
      tracks,
      totalSongs: total,
      hasMore: total > 20 && t2.length > 0,
    };
  }

  const res = await fetchJson<{ data?: { total?: number; results?: RawSaavnSong[] } }>(
    `${PRIMARY_API}/artists/${encodeURIComponent(rawId)}/songs?page=${page}`,
    signal
  );
  const rawTracks = (res.data?.results ?? [])
    .map(normalizeSaavnSong)
    .filter((t): t is Track => Boolean(t));
  const tracks = filterFullLengthTracks(deduplicateTracks(rawTracks));
  const total = Number(res.data?.total ?? 0);
  return {
    tracks,
    totalSongs: total,
    hasMore: rawTracks.length > 0 && page * 10 < total,
  };
}

export async function fetchRemoteAlbumDetail(
  albumId: string,
  signal?: AbortSignal
): Promise<{ album: AlbumCollection | null; tracks: Track[] }> {
  const rawId = albumId.replace(/^remote-alb-/, '');
  const data = await fetchJson<{ data?: RawSaavnAlbum }>(
    `${PRIMARY_API}/albums?id=${encodeURIComponent(rawId)}`,
    signal
  );
  if (!data.data) return { album: null, tracks: [] };
  const album = normalizeSaavnAlbum(data.data);
  const tracks = (data.data.songs ?? [])
    .map(normalizeSaavnSong)
    .filter((t): t is Track => Boolean(t));
  return { album, tracks };
}

export async function fetchRemotePlaylistDetail(
  playlistId: string,
  signal?: AbortSignal
): Promise<{ playlist: RemotePlaylistSummary | null; tracks: Track[] }> {
  const rawId = playlistId.replace(/^remote-pl-/, '');
  const data = await fetchJson<{ data?: RawSaavnPlaylist }>(
    `${PRIMARY_API}/playlists?id=${encodeURIComponent(rawId)}`,
    signal
  );
  if (!data.data) return { playlist: null, tracks: [] };
  const playlist = normalizeSaavnPlaylist(data.data);
  const tracks = (data.data.songs ?? [])
    .map(normalizeSaavnSong)
    .filter((t): t is Track => Boolean(t));
  return { playlist, tracks };
}

export async function fetchSongLyrics(trackId: string, signal?: AbortSignal): Promise<string[] | null> {
  if (!trackId.startsWith('saavn-')) return null;
  const rawId = trackId.replace(/^saavn-/, '');
  try {
    const data = await fetchJson<{ data?: { lyrics?: string } }>(
      `${PRIMARY_API}/lyrics?id=${encodeURIComponent(rawId)}`,
      signal
    );
    const rawLyrics = data.data?.lyrics;
    if (!rawLyrics) return null;
    const lines = rawLyrics
      .replace(/<br\s*\/?>/gi, '\n')
      .split('\n')
      .map((line) => decodeHtmlEntities(line))
      .filter(Boolean);
    return lines.length > 0 ? lines : null;
  } catch {
    return null;
  }
}

const trackLyricsClientCache = new Map<string, TrackLyricsPayload>();

export async function fetchTrackLyrics(
  track: Track,
  signal?: AbortSignal
): Promise<TrackLyricsPayload> {
  const cached = trackLyricsClientCache.get(track.id);
  if (cached) return cached;

  try {
    const params = new URLSearchParams({
      title: track.title,
      artist: track.artist,
      album: track.album || '',
      trackId: track.id,
      duration: String(Math.round(track.durationSec || 0)),
    });
    const res = await fetch(`/api/catalog/track-lyrics?${params.toString()}`, {
      signal,
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const json = (await res.json()) as {
        syncedLyrics?: string;
        plainLyrics?: string;
        source?: 'lrclib' | 'saavn' | 'none';
      };
      const payload = buildTrackLyricsPayload({
        syncedLyrics: json.syncedLyrics,
        plainLyrics: json.plainLyrics,
        source: json.source,
      });
      if (payload.syncedLines.length > 0 || payload.plainLines.length > 0) {
        if (trackLyricsClientCache.size >= 120) {
          const oldest = trackLyricsClientCache.keys().next().value;
          if (oldest) trackLyricsClientCache.delete(oldest);
        }
        trackLyricsClientCache.set(track.id, payload);
        return payload;
      }
    }
  } catch (err) {
    if (signal?.aborted) throw err;
  }

  if (track.lyrics && track.lyrics.length > 0) {
    const embedded: TrackLyricsPayload = {
      isSynced: false,
      syncedLines: [],
      plainLines: track.lyrics,
      source: 'embedded',
    };
    trackLyricsClientCache.set(track.id, embedded);
    return embedded;
  }

  if (track.id.startsWith('saavn-')) {
    const saavnLines = await fetchSongLyrics(track.id, signal);
    if (saavnLines && saavnLines.length > 0) {
      const payload: TrackLyricsPayload = {
        isSynced: false,
        syncedLines: [],
        plainLines: saavnLines,
        source: 'saavn',
      };
      trackLyricsClientCache.set(track.id, payload);
      return payload;
    }
  }

  const empty: TrackLyricsPayload = {
    isSynced: false,
    syncedLines: [],
    plainLines: [],
    source: 'none',
  };
  return empty;
}

export interface LyricSearchMatch {
  id: string;
  track: Track;
  matchedSnippet: string;
  lyricTitle: string;
  lyricArtist: string;
}

/**
 * Finds songs by sung or typed lyrics: queries /api/catalog/lyrics-search (LRCLIB)
 * and resolves each candidate into a playable full-length Track (with fallback to song search).
 */
export async function searchByLyrics(
  lyricQuery: string,
  signal?: AbortSignal
): Promise<{ query: string; matches: LyricSearchMatch[] }> {
  const trimmed = lyricQuery.trim();
  if (trimmed.length < 2) {
    return { query: trimmed, matches: [] };
  }

  let candidates: Array<{
    id: string;
    title: string;
    artist: string;
    snippet: string;
  }> = [];

  try {
    const res = await fetch(
      `/api/catalog/lyrics-search?q=${encodeURIComponent(trimmed)}`,
      { signal, headers: { Accept: 'application/json' } }
    );
    if (res.ok) {
      const payload = (await res.json()) as {
        query?: string;
        matches?: Array<{
          id: string;
          title: string;
          artist: string;
          snippet: string;
        }>;
      };
      if (Array.isArray(payload.matches)) {
        candidates = payload.matches.slice(0, 6);
      }
    }
  } catch {
    // Fallback below if lyrics endpoint aborts or network hiccups
  }

  // Resolve top lyric candidates into full playable audio tracks in parallel
  const resolved = await Promise.all(
    candidates.map(async (cand): Promise<LyricSearchMatch | null> => {
      const lookupQuery = `${cand.title} ${cand.artist.split(',')[0]}`.trim();
      try {
        const [saavnRes, globalTracks, scTracks] = await Promise.all([
          fetchJson<{ data?: { results?: RawSaavnSong[] } }>(
            `${PRIMARY_API}/search/songs?query=${encodeURIComponent(lookupQuery)}&page=1&limit=8`,
            signal
          ).catch(() => ({ data: { results: [] } })),
          searchGlobalLabelCatalog(lookupQuery, 4, signal).catch(() => []),
          searchSoundCloudTracks(lookupQuery, 4, 0, signal).catch(() => []),
        ]);

        const saavnTracks = (saavnRes.data?.results ?? [])
          .map(normalizeSaavnSong)
          .filter((t): t is Track => Boolean(t));

        const pool = filterFullLengthTracks(
          deduplicateTracks([...saavnTracks, ...globalTracks, ...scTracks]),
          cand.title
        );
        const ranked = rankSearchTracks(pool, lookupQuery);
        const bestTrack = ranked[0] ?? pool[0];
        if (!bestTrack) return null;

        return {
          id: `lyric-match-${cand.id}-${bestTrack.id}`,
          track: bestTrack,
          matchedSnippet: cand.snippet || `Matched lyrics for "${cand.title}"`,
          lyricTitle: cand.title,
          lyricArtist: cand.artist,
        };
      } catch {
        return null;
      }
    })
  );

  const validMatches: LyricSearchMatch[] = [];
  const seenTrackIds = new Set<string>();
  for (const item of resolved) {
    if (!item || seenTrackIds.has(item.track.id)) continue;
    seenTrackIds.add(item.track.id);
    validMatches.push(item);
  }

  // If LRCLIB had no candidates (e.g. regional/transliterated phrase), run a direct song fallback
  if (validMatches.length === 0) {
    try {
      const fallbackBundle = await searchAllMusic(trimmed, signal);
      for (const track of fallbackBundle.songs.slice(0, 6)) {
        validMatches.push({
          id: `lyric-fallback-${track.id}`,
          track,
          matchedSnippet: `Closest song match for "${trimmed}"`,
          lyricTitle: track.title,
          lyricArtist: track.artist,
        });
      }
    } catch {
      // Ignore fallback errors
    }
  }

  return { query: trimmed, matches: validMatches };
}

export const BROWSE_CATEGORIES: {
  id: string;
  label: string;
  query: string;
  accentHex: string;
}[] = [
  { id: 'cat-top-global', label: 'Top 50 Global', query: 'die with a smile apt birds of a feather', accentHex: '#E50914' },
  { id: 'cat-top-india', label: 'Top 50 India', query: 'arijit singh pal pal bollywood hits', accentHex: '#E11D48' },
  { id: 'cat-pop', label: 'Pop', query: 'sabrina carpenter billie eilish taylor swift pop', accentHex: '#2563EB' },
  { id: 'cat-hiphop', label: 'Hip-Hop', query: 'kendrick lamar drake travis scott hip hop', accentHex: '#D97706' },
  { id: 'cat-indie-viral', label: 'Viral Hits', query: 'pal pal afusic jhol trending', accentHex: '#8B5CF6' },
  { id: 'cat-punjabi', label: 'Punjabi', query: 'diljit dosanjh karan aujla ap dhillon', accentHex: '#F59E0B' },
  { id: 'cat-rnb', label: 'R&B', query: 'the weeknd sza frank ocean r&b', accentHex: '#9333EA' },
  { id: 'cat-kpop', label: 'K-Pop', query: 'rose apt bts blackpink kpop', accentHex: '#EC4899' },
  { id: 'cat-electronic', label: 'Dance / Electronic', query: 'calvin harris fred again electronic', accentHex: '#0284C7' },
  { id: 'cat-rock', label: 'Rock', query: 'coldplay arctic monkeys linkin park rock', accentHex: '#DC2626' },
  { id: 'cat-lofi', label: 'Chill & Lo-Fi', query: 'lofi chill study beats', accentHex: '#0D9488' },
  { id: 'cat-workout', label: 'Workout', query: 'workout gym hype songs', accentHex: '#16A34A' },
];
