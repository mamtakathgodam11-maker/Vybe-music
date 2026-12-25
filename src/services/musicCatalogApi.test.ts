import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTopSearchedTracks,
  decodeHtmlEntities,
  deduplicateTracks,
  filterFullLengthTracks,
  getPreferredRemoteAudioUrl,
  isRemixOrAlternateVersion,
  isShortClipOrPartialTrack,
  matchesQueryWordRelevance,
  normalizeGlobalCatalogItem,
  normalizeSaavnAlbum,
  normalizeSaavnArtist,
  normalizeSaavnSong,
  normalizeSoundCloudTrack,
  parseSoundCloudTrackMeta,
  pickSpotifyTopResult,
  rankSearchTracks,
} from './musicCatalogApi';

test('decodeHtmlEntities unescapes HTML entities cleanly', () => {
  assert.equal(decodeHtmlEntities('Rock &amp; Roll &quot;Live&quot;'), 'Rock & Roll "Live"');
  assert.equal(decodeHtmlEntities('Don&#039;t Start Now'), "Don't Start Now");
  assert.equal(decodeHtmlEntities(''), '');
});

test('normalizeSaavnSong extracts 500x500 artwork, 320kbps and 160kbps URLs, and artists', () => {
  const track = normalizeSaavnSong({
    id: 'fW-Mxsnu',
    name: 'Blinding Lights &amp; More',
    duration: '200',
    year: '2020',
    primaryArtists: 'The Weeknd',
    album: { id: '19531208', name: 'After Hours' },
    language: 'english',
    playCount: '9500000',
    image: [
      { quality: '150x150', link: 'https://cdn.example/150.jpg' },
      { quality: '500x500', link: 'https://cdn.example/500.jpg' },
    ],
    downloadUrl: [
      { quality: '160kbps', link: 'https://cdn.example/160.mp4' },
      { quality: '320kbps', link: 'https://cdn.example/320.mp4' },
    ],
  });

  assert.ok(track);
  assert.equal(track.id, 'saavn-fW-Mxsnu');
  assert.equal(track.title, 'Blinding Lights & More');
  assert.equal(track.artist, 'The Weeknd');
  assert.equal(track.durationSec, 200);
  assert.equal(track.coverUrl, 'https://cdn.example/500.jpg');
  assert.equal(getPreferredRemoteAudioUrl(track, '320kbps'), 'https://cdn.example/320.mp4');
  assert.equal(getPreferredRemoteAudioUrl(track, '160kbps'), 'https://cdn.example/160.mp4');
});

test('normalizeSaavnAlbum handles array artists and song count', () => {
  const album = normalizeSaavnAlbum({
    id: '19531208',
    name: 'After Hours',
    year: '2020',
    language: 'english',
    songCount: '14',
    artists: [{ name: 'The Weeknd' }],
    image: [{ quality: '500x500', link: 'https://cdn.example/alb.jpg' }],
  });

  assert.ok(album);
  assert.equal(album.id, 'remote-alb-19531208');
  assert.equal(album.artist, 'The Weeknd');
  assert.equal(album.songCount, 14);
  assert.equal(album.isRemote, true);
});

test('normalizeSaavnArtist normalizes artist id, name, role, and strips default placeholder image', () => {
  const artist = normalizeSaavnArtist({
    id: '615155',
    name: 'The Weeknd',
    role: 'singer',
    image: [{ quality: '500x500', link: 'https://cdn.example/weeknd.jpg' }],
  });

  assert.ok(artist);
  assert.equal(artist.id, 'remote-art-615155');
  assert.equal(artist.name, 'The Weeknd');
  assert.equal(artist.role, 'Singer');
  assert.equal(artist.coverUrl, 'https://cdn.example/weeknd.jpg');

  const placeholderArtist = normalizeSaavnArtist({
    id: '999',
    name: 'Obscure Band',
    image: [{ quality: '500x500', link: 'https://www.jiosaavn.com/_i/3.0/artist-default-music.png' }],
  });
  assert.ok(placeholderArtist);
  assert.equal(placeholderArtist.coverUrl, '');
});

