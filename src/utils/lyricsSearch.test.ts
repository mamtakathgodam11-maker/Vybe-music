import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeLyricTranscript,
  extractMatchingLyricSnippet,
  deduplicateLyricMatches,
} from './lyricsSearch.ts';

describe('lyricsSearch helpers', () => {
  it('normalizes sung/spoken transcripts cleanly', () => {
    assert.equal(
      normalizeLyricTranscript('  "I\'ve been tryna call," [music]   I\'ve been on my own! '),
      "I've been tryna call I've been on my own"
    );
  });

  it('extracts the exact matching lyric line and score', () => {
    const lyrics = [
      'Yeah',
      "I've been tryna call",
      "I've been on my own for long enough",
      'Maybe you can show me how to love, maybe',
    ].join('\n');

    const res = extractMatchingLyricSnippet('on my own for long enough', lyrics, null);
    assert.ok(res.score >= 50);
    assert.ok(res.snippet.includes("I've been on my own for long enough"));
  });

  it('strips LRC timestamps when only syncedLyrics are provided', () => {
    const synced = '[00:12.40] Say you will remember me\n[00:16.00] Standing in a nice dress';
    const res = extractMatchingLyricSnippet('nice dress', null, synced);
    assert.ok(res.snippet.includes('Standing in a nice dress'));
    assert.ok(!res.snippet.includes('[00:'));
  });

  it('deduplicates duplicate live/remaster lyric records keeping the strongest match', () => {
    const results = deduplicateLyricMatches('blinding lights', [
      {
        id: 1,
        trackName: 'Blinding Lights',
        artistName: 'The Weeknd',
        plainLyrics: 'No, I cant sleep until I feel your touch\nOoh, Im blinded by the lights',
        duration: 200,
      },
      {
        id: 2,
        trackName: 'Blinding Lights',
        artistName: 'The Weeknd',
        plainLyrics: '',
        duration: 201,
      },
      {
        id: 3,
        trackName: 'Starboy',
        artistName: 'The Weeknd',
        plainLyrics: 'Im tryna put you in the worst mood ah',
        duration: 230,
      },
    ]);

    assert.equal(results.length, 2);
    assert.equal(results[0].title, 'Blinding Lights');
    assert.ok(results[0].snippet.includes('blinded by the lights'));
  });
});
