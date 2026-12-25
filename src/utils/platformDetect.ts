export type UserPlatform = 'windows' | 'macos' | 'linux' | 'android' | 'ios';
export type DesktopDownloadId = 'windows' | 'android' | 'ios' | 'linux';

export const APP_DOWNLOADED_STORAGE_KEY = 'vybe_app_downloaded_v1';
export const DESKTOP_SESSION_STORAGE_KEY = 'vybe_desktop_session_v1';

export interface DesktopDownloadSpec {
  id: DesktopDownloadId;
  osLabel: string;
  title: string;
  subtitle: string;
  requirements: string;
  fileName: string;
  downloadUrl: string;
  ctaLabel: string;
  installSteps: string[];
}

export const DESKTOP_DOWNLOADS: Record<DesktopDownloadId, DesktopDownloadSpec> = {
  windows: {
    id: 'windows',
    osLabel: 'Windows',
    title: 'Windows',
    subtitle: 'Full native Windows Setup Wizard — installs Vybe Music.exe locally inside a Vybe Music folder (not a browser tab).',
    requirements: 'Windows 10 / 11 · Local App Setup (.exe)',
    fileName: 'VybeMusic-Windows.exe',
    downloadUrl: '/api/download/app/windows',
    ctaLabel: 'Download .exe',
    installSteps: [
      'Run VybeMusic-Windows.exe to open the Vybe Music Setup Wizard.',
      'Choose your installation path (Browse...) — files install locally inside a Vybe Music folder.',
      'Click Finish to launch the native Vybe Music desktop app (open file location anytime to view local app files inside Vybe Music).',
    ],
  },
  android: {
    id: 'android',
    osLabel: 'Android',
    title: 'Android',
    subtitle: 'Vybe Music Android app package with ad-free streaming and offline playback.',
    requirements: 'Android 8.0+ · .apk',
    fileName: 'VybeMusic-Android.apk',
    downloadUrl: '/api/download/app/android',
    ctaLabel: 'Download .apk',
    installSteps: [
      'Tap VybeMusic-Android.apk in your Downloads folder to install.',
      'Allow installation from your browser if prompted, then open Vybe Music.',
    ],
  },
  ios: {
    id: 'ios',
    osLabel: 'iOS',
    title: 'iOS',
    subtitle: 'Vybe Music app package for iPhone and iPad.',
    requirements: 'iOS 15+ / iPadOS 15+ · .ipa',
    fileName: 'VybeMusic-iOS.ipa',
    downloadUrl: '/api/download/app/ios',
    ctaLabel: 'Download .ipa',
    installSteps: [
      'Save VybeMusic-iOS.ipa to your device or computer.',
      'Install VybeMusic-iOS.ipa onto your iPhone or iPad using your preferred iOS installer.',
      'Open Vybe Music from your Home Screen.',
    ],
  },
  linux: {
    id: 'linux',
    osLabel: 'Linux',
    title: 'Linux',
    subtitle: 'Debian and Ubuntu package for native Linux installation.',
    requirements: 'Ubuntu / Debian · .deb',
    fileName: 'vybe-music_1.0.0_all.deb',
    downloadUrl: '/api/download/app/linux',
    ctaLabel: 'Download .deb',
    installSteps: [
      'Run sudo apt install ./vybe-music_1.0.0_all.deb in your terminal (or double-click in Software Center).',
      'Open Vybe Music from your Applications menu.',
    ],
  },
};

export interface BinaryValidationResult {
  ok: boolean;
  reason?: string;
}

/**
 * Verifies magic bytes and MIME type of a downloaded app binary before
 * saving to disk so a cached HTML/error response can never be saved as a corrupt file.
 */