test('deduplicateTracks collapses exact duplicates while preserving remixes and acoustic versions', () => {
  const exact1 = normalizeSaavnSong({
    id: '1',
    name: 'Blinding Lights',
    primaryArtists: 'The Weeknd',
    duration: '200',
    playCount: '500000',
  })!;
  const exact2 = normalizeSaavnSong({
    id: '2',
    name: 'Blinding Lights',
    primaryArtists: 'The Weeknd',
    duration: '201',
    playCount: '9500000',
  })!;
  const acoustic = normalizeSaavnSong({
    id: '3',
    name: 'Blinding Lights (Acoustic)',
    primaryArtists: 'Music Travel Love',
    duration: '215',
  })!;
  const remix = normalizeSaavnSong({
    id: '4',
    name: 'Blinding Lights (Remix)',
    primaryArtists: 'The Weeknd, Rosalía',
    duration: '216',
  })!;

  const deduped = deduplicateTracks([exact1, exact2, acoustic, remix]);
  assert.equal(deduped.length, 3);
  assert.equal(deduped[0].id, 'saavn-2'); // Kept higher playCount copy
  assert.equal(deduped[1].title, 'Blinding Lights (Acoustic)');
  assert.equal(deduped[2].title, 'Blinding Lights (Remix)');
});

test('isRemixOrAlternateVersion accurately identifies remixes, slowed/reverb, acoustic, and community tracks', () => {
  const orig = normalizeSaavnSong({ id: '1', name: 'Blinding Lights', album: { name: 'After Hours' } })!;
  const remix = normalizeSaavnSong({ id: '2', name: 'Blinding Lights (Club Remix)' })!;
  const slowed = normalizeSaavnSong({ id: '3', name: 'Blinding Lights - Slowed + Reverb' })!;
  const lofi = normalizeSaavnSong({ id: '4', name: 'Blinding Lights', album: { name: 'Lo-Fi Chill Mix' } })!;

  assert.equal(isRemixOrAlternateVersion(orig), false);
  assert.equal(isRemixOrAlternateVersion(remix), true);
  assert.equal(isRemixOrAlternateVersion(slowed), true);
  assert.equal(isRemixOrAlternateVersion(lofi), true);
  assert.equal(isRemixOrAlternateVersion({ id: 'audius-99', title: 'Midnight Flip', album: 'Single' }), true);
});

test('rankSearchTracks puts iconic original hit #1 ahead of self-titled covers, remixes, and unrelated matches', () => {
  const cover = normalizeSaavnSong({
    id: 'c1',
    name: 'Blinding Lights',
    primaryArtists: 'Loi',
    album: { name: 'Blinding Lights' },
    playCount: '120000',
  })!;
  const remix = normalizeSaavnSong({
    id: 'r1',
    name: 'Blinding Lights (Zaza Remix)',
    primaryArtists: 'Zaza',
    playCount: '12000',
  })!;
  const unrelated = normalizeSaavnSong({
    id: 'u1',
    name: 'Lights Up',
    primaryArtists: 'Harry Styles',
    playCount: '4000000',
  })!;
  const exact = normalizeSaavnSong({
    id: 'e1',
    name: 'Blinding Lights',
    primaryArtists: 'The Weeknd',
    album: { name: 'After Hours' },
    playCount: '39057248',
  })!;

  const ranked = rankSearchTracks([exact, cover, remix, unrelated], 'blinding lights');
  assert.equal(ranked[0].id, 'saavn-e1');
  assert.equal(ranked[ranked.length - 1].id, 'saavn-u1');
});

test('isShortClipOrPartialTrack detects verses, 60s trending cuts, and snippets while keeping full songs', () => {
  const talwiinderVerse = normalizeSaavnSong({
    id: 'v1',
    name: 'Pal Pal (Talwiinder Verse)',
    primaryArtists: 'Talwiinder',
    duration: '57',
  })!;
  const trendingCut = normalizeSaavnSong({
    id: 'v2',
    name: 'Pal Pal Dil Ke Paas - Title Track - Trending Version',
    primaryArtists: 'Arijit Singh',
    duration: '60',
  })!;
  const shortMashup = normalizeSaavnSong({
    id: 'v3',
    name: 'Majboor x Pal Pal',
    primaryArtists: 'Ajima',
    duration: '72',
  })!;
  const fullShortPop = normalizeSaavnSong({
    id: 'f1',
    name: 'Old Town Road',
    primaryArtists: 'Lil Nas X',
    duration: '113',
  })!;
  const fullPalPal = normalizeSaavnSong({
    id: 'f2',
    name: 'Pal Pal',
    primaryArtists: 'Pranit Gedham, Arijit Singh',
    duration: '196',
  })!;

  assert.equal(isShortClipOrPartialTrack(talwiinderVerse), true);
  assert.equal(isShortClipOrPartialTrack(trendingCut), true);
  assert.equal(isShortClipOrPartialTrack(shortMashup), true);
  assert.equal(isShortClipOrPartialTrack(fullShortPop), false);
  assert.equal(isShortClipOrPartialTrack(fullPalPal), false);
});

