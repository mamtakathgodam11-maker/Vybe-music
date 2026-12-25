import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32, createZipArchive } from './desktopZip';

test('crc32 matches standard IEEE 802.3 check vector for 123456789', () => {
  const value = crc32(Buffer.from('123456789', 'utf8'));
  assert.equal(value, 0xcbf43926);
});

test('createZipArchive generates valid ZIP signatures and embeds all entries', () => {
  const zip = createZipArchive([
    { name: 'vybe-music-desktop/README.md', data: '# Vybe Music\nHello Desktop!' },
    { name: 'vybe-music-desktop/package.json', data: '{"name":"vybe-music-desktop"}' },
  ]);

  // Local file header signature: PK\x03\x04
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  // End of Central Directory signature: PK\x05\x06 at tail (22 bytes, no comment)
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
  // Entry count = 2
  assert.equal(zip.readUInt16LE(zip.length - 12), 2);
  // Contains embedded file contents and filenames
  const text = zip.toString('utf8');
  assert.ok(text.includes('vybe-music-desktop/README.md'));
  assert.ok(text.includes('Hello Desktop!'));
  assert.ok(text.includes('vybe-music-desktop/package.json'));
});
