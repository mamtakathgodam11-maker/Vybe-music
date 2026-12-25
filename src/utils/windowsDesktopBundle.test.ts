import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  LOCAL_DESKTOP_ORIGIN,
  buildInstallVybeCmd,
  buildLaunchVybeVbs,
  buildVybeLocalServerPs1,
  buildWindowsStandaloneBundle,
} from './windowsDesktopBundle';

test('Standalone Windows desktop scripts run 100% locally with zero remote preview/AI Studio URLs', () => {
  const ps1 = buildVybeLocalServerPs1();
  const vbs = buildLaunchVybeVbs();
  const cmd = buildInstallVybeCmd();

  const combined = `${ps1}\n${vbs}\n${cmd}`.toLowerCase();
  assert.equal(combined.includes('aistudio'), false, 'Bundle must never reference aistudio');
  assert.equal(combined.includes('ais-dev'), false, 'Bundle must never reference ais-dev proxy');
  assert.equal(combined.includes('ais-pre'), false, 'Bundle must never reference ais-pre proxy');

  // Local engine implements all core Vybe Music APIs on loopback
  assert.ok(ps1.includes('127.0.0.1:'));
  assert.ok(ps1.includes('/api/health'));
  assert.ok(ps1.includes('/api/saavn/'));
  assert.ok(ps1.includes('/api/audio/proxy'));
  assert.ok(ps1.includes('/api/catalog/new-releases'));
  assert.ok(ps1.includes('/api/catalog/global-search'));
  assert.ok(ps1.includes('/api/catalog/resolve-audio'));
  assert.ok(ps1.includes('/api/soundcloud/search'));
  assert.ok(ps1.includes('/api/soundcloud/stream/'));
  assert.ok(ps1.includes('SecurityProtocolType)3072'), 'Must enable TLS 1.2 for .NET 4.x');

  // Silent VBS launcher opens isolated standalone desktop app profile on localhost
  assert.ok(vbs.includes('http://127.0.0.1:'));
  assert.ok(vbs.includes('--app='));
  assert.ok(vbs.includes('--user-data-dir='));
  assert.ok(vbs.includes('--class=VybeMusic'));

  // Installer registers Vybe Music as a real Windows Installed App
  assert.ok(cmd.includes('Uninstall\\VybeMusic'));
  assert.ok(cmd.includes('Launch-Vybe-Music.vbs'));
  assert.ok(LOCAL_DESKTOP_ORIGIN.startsWith('http://127.0.0.1:'));
});

test('buildWindowsStandaloneBundle packages complete local app + engine into a valid ZIP', () => {
  const distDir = path.resolve(process.cwd(), 'dist');
  const icoPath = path.resolve(process.cwd(), 'desktop', 'windows', 'vybe.ico');
  const zip = buildWindowsStandaloneBundle(distDir, icoPath);

  assert.equal(zip.subarray(0, 2).toString('ascii'), 'PK');
  assert.ok(zip.length > 100_000, `Expected full bundled app (>100KB), got ${zip.length}`);

  const zipStr = zip.toString('latin1');
  assert.ok(zipStr.includes('Vybe-Music-Desktop/Install-Vybe-Music.cmd'));
  assert.ok(zipStr.includes('Vybe-Music-Desktop/Uninstall-Vybe-Music.cmd'));
  assert.ok(zipStr.includes('Vybe-Music-Desktop/Launch-Vybe-Music.vbs'));
  assert.ok(zipStr.includes('Vybe-Music-Desktop/vybe-server.ps1'));
  assert.ok(zipStr.includes('Vybe-Music-Desktop/vybe.ico'));
  assert.ok(zipStr.includes('Vybe-Music-Desktop/app/index.html'));
  assert.equal(zipStr.includes('aistudio/image_'), false, 'Must exclude unrelated preview attachments');
  assert.equal(zipStr.includes('app/sw.js'), false, 'Must exclude service worker inside local desktop bundle');
});
