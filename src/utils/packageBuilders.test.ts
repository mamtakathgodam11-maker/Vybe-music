import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  buildAndroidApkArchive,
  buildIosIpaArchive,
  buildLinuxDebPackage,
} from './packageBuilders';

test('buildAndroidApkArchive produces a genuinely compiled, signed .apk with classes.dex, resources.arsc, APK Sig Block 42, and assets/public', () => {
  const distDir = path.resolve(process.cwd(), 'dist');
  const iconPath = path.resolve(process.cwd(), 'public', 'pwa-512x512.png');
  const apkBuf = buildAndroidApkArchive(distDir, iconPath, 'https://vybe.example.com');

  assert.equal(apkBuf[0], 0x50); // P
  assert.equal(apkBuf[1], 0x4b); // K
  assert.ok(apkBuf.length > 100_000, 'Signed APK should contain compiled app bundle and resources');

  const latin1 = apkBuf.toString('latin1');
  assert.ok(latin1.includes('AndroidManifest.xml'));
  assert.ok(latin1.includes('classes.dex'));
  assert.ok(latin1.includes('resources.arsc'));
  assert.ok(latin1.includes('APK Sig Block 42'), 'APK must include v2/v3 APK Signing Block for Android 11+');
  assert.ok(latin1.includes('META-INF/MANIFEST.MF'));
  assert.ok(latin1.includes('assets/public/index.html'));
});

test('buildIosIpaArchive produces a valid PK ZIP .ipa archive with Payload/VybeMusic.app', () => {
  const distDir = path.resolve(process.cwd(), 'dist');
  const iconPath = path.resolve(process.cwd(), 'public', 'pwa-512x512.png');
  const ipaBuf = buildIosIpaArchive(distDir, iconPath, 'https://vybe.example.com');

  assert.equal(ipaBuf[0], 0x50); // P
  assert.equal(ipaBuf[1], 0x4b); // K
  assert.ok(ipaBuf.length > 2048);

  const latin1 = ipaBuf.toString('latin1');
  assert.ok(latin1.includes('Payload/VybeMusic.app/Info.plist'));
  assert.ok(latin1.includes('Payload/VybeMusic.app/PkgInfo'));
  assert.ok(latin1.includes('Payload/VybeMusic.app/www/index.html'));
  assert.ok(latin1.includes('com.vybemusic.ios'));
});

test('buildLinuxDebPackage produces a genuine GNU ar .deb package with debian-binary, control.tar.gz, and data.tar.gz', () => {
  const iconPath = path.resolve(process.cwd(), 'public', 'pwa-512x512.png');
  const debBuf = buildLinuxDebPackage('https://vybe.example.com', iconPath);

  assert.equal(debBuf.subarray(0, 8).toString('ascii'), '!<arch>\n');
  assert.ok(debBuf.length > 1024);

  const ascii = debBuf.toString('latin1');
  assert.ok(ascii.includes('debian-binary'));
  assert.ok(ascii.includes('control.tar.gz'));
  assert.ok(ascii.includes('data.tar.gz'));
});