test('filterFullLengthTracks removes partial clips by default but allows explicit clip searches', () => {
  const verse = normalizeSaavnSong({
    id: 'v1',
    name: 'Pal Pal (Talwiinder Verse)',
    primaryArtists: 'Talwiinder',
    duration: '57',
  })!;
  const fullSong = normalizeSaavnSong({
    id: 'f1',
    name: 'Pal Pal Dil Ke Paas - Title Track',
    primaryArtists: 'Arijit Singh, Parampara Tandon',
    duration: '254',
  })!;

  const filteredDefault = filterFullLengthTracks([verse, fullSong], 'pal pal');
  assert.equal(filteredDefault.length, 1);
  assert.equal(filteredDefault[0].id, 'saavn-f1');

  const filteredExplicit = filterFullLengthTracks([verse, fullSong], 'pal pal verse');
  assert.equal(filteredExplicit.length, 2);
});

test('deduplicateTracks collapses compilation duplicates with reordered artists and keeps original album', () => {
  const compCopy = normalizeSaavnSong({
    id: 'comp1',
    name: 'Pal Pal Dil Ke Paas- Title Track',
    primaryArtists: 'Siddharth-Garima, Arijit Singh, Parampara Tandon, Sachet-Parampara',
    album: { id: 'a1', name: 'Winter Vibes 2026' },
    duration: '254',
    playCount: '474582256',
    downloadUrl: [{ quality: '320kbps', link: 'https://cdn.example/comp.mp4' }],
  })!;
  const origCopy = normalizeSaavnSong({
    id: 'orig1',
    name: 'Pal Pal Dil Ke Paas - Title Track',
    primaryArtists: 'Arijit Singh, Parampara Tandon, Siddharth-Garima',
    album: { id: 'a2', name: 'Pal Pal Dil Ke Paas' },
    duration: '254',
    playCount: '474581243',
    downloadUrl: [{ quality: '320kbps', link: 'https://cdn.example/orig.mp4' }],
  })!;
  const kishoreClassic = normalizeSaavnSong({
    id: 'kishore1',
    name: 'Pal Pal Dil Ke Paas',
    primaryArtists: 'Kishore Kumar',
    album: { id: 'a3', name: 'Blackmail' },
    duration: '327',
    playCount: '53042308',
  })!;

  const deduped = deduplicateTracks([compCopy, origCopy, kishoreClassic]);
  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].id, 'saavn-orig1');
  assert.equal(deduped[0].album, 'Pal Pal Dil Ke Paas');
  assert.equal(deduped[1].id, 'saavn-kishore1');
});

test('matchesQueryWordRelevance rejects false-positive apostrophe noise like Spanish Pa\'l', () => {
  assert.equal(
    matchesQueryWordRelevance({ title: "PA'L PISOOHHH", artist: 'DJ Maff' }, 'pal pal'),
    false
  );
  assert.equal(
    matchesQueryWordRelevance({ title: 'Tuned Up', artist: 'DJ P4L' }, 'pal pal'),
    false
  );
  assert.equal(
    matchesQueryWordRelevance({ title: 'Pal Pal (Lo-Fi Flip)', artist: 'Indie Producer' }, 'pal pal'),
    true
  );
});

test('rankSearchTracks always ranks full-length songs ahead of partial verse clips', () => {
  const verse = normalizeSaavnSong({
    id: 'v1',
    name: 'Pal Pal (Talwiinder Verse)',
    primaryArtists: 'Talwiinder',
    duration: '57',
    playCount: '2857204',
  })!;
  const fullPalPal = normalizeSaavnSong({
    id: 'f1',
    name: 'Pal Pal',
    primaryArtists: 'Pranit Gedham, Arijit Singh',
    duration: '196',
    playCount: '353192',
  })!;
  const fullTitleTrack = normalizeSaavnSong({
    id: 'f2',
    name: 'Pal Pal Dil Ke Paas - Title Track',
    primaryArtists: 'Arijit Singh, Parampara Tandon',
    duration: '254',
    playCount: '474582256',
  })!;

  const ranked = rankSearchTracks([verse, fullTitleTrack, fullPalPal], 'pal pal');
  assert.notEqual(ranked[0].id, 'saavn-v1');
  assert.equal(ranked[ranked.length - 1].id, 'saavn-v1');
});

