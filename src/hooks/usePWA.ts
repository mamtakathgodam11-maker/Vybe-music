import { useCallback, useEffect, useState } from 'react';
import {
  detectUserPlatform,
  hasUserDownloadedApp,
  isDesktopSessionActive,
  isRunningInDesktopQuery,
  markAppDownloaded,
  markDesktopSession,
  type UserPlatform,
} from '../utils/platformDetect';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface VybeDesktopBridge {
  isDesktopApp?: boolean;
  platform?: string;
  version?: string;
  onMediaCommand?: (cb: (command: 'play-pause' | 'next' | 'previous') => void) => () => void;
}

declare global {
  interface Window {
    vybeDesktop?: VybeDesktopBridge;
  }
}

function detectStandaloneDisplayMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isElectronDesktop, setIsElectronDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? Boolean(window.vybeDesktop?.isDesktopApp) || window.location.hostname === 'app.vybemusic.local'
      : false
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      detectStandaloneDisplayMode() ||
      Boolean(window.vybeDesktop?.isDesktopApp) ||
      window.location.hostname === 'app.vybemusic.local' ||
      isRunningInDesktopQuery(window.location.search) ||
      isDesktopSessionActive()
    );
  });
  const [hasDownloaded, setHasDownloaded] = useState<boolean>(() =>
    typeof window !== 'undefined' ? hasUserDownloadedApp() : false
  );
  const [isIOS, setIsIOS] = useState(false);
  const [platform, setPlatform] = useState<UserPlatform>('windows');

  useEffect(() => {
    const isStandalone = detectStandaloneDisplayMode();
    const isNativeDesktop =
      Boolean(window.vybeDesktop?.isDesktopApp) || window.location.hostname === 'app.vybemusic.local';
    const isDesktopUrl = isRunningInDesktopQuery(window.location.search);
    const isDesktopSession = isDesktopSessionActive();
    const runningInsideApp = isStandalone || isNativeDesktop || isDesktopUrl || isDesktopSession;

    if (runningInsideApp) {
      markDesktopSession();
      setHasDownloaded(true);
    }

    setIsInstalled(runningInsideApp);
    setIsElectronDesktop(isNativeDesktop);

    const detected = detectUserPlatform(window.navigator.userAgent, window.navigator.platform);
    setPlatform(detected);
    setIsIOS(detected === 'ios');

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      markDesktopSession();
      setIsInstalled(true);
      setHasDownloaded(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const markDownloaded = useCallback(() => {
    markAppDownloaded();
    setHasDownloaded(true);
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      markDesktopSession();
      setIsInstalled(true);
      setHasDownloaded(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isElectronDesktop,
    hasDownloaded,
    markDownloaded,
    isIOS,
    platform,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
