import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createZipArchive } from './src/utils/desktopZip.ts';
import { buildWindowsSetupExe } from './src/utils/windowsExeBuilder.ts';
import { buildWindowsStandaloneBundle } from './src/utils/windowsDesktopBundle.ts';
import {
  buildAndroidCapacitorBundle,
  buildIosMobileConfigProfile,
} from './src/utils/mobileAppBundle.ts';
import {
  buildAndroidApkArchive,
  buildIosIpaArchive,
  buildLinuxDebPackage,
} from './src/utils/packageBuilders.ts';
import {
  deduplicateLyricMatches,
  normalizeLyricTranscript,
  type RawLrclibRecord,
} from './src/utils/lyricsSearch.ts';
import {
  pickBestLyricsCandidate,
  type RawLyricsCandidate,
} from './src/utils/syncedLyrics.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD =
  process.env.NODE_ENV === 'production' ||
  (process.env.NODE_ENV !== 'development' &&
    (process.env.npm_lifecycle_event === 'start' || Boolean(process.env.K_SERVICE)));

const SAAVN_BASE = 'https://jiosaavn-api-privatecvc2.vercel.app';
const SC_API_BASE = 'https://api-v2.soundcloud.com';
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Strictly allowlisted read-only JioSaavn API paths
const ALLOWED_SAAVN_PATHS = [
  /^\/modules$/,
  /^\/search\/(songs|albums|artists|playlists|all)$/,
  /^\/(songs|albums|playlists|lyrics)$/,
  /^\/artists\/[a-zA-Z0-9_-]+\/songs$/,
];

const ALLOWED_AUDIO_HOSTS = new Set(['aac.saavncdn.com', 'api.audius.co']);

interface SoundCloudTranscoding {
  url?: string;
  preset?: string;
  duration?: number;
  snipped?: boolean;
  format?: {
    protocol?: string;
    mime_type?: string;
  };
}

interface SoundCloudRawTrack {
  id?: number;
  title?: string;
  duration?: number;
  full_duration?: number;
  policy?: string;
  playback_count?: number;
  genre?: string;
  created_at?: string;
  artwork_url?: string | null;
  track_authorization?: string;
  user?: {
    username?: string;
    avatar_url?: string | null;
  };
  media?: {
    transcodings?: SoundCloudTranscoding[];
  };
}

interface CachedAudioBuffer {
  buffer: Buffer;
  contentType: string;
  cachedAt: number;
}

// Bounded in-memory LRU cache for assembled SoundCloud full-length audio buffers
const SC_AUDIO_CACHE = new Map<string, CachedAudioBuffer>();
const SC_INFLIGHT = new Map<string, Promise<CachedAudioBuffer>>();
const MAX_CACHED_TRACKS = 10;
const MAX_CACHE_BYTES = 55 * 1024 * 1024;
let currentCacheBytes = 0;

function putAudioCache(id: string, entry: CachedAudioBuffer): void {
  const existing = SC_AUDIO_CACHE.get(id);
  if (existing) {
    currentCacheBytes -= existing.buffer.length;
    SC_AUDIO_CACHE.delete(id);
  }
  SC_AUDIO_CACHE.set(id, entry);
  currentCacheBytes += entry.buffer.length;

  while (SC_AUDIO_CACHE.size > MAX_CACHED_TRACKS || currentCacheBytes > MAX_CACHE_BYTES) {
    const oldestKey = SC_AUDIO_CACHE.keys().next().value;
    if (!oldestKey || oldestKey === id) break;
    const old = SC_AUDIO_CACHE.get(oldestKey);
    if (old) {
      currentCacheBytes -= old.buffer.length;
    }
    SC_AUDIO_CACHE.delete(oldestKey);
  }
}

function getAudioCache(id: string): CachedAudioBuffer | undefined {
  const entry = SC_AUDIO_CACHE.get(id);
  if (!entry) return undefined;
  // Refresh LRU recency
  SC_AUDIO_CACHE.delete(id);
  SC_AUDIO_CACHE.set(id, entry);
  return entry;
}

// Dynamic SoundCloud public client_id resolver (zero hardcoded secrets)
let cachedScClientId: { id: string; fetchedAt: number } | null = null;
let scClientIdInflight: Promise<string | null> | null = null;
const SC_CLIENT_ID_TTL_MS = 6 * 60 * 60 * 1000;