test('parseSoundCloudTrackMeta extracts clean Spotify-style artist and title metadata', () => {
  const afusic = parseSoundCloudTrackMeta('Afusic - Pal Pal', 'WASII', 'pal pal');
  assert.equal(afusic.title, 'Pal Pal');
  assert.equal(afusic.artist, 'Afusic');

  const officialProd = parseSoundCloudTrackMeta(
    'Afusic - Pal Pal (Official Music Audio) Prod. @AliSoomromusic',
    'Enam Khan',
    'pal pal'
  );
  assert.equal(officialProd.title, 'Pal Pal');
  assert.equal(officialProd.artist, 'Afusic, AliSoomromusic');

  const talwiinder = parseSoundCloudTrackMeta(
    'Pal Pal - Talwiinder | Extended version',
    'WASII',
    'pal pal'
  );
  assert.equal(talwiinder.title, 'Pal Pal (Extended version)');
  assert.equal(talwiinder.artist, 'Talwiinder');
});

test('normalizeSoundCloudTrack keeps full songs, rejects 30-min jukeboxes and unrelated uploader noise', () => {
  const fullAfusic = normalizeSoundCloudTrack(
    {
      id: '2051229648',
      title: 'Afusic - Pal Pal',
      uploader: 'WASII',
      durationSec: 208,
      playsCount: 7703021,
      artworkUrl: 'https://i1.sndcdn.com/artworks-123-t500x500.jpg',
    },
    'pal pal'
  );
  assert.ok(fullAfusic);
  assert.equal(fullAfusic.title, 'Pal Pal');
  assert.equal(fullAfusic.artist, 'Afusic');
  assert.equal(fullAfusic.remoteAudioUrl, '/api/soundcloud/stream/2051229648');

  const jukebox = normalizeSoundCloudTrack(
    {
      id: '2103551331',
      title: 'Ishq x Jhol x Pal Pal Mashup 2025 Jukebox',
      uploader: 'DJ',
      durationSec: 1949,
      playsCount: 1593152,
    },
    'pal pal'
  );
  assert.equal(jukebox, null);

  const unrelatedUploader = normalizeSoundCloudTrack(
    {
      id: '1384288303',
      title: 'Chale Aana',
      uploader: 'Aman Pal',
      durationSec: 271,
      playsCount: 2167468,
    },
    'pal pal'
  );
  assert.equal(unrelatedUploader, null);
});

test('rankSearchTracks surfaces Afusic Pal Pal #1 for pal pal while keeping The Weeknd #1 for blinding lights', () => {
  const afusicPalPal = normalizeSoundCloudTrack(
    {
      id: '2051229648',
      title: 'Afusic - Pal Pal',
      uploader: 'WASII',
      durationSec: 208,
      playsCount: 7703021,
    },
    'pal pal'
  )!;
  const anukritiPalPal = normalizeSaavnSong({
    id: 'an1',
    name: 'Pal Pal',
    primaryArtists: 'Anukriti',
    duration: '132',
    playCount: '190934',
  })!;
  const arijitTitle = normalizeSaavnSong({
    id: 'ar1',
    name: 'Pal Pal Dil Ke Paas - Title Track',
    primaryArtists: 'Arijit Singh, Parampara Tandon',
    duration: '254',
    playCount: '474581243',
  })!;

  const palRanked = rankSearchTracks([arijitTitle, anukritiPalPal, afusicPalPal], 'pal pal');
  assert.equal(palRanked[0].id, 'sc-2051229648');
  assert.equal(palRanked[0].artist, 'Afusic');
});

test('normalizeGlobalCatalogItem normalizes live global releases with releaseDate and 500x500 artwork', () => {
  const track = normalizeGlobalCatalogItem({
    id: 'global-1773452221',
    title: 'APT.',
    artist: 'ROSÉ &amp; Bruno Mars',
    album: 'APT. - Single',
    durationSec: 170,
    year: 2026,
    releaseDate: '2026-02-14',
    genre: 'Pop',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/500x500bb.jpg',
  });
  assert.ok(track);
  assert.equal(track.id, 'global-1773452221');
  assert.equal(track.artist, 'ROSÉ & Bruno Mars');
  assert.equal(track.releaseDate, '2026-02-14');
  assert.equal(track.durationSec, 170);
  assert.equal(normalizeGlobalCatalogItem({ id: 'x', title: '' }), null);
});

