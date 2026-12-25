import type { Genre, RepeatMode, Track } from '../types/music';

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatTotalDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0 min';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  if (hrs > 0) {
    return `${hrs} hr ${mins} min`;
  }
  if (mins > 0) {
    return `${mins} min ${secs} sec`;
  }
  return `${secs} sec`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatPlays(plays?: number): string {
  if (!plays || plays <= 0) return '—';
  if (plays >= 1_000_000) {
    return `${(plays / 1_000_000).toFixed(1)}M`;
  }
  if (plays >= 1_000) {
    return `${Math.round(plays / 1_000)}K`;
  }
  return String(plays);
}

export function isTrackPlayable(
  track: Track,
  offlineMode: boolean,
  downloadedIds: ReadonlySet<string>
): boolean {
  if (track.source === 'local') {
    return downloadedIds.has(track.id);
  }
  if (!offlineMode) {
    return true;
  }
  return downloadedIds.has(track.id);
}

export function getNextTrackIndex(params: {
  queueLength: number;
  currentIndex: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  randomValue?: number;
}): number | null {
  const { queueLength, currentIndex, repeatMode, shuffle, randomValue } = params;
  if (queueLength <= 0) return null;
  if (repeatMode === 'one') return currentIndex >= 0 ? currentIndex : 0;

  if (shuffle && queueLength > 1) {
    const r = randomValue !== undefined ? randomValue : Math.random();
    const candidate = Math.floor(r * (queueLength - 1));
    return candidate >= currentIndex ? candidate + 1 : candidate;
  }

  const next = currentIndex + 1;
  if (next < queueLength) return next;
  if (repeatMode === 'all') return 0;
  return null;
}

export function getPreviousTrackIndex(params: {
  queueLength: number;
  currentIndex: number;
  currentTimeSec: number;
  repeatMode: RepeatMode;
}): { index: number; restartCurrent: boolean } | null {
  const { queueLength, currentIndex, currentTimeSec, repeatMode } = params;
  if (queueLength <= 0) return null;
  if (currentTimeSec > 3) {
    return { index: Math.max(0, currentIndex), restartCurrent: true };
  }
  if (currentIndex > 0) {
    return { index: currentIndex - 1, restartCurrent: false };
  }
  if (repeatMode === 'all') {
    return { index: queueLength - 1, restartCurrent: false };
  }
  return { index: 0, restartCurrent: true };
}

export function filterTracks(
  tracks: readonly Track[],
  query: string,
  genre: Genre
): Track[] {
  const normalizedQuery = query.trim().toLowerCase();
  return tracks.filter((track) => {
    const matchesGenre = genre === 'All' || track.genre === genre;
    if (!matchesGenre) return false;
    if (!normalizedQuery) return true;
    return (
      track.title.toLowerCase().includes(normalizedQuery) ||
      track.artist.toLowerCase().includes(normalizedQuery) ||
      track.album.toLowerCase().includes(normalizedQuery) ||
      track.genre.toLowerCase().includes(normalizedQuery)
    );
  });
}

export function validatePlaylistName(
  rawName: string,
  existingNames: readonly string[]
): { valid: boolean; trimmed: string; error?: string } {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return { valid: false, trimmed, error: 'Enter a playlist name.' };
  }
  if (trimmed.length < 2) {
    return { valid: false, trimmed, error: 'Playlist name must be at least 2 characters.' };
  }
  if (trimmed.length > 48) {
    return { valid: false, trimmed, error: 'Playlist name must be 48 characters or fewer.' };
  }
  const lower = trimmed.toLowerCase();
  if (existingNames.some((n) => n.trim().toLowerCase() === lower)) {
    return { valid: false, trimmed, error: 'A playlist with this name already exists.' };
  }
  return { valid: true, trimmed };
}

export function toggleIdInList(list: readonly string[], id: string): string[] {
  if (list.includes(id)) {
    return list.filter((item) => item !== id);
  }
  return [id, ...list];
}

export function calculateTracksDuration(tracks: readonly Track[]): number {
  return tracks.reduce((sum, t) => sum + (Number.isFinite(t.durationSec) ? t.durationSec : 0), 0);
}
