import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTracksDuration,
  filterTracks,
  formatBytes,
  formatTime,
  formatTotalDuration,
  getNextTrackIndex,
  getPreviousTrackIndex,
  isTrackPlayable,
  toggleIdInList,
  validatePlaylistName,
} from './playerLogic';
import { CURATED_TRACKS } from '../data/catalog';

test('formatTime handles normal, zero, and invalid inputs', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(65), '1:05');
  assert.equal(formatTime(204.9), '3:24');
  assert.equal(formatTime(-5), '0:00');
  assert.equal(formatTime(Number.NaN), '0:00');
});

test('formatBytes formats KB and MB cleanly', () => {
  assert.equal(formatBytes(0), '0 KB');
  assert.equal(formatBytes(512 * 1024), '512 KB');
  assert.equal(formatBytes(2.45 * 1024 * 1024), '2.5 MB');
});

test('formatTotalDuration handles seconds, minutes, and hours', () => {
  assert.equal(formatTotalDuration(45), '45 sec');
  assert.equal(formatTotalDuration(185), '3 min 5 sec');
  assert.equal(formatTotalDuration(3720), '1 hr 2 min');
});

test('isTrackPlayable enforces offline mode strictly', () => {
  const curated = CURATED_TRACKS[0];
  const downloaded = new Set<string>([curated.id]);
  const empty = new Set<string>();

  assert.equal(isTrackPlayable(curated, false, empty), true);
  assert.equal(isTrackPlayable(curated, true, empty), false);
  assert.equal(isTrackPlayable(curated, true, downloaded), true);
});

test('getNextTrackIndex handles linear, repeat all, repeat one, and shuffle', () => {
  assert.equal(
    getNextTrackIndex({ queueLength: 3, currentIndex: 0, repeatMode: 'off', shuffle: false }),
    1
  );
  assert.equal(
    getNextTrackIndex({ queueLength: 3, currentIndex: 2, repeatMode: 'off', shuffle: false }),
    null
  );
  assert.equal(
    getNextTrackIndex({ queueLength: 3, currentIndex: 2, repeatMode: 'all', shuffle: false }),
    0
  );
  assert.equal(
    getNextTrackIndex({ queueLength: 3, currentIndex: 1, repeatMode: 'one', shuffle: true }),
    1
  );
  const shuffled = getNextTrackIndex({
    queueLength: 4,
    currentIndex: 1,
    repeatMode: 'off',
    shuffle: true,
    randomValue: 0.5,
  });
  assert.notEqual(shuffled, 1);
  assert.ok(shuffled !== null && shuffled >= 0 && shuffled < 4);
});

test('getPreviousTrackIndex restarts track when past 3 seconds and wraps on repeat all', () => {
  assert.deepEqual(
    getPreviousTrackIndex({ queueLength: 4, currentIndex: 2, currentTimeSec: 8, repeatMode: 'off' }),
    { index: 2, restartCurrent: true }
  );
  assert.deepEqual(
    getPreviousTrackIndex({ queueLength: 4, currentIndex: 2, currentTimeSec: 1.5, repeatMode: 'off' }),
    { index: 1, restartCurrent: false }
  );
  assert.deepEqual(
    getPreviousTrackIndex({ queueLength: 4, currentIndex: 0, currentTimeSec: 1, repeatMode: 'all' }),
    { index: 3, restartCurrent: false }
  );
});

test('filterTracks filters by query and genre accurately', () => {
  const velvet = filterTracks(CURATED_TRACKS, 'velvet', 'All');
  assert.ok(velvet.length >= 1);
  assert.ok(velvet.some((t) => t.title.includes('Velvet')));

  const jazzOnly = filterTracks(CURATED_TRACKS, '', 'Jazz');
  assert.equal(jazzOnly.length, 3);
  assert.ok(jazzOnly.every((t) => t.genre === 'Jazz'));

  const none = filterTracks(CURATED_TRACKS, 'nonexistent-xyz-999', 'All');
  assert.equal(none.length, 0);
});

test('validatePlaylistName catches blank, short, long, and duplicate names', () => {
  assert.equal(validatePlaylistName('   ', []).valid, false);
  assert.equal(validatePlaylistName('A', []).valid, false);
  assert.equal(validatePlaylistName('Late Night', ['late night']).valid, false);
  assert.equal(validatePlaylistName('x'.repeat(50), []).valid, false);
  const ok = validatePlaylistName('  Late Night Focus  ', ['Gym Mix']);
  assert.equal(ok.valid, true);
  assert.equal(ok.trimmed, 'Late Night Focus');
});

test('toggleIdInList and calculateTracksDuration work deterministically', () => {
  assert.deepEqual(toggleIdInList(['a', 'b'], 'c'), ['c', 'a', 'b']);
  assert.deepEqual(toggleIdInList(['a', 'b'], 'a'), ['b']);
  assert.equal(calculateTracksDuration(CURATED_TRACKS.slice(0, 2)), 92);
});