export function validateDownloadedBinary(
  fileName: string,
  bytes: Uint8Array,
  contentType = ''
): BinaryValidationResult {
  const lowerName = fileName.toLowerCase();
  const lowerType = contentType.toLowerCase();

  if (lowerType.includes('text/html') || lowerType.includes('application/json')) {
    return { ok: false, reason: 'Unexpected non-installer response from server' };
  }

  // Reject HTML payloads even if Content-Type was omitted or generic
  if (bytes.length >= 9) {
    const head = String.fromCharCode(...bytes.slice(0, 15)).trimStart().toLowerCase();
    if (head.startsWith('<!doctype') || head.startsWith('<html')) {
      return { ok: false, reason: 'Received web page instead of installer file' };
    }
  }

  if (lowerName.endsWith('.exe')) {
    if (bytes.length < 4096 || bytes[0] !== 0x4d || bytes[1] !== 0x5a) {
      return { ok: false, reason: 'Installer binary failed MZ header check' };
    }
    return { ok: true };
  }

  if (lowerName.endsWith('.apk') || lowerName.endsWith('.ipa') || lowerName.endsWith('.zip')) {
    if (bytes.length < 64 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
      return { ok: false, reason: 'Archive failed PK header check' };
    }
    return { ok: true };
  }

  if (lowerName.endsWith('.deb')) {
    const magic = String.fromCharCode(...bytes.slice(0, 8));
    if (bytes.length < 128 || magic !== '!<arch>\n') {
      return { ok: false, reason: 'Debian package failed ar header check' };
    }
    return { ok: true };
  }

  return bytes.length > 0 ? { ok: true } : { ok: false, reason: 'Downloaded file is empty' };
}

export function detectUserPlatform(userAgent = '', platform = ''): UserPlatform {
  const ua = userAgent.toLowerCase();
  const plat = platform.toLowerCase();

  if (/iphone|ipad|ipod/.test(ua) || (plat === 'macintel' && ua.includes('mobile'))) {
    return 'ios';
  }
  if (/android/.test(ua)) {
    return 'android';
  }
  if (/win/.test(ua) || /win/.test(plat)) {
    return 'windows';
  }
  if (/mac|darwin/.test(ua) || /mac/.test(plat)) {
    return 'macos';
  }
  return 'linux';
}

export function getRecommendedDesktopDownload(platform: UserPlatform): DesktopDownloadSpec {
  if (platform === 'linux') return DESKTOP_DOWNLOADS.linux;
  return DESKTOP_DOWNLOADS.windows;
}

export function getRecommendedAppDownload(platform: UserPlatform): DesktopDownloadSpec {
  if (platform === 'android') return DESKTOP_DOWNLOADS.android;
  if (platform === 'ios') return DESKTOP_DOWNLOADS.ios;
  if (platform === 'linux') return DESKTOP_DOWNLOADS.linux;
  return DESKTOP_DOWNLOADS.windows;
}

export function hasUserDownloadedApp(): boolean {
  try {
    return window.localStorage.getItem(APP_DOWNLOADED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markAppDownloaded(): void {
  try {
    window.localStorage.setItem(APP_DOWNLOADED_STORAGE_KEY, '1');
  } catch {
    // Ignore storage restriction
  }
}

export function isDesktopSessionActive(): boolean {
  try {
    return window.sessionStorage.getItem(DESKTOP_SESSION_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markDesktopSession(): void {
  try {
    window.sessionStorage.setItem(DESKTOP_SESSION_STORAGE_KEY, '1');
    window.localStorage.setItem(APP_DOWNLOADED_STORAGE_KEY, '1');
  } catch {
    // Ignore storage restriction
  }
}

export function isRunningInDesktopQuery(searchParams: string): boolean {
  const params = new URLSearchParams(searchParams);
  return params.get('desktop') === '1' || params.get('installed') === '1';
}

export function shouldShowDownloadPopup(options: {
  isInstalledPwa: boolean;
  isElectronDesktop: boolean;
  isDesktopSession?: boolean;
  hasDownloadedApp?: boolean;
  searchParams: string;
}): boolean {
  if (
    options.isInstalledPwa ||
    options.isElectronDesktop ||
    options.isDesktopSession ||
    options.hasDownloadedApp
  ) {
    return false;
  }
  const params = new URLSearchParams(options.searchParams);
  if (
    params.get('desktop') === '1' ||
    params.get('installed') === '1' ||
    params.get('nopopup') === '1' ||
    params.get('autostart') === '1'
  ) {
    return false;
  }
  return true;
}
