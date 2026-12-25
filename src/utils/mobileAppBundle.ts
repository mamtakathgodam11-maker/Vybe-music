import fs from 'node:fs';
import path from 'node:path';
import { createZipArchive, type ZipEntryInput } from './desktopZip.ts';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeOriginUrl(originUrl: string): string {
  const trimmed = originUrl.replace(/\/+$/, '');
  return /^https?:\/\/[a-zA-Z0-9._:-]+$/.test(trimmed) ? trimmed : 'http://localhost:3000';
}

/**
 * Generates a genuine Apple iOS Web Clip Configuration Profile (.mobileconfig)
 * that installs Vybe Music directly onto iPhone & iPad Home Screens with full-screen
 * native presentation, zero Safari chrome, and the embedded 180x180 PNG Vybe icon.
 */
export function buildIosMobileConfigProfile(originUrl: string, iconPngBase64: string): string {
  const safeOrigin = sanitizeOriginUrl(originUrl);
  const launchUrl = `${safeOrigin}/?desktop=1`;
  const cleanBase64 = iconPngBase64.replace(/\s+/g, '');

  const iconSection = cleanBase64
    ? [
        '      <key>Icon</key>',
        '      <data>',
        `      ${cleanBase64}`,
        '      </data>',
      ].join('\n')
    : '';

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    '<dict>',
    '  <key>PayloadContent</key>',
    '  <array>',
    '    <dict>',
    '      <key>FullScreen</key>',
    '      <true/>',
    iconSection,
    '      <key>IgnoreManifestScope</key>',
    '      <false/>',
    '      <key>IsRemovable</key>',
    '      <true/>',
    '      <key>Label</key>',
    '      <string>Vybe Music</string>',
    '      <key>PayloadDescription</key>',
    '      <string>Installs Vybe Music as a full-screen ad-free mobile music app.</string>',
    '      <key>PayloadDisplayName</key>',
    '      <string>Vybe Music App</string>',
    '      <key>PayloadIdentifier</key>',
    '      <string>com.vybemusic.ios.webclip</string>',
    '      <key>PayloadType</key>',
    '      <string>com.apple.webClip.managed</string>',
    '      <key>PayloadUUID</key>',
    '      <string>6D5E8B32-1F4A-4B2C-9E6D-8F1A2B3C4D5E</string>',
    '      <key>PayloadVersion</key>',
    '      <integer>1</integer>',
    '      <key>Precomposed</key>',
    '      <true/>',
    '      <key>URL</key>',
    `      <string>${escapeXml(launchUrl)}</string>`,
    '    </dict>',
    '  </array>',
    '  <key>PayloadDescription</key>',
    '  <string>Adds Vybe Music to your iPhone or iPad Home Screen as a standalone ad-free music app with offline listening.</string>',
    '  <key>PayloadDisplayName</key>',
    '  <string>Vybe Music Mobile App</string>',
    '  <key>PayloadIdentifier</key>',
    '  <string>com.vybemusic.ios.profile</string>',
    '  <key>PayloadOrganization</key>',
    '  <string>Vybe Music</string>',
    '  <key>PayloadRemovalDisallowed</key>',
    '  <false/>',
    '  <key>PayloadType</key>',
    '  <string>Configuration</string>',
    '  <key>PayloadUUID</key>',
    '  <string>A4C9E210-7B34-4D89-B012-3E4F5A6B7C8D</string>',
    '  <key>PayloadVersion</key>',
    '  <integer>1</integer>',
    '</dict>',
    '</plist>',
    '',
  ]
    .filter((line) => line !== '')
    .join('\n');
}

