import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DESKTOP_DOWNLOADS,
  detectUserPlatform,
  getRecommendedAppDownload,
  getRecommendedDesktopDownload,
  isRunningInDesktopQuery,
  shouldShowDownloadPopup,
  validateDownloadedBinary,
} from './platformDetect';

test('detectUserPlatform identifies Windows, macOS, Linux, Android, and iOS accurately', () => {
  assert.equal(
    detectUserPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'),
    'windows'
  );
  assert.equal(
    detectUserPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15'),
    'macos'
  );
  assert.equal(
    detectUserPlatform('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36'),
    'linux'
  );
  assert.equal(
    detectUserPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36'),
    'android'
  );
  assert.equal(
    detectUserPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)'),
    'ios'
  );
});

test('DESKTOP_DOWNLOADS exposes only the 4 requested formats: Windows .exe, Android .apk, iOS .ipa, Linux .deb', () => {
  assert.deepEqual(Object.keys(DESKTOP_DOWNLOADS).sort(), ['android', 'ios', 'linux', 'windows']);
  assert.equal(DESKTOP_DOWNLOADS.windows.fileName, 'VybeMusic-Windows.exe');
  assert.equal(DESKTOP_DOWNLOADS.android.fileName, 'VybeMusic-Android.apk');
  assert.equal(DESKTOP_DOWNLOADS.ios.fileName, 'VybeMusic-iOS.ipa');
  assert.equal(DESKTOP_DOWNLOADS.linux.fileName, 'vybe-music_1.0.0_all.deb');
});

test('validateDownloadedBinary accepts valid .exe, .apk, .ipa, and .deb binaries and rejects HTML or corrupt payloads', () => {
  const validExe = new Uint8Array(8192);
  validExe[0] = 0x4d; // M
  validExe[1] = 0x5a; // Z
  assert.equal(validateDownloadedBinary('VybeMusic-Windows.exe', validExe, 'application/octet-stream').ok, true);

  const htmlBytes = new TextEncoder().encode('<!DOCTYPE html><html><body>Sign in</body></html>');
  assert.equal(validateDownloadedBinary('VybeMusic-Windows.exe', htmlBytes, 'text/html').ok, false);
  assert.equal(validateDownloadedBinary('VybeMusic-Windows.exe', htmlBytes, 'application/octet-stream').ok, false);
  assert.equal(validateDownloadedBinary('VybeMusic-Windows.exe', new Uint8Array([0x4d, 0x5a]), 'application/octet-stream').ok, false);

  const validZipPkg = new Uint8Array(256);
  validZipPkg[0] = 0x50; // P
  validZipPkg[1] = 0x4b; // K
  assert.equal(validateDownloadedBinary('VybeMusic-Android.apk', validZipPkg, 'application/vnd.android.package-archive').ok, true);
  assert.equal(validateDownloadedBinary('VybeMusic-Android.apk', htmlBytes, 'application/vnd.android.package-archive').ok, false);
  assert.equal(validateDownloadedBinary('VybeMusic-iOS.ipa', validZipPkg, 'application/octet-stream').ok, true);
  assert.equal(validateDownloadedBinary('VybeMusic-iOS.ipa', htmlBytes, 'application/octet-stream').ok, false);

  const validDeb = new Uint8Array(256);
  const arMagic = new TextEncoder().encode('!<arch>\n');
  validDeb.set(arMagic, 0);
  assert.equal(validateDownloadedBinary('vybe-music_1.0.0_all.deb', validDeb, 'application/vnd.debian.binary-package').ok, true);
  assert.equal(validateDownloadedBinary('vybe-music_1.0.0_all.deb', htmlBytes, 'application/vnd.debian.binary-package').ok, false);
});

test('getRecommendedDesktopDownload and getRecommendedAppDownload map platforms to exact formats', () => {
  assert.equal(getRecommendedDesktopDownload('windows').id, 'windows');
  assert.equal(getRecommendedDesktopDownload('linux').id, 'linux');

  assert.equal(getRecommendedAppDownload('windows').id, 'windows');
  assert.equal(getRecommendedAppDownload('android').id, 'android');
  assert.equal(getRecommendedAppDownload('ios').id, 'ios');
  assert.equal(getRecommendedAppDownload('linux').id, 'linux');
});

test('shouldShowDownloadPopup shows for first-time web visitor and suppresses once downloaded or inside app', () => {
  assert.equal(
    shouldShowDownloadPopup({
      isInstalledPwa: false,
      isElectronDesktop: false,
      isDesktopSession: false,
      hasDownloadedApp: false,
      searchParams: '',
    }),
    true
  );
  assert.equal(
    shouldShowDownloadPopup({
      isInstalledPwa: false,
      isElectronDesktop: false,
      isDesktopSession: false,
      hasDownloadedApp: true,
      searchParams: '',
    }),
    false
  );
  assert.equal(
    shouldShowDownloadPopup({
      isInstalledPwa: false,
      isElectronDesktop: false,
      isDesktopSession: true,
      hasDownloadedApp: false,
      searchParams: '',
    }),
    false
  );
  assert.equal(
    shouldShowDownloadPopup({
      isInstalledPwa: true,
      isElectronDesktop: false,
      searchParams: '',
    }),
    false
  );
  assert.equal(
    shouldShowDownloadPopup({
      isInstalledPwa: false,
      isElectronDesktop: true,
      searchParams: '',
    }),
    false
  );
  assert.equal(
    shouldShowDownloadPopup({
      isInstalledPwa: false,
      isElectronDesktop: false,
      searchParams: '?desktop=1',
    }),
    false
  );
  assert.equal(isRunningInDesktopQuery('?desktop=1'), true);
  assert.equal(isRunningInDesktopQuery('?installed=1'), true);
  assert.equal(isRunningInDesktopQuery(''), false);
});
