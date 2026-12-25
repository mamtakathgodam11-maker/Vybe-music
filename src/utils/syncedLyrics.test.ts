import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTrackLyricsPayload,
  findActiveLyricIndex,
  parseLrcLyrics,
  pickBestLyricsCandidate,
  sanitizePlainLyrics,
} from './syncedLyrics.ts';

describe('parseLrcLyrics', () => {
  it('parses standard LRC timestamps and strips metadata and empty lines', () => {
    const sample = `
[ti:Night Drive]
[ar:Synth Artist]
[al:Red Horizon]
[00:05.20]First line here
[00:12.500]Second line with 3-digit ms
[00:18.00]
[01:02:25]Third line with colon millis &amp; entity
`;
    const parsed = parseLrcLyrics(sample);
    assert.deepEqual(parsed, [
      { timeSec: 5.2, text: 'First line here' },
      { timeSec: 12.5, text: 'Second line with 3-digit ms' },
      { timeSec: 62.25, text: 'Third line with colon millis & entity' },
    ]);
  });

  it('expands multiple timestamps on a single line and sorts ascending', () => {
    const sample = `
[00:30.00][01:10.50]Repeated chorus line
[00:45.00]Verse two
`;
    const parsed = parseLrcLyrics(sample);
    assert.deepEqual(parsed, [
      { timeSec: 30, text: 'Repeated chorus line' },
      { timeSec: 45, text: 'Verse two' },
      { timeSec: 70.5, text: 'Repeated chorus line' },
    ]);
  });

  it('applies positive and negative [offset:ms] tags per LRC spec and clamps at 0', () => {
    const positive = parseLrcLyrics('[offset:500]\n[00:00.20]Early\n[00:05.00]Next');
    assert.deepEqual(positive, [
      { timeSec: 0, text: 'Early' },
      { timeSec: 4.5, text: 'Next' },
    ]);

    const negative = parseLrcLyrics('[offset:-1000]\n[00:02.00]Delayed');
    assert.deepEqual(negative, [{ timeSec: 3, text: 'Delayed' }]);
  });

  it('returns empty array for empty or non-LRC input', () => {
    assert.deepEqual(parseLrcLyrics(''), []);
    assert.deepEqual(parseLrcLyrics(null), []);
    assert.deepEqual(parseLrcLyrics('Just plain lyric text\nwithout timestamps'), []);
  });
});

describe('findActiveLyricIndex', () => {
  const lines = [
    { timeSec: 10, text: 'Line 0' },
    { timeSec: 20, text: 'Line 1' },
    { timeSec: 35.5, text: 'Line 2' },
    { timeSec: 60, text: 'Line 3' },
  ];

  it('returns -1 before the first timestamp or when empty', () => {
    assert.equal(findActiveLyricIndex([], 12), -1);
    assert.equal(findActiveLyricIndex(lines, 0), -1);
    assert.equal(findActiveLyricIndex(lines, 9.99), -1);
  });

  it('returns exact matching index at boundaries and between lines', () => {
    assert.equal(findActiveLyricIndex(lines, 10), 0);
    assert.equal(findActiveLyricIndex(lines, 19.9), 0);
    assert.equal(findActiveLyricIndex(lines, 20), 1);
    assert.equal(findActiveLyricIndex(lines, 35.49), 1);
    assert.equal(findActiveLyricIndex(lines, 35.5), 2);
    assert.equal(findActiveLyricIndex(lines, 59.99), 2);
    assert.equal(findActiveLyricIndex(lines, 60), 3);
    assert.equal(findActiveLyricIndex(lines, 250), 3);
  });
});

describe('sanitizePlainLyrics', () => {
  it('converts HTML line breaks and decodes basic entities', () => {
    const out = sanitizePlainLyrics('Hello &amp; goodbye<br/>Don&#39;t look back<br>  <br>Final line');
    assert.deepEqual(out, ['Hello & goodbye', "Don't look back", 'Final line']);
  });
});

describe('pickBestLyricsCandidate', () => {
  it('prefers synced lyrics matching title, artist, and duration', () => {
    const picked = pickBestLyricsCandidate(
      [
        {
          id: 1,
          trackName: 'Midnight City',
          artistName: 'M83',
          duration: 243,
          plainLyrics: 'Waiting in a car',
          syncedLyrics: null,
        },
        {
          id: 2,
          trackName: 'Midnight City',
          artistName: 'M83',
          duration: 244,
          plainLyrics: 'Waiting in a car',
          syncedLyrics: '[00:15.00]Waiting in a car',
        },
        {
          id: 3,
          trackName: 'Completely Different',
          artistName: 'Other',
          duration: 243,
          syncedLyrics: '[00:01.00]Nope',
        },
      ],
      'Midnight City',
      'M83',
      243
    );
    assert.equal(picked?.id, 2);
  });

  it('skips instrumental records', () => {
    const picked = pickBestLyricsCandidate(
      [
        {
          id: 1,
          trackName: 'Ambient Drift',
          artistName: 'Artist',
          instrumental: true,
          syncedLyrics: '[00:00.00]Should skip',
        },
      ],
      'Ambient Drift',
      'Artist',
      180
    );
    assert.equal(picked, null);
  });
});

describe('buildTrackLyricsPayload', () => {
  it('returns synced payload when LRC lines exist and plain fallback otherwise', () => {
    const synced = buildTrackLyricsPayload({
      syncedLyrics: '[00:02.00]Line A\n[00:05.00]Line B',
      plainLyrics: 'Fallback',
      source: 'lrclib',
    });
    assert.equal(synced.isSynced, true);
    assert.equal(synced.syncedLines.length, 2);
    assert.equal(synced.source, 'lrclib');

    const plain = buildTrackLyricsPayload({
      syncedLyrics: null,
      plainLyrics: 'Line 1<br>Line 2',
      source: 'saavn',
    });
    assert.equal(plain.isSynced, false);
    assert.deepEqual(plain.plainLines, ['Line 1', 'Line 2']);
    assert.equal(plain.source, 'saavn');

    const none = buildTrackLyricsPayload({});
    assert.equal(none.isSynced, false);
    assert.equal(none.source, 'none');
    assert.deepEqual(none.plainLines, []);
  });
});
