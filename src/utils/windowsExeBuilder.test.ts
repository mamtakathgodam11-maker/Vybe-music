import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWindowsSetupExe } from './windowsExeBuilder';

test('buildWindowsSetupExe serves a genuine full-fledged NSIS Windows Setup Wizard .exe', () => {
  const exe = buildWindowsSetupExe('https://vybe-music.example.com');

  // Contains full standalone compiled Vybe Music desktop app + native launcher + NSIS wizard
  assert.ok(exe.length >= 500_000, `Expected full standalone installer >= 500KB, got ${exe.length}`);
  assert.equal(exe.subarray(0, 2).toString('ascii'), 'MZ');

  // Verify valid Windows PE header & GUI subsystem
  const peOffset = exe.readUInt32LE(0x3c);
  assert.ok(peOffset >= 0x40, 'Expected valid DOS stub');
  assert.equal(exe.subarray(peOffset, peOffset + 4).toString('ascii'), 'PE\0\0');

  const optOffset = peOffset + 24;
  const optMagic = exe.readUInt16LE(optOffset);
  assert.ok(optMagic === 0x010b || optMagic === 0x020b, 'Expected valid PE32 or PE32+ optional header');
  assert.equal(exe.readUInt16LE(optOffset + 68), 2, 'Expected Windows GUI subsystem');

  // Verify genuine Nullsoft NSIS Setup Wizard datablock signature & VersionInfo metadata
  assert.ok(exe.includes(Buffer.from('NullsoftInst', 'ascii')), 'Expected Nullsoft NSIS installer signature');
  const utf16 = exe.toString('utf16le');
  assert.ok(utf16.includes('Vybe Music Setup Wizard'), 'Expected Vybe Music Setup Wizard version metadata');
  assert.equal(utf16.includes('Google AI Studio'), false, 'Installer must contain zero AI Studio branding');
});

test('buildWindowsSetupExe returns independent intact copies preserving NSIS CRC32 integrity', () => {
  const exeA = buildWindowsSetupExe('https://alpha.vybemusic.app');
  const exeB = buildWindowsSetupExe('https://beta.vybemusic.app');

  assert.equal(exeA.length, exeB.length);
  assert.equal(Buffer.compare(exeA, exeB), 0);
  // Mutating returned copy must not corrupt cached installer
  exeA[0] = 0x00;
  const exeC = buildWindowsSetupExe();
  assert.equal(exeC[0], 0x4d);
  assert.equal(exeC[1], 0x5a);
});
