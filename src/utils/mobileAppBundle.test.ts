import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  buildAndroidCapacitorBundle,
  buildIosMobileConfigProfile,
} from './mobileAppBundle';

test('buildIosMobileConfigProfile generates a valid Apple iOS full-screen Web Clip plist', () => {
  const sampleBase64 = Buffer.from('fake-png-bytes').toString('base64');
  const xml = buildIosMobileConfigProfile('https://vybe-music.example.com', sampleBase64);

  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('<string>com.apple.webClip.managed</string>'));
  assert.ok(xml.includes('<key>FullScreen</key>\n      <true/>'));
  assert.ok(xml.includes('<key>Label</key>\n      <string>Vybe Music</string>'));
  assert.ok(xml.includes('<string>https://vybe-music.example.com/?desktop=1</string>'));
  assert.ok(xml.includes(sampleBase64), 'Profile must embed the base64 PNG app icon');
});

test('buildAndroidCapacitorBundle packages complete Capacitor Android APK project and compiled app', () => {
  const distDir = path.resolve(process.cwd(), 'dist');
  const iconPath = path.resolve(process.cwd(), 'public', 'pwa-512x512.png');
  const zip = buildAndroidCapacitorBundle(distDir, iconPath, 'https://vybe-music.example.com');

  assert.equal(zip.subarray(0, 2).toString('ascii'), 'PK');
  assert.ok(zip.length > 100_000, `Expected full Android Capacitor kit (>100KB), got ${zip.length}`);

  const raw = zip.toString('latin1');
  assert.ok(raw.includes('vybe-music-android/package.json'));
  assert.ok(raw.includes('vybe-music-android/capacitor.config.json'));
  assert.ok(raw.includes('vybe-music-android/BUILD-ANDROID-APK.md'));
  assert.ok(raw.includes('vybe-music-android/icon.png'));
  assert.ok(raw.includes('vybe-music-android/www/index.html'));
  assert.equal(raw.includes('assets/aistudio'), false, 'Must exclude preview attachments');
  assert.equal(raw.includes('www/sw.js'), false, 'Must exclude web SW inside native Capacitor bundle');
});