async function fetchFreshSoundCloudClientId(): Promise<string | null> {
  try {
    const htmlRes = await fetch('https://soundcloud.com', {
      headers: { 'User-Agent': BROWSER_UA },
      signal: AbortSignal.timeout(8000),
    });
    if (!htmlRes.ok) return null;
    const html = await htmlRes.text();
    const scriptUrls = Array.from(
      html.matchAll(/src="(https:\/\/a-v2\.sndcdn\.com\/assets\/[^"]+\.js)"/g),
      (m) => m[1]
    );
    for (const scriptUrl of scriptUrls.slice(-7).reverse()) {
      try {
        const jsRes = await fetch(scriptUrl, {
          headers: { 'User-Agent': BROWSER_UA },
          signal: AbortSignal.timeout(6000),
        });
        if (!jsRes.ok) continue;
        const js = await jsRes.text();
        const match = js.match(/client_id:"([a-zA-Z0-9]{20,40})"/);
        if (match?.[1]) {
          cachedScClientId = { id: match[1], fetchedAt: Date.now() };
          return match[1];
        }
      } catch {
        // Try next bundle
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function getSoundCloudClientId(forceRefresh = false): Promise<string | null> {
  if (
    !forceRefresh &&
    cachedScClientId &&
    Date.now() - cachedScClientId.fetchedAt < SC_CLIENT_ID_TTL_MS
  ) {
    return cachedScClientId.id;
  }
  if (!scClientIdInflight) {
    scClientIdInflight = fetchFreshSoundCloudClientId().finally(() => {
      scClientIdInflight = null;
    });
  }
  return scClientIdInflight;
}

async function fetchSoundCloudJson<T>(urlBuilder: (clientId: string) => string): Promise<T | null> {
  let clientId = await getSoundCloudClientId(false);
  if (!clientId) return null;

  let res = await fetch(urlBuilder(clientId), {
    headers: { 'User-Agent': BROWSER_UA },
    signal: AbortSignal.timeout(9000),
  });

  if (res.status === 401 || res.status === 403) {
    clientId = await getSoundCloudClientId(true);
    if (!clientId) return null;
    res = await fetch(urlBuilder(clientId), {
      headers: { 'User-Agent': BROWSER_UA },
      signal: AbortSignal.timeout(9000),
    });
  }

  if (!res.ok) return null;
  return (await res.json()) as T;
}

function pickBestFullTranscoding(
  transcodings?: SoundCloudTranscoding[]
): SoundCloudTranscoding | null {
  if (!Array.isArray(transcodings)) return null;
  const fullOnly = transcodings.filter((t) => t.url && t.snipped !== true);
  if (fullOnly.length === 0) return null;

  return (
    fullOnly.find(
      (t) =>
        t.format?.protocol === 'progressive' &&
        (t.format?.mime_type?.includes('mpeg') || t.format?.mime_type?.includes('mp4'))
    ) ??
    fullOnly.find(
      (t) => t.format?.protocol === 'hls' && t.preset === 'aac_160k' && t.format?.mime_type?.includes('mp4')
    ) ??
    fullOnly.find(
      (t) => t.format?.protocol === 'hls' && t.format?.mime_type?.includes('mp4')
    ) ??
    fullOnly.find(
      (t) => t.format?.protocol === 'hls' && t.format?.mime_type?.includes('mpeg')
    ) ??
    null
  );
}

async function fetchSegmentsInBatches(urls: string[], concurrency = 8): Promise<Buffer[]> {
  const results = new Array<Buffer>(urls.length);
  let cursor = 0;

  async function worker(): Promise<void> {
    while (cursor < urls.length) {
      const idx = cursor++;
      const res = await fetch(urls[idx], {
        headers: { 'User-Agent': BROWSER_UA },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) {
        throw new Error(`Segment fetch failed with ${res.status}`);
      }
      results[idx] = Buffer.from(await res.arrayBuffer());
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, urls.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

interface Mp4Box {
  type: string;
  start: number;
  size: number;
  end: number;
}

function parseMp4Boxes(buf: Buffer, start = 0, end = buf.length): Mp4Box[] {
  const boxes: Mp4Box[] = [];
  let off = start;
  while (off + 8 <= end) {
    const size = buf.readUInt32BE(off);
    const type = buf.subarray(off + 4, off + 8).toString('ascii');
    if (size < 8 || off + size > end) break;
    boxes.push({ type, start: off, size, end: off + size });
    off += size;
  }
  return boxes;
}

function getSegmentMdatSize(segBuf: Buffer): number {
  const boxes = parseMp4Boxes(segBuf);
  const mdat = boxes.find((b) => b.type === 'mdat');
  return mdat ? mdat.size : 0;
}

function readSegmentTfdt(
  segBuf: Buffer
): { offset: number; version: number; value: bigint } | null {
  const boxes = parseMp4Boxes(segBuf);
  const moof = boxes.find((b) => b.type === 'moof');
  if (!moof) return null;
  for (const child of parseMp4Boxes(segBuf, moof.start + 8, moof.end)) {
    if (child.type === 'traf') {
      for (const tc of parseMp4Boxes(segBuf, child.start + 8, child.end)) {
        if (tc.type === 'tfdt' && tc.start + 16 <= segBuf.length) {
          const version = segBuf[tc.start + 8];
          if (version === 1 && tc.start + 20 <= segBuf.length) {
            return {
              offset: tc.start + 12,
              version: 1,
              value: segBuf.readBigUInt64BE(tc.start + 12),
            };
          }
          return {
            offset: tc.start + 12,
            version: 0,
            value: BigInt(segBuf.readUInt32BE(tc.start + 12)),
          };
        }
      }
    }
  }
  return null;
}

function rebaseFmp4Segment(segBuf: Buffer, delta: bigint): Buffer {
  const boxes = parseMp4Boxes(segBuf);
  const kept: Buffer[] = [];
  for (const b of boxes) {
    // Drop stale sidx index boxes whose timestamps would still reference stripped silence
    if (b.type === 'sidx') continue;
    const slice = Buffer.from(segBuf.subarray(b.start, b.end));
    if (b.type === 'moof' && delta > 0n) {
      const tfdt = readSegmentTfdt(slice);
      if (tfdt) {
        const nextVal = tfdt.value >= delta ? tfdt.value - delta : 0n;
        if (tfdt.version === 1) {
          slice.writeBigUInt64BE(nextVal, tfdt.offset);
        } else {
          slice.writeUInt32BE(Number(nextVal), tfdt.offset);
        }
      }
    }
    kept.push(slice);
  }
  return Buffer.concat(kept);
}

/**
 * Many viral SoundCloud uploads pad 30–60s of pure silence (< 15KB per 10s segment) at the
 * beginning of the audio file. This strips any leading silent fMP4 segments and rebases
 * tfdt timestamps back to 0 so real music plays immediately at 0:00.
 */
function stripLeadingSilentFmp4Segments(initBuf: Buffer, mediaSegments: Buffer[]): Buffer {
  if (mediaSegments.length < 4) {
    return Buffer.concat([initBuf, ...mediaSegments]);
  }
  const mdatSizes = mediaSegments.map(getSegmentMdatSize);
  const maxMdat = Math.max(...mdatSizes);
  // Only strip when real music segments are substantially larger (> 60KB) and leading ones are dead silence (< 25KB)
  const firstAudibleIdx =
    maxMdat > 60000 ? mdatSizes.findIndex((sz) => sz > 25000) : 0;

  if (firstAudibleIdx <= 0 || mediaSegments.length - firstAudibleIdx < 3) {
    return Buffer.concat([initBuf, ...mediaSegments]);
  }

  const audibleSegments = mediaSegments.slice(firstAudibleIdx);
  const firstTfdt = readSegmentTfdt(audibleSegments[0]);
  const delta = firstTfdt ? firstTfdt.value : 0n;
  const rebased = audibleSegments.map((seg) => rebaseFmp4Segment(seg, delta));
  return Buffer.concat([initBuf, ...rebased]);
}

async function assembleSoundCloudTrackAudio(trackId: string): Promise<CachedAudioBuffer> {
  const cached = getAudioCache(trackId);
  if (cached) return cached;

  const existingInflight = SC_INFLIGHT.get(trackId);
  if (existingInflight) return existingInflight;

  const promise = (async (): Promise<CachedAudioBuffer> => {
    const track = await fetchSoundCloudJson<SoundCloudRawTrack>(
      (cid) => `${SC_API_BASE}/tracks/${encodeURIComponent(trackId)}?client_id=${encodeURIComponent(cid)}`
    );
    if (!track || track.policy === 'SNIP' || track.policy === 'BLOCK') {
      throw new Error('Track is not available for full-length streaming');
    }

    const transcoding = pickBestFullTranscoding(track.media?.transcodings);
    if (!transcoding?.url) {
      throw new Error('No full-length audio stream found for this track');
    }

    const clientId = await getSoundCloudClientId(false);
    if (!clientId) throw new Error('Unable to initialize audio session');

    const sep = transcoding.url.includes('?') ? '&' : '?';
    const authParam = track.track_authorization
      ? `&track_authorization=${encodeURIComponent(track.track_authorization)}`
      : '';
    const mediaRes = await fetch(
      `${transcoding.url}${sep}client_id=${encodeURIComponent(clientId)}${authParam}`,
      {
        headers: { 'User-Agent': BROWSER_UA },
        signal: AbortSignal.timeout(9000),
      }
    );
    if (!mediaRes.ok) {
      throw new Error(`Stream manifest request failed (${mediaRes.status})`);
    }
    const mediaJson = (await mediaRes.json()) as { url?: string };
    if (!mediaJson.url) {
      throw new Error('Missing resolved stream URL');
    }

    const isMp4 = transcoding.format?.mime_type?.includes('mp4') ?? false;
    const contentType = isMp4 ? 'audio/mp4' : 'audio/mpeg';

    if (transcoding.format?.protocol === 'progressive') {
      const audioRes = await fetch(mediaJson.url, {
        headers: { 'User-Agent': BROWSER_UA },
        signal: AbortSignal.timeout(20000),
      });
      if (!audioRes.ok) throw new Error(`Audio fetch failed (${audioRes.status})`);
      const buffer = Buffer.from(await audioRes.arrayBuffer());
      const entry: CachedAudioBuffer = { buffer, contentType, cachedAt: Date.now() };
      putAudioCache(trackId, entry);
      return entry;
    }

    // HLS playlist -> fetch init segment (if fMP4) + all media segments in parallel
    const m3u8Res = await fetch(mediaJson.url, {
      headers: { 'User-Agent': BROWSER_UA },
      signal: AbortSignal.timeout(10000),
    });
    if (!m3u8Res.ok) throw new Error(`HLS playlist fetch failed (${m3u8Res.status})`);
    const m3u8Text = await m3u8Res.text();

    const initMatch = m3u8Text.match(/#EXT-X-MAP:URI="([^"]+)"/);
    const segmentUrls = m3u8Text
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.startsWith('http://') || l.startsWith('https://'));

    if (segmentUrls.length === 0) {
      throw new Error('Empty HLS audio playlist');
    }

    // Cap at 100 segments (~16 minutes) to guard server memory
    const boundedMediaUrls = segmentUrls.slice(0, 100);
    const allUrls = initMatch?.[1] ? [initMatch[1], ...boundedMediaUrls] : boundedMediaUrls;
    const parts = await fetchSegmentsInBatches(allUrls, 8);

    const buffer =
      isMp4 && initMatch?.[1]
        ? stripLeadingSilentFmp4Segments(parts[0], parts.slice(1))
        : Buffer.concat(parts);

    const entry: CachedAudioBuffer = { buffer, contentType, cachedAt: Date.now() };
    putAudioCache(trackId, entry);
    return entry;
  })().finally(() => {
    SC_INFLIGHT.delete(trackId);
  });

  SC_INFLIGHT.set(trackId, promise);
  return promise;
}

function sendBufferWithRanges(
  req: express.Request,
  res: express.Response,
  buffer: Buffer,
  contentType: string
): void {
  const total = buffer.length;
  res.setHeader('Content-Type', contentType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=3600');

  const rangeHeader = req.headers.range;
  if (rangeHeader && rangeHeader.startsWith('bytes=')) {
    const [startStr, endStr] = rangeHeader.replace(/^bytes=/, '').split('-');
    const start = startStr ? Number.parseInt(startStr, 10) : 0;
    const end = endStr ? Math.min(total - 1, Number.parseInt(endStr, 10)) : total - 1;

    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= total) {
      res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
      return;
    }

    const chunk = buffer.subarray(start, end + 1);
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
    res.setHeader('Content-Length', String(chunk.length));
    res.end(chunk);
    return;
  }

  res.status(200);
  res.setHeader('Content-Length', String(total));
  res.end(buffer);
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Server-side proxy for JioSaavn catalog endpoints (eliminates client ISP/CORS failures)
  app.get('/api/saavn/*', async (req, res) => {
    try {
      const upstreamPath = req.path.replace(/^\/api\/saavn/, '') || '/';
      if (!ALLOWED_SAAVN_PATHS.some((pattern) => pattern.test(upstreamPath))) {
        res.status(400).json({ error: 'Unsupported catalog path' });
        return;
      }
      const rawQueryIndex = req.originalUrl.indexOf('?');
      const qs = rawQueryIndex >= 0 ? req.originalUrl.slice(rawQueryIndex) : '';
      const upstreamUrl = `${SAAVN_BASE}${upstreamPath}${qs}`;

      const upstream = await fetch(upstreamUrl, {
        headers: { 'User-Agent': BROWSER_UA },
        signal: AbortSignal.timeout(10000),
      });
      const bodyText = await upstream.text();
      res.status(upstream.status);
      res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json');
      res.setHeader('Cache-Control', 'public, max-age=120');
      res.send(bodyText);
    } catch {
      res.status(502).json({ error: 'Catalog service temporarily unavailable' });
    }
  });

  // Full-length SoundCloud search endpoint (strictly policy=ALLOW, non-snipped, >= 95s)
  app.get('/api/soundcloud/search', async (req, res) => {
    try {
      const q = String(req.query.q ?? '').trim().slice(0, 120);
      if (q.length < 2) {
        res.json({ results: [], total: 0 });
        return;
      }
      const limit = Math.min(30, Math.max(1, Number(req.query.limit) || 20));
      const offset = Math.min(200, Math.max(0, Number(req.query.offset) || 0));

      const data = await fetchSoundCloudJson<{
        total_results?: number;
        collection?: SoundCloudRawTrack[];
      }>(
        (cid) =>
          `${SC_API_BASE}/search/tracks?q=${encodeURIComponent(q)}&client_id=${encodeURIComponent(cid)}&limit=${limit}&offset=${offset}`
      );

      const items = Array.isArray(data?.collection) ? data.collection : [];
      const results = items
        .filter((t) => {
          if (!t.id || !t.title) return false;
          if (t.policy && t.policy !== 'ALLOW') return false;
          const durMs = t.duration ?? 0;
          if (durMs < 95000) return false;
          return pickBestFullTranscoding(t.media?.transcodings) !== null;
        })
        .map((t) => {
          const rawArt = t.artwork_url || t.user?.avatar_url || '';
          const artworkUrl = rawArt
            ? rawArt.replace(/-large\./i, '-t500x500.').replace(/-t50x50\./i, '-t500x500.')
            : '';
          const year = t.created_at ? new Date(t.created_at).getFullYear() : 2025;
          return {
            id: String(t.id),
            title: t.title,
            uploader: t.user?.username || 'Independent Artist',
            durationSec: Math.round((t.duration ?? 180000) / 1000),
            playsCount: typeof t.playback_count === 'number' ? t.playback_count : 0,
            genre: t.genre || '',
            year: Number.isFinite(year) && year > 1900 ? year : 2025,
            artworkUrl,
          };
        });

      res.setHeader('Cache-Control', 'public, max-age=120');
      res.json({
        results,
        total: typeof data?.total_results === 'number' ? data.total_results : results.length,
      });
    } catch {
      res.json({ results: [], total: 0 });
    }
  });

  // Full-length seekable SoundCloud audio stream endpoint (fMP4 / MP3 with Range support)
  app.get('/api/soundcloud/stream/:id', async (req, res) => {
    const id = String(req.params.id ?? '').trim();
    if (!/^\d{4,16}$/.test(id)) {
      res.status(400).json({ error: 'Invalid track ID' });
      return;
    }
    try {
      const audio = await assembleSoundCloudTrackAudio(id);
      sendBufferWithRanges(req, res, audio.buffer, audio.contentType);
    } catch {
      res.status(502).json({ error: 'Unable to stream full-length audio for this track' });
    }
  });

  // Strictly allowlisted audio proxy fallback (for offline download or network bypass)
  app.get('/api/audio/proxy', async (req, res) => {
    try {
      const target = String(req.query.url ?? '').trim();
      const parsed = new URL(target);
      if (parsed.protocol !== 'https:' || !ALLOWED_AUDIO_HOSTS.has(parsed.hostname)) {
        res.status(400).json({ error: 'Disallowed audio host' });
        return;
      }
      const headers: Record<string, string> = { 'User-Agent': BROWSER_UA };
      if (req.headers.range) {
        headers.Range = req.headers.range;
      }
      const upstream = await fetch(parsed.toString(), {
        headers,
        signal: AbortSignal.timeout(15000),
      });
      res.status(upstream.status);
      for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
        const v = upstream.headers.get(h);
        if (v) res.setHeader(h, v);
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.end(buf);
    } catch {
      res.status(502).json({ error: 'Audio proxy failed' });
    }
  });

  // Safe image-only artwork CORS proxy fallback for dynamic song color sampling
  app.get('/api/artwork/proxy', async (req, res) => {
    try {
      const target = String(req.query.url ?? '').trim();
      const parsed = new URL(target);
      const host = parsed.hostname.toLowerCase();
      if (
        parsed.protocol !== 'https:' ||
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '::1' ||
        host.endsWith('.local') ||
        /^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(host)
      ) {
        res.status(400).json({ error: 'Disallowed artwork host' });
        return;
      }
      const upstream = await fetch(parsed.toString(), {
        headers: { 'User-Agent': BROWSER_UA },
        signal: AbortSignal.timeout(7000),
      });
      const contentType = upstream.headers.get('content-type') || '';
      if (!upstream.ok || !contentType.toLowerCase().startsWith('image/')) {
        res.status(404).end();
        return;
      }
      const len = Number(upstream.headers.get('content-length') || '0');
      if (len > 3 * 1024 * 1024) {
        res.status(413).end();
        return;
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.length > 3 * 1024 * 1024) {
        res.status(413).end();
        return;
      }
      res.setHeader('Content-Type', contentType);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.end(buf);
    } catch {
      res.status(502).end();
    }
  });

  // Live New Releases & Global Charts (auto-synced from official US, India & UK label RSS feeds)
  interface LiveReleaseItem {
    id: string;
    title: string;
    artist: string;
    album: string;
    releaseDate: string;
    year: number;
    genre: string;
    artworkUrl: string;
    region: 'global' | 'india';
  }

  const newReleasesCache = new Map<string, { items: LiveReleaseItem[]; fetchedAt: number; updatedAt: string }>();
  const NEW_RELEASES_TTL_MS = 15 * 60 * 1000;

  async function fetchAppleRssFeed(
    country: 'us' | 'in' | 'gb',
    limit: number
  ): Promise<{ items: LiveReleaseItem[]; updatedAt: string }> {
    try {
      const url = `https://rss.marketingtools.apple.com/api/v2/${country}/music/most-played/${limit}/songs.json`;
      const res = await fetch(url, {
        headers: { 'User-Agent': BROWSER_UA },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return { items: [], updatedAt: '' };
      const json = (await res.json()) as {
        feed?: {
          updated?: string;
          results?: Array<{
            id?: string;
            name?: string;
            artistName?: string;
            releaseDate?: string;
            artworkUrl100?: string;
            genres?: Array<{ name?: string }>;
          }>;
        };
      };
      const rows = Array.isArray(json?.feed?.results) ? json.feed.results : [];
      const items: LiveReleaseItem[] = rows
        .filter((r) => Boolean(r.id && r.name && r.artistName))
        .map((r) => {
          const releaseDate = r.releaseDate || '';
          const parsedYear = Number.parseInt(releaseDate.slice(0, 4), 10);
          const rawArt = r.artworkUrl100 || '';
          const artworkUrl = rawArt.replace(/\d+x\d+bb\./i, '500x500bb.');
          const genre =
            r.genres?.find((g) => g.name && g.name.toLowerCase() !== 'music')?.name ||
            (country === 'in' ? 'Bollywood' : 'Pop');
          return {
            id: `global-${r.id}`,
            title: String(r.name),
            artist: String(r.artistName),
            album: 'Single',
            releaseDate,
            year: Number.isFinite(parsedYear) && parsedYear > 1950 ? parsedYear : new Date().getFullYear(),
            genre,
            artworkUrl,
            region: country === 'in' ? 'india' : 'global',
          };
        });
      return { items, updatedAt: json?.feed?.updated || new Date().toISOString() };
    } catch {
      return { items: [], updatedAt: '' };
    }
  }

  app.get('/api/catalog/new-releases', async (req, res) => {
    try {
      const region = String(req.query.region || 'all').toLowerCase();
      const cacheKey = region === 'india' ? 'india' : region === 'global' ? 'global' : 'all';
      const cached = newReleasesCache.get(cacheKey);
      if (cached && Date.now() - cached.fetchedAt < NEW_RELEASES_TTL_MS) {
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.json({ results: cached.items, updatedAt: cached.updatedAt });
        return;
      }

      const feeds =
        cacheKey === 'india'
          ? await Promise.all([fetchAppleRssFeed('in', 25)])
          : cacheKey === 'global'
            ? await Promise.all([fetchAppleRssFeed('us', 25), fetchAppleRssFeed('gb', 15)])
            : await Promise.all([
                fetchAppleRssFeed('us', 20),
                fetchAppleRssFeed('in', 20),
                fetchAppleRssFeed('gb', 12),
              ]);

      const merged: LiveReleaseItem[] = [];
      const seen = new Set<string>();
      const maxLen = Math.max(...feeds.map((f) => f.items.length), 0);
      for (let i = 0; i < maxLen; i++) {
        for (const feed of feeds) {
          const item = feed.items[i];
          if (!item) continue;
          const key = `${item.title.toLowerCase().replace(/[^a-z0-9]/g, '')}::${item.artist
            .toLowerCase()
            .replace(/[^a-z0-9]/g, '')
            .slice(0, 14)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          merged.push(item);
        }
      }

      const updatedAt = feeds.find((f) => f.updatedAt)?.updatedAt || new Date().toISOString();
      if (merged.length > 0) {
        newReleasesCache.set(cacheKey, { items: merged, fetchedAt: Date.now(), updatedAt });
      }
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json({ results: merged, updatedAt });
    } catch {
      res.json({ results: [], updatedAt: new Date().toISOString() });
    }
  });

  // Universal 100M+ Label Catalog Search (catches every song released on Spotify / global labels)
  app.get('/api/catalog/global-search', async (req, res) => {
    try {
      const q = String(req.query.q ?? '').trim().slice(0, 120);
      if (q.length < 2) {
        res.json({ results: [] });
        return;
      }
      const limit = Math.min(25, Math.max(1, Number(req.query.limit) || 18));
      const url = `https://itunes.apple.com/search?media=music&entity=song&limit=${limit}&term=${encodeURIComponent(q)}`;
      const upstream = await fetch(url, {
        headers: { 'User-Agent': BROWSER_UA },
        signal: AbortSignal.timeout(7000),
      });
      if (!upstream.ok) {
        res.json({ results: [] });
        return;
      }
      const json = (await upstream.json()) as {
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
      const items = Array.isArray(json.results) ? json.results : [];
      const results = items
        .filter((r) => Boolean(r.trackId && r.trackName && r.artistName) && (r.trackTimeMillis ?? 180000) >= 65000)
        .map((r) => {
          const releaseDate = r.releaseDate ? r.releaseDate.slice(0, 10) : '';
          const parsedYear = Number.parseInt(releaseDate.slice(0, 4), 10);
          return {
            id: `global-${r.trackId}`,
            title: String(r.trackName),
            artist: String(r.artistName),
            album: String(r.collectionName || 'Single'),
            albumId: r.collectionId ? `global-alb-${r.collectionId}` : undefined,
            durationSec: Math.round((r.trackTimeMillis ?? 190000) / 1000),
            year: Number.isFinite(parsedYear) && parsedYear > 1950 ? parsedYear : new Date().getFullYear(),
            releaseDate,
            genre: String(r.primaryGenreName || 'Pop'),
            artworkUrl: (r.artworkUrl100 || '').replace(/\d+x\d+bb\./i, '500x500bb.'),
          };
        });
      res.setHeader('Cache-Control', 'public, max-age=180');
      res.json({ results });
    } catch {
      res.json({ results: [] });
    }
  });

  // Automatic On-Demand Full-Length Audio Resolver (matches any global/new release to 320kbps JioSaavn or full SoundCloud)
  interface ResolvedAudioEntry {
    audioUrl: string;
    audioUrlStandard: string;
    durationSec?: number;
    provider: 'saavn' | 'soundcloud';
  }
  const resolveAudioCache = new Map<string, ResolvedAudioEntry>();

  function normalizeMatchText(s: string): string {
    return s
      .toLowerCase()
      .replace(/\(feat\.?[^)]*\)|\[feat\.?[^\]]*\]|\(with [^)]*\)/gi, ' ')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function scoreAudioCandidate(
    targetTitle: string,
    targetArtist: string,
    candTitle: string,
    candArtist: string,
    durationSec: number
  ): number {
    if (durationSec < 75 || durationSec > 660) return -1000;
    const tNorm = normalizeMatchText(targetTitle);
    const aNorm = normalizeMatchText(targetArtist);
    const ctNorm = normalizeMatchText(candTitle);
    const caNorm = normalizeMatchText(candArtist);
    const combined = `${ctNorm} ${caNorm}`;

    let score = 0;
    if (ctNorm === tNorm) score += 120;
    else if (ctNorm.includes(tNorm) || tNorm.includes(ctNorm)) score += 75;
    else {
      const tWords = tNorm.split(' ').filter((w) => w.length >= 2);
      const hits = tWords.filter((w) => combined.includes(w)).length;
      if (tWords.length === 0 || hits / tWords.length < 0.6) return -500;
      score += Math.round((hits / tWords.length) * 60);
    }

    const aWords = aNorm.split(' ').filter((w) => w.length >= 2);
    const artistHits = aWords.filter((w) => combined.includes(w)).length;
    if (aWords.length > 0) {
      if (artistHits === 0) score -= 90;
      else score += Math.round((artistHits / aWords.length) * 80);
    }

    // Penalize unofficial remixes/slowed/karaoke unless explicitly requested
    const altNoise = /\b(slowed|reverb|sped up|nightcore|8d|karaoke|instrumental|cover|remix|mashup|lofi|ringtone|teaser)\b/i;
    if (!altNoise.test(targetTitle) && altNoise.test(candTitle)) {
      score -= 85;
    }
    return score;
  }

  app.get('/api/catalog/resolve-audio', async (req, res) => {
    try {
      const title = String(req.query.title ?? '').trim().slice(0, 140);
      const artist = String(req.query.artist ?? '').trim().slice(0, 140);
      if (!title) {
        res.status(400).json({ error: 'Missing track title' });
        return;
      }

      const cacheKey = `${normalizeMatchText(title)}::${normalizeMatchText(artist)}`;
      const cached = resolveAudioCache.get(cacheKey);
      if (cached) {
        res.json(cached);
        return;
      }

      const primaryArtist = artist.split(/[,&]/)[0]?.trim() || artist;
      const searchTerm = `${title} ${primaryArtist}`.trim();

      // 1) Try JioSaavn 320kbps full-length audio first
      try {
        const saavnUrl = `${SAAVN_BASE}/search/songs?query=${encodeURIComponent(searchTerm)}&page=1&limit=8`;
        const saavnRes = await fetch(saavnUrl, {
          headers: { 'User-Agent': BROWSER_UA },
          signal: AbortSignal.timeout(7000),
        });
        if (saavnRes.ok) {
          const sjson = (await saavnRes.json()) as {
            data?: {
              results?: Array<{
                name?: string;
                title?: string;
                duration?: string | number;
                primaryArtists?: string | Array<{ name?: string }>;
                downloadUrl?: Array<{ quality?: string; link?: string; url?: string }>;
              }>;
            };
          };
          const rows = Array.isArray(sjson?.data?.results) ? sjson.data.results : [];
          let bestSaavn: { score: number; entry: ResolvedAudioEntry } | null = null;
          for (const row of rows) {
            const cTitle = row.name || row.title || '';
            const cArtist =
              typeof row.primaryArtists === 'string'
                ? row.primaryArtists
                : Array.isArray(row.primaryArtists)
                  ? row.primaryArtists.map((a) => a.name || '').join(' ')
                  : '';
            const dur = Number(row.duration) || 0;
            const downloads = Array.isArray(row.downloadUrl) ? row.downloadUrl : [];
            const high =
              downloads.find((d) => d.quality === '320kbps')?.link ||
              downloads.find((d) => d.quality === '320kbps')?.url ||
              downloads[downloads.length - 1]?.link ||
              downloads[downloads.length - 1]?.url;
            const std =
              downloads.find((d) => d.quality === '160kbps')?.link ||
              downloads.find((d) => d.quality === '160kbps')?.url ||
              high;
            if (!high) continue;
            const score = scoreAudioCandidate(title, primaryArtist, cTitle, cArtist, dur);
            if (score >= 70 && (!bestSaavn || score > bestSaavn.score)) {
              bestSaavn = {
                score,
                entry: { audioUrl: high, audioUrlStandard: std || high, durationSec: dur, provider: 'saavn' },
              };
            }
          }
          if (bestSaavn) {
            if (resolveAudioCache.size >= 120) {
              const oldest = resolveAudioCache.keys().next().value;
              if (oldest) resolveAudioCache.delete(oldest);
            }
            resolveAudioCache.set(cacheKey, bestSaavn.entry);
            res.json(bestSaavn.entry);
            return;
          }
        }
      } catch {
        // Fall through to SoundCloud full-length search
      }

      // 2) Fallback to SoundCloud full-length audio (strictly policy=ALLOW, >= 95s, non-snipped)
      const scData = await fetchSoundCloudJson<{ collection?: SoundCloudRawTrack[] }>(
        (cid) =>
          `${SC_API_BASE}/search/tracks?q=${encodeURIComponent(searchTerm)}&client_id=${encodeURIComponent(cid)}&limit=12&offset=0`
      );
      const scItems = Array.isArray(scData?.collection) ? scData.collection : [];
      let bestSc: { score: number; entry: ResolvedAudioEntry } | null = null;
      for (const item of scItems) {
        if (!item.id || !item.title) continue;
        if (item.policy && item.policy !== 'ALLOW') continue;
        const durSec = Math.round((item.duration ?? 0) / 1000);
        if (durSec < 95) continue;
        if (!pickBestFullTranscoding(item.media?.transcodings)) continue;
        const score = scoreAudioCandidate(title, primaryArtist, item.title, item.user?.username || '', durSec);
        if (score >= 45 && (!bestSc || score > bestSc.score)) {
          const streamUrl = `/api/soundcloud/stream/${item.id}`;
          bestSc = {
            score,
            entry: {
              audioUrl: streamUrl,
              audioUrlStandard: streamUrl,
              durationSec: durSec,
              provider: 'soundcloud',
            },
          };
        }
      }

      if (bestSc) {
        if (resolveAudioCache.size >= 120) {
          const oldest = resolveAudioCache.keys().next().value;
          if (oldest) resolveAudioCache.delete(oldest);
        }
        resolveAudioCache.set(cacheKey, bestSc.entry);
        res.json(bestSc.entry);
        return;
      }

      res.status(404).json({ error: 'Full-length audio stream not found for this track yet' });
    } catch {
      res.status(502).json({ error: 'Audio resolution temporarily unavailable' });
    }
  });

  // Resolve safe public origin for desktop app launchers (prefer live deployed host over private dev APP_URL)
  const resolvePublicOrigin = (req: express.Request): string => {
    const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const proto = rawProto === 'http' ? 'http' : 'https';
    const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim();
    const isValidHost = /^[a-zA-Z0-9._:-]+$/.test(rawHost);
    const isLocalHost = rawHost.startsWith('localhost') || rawHost.startsWith('127.0.0.1');

    if (isValidHost && rawHost && !isLocalHost) {
      return `${proto}://${rawHost}`;
    }

    const envUrl = (process.env.APP_URL || '').trim();
    if (envUrl && /^https?:\/\/[a-zA-Z0-9._:-]+$/.test(envUrl.replace(/\/+$/, ''))) {
      return envUrl.replace(/\/+$/, '');
    }

    const fallbackHost = isValidHost && rawHost ? rawHost : `localhost:${PORT}`;
    const resolvedProto = fallbackHost.startsWith('localhost') || fallbackHost.startsWith('127.0.0.1') ? 'http' : proto;
    return `${resolvedProto}://${fallbackHost}`;
  };

  // Real downloadable Desktop App installers & Electron package
  app.get('/api/download/desktop/:platform', (req, res) => {
    const platform = String(req.params.platform || '').toLowerCase();
    const origin = resolvePublicOrigin(req);
    const launchUrl = `${origin}/?desktop=1`;

    // Prevent browser/proxy/SW caching of stale installer binaries
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (platform === 'windows') {
      try {
        const exeBuf = buildWindowsSetupExe(origin);
        if (exeBuf.length < 4096 || exeBuf[0] !== 0x4d || exeBuf[1] !== 0x5a) {
          res.status(500).json({ error: 'Windows installer integrity check failed' });
          return;
        }
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Disposition', 'attachment; filename="VybeMusic-Installer.exe"');
        res.setHeader('Content-Length', String(exeBuf.length));
        res.end(exeBuf);
      } catch {
        res.status(500).json({ error: 'Unable to package Windows installer' });
      }
      return;
    }

    if (platform === 'windows-zip') {
      try {
        const distDir = path.resolve(__dirname, 'dist');
        const icoPath = path.resolve(__dirname, 'desktop', 'windows', 'vybe.ico');
        const zipBuf = buildWindowsStandaloneBundle(distDir, icoPath);
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', 'attachment; filename="Vybe-Music-Windows.zip"');
        res.setHeader('Content-Length', String(zipBuf.length));
        res.end(zipBuf);
      } catch {
        res.status(500).json({ error: 'Unable to package standalone Windows desktop app' });
      }
      return;
    }

    if (platform === 'macos') {
      const script = [
        '#!/usr/bin/env bash',
        'set -e',
        `VYBE_URL="${launchUrl}"`,
        'APP_DIR="/Applications/Vybe Music.app"',
        'if [ ! -w "/Applications" ]; then APP_DIR="$HOME/Applications/Vybe Music.app"; fi',
        'echo "Installing Vybe Music Desktop App to $APP_DIR ..."',
        'mkdir -p "$APP_DIR/Contents/MacOS" "$APP_DIR/Contents/Resources"',
        'cat <<PLIST > "$APP_DIR/Contents/Info.plist"',
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
        '<plist version="1.0">',
        '<dict>',
        '  <key>CFBundleName</key><string>Vybe Music</string>',
        '  <key>CFBundleDisplayName</key><string>Vybe Music</string>',
        '  <key>CFBundleIdentifier</key><string>com.vybemusic.desktop</string>',
        '  <key>CFBundleVersion</key><string>1.0.0</string>',
        '  <key>CFBundleExecutable</key><string>vybe-music</string>',
        '  <key>CFBundlePackageType</key><string>APPL</string>',
        '</dict>',
        '</plist>',
        'PLIST',
        'cat <<LAUNCHER > "$APP_DIR/Contents/MacOS/vybe-music"',
        '#!/usr/bin/env bash',
        `URL="${launchUrl}"`,
        'if [ -d "/Applications/Google Chrome.app" ]; then',
        '  open -na "Google Chrome" --args --app="$URL"',
        'elif [ -d "/Applications/Microsoft Edge.app" ]; then',
        '  open -na "Microsoft Edge" --args --app="$URL"',
        'elif [ -d "/Applications/Brave Browser.app" ]; then',
        '  open -na "Brave Browser" --args --app="$URL"',
        'else',
        '  open "$URL"',
        'fi',
        'LAUNCHER',
        'chmod +x "$APP_DIR/Contents/MacOS/vybe-music"',
        'echo "Vybe Music installed! Launching now..."',
        'open "$APP_DIR"',
        '',
      ].join('\n');

      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', 'attachment; filename="Install-Vybe-Music-Mac.command"');
      res.send(script);
      return;
    }

    if (platform === 'linux') {
      const script = [
        '#!/usr/bin/env bash',
        'set -e',
        `VYBE_URL="${launchUrl}"`,
        'APP_DIR="$HOME/.local/share/applications"',
        'ICON_DIR="$HOME/.local/share/icons"',
        'mkdir -p "$APP_DIR" "$ICON_DIR"',
        `curl -fsSL "${origin}/pwa-512x512.png" -o "$ICON_DIR/vybe-music.png" || true`,
        'EXEC_CMD=""',
        'for bin in google-chrome google-chrome-stable chromium chromium-browser microsoft-edge brave-browser; do',
        '  if command -v "$bin" >/dev/null 2>&1; then',
        '    EXEC_CMD="$bin --app=$VYBE_URL --class=VybeMusic"',
        '    break',
        '  fi',
        'done',
        'if [ -z "$EXEC_CMD" ]; then EXEC_CMD="xdg-open $VYBE_URL"; fi',
        'cat <<DESKTOP > "$APP_DIR/vybe-music.desktop"',
        '[Desktop Entry]',
        'Version=1.0',
        'Type=Application',
        'Name=Vybe Music',
        'Comment=Free, ad-free music streaming with offline listening',
        'Exec=$EXEC_CMD',
        'Icon=$ICON_DIR/vybe-music.png',
        'Terminal=false',
        'Categories=AudioVideo;Audio;Music;Player;',
        'StartupWMClass=VybeMusic',
        'DESKTOP',
        'chmod +x "$APP_DIR/vybe-music.desktop"',
        'echo "Vybe Music installed to your Applications menu! Launching..."',
        'nohup $EXEC_CMD >/dev/null 2>&1 &',
        '',
      ].join('\n');

      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', 'attachment; filename="install-vybe-music-linux.sh"');
      res.send(script);
      return;
    }

    if (platform === 'electron') {
      try {
        const desktopDir = path.resolve(__dirname, 'desktop');
        const publicIconPath = path.resolve(__dirname, 'public', 'pwa-512x512.png');

        const pkgJson = fs.readFileSync(path.join(desktopDir, 'package.json'), 'utf8');
        const mainJsRaw = fs.readFileSync(path.join(desktopDir, 'main.js'), 'utf8');
        const mainJs = mainJsRaw.replace('__VYBE_APP_URL__', origin);
        const preloadJs = fs.readFileSync(path.join(desktopDir, 'preload.js'), 'utf8');
        const readmeMd = fs.readFileSync(path.join(desktopDir, 'README.md'), 'utf8');

        const entries: { name: string; data: Buffer | string }[] = [
          { name: 'vybe-music-desktop/package.json', data: pkgJson },
          { name: 'vybe-music-desktop/main.js', data: mainJs },
          { name: 'vybe-music-desktop/preload.js', data: preloadJs },
          { name: 'vybe-music-desktop/README.md', data: readmeMd },
        ];
        if (fs.existsSync(publicIconPath)) {
          entries.push({
            name: 'vybe-music-desktop/icon.png',
            data: fs.readFileSync(publicIconPath),
          });
        }

        const zipBuf = createZipArchive(entries);
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', 'attachment; filename="Vybe-Music-Desktop-Electron.zip"');
        res.setHeader('Content-Length', String(zipBuf.length));
        res.end(zipBuf);
        return;
      } catch {
        res.status(500).json({ error: 'Unable to package Electron desktop app' });
        return;
      }
    }

    res.status(404).json({ error: 'Unknown desktop platform' });
  });

  // Real downloadable Mobile App packages (Android Capacitor APK kit & iOS Configuration Profile)
  app.get('/api/download/mobile/:platform', (req, res) => {
    const platform = String(req.params.platform || '').toLowerCase();
    const origin = resolvePublicOrigin(req);

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (platform === 'android') {
      try {
        const distDir = path.resolve(__dirname, 'dist');
        const iconPath = path.resolve(__dirname, 'public', 'pwa-512x512.png');
        const zipBuf = buildAndroidCapacitorBundle(distDir, iconPath, origin);
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', 'attachment; filename="Vybe-Music-Android-App.zip"');
        res.setHeader('Content-Length', String(zipBuf.length));
        res.end(zipBuf);
      } catch {
        res.status(500).json({ error: 'Unable to package Android mobile app kit' });
      }
      return;
    }

    if (platform === 'ios-profile') {
      try {
        const appleIconPath = path.resolve(__dirname, 'public', 'apple-touch-icon.png');
        const fallbackIconPath = path.resolve(__dirname, 'public', 'pwa-192x192.png');
        const chosenIconPath = fs.existsSync(appleIconPath) ? appleIconPath : fallbackIconPath;
        const iconBase64 = fs.existsSync(chosenIconPath)
          ? fs.readFileSync(chosenIconPath).toString('base64')
          : '';
        const xmlProfile = buildIosMobileConfigProfile(origin, iconBase64);
        const xmlBuf = Buffer.from(xmlProfile, 'utf8');
        res.setHeader('Content-Type', 'application/x-apple-aspen-config; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="Vybe-Music-iOS.mobileconfig"');
        res.setHeader('Content-Length', String(xmlBuf.length));
        res.end(xmlBuf);
      } catch {
        res.status(500).json({ error: 'Unable to generate iOS app profile' });
      }
      return;
    }

    res.status(404).json({ error: 'Unknown mobile platform' });
  });

  // Server-side lyrics-to-song matcher backed by Lyrics.ovh + LRCLIB (supports remembered or sung lyrics)
  app.get('/api/catalog/lyrics-search', async (req, res) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q : '';
    const cleaned = normalizeLyricTranscript(rawQuery);
    if (cleaned.length < 2) {
      res.status(400).json({ error: 'Please provide at least 2 characters of lyrics.' });
      return;
    }

    try {
      const [lrclibRes, suggestRes] = await Promise.all([
        fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(cleaned)}`, {
          signal: AbortSignal.timeout(5500),
          headers: { Accept: 'application/json', 'User-Agent': 'VybeMusic/1.0 (https://vybemusic.app)' },
        }).catch(() => null),
        fetch(`https://api.lyrics.ovh/suggest/${encodeURIComponent(cleaned)}`, {
          signal: AbortSignal.timeout(5500),
          headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
        }).catch(() => null),
      ]);

      const lrclibRows: RawLrclibRecord[] =
        lrclibRes && lrclibRes.ok ? ((await lrclibRes.json().catch(() => [])) as RawLrclibRecord[]) : [];

      const suggestJson =
        suggestRes && suggestRes.ok
          ? ((await suggestRes.json().catch(() => null)) as {
              data?: Array<{
                id?: number;
                title?: string;
                title_short?: string;
                duration?: number;
                artist?: { name?: string };
                album?: { title?: string };
              }>;
            } | null)
          : null;

      const suggestItems = Array.isArray(suggestJson?.data) ? suggestJson.data : [];
      const topSuggestSeeds: Array<{ id?: number; title: string; artist: string; album: string; duration: number }> = [];
      const seenSuggestKeys = new Set<string>();
      for (const item of suggestItems) {
        const title = (item.title_short || item.title || '').trim();
        const artist = (item.artist?.name || '').trim();
        if (!title || !artist) continue;
        const key = `${title.toLowerCase()}::${artist.toLowerCase()}`;
        if (seenSuggestKeys.has(key)) continue;
        seenSuggestKeys.add(key);
        topSuggestSeeds.push({
          id: item.id,
          title,
          artist,
          album: (item.album?.title || 'Single').trim(),
          duration: Number(item.duration || 0),
        });
        if (topSuggestSeeds.length >= 5) break;
      }

      // Enrich suggest seeds with LRCLIB lyrics so we can highlight the exact matched lyric line
      const enrichedSuggestRecords: RawLrclibRecord[] = await Promise.all(
        topSuggestSeeds.map(async (seed): Promise<RawLrclibRecord> => {
          try {
            const detailRes = await fetch(
              `https://lrclib.net/api/search?track_name=${encodeURIComponent(seed.title)}&artist_name=${encodeURIComponent(seed.artist)}`,
              {
                signal: AbortSignal.timeout(4000),
                headers: { Accept: 'application/json', 'User-Agent': 'VybeMusic/1.0 (https://vybemusic.app)' },
              }
            );
            if (detailRes.ok) {
              const rows = (await detailRes.json().catch(() => [])) as RawLrclibRecord[];
              if (Array.isArray(rows) && rows.length > 0) {
                const withLyrics = rows.find((r) => r.plainLyrics || r.syncedLyrics) ?? rows[0];
                return {
                  ...withLyrics,
                  trackName: withLyrics.trackName || seed.title,
                  artistName: withLyrics.artistName || seed.artist,
                  albumName: withLyrics.albumName || seed.album,
                  duration: withLyrics.duration || seed.duration,
                };
              }
            }
          } catch {
            // Fall through to seed metadata
          }
          return {
            id: seed.id,
            trackName: seed.title,
            artistName: seed.artist,
            albumName: seed.album,
            duration: seed.duration,
            plainLyrics: null,
            syncedLyrics: null,
          };
        })
      );

      const combinedRecords = [...enrichedSuggestRecords, ...(Array.isArray(lrclibRows) ? lrclibRows : [])];
      const matches = deduplicateLyricMatches(cleaned, combinedRecords, 8);
      res.setHeader('Cache-Control', 'public, max-age=180');
      res.json({ query: cleaned, matches });
    } catch {
      res.json({ query: cleaned, matches: [] });
    }
  });

  // Bounded cache for per-track synced/plain lyrics lookups (LRCLIB first, JioSaavn fallback)
  const TRACK_LYRICS_CACHE_MAX = 250;
  const TRACK_LYRICS_CACHE_TTL_MS = 30 * 60 * 1000;
  const trackLyricsCache = new Map<
    string,
    {
      expiresAt: number;
      payload: {
        isSynced: boolean;
        syncedLyrics: string;
        plainLyrics: string;
        source: 'lrclib' | 'saavn' | 'none';
      };
    }
  >();

  function writeTrackLyricsCache(
    key: string,
    payload: {
      isSynced: boolean;
      syncedLyrics: string;
      plainLyrics: string;
      source: 'lrclib' | 'saavn' | 'none';
    }
  ): void {
    if (trackLyricsCache.size >= TRACK_LYRICS_CACHE_MAX) {
      const oldestKey = trackLyricsCache.keys().next().value;
      if (oldestKey) trackLyricsCache.delete(oldestKey);
    }
    trackLyricsCache.set(key, { expiresAt: Date.now() + TRACK_LYRICS_CACHE_TTL_MS, payload });
  }

  app.get('/api/catalog/track-lyrics', async (req, res) => {
    const title = String(req.query.title || '').trim().slice(0, 140);
    const artist = String(req.query.artist || '').trim().slice(0, 140);
    const album = String(req.query.album || '').trim().slice(0, 140);
    const trackId = String(req.query.trackId || '').trim().slice(0, 80);
    const durationNum = Number(req.query.duration || 0);
    const duration = Number.isFinite(durationNum) && durationNum > 0 ? Math.round(durationNum) : 0;

    if (!title && !trackId) {
      res.status(400).json({ error: 'Track title or trackId is required.' });
      return;
    }

    const cacheKey = `${trackId.toLowerCase()}::${title.toLowerCase()}::${artist.toLowerCase()}`;
    const cached = trackLyricsCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader('Cache-Control', 'public, max-age=600');
      res.json(cached.payload);
      return;
    }

    const lrclibHeaders = {
      Accept: 'application/json',
      'User-Agent': 'VybeMusic/1.0 (https://vybemusic.app)',
    };

    try {
      // 1) Try exact LRCLIB lookup when title + artist are available
      if (title && artist) {
        const primaryArtist = artist.split(/[,&]/)[0]?.trim() || artist;
        const cleanTitle = title.replace(/\s*\((?:from|feat\.?|ft\.?|remaster(?:ed)?|official)[^)]*\)/gi, '').trim() || title;

        const exactParams = new URLSearchParams({
          track_name: cleanTitle,
          artist_name: primaryArtist,
        });
        if (album && album.toLowerCase() !== 'single') exactParams.set('album_name', album);
        if (duration > 0) exactParams.set('duration', String(duration));

        const exactRes = await fetch(`https://lrclib.net/api/get?${exactParams.toString()}`, {
          signal: AbortSignal.timeout(4500),
          headers: lrclibHeaders,
        }).catch(() => null);

        if (exactRes && exactRes.ok) {
          const row = (await exactRes.json().catch(() => null)) as RawLyricsCandidate | null;
          if (row && !row.instrumental && (row.syncedLyrics || row.plainLyrics)) {
            const payload = {
              isSynced: Boolean(row.syncedLyrics && row.syncedLyrics.trim().length > 0),
              syncedLyrics: row.syncedLyrics || '',
              plainLyrics: row.plainLyrics || '',
              source: 'lrclib' as const,
            };
            writeTrackLyricsCache(cacheKey, payload);
            res.setHeader('Cache-Control', 'public, max-age=600');
            res.json(payload);
            return;
          }
        }

        // 2) Broad LRCLIB search fallback picking best synced-first match
        const searchParams = new URLSearchParams({
          track_name: cleanTitle,
          artist_name: primaryArtist,
        });
        const searchRes = await fetch(`https://lrclib.net/api/search?${searchParams.toString()}`, {
          signal: AbortSignal.timeout(4500),
          headers: lrclibHeaders,
        }).catch(() => null);

        if (searchRes && searchRes.ok) {
          const rows = (await searchRes.json().catch(() => [])) as RawLyricsCandidate[];
          const picked = pickBestLyricsCandidate(rows, cleanTitle, primaryArtist, duration);
          if (picked && (picked.syncedLyrics || picked.plainLyrics)) {
            const payload = {
              isSynced: Boolean(picked.syncedLyrics && picked.syncedLyrics.trim().length > 0),
              syncedLyrics: picked.syncedLyrics || '',
              plainLyrics: picked.plainLyrics || '',
              source: 'lrclib' as const,
            };
            writeTrackLyricsCache(cacheKey, payload);
            res.setHeader('Cache-Control', 'public, max-age=600');
            res.json(payload);
            return;
          }
        }
      }

      // 3) JioSaavn plain lyrics fallback for saavn-* catalog tracks
      if (/^saavn-[a-zA-Z0-9_-]{2,40}$/.test(trackId)) {
        const rawSaavnId = trackId.slice('saavn-'.length);
        const saavnRes = await fetch(`${SAAVN_BASE}/lyrics?id=${encodeURIComponent(rawSaavnId)}`, {
          signal: AbortSignal.timeout(4500),
          headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
        }).catch(() => null);
        if (saavnRes && saavnRes.ok) {
          const sjson = (await saavnRes.json().catch(() => null)) as {
            data?: { lyrics?: string };
          } | null;
          const rawLyrics = sjson?.data?.lyrics?.trim() || '';
          if (rawLyrics) {
            const payload = {
              isSynced: false,
              syncedLyrics: '',
              plainLyrics: rawLyrics,
              source: 'saavn' as const,
            };
            writeTrackLyricsCache(cacheKey, payload);
            res.setHeader('Cache-Control', 'public, max-age=600');
            res.json(payload);
            return;
          }
        }
      }

      const emptyPayload = {
        isSynced: false,
        syncedLyrics: '',
        plainLyrics: '',
        source: 'none' as const,
      };
      writeTrackLyricsCache(cacheKey, emptyPayload);
      res.setHeader('Cache-Control', 'public, max-age=180');
      res.json(emptyPayload);
    } catch {
      res.json({
        isSynced: false,
        syncedLyrics: '',
        plainLyrics: '',
        source: 'none',
      });
    }
  });

  // Streamlined 4-platform direct downloads: Windows (.exe), Android (.apk), iOS (.ipa), Linux (.deb)
  app.get('/api/download/app/:platform', (req, res) => {
    const platform = String(req.params.platform || '').toLowerCase();
    const origin = resolvePublicOrigin(req);

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (platform === 'windows') {
      try {
        const exeBuf = buildWindowsSetupExe(origin);
        if (exeBuf.length < 4096 || exeBuf[0] !== 0x4d || exeBuf[1] !== 0x5a) {
          res.status(500).json({ error: 'Executable integrity check failed' });
          return;
        }
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Disposition', 'attachment; filename="VybeMusic-Windows.exe"');
        res.setHeader('Content-Length', String(exeBuf.length));
        res.end(exeBuf);
      } catch {
        res.status(500).json({ error: 'Unable to package Windows installer' });
      }
      return;
    }

    if (platform === 'android') {
      try {
        const distDir = path.resolve(__dirname, 'dist');
        const iconPath = path.resolve(__dirname, 'public', 'pwa-512x512.png');
        const apkBuf = buildAndroidApkArchive(distDir, iconPath, origin);
        res.setHeader('Content-Type', 'application/vnd.android.package-archive');
        res.setHeader('Content-Disposition', 'attachment; filename="VybeMusic-Android.apk"');
        res.setHeader('Content-Length', String(apkBuf.length));
        res.end(apkBuf);
      } catch {
        res.status(500).json({ error: 'Unable to package Android .apk archive' });
      }
      return;
    }

    if (platform === 'ios') {
      try {
        const distDir = path.resolve(__dirname, 'dist');
        const iconPath = path.resolve(__dirname, 'public', 'pwa-512x512.png');
        const ipaBuf = buildIosIpaArchive(distDir, iconPath, origin);
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Disposition', 'attachment; filename="VybeMusic-iOS.ipa"');
        res.setHeader('Content-Length', String(ipaBuf.length));
        res.end(ipaBuf);
      } catch {
        res.status(500).json({ error: 'Unable to package iOS .ipa archive' });
      }
      return;
    }

    if (platform === 'linux') {
      try {
        const iconPath = path.resolve(__dirname, 'public', 'pwa-512x512.png');
        const debBuf = buildLinuxDebPackage(origin, iconPath);
        res.setHeader('Content-Type', 'application/vnd.debian.binary-package');
        res.setHeader('Content-Disposition', 'attachment; filename="vybe-music_1.0.0_all.deb"');
        res.setHeader('Content-Length', String(debBuf.length));
        res.end(debBuf);
      } catch {
        res.status(500).json({ error: 'Unable to package Linux .deb archive' });
      }
      return;
    }

    res.status(404).json({ error: 'Unknown platform' });
  });

  const httpServer = http.createServer(app);

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Vybe Music server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
