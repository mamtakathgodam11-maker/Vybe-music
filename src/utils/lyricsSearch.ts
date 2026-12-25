export interface RawLrclibRecord {
  id?: number;
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

export interface LyricCandidate {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationSec: number;
  snippet: string;
  matchScore: number;
}

/**
 * Cleans spoken/sung speech-recognition transcripts or typed lyric snippets
 * before querying lyric databases.
 */
export function normalizeLyricTranscript(raw: string): string {
  return raw
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[“”"]/g, '')
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripLrcTimestamps(syncedLyrics: string): string {
  return syncedLyrics
    .split('\n')
    .map((line) => line.replace(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]/g, '').trim())
    .filter(Boolean)
    .join('\n');
}

/**
 * Finds the best matching lyric line (plus context line) inside plain or synced lyrics
 * for a given user lyric query.
 */
export function extractMatchingLyricSnippet(
  query: string,
  plainLyrics?: string | null,
  syncedLyrics?: string | null
): { snippet: string; score: number } {
  const sourceText = (plainLyrics && plainLyrics.trim())
    ? plainLyrics
    : (syncedLyrics ? stripLrcTimestamps(syncedLyrics) : '');

  if (!sourceText) {
    return { snippet: '', score: 0 };
  }

  const lines = sourceText
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 1 && !/^\[.*\]$/.test(l));

  if (lines.length === 0) {
    return { snippet: '', score: 0 };
  }

  const cleanQuery = normalizeLyricTranscript(query).toLowerCase();
  const queryTokens = cleanQuery.split(/\s+/).filter((t) => t.length >= 2);

  if (queryTokens.length === 0) {
    return { snippet: lines.slice(0, 2).join(' / '), score: 0.1 };
  }

  let bestIndex = 0;
  let bestScore = -1;

  for (let i = 0; i < lines.length; i++) {
    const lineLower = normalizeLyricTranscript(lines[i]).toLowerCase();
    if (!lineLower) continue;

    let score = 0;
    if (cleanQuery.length >= 4 && lineLower.includes(cleanQuery)) {
      score += 100;
    }

    let tokenHits = 0;
    for (const token of queryTokens) {
      if (lineLower.includes(token)) {
        tokenHits += 1;
      }
    }
    score += (tokenHits / queryTokens.length) * 50;

    // Bonus for consecutive multi-word phrases matching across adjacent lines
    if (i + 1 < lines.length) {
      const combined = `${lineLower} ${normalizeLyricTranscript(lines[i + 1]).toLowerCase()}`;
      if (cleanQuery.length >= 6 && combined.includes(cleanQuery)) {
        score += 75;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }

  if (bestScore <= 0) {
    return { snippet: lines.slice(0, 2).join(' / '), score: 0.1 };
  }

  const first = lines[bestIndex];
  const second = bestIndex + 1 < lines.length ? lines[bestIndex + 1] : '';
  const combinedSnippet = second && first.length < 52 ? `${first} · ${second}` : first;
  return {
    snippet: combinedSnippet.slice(0, 140),
    score: bestScore,
  };
}

/**
 * Deduplicates LRCLIB records by normalized (trackName + artistName),
 * keeping the candidate with the highest lyric match score & snippet.
 */
export function deduplicateLyricMatches(
  query: string,
  records: RawLrclibRecord[],
  limit = 8
): LyricCandidate[] {
  const byKey = new Map<string, LyricCandidate>();

  for (const rec of records) {
    const title = (rec.trackName ?? '').trim();
    const artist = (rec.artistName ?? '').trim();
    if (!title || !artist) continue;

    const { snippet, score } = extractMatchingLyricSnippet(
      query,
      rec.plainLyrics,
      rec.syncedLyrics
    );

    const key = `${title.toLowerCase().replace(/[^a-z0-9\p{L}]/gu, '')}::${artist
      .toLowerCase()
      .split(',')[0]
      .replace(/[^a-z0-9\p{L}]/gu, '')}`;

    const candidate: LyricCandidate = {
      id: `lrc-${rec.id ?? key}`,
      title,
      artist,
      album: (rec.albumName ?? '').trim() || 'Single',
      durationSec: Math.round(Number(rec.duration ?? 0)) || 0,
      snippet,
      matchScore: score,
    };

    const existing = byKey.get(key);
    if (!existing || candidate.matchScore > existing.matchScore || (!existing.snippet && candidate.snippet)) {
      byKey.set(key, candidate);
    }
  }

  return Array.from(byKey.values())
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, limit);
}
