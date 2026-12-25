import React, { useEffect, useState } from 'react';

interface SplashOverlayProps {
  skipImmediately?: boolean;
}

export const SplashOverlay: React.FC<SplashOverlayProps> = ({ skipImmediately = false }) => {
  const [visible, setVisible] = useState<boolean>(() => {
    if (skipImmediately || typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' || params.get('nopopup') === '1') return false;
    try {
      if (window.sessionStorage.getItem('vybe_splash_seen') === '1') return false;
    } catch {
      // Ignore sessionStorage errors
    }
    return true;
  });
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!visible) return;
    try {
      window.sessionStorage.setItem('vybe_splash_seen', '1');
    } catch {
      // Ignore
    }
    const fadeTimer = window.setTimeout(() => setFading(true), 460);
    const hideTimer = window.setTimeout(() => setVisible(false), 720);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-label="Opening Vybe Music"
      onClick={() => setVisible(false)}
      className={`fixed inset-0 z-[70] flex flex-col items-center justify-center bg-[var(--bg-canvas)] cursor-pointer transition-opacity duration-200 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="w-20 h-20 rounded-2xl overflow-hidden shadow-xl border border-[var(--border-subtle)]">
          <img
            src="/vybe-logo.png?v=6"
            alt="Vybe Music"
            className="w-full h-full object-cover block"
          />
        </div>
        <div className="font-display text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">
          Vybe Music
        </div>
      </div>
    </div>
  );
};