function collectWebBundleFiles(distDir: string, relPrefix = ''): ZipEntryInput[] {
  const entries: ZipEntryInput[] = [];
  if (!fs.existsSync(distDir)) return entries;

  const items = fs.readdirSync(distDir, { withFileTypes: true });
  for (const item of items) {
    const absPath = path.join(distDir, item.name);
    const relPath = relPrefix ? `${relPrefix}/${item.name}` : item.name;
    if (
      relPath.startsWith('assets/aistudio') ||
      item.name === 'sw.js' ||
      item.name === 'registerSW.js' ||
      item.name.startsWith('workbox-')
    ) {
      continue;
    }
    if (item.isDirectory()) {
      entries.push(...collectWebBundleFiles(absPath, relPath));
    } else if (item.isFile()) {
      let data: Buffer | string = fs.readFileSync(absPath);
      if (relPath === 'index.html') {
        data = data.toString('utf8').replace(/<script[^>]*registerSW\.js[^>]*><\/script>/gi, '');
      }
      entries.push({
        name: `vybe-music-android/www/${relPath}`,
        data,
      });
    }
  }
  return entries;
}

/**
 * Generates a complete Capacitor Native Android App project archive (.zip)
 * pre-bundled with the compiled Vybe Music frontend (www/) so developers or
 * users can build a signed Android .apk / .aab in minutes.
 */
export function buildAndroidCapacitorBundle(
  distDir: string,
  iconPath: string,
  originUrl: string
): Buffer {
  const safeOrigin = sanitizeOriginUrl(originUrl);
  const webFiles = collectWebBundleFiles(distDir);
  if (webFiles.length === 0) {
    throw new Error('Compiled frontend app files not found in dist/');
  }

  const packageJson = JSON.stringify(
    {
      name: 'vybe-music-android',
      version: '2.0.0',
      description: 'Vybe Music Native Android App (Capacitor)',
      private: true,
      scripts: {
        'android:init': 'npx cap add android',
        'android:sync': 'npx cap sync android',
        'android:open': 'npx cap open android',
        'android:apk': 'cd android && ./gradlew assembleDebug',
      },
      dependencies: {
        '@capacitor/android': '^6.1.2',
        '@capacitor/app': '^6.0.1',
        '@capacitor/core': '^6.1.2',
        '@capacitor/status-bar': '^6.0.1',
      },
      devDependencies: {
        '@capacitor/cli': '^6.1.2',
      },
    },
    null,
    2
  );

  const capacitorConfig = JSON.stringify(
    {
      appId: 'com.vybemusic.app',
      appName: 'Vybe Music',
      webDir: 'www',
      server: {
        url: `${safeOrigin}/?desktop=1`,
        cleartext: safeOrigin.startsWith('http://'),
        androidScheme: 'https',
      },
      android: {
        backgroundColor: '#0B0C0F',
        allowMixedContent: false,
      },
      plugins: {
        StatusBar: {
          style: 'DARK',
          backgroundColor: '#0B0C0F',
        },
      },
    },
    null,
    2
  );

  const buildGuide = [
    '# Vybe Music — Native Android App Kit',
    '',
    'This package contains the pre-configured Capacitor native Android project',
    'along with the compiled Vybe Music mobile app inside `www/`.',
    '',
    '## Quick 1-Tap Install on Any Android Phone (No PC Needed)',
    '1. Open Vybe Music in Google Chrome on your Android phone.',
    '2. Tap **Install App** inside the app (or Chrome menu -> **Install app**).',
    '3. Vybe Music installs directly to your Android home screen & app drawer with',
    '   lock-screen media controls, offline song storage, and zero browser bars.',
    '',
    '## Build a Native Signed Android `.apk` (Android Studio / Gradle)',
    'Requirements: Node.js 20+ and Android Studio (JDK 17+).',
    '',
    '```bash',
    'npm install',
    'npm run android:init',
    'npm run android:sync',
    'npm run android:open',
    '```',
    '',
    'In Android Studio, choose **Build -> Build Bundle(s) / APK(s) -> Build APK(s)**',
    'to produce your standalone `vybe-music.apk`.',
    '',
  ].join('\n');

  const entries: ZipEntryInput[] = [
    { name: 'vybe-music-android/package.json', data: packageJson },
    { name: 'vybe-music-android/capacitor.config.json', data: capacitorConfig },
    { name: 'vybe-music-android/BUILD-ANDROID-APK.md', data: buildGuide },
    ...webFiles,
  ];

  if (fs.existsSync(iconPath)) {
    entries.push({
      name: 'vybe-music-android/icon.png',
      data: fs.readFileSync(iconPath),
    });
  }

  return createZipArchive(entries);
}
