export interface SyncedLyricLine {
  timeSec: number;
  text: string;
}

export type LyricsSource = 'lrclib' | 'saavn' | 'embedded' | 'none';

export interface TrackLyricsPayload {
  isSynced: boolean;
  syncedLines: SyncedLyricLine[];
  plainLines: string[];
  source: LyricsSource;
}

export interface RawLyricsCandidate {
  id?: number;
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

const TIMESTAMP_TAG_RE = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const OFFSET_TAG_RE = /\[offset:\s*([+-]?\d+)\s*\]/i;
const METADATA_TAG_RE = /^\[(ar|ti|al|by|re|ve|length|id|tool|au|la):/i;

function decodeBasicHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ');
}

function normalizeMatchText(value: string | undefined): string {
  return (value || '')
    .toLowerCase()
    .replace(/\(feat\.?[^)]*\)|\[feat\.?[^\]]*\]|\(ft\.?[^)]*\)/gi, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses standard LRC synced lyrics into sorted timestamped lines.
 * Supports:
 * - [mm:ss.xx] and [mm:ss.xxx] and [mm:ss:xx]
 * - Multiple timestamps on a single line (e.g. chorus repeats)
 * - Global [offset:ms] adjustment (positive shifts lyrics earlier, per LRC spec)
 * - Strips metadata tags ([ar:], [ti:], etc.) and empty instrumental gaps
 */
export function parseLrcLyrics(lrc: string | null | undefined): SyncedLyricLine[] {
  if (!lrc || typeof lrc !== 'string') return [];

  const normalizedInput = lrc.replace(/\r\n?/g, '\n');
  const offsetMatch = normalizedInput.match(OFFSET_TAG_RE);
  const offsetSec = offsetMatch ? Number(offsetMatch[1]) / 1000 : 0;

  const lines: SyncedLyricLine[] = [];
  for (const rawLine of normalizedInput.split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (METADATA_TAG_RE.test(trimmed) || OFFSET_TAG_RE.test(trimmed)) continue;

    TIMESTAMP_TAG_RE.lastIndex = 0;
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    while ((match = TIMESTAMP_TAG_RE.exec(trimmed)) !== null) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fracRaw = match[3] ?? '';
      let fracSec = 0;
      if (fracRaw.length === 1) fracSec = Number(fracRaw) / 10;
      else if (fracRaw.length === 2) fracSec = Number(fracRaw) / 100;
      else if (fracRaw.length === 3) fracSec = Number(fracRaw) / 1000;

      const time = Math.max(0, minutes * 60 + seconds + fracSec - offsetSec);
      if (Number.isFinite(time)) {
        timestamps.push(Number(time.toFixed(3)));
      }
    }

    if (timestamps.length === 0) continue;

    const text = decodeBasicHtmlEntities(trimmed.replace(TIMESTAMP_TAG_RE, '').trim());
    if (!text) continue;

    for (const timeSec of timestamps) {
      lines.push({ timeSec, text });
    }
  }

  lines.sort((a, b) => a.timeSec - b.timeSec);
  return lines;
}

/**
 * Cleans plain lyrics text (including JioSaavn HTML <br> tags and entities) into non-empty lines.
 */
export function sanitizePlainLyrics(raw: string | null | undefined): string[] {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => decodeBasicHtmlEntities(line).trim())
    .filter((line) => line.length > 0 && !METADATA_TAG_RE.test(line));
}

/**
 * Finds the index of the active synced lyric line for the given playback time using binary search.
 * Returns -1 when there are no lines or playback is still before the first timestamp.
 */
export function findActiveLyricIndex(
  lines: ReadonlyArray<SyncedLyricLine>,
  currentTimeSec: number
): number {
  if (lines.length === 0 || !Number.isFinite(currentTimeSec)) return -1;
  if (currentTimeSec < lines[0].timeSec) return -1;

  let lo = 0;
  let hi = lines.length - 1;
  let answer = 0;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].timeSec <= currentTimeSec) {
      answer = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return answer;
}

/**
 * Scores LRCLIB search candidates to pick the best synced-first match for a song.
 */
export function pickBestLyricsCandidate(
  candidates: ReadonlyArray<RawLyricsCandidate>,
  targetTitle: string,
  targetArtist: string,
  targetDurationSec?: number
): RawLyricsCandidate | null {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;

  const normTitle = normalizeMatchText(targetTitle);
  const normArtist = normalizeMatchText(targetArtist).split(' ')[0] ?? '';
  const fullArtist = normalizeMatchText(targetArtist);
  const targetDur = Number(targetDurationSec || 0);

  let best: RawLyricsCandidate | null = null;
  let bestScore = -Infinity;

  for (const row of candidates) {
    if (row.instrumental) continue;
    const hasSynced = Boolean(row.syncedLyrics && row.syncedLyrics.trim().length > 0);
    const hasPlain = Boolean(row.plainLyrics && row.plainLyrics.trim().length > 0);
    if (!hasSynced && !hasPlain) continue;

    const rTitle = normalizeMatchText(row.trackName);
    const rArtist = normalizeMatchText(row.artistName);

    let score = 0;
    if (hasSynced) score += 60;
    else score += 20;

    if (normTitle && rTitle === normTitle) score += 50;
    else if (normTitle && (rTitle.includes(normTitle) || normTitle.includes(rTitle))) score += 25;
    else continue;

    if (fullArtist && rArtist === fullArtist) score += 35;
    else if (fullArtist && (rArtist.includes(fullArtist) || fullArtist.includes(rArtist))) score += 22;
    else if (normArtist && normArtist.length >= 2 && rArtist.includes(normArtist)) score += 12;

    if (targetDur > 0 && row.duration && Number(row.duration) > 0) {
      const diff = Math.abs(Number(row.duration) - targetDur);
      if (diff <= 3) score += 20;
      else if (diff <= 10) score += 12;
      else if (diff <= 25) score += 4;
      else if (diff > 60) score -= 20;
    }

    if (score > bestScore) {
      bestScore = score;
      best = row;
    }
  }

  return best;
}

/**
 * Formats an API response payload into a normalized TrackLyricsPayload.
 */
export function buildTrackLyricsPayload(params: {
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  source?: LyricsSource;
}): TrackLyricsPayload {
  const syncedLines = parseLrcLyrics(params.syncedLyrics);
  const plainLines =
    syncedLines.length > 0
      ? syncedLines.map((line) => line.text)
      : sanitizePlainLyrics(params.plainLyrics);

  if (syncedLines.length > 0) {
    return {
      isSynced: true,
      syncedLines,
      plainLines,
      source: params.source ?? 'lrclib',
    };
  }
  if (plainLines.length > 0) {
    return {
      isSynced: false,
      syncedLines: [],
      plainLines,
      source: params.source ?? 'saavn',
    };
  }
  return {
    isSynced: false,
    syncedLines: [],
    plainLines: [],
    source: 'none',
  };
}