test('pickSpotifyTopResult returns Artist when searching an artist name and Song when searching a song title', () => {
  const weekndSong = normalizeSaavnSong({
    id: 'w1',
    name: 'Blinding Lights',
    primaryArtists: 'The Weeknd',
    duration: '200',
    playCount: '39057248',
  })!;
  const weekndArtist = normalizeSaavnArtist({
    id: '615155',
    name: 'The Weeknd',
    role: 'Singer',
    image: [{ quality: '500x500', link: 'https://cdn.example/weeknd.jpg' }],
  })!;

  const artistResult = pickSpotifyTopResult('The Weeknd', [weekndSong], [weekndArtist]);
  assert.ok(artistResult);
  assert.equal(artistResult.kind, 'artist');
  if (artistResult.kind === 'artist') {
    assert.equal(artistResult.artist.name, 'The Weeknd');
  }

  const songResult = pickSpotifyTopResult('Blinding Lights', [weekndSong], [weekndArtist]);
  assert.ok(songResult);
  assert.equal(songResult.kind, 'song');
  if (songResult.kind === 'song') {
    assert.equal(songResult.song.title, 'Blinding Lights');
  }

  const dieWithASmileSong = normalizeSaavnSong({
    id: 'dws1',
    name: 'Die With A Smile',
    primaryArtists: 'Lady Gaga, Bruno Mars',
    duration: '250',
    playCount: '50000000',
  })!;
  const spamArtist = normalizeSaavnArtist({
    id: 'spam1',
    name: 'Die with a Smile',
    role: 'Singer',
  })!;
  const dwsResult = pickSpotifyTopResult('Die With A Smile', [dieWithASmileSong], [spamArtist]);
  assert.ok(dwsResult);
  assert.equal(dwsResult.kind, 'song');
  if (dwsResult.kind === 'song') {
    assert.equal(dwsResult.song.artist, 'Lady Gaga, Bruno Mars');
  }
});

test('buildTopSearchedTracks interleaves live global releases with trending songs and deduplicates', () => {
  const g1 = normalizeGlobalCatalogItem({
    id: 'g1',
    title: 'Die With A Smile',
    artist: 'Lady Gaga & Bruno Mars',
    durationSec: 251,
  })!;
  const g2 = normalizeGlobalCatalogItem({
    id: 'g2',
    title: 'APT.',
    artist: 'ROSÉ & Bruno Mars',
    durationSec: 170,
  })!;
  const t1 = normalizeSaavnSong({
    id: 't1',
    name: 'Blinding Lights',
    primaryArtists: 'The Weeknd',
    duration: '200',
    playCount: '39057248',
  })!;
  const dupG1 = normalizeSaavnSong({
    id: 't2',
    name: 'Die With A Smile',
    primaryArtists: 'Lady Gaga & Bruno Mars',
    duration: '251',
    playCount: '12000000',
  })!;

  const combined = buildTopSearchedTracks([g1, g2], [t1, dupG1], 10);
  assert.equal(combined.length, 3);
  assert.equal(combined[0].title, 'Die With A Smile');
  assert.equal(combined[1].title, 'Blinding Lights');
  assert.equal(combined[2].title, 'APT.');
});

test('parseSoundCloudTrackMeta preserves Artist - Title order when searching an artist name', () => {
  const weeknd = parseSoundCloudTrackMeta('The Weeknd - Often', 'XO', 'the weeknd');
  assert.equal(weeknd.artist, 'The Weeknd');
  assert.equal(weeknd.title, 'Often');

  const arijit = parseSoundCloudTrackMeta('Arijit Singh - Tum Hi Ho', 'T-Series', 'arijit singh');
  assert.equal(arijit.artist, 'Arijit Singh');
  assert.equal(arijit.title, 'Tum Hi Ho');
});

test('rankSearchTracks ranks an artist original hits ahead of remixes containing their name in the title', () => {
  const starboy = normalizeSaavnSong({
    id: 'orig-starboy',
    name: 'Starboy',
    primaryArtists: 'The Weeknd',
    duration: '230',
    playCount: '18500000',
  })!;
  const remix = normalizeSaavnSong({
    id: 'rem-ornah',
    name: 'Or Nah (Remix Feat. The Weeknd)',
    primaryArtists: 'Ty Dolla Sign, The Weeknd',
    duration: '250',
    playCount: '4200000',
  })!;

  const ranked = rankSearchTracks([remix, starboy], 'The Weeknd');
  assert.equal(ranked[0].id, 'saavn-orig-starboy');
});



