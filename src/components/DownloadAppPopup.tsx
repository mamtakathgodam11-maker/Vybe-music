import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Monitor,
  Smartphone,
  Terminal,
  X,
} from 'lucide-react';
import {
  DESKTOP_DOWNLOADS,
  getRecommendedAppDownload,
  type DesktopDownloadId,
  type UserPlatform,
} from '../utils/platformDetect';

interface DownloadAppPopupProps {
  open: boolean;
  platform: UserPlatform;
  isInstallable: boolean;
  onInstallPWA: () => Promise<boolean>;
  onDownloadDesktop: (id: DesktopDownloadId) => Promise<boolean>;
  onOpenDownloadSection: () => void;
  onClose: () => void;
}

const POPUP_PLATFORMS: DesktopDownloadId[] = ['windows', 'android', 'ios', 'linux'];

export const DownloadAppPopup: React.FC<DownloadAppPopupProps> = ({
  open,
  platform,
  onDownloadDesktop,
  onOpenDownloadSection,
  onClose,
}) => {
  const recommended = getRecommendedAppDownload(platform);
  const [selectedId, setSelectedId] = useState<DesktopDownloadId>(recommended.id);
  const [downloadedId, setDownloadedId] = useState<DesktopDownloadId | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    setSelectedId(getRecommendedAppDownload(platform).id);
  }, [platform]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeSpec = DESKTOP_DOWNLOADS[selectedId];

  const handlePrimaryDownload = async () => {
    setIsDownloading(true);
    try {
      const ok = await onDownloadDesktop(activeSpec.id);
      if (ok) {
        setDownloadedId(activeSpec.id);
      }
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div
      data-testid="download-app-popup"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 animate-sketch-reveal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="download-app-popup-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="relative w-full max-w-lg rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-sketch-strong)] overflow-hidden"
        style={{ boxShadow: 'var(--brutal-shadow-modal)' }}
      >
        <div
          className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3"
          style={{
            background:
              'linear-gradient(135deg, color-mix(in srgb, var(--spotify-green) 18%, transparent) 0%, transparent 75%)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/vybe-logo.png?v=6"
              alt="Vybe Music"
              className="w-10 h-10 rounded-xl object-cover shrink-0 shadow-sm"
            />
            <div className="min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-ink)] block">
                Vybe Music · Free &amp; Ad-Free
              </span>
              <h2
                id="download-app-popup-title"
                className="font-display text-xl font-extrabold text-[var(--text-primary)] leading-tight truncate"
              >
                Get the Vybe Music App
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close download app popup"
            className="w-8 h-8 rounded-full bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6">
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Fast startup, ad-free streaming, and offline playback on Windows, Android, iOS, or Linux.
          </p>

          <div className="mt-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
              Choose platform
            </div>
            <div
              role="group"
              aria-label="App platform options"
              className="grid grid-cols-2 sm:grid-cols-4 gap-2"
            >
              {POPUP_PLATFORMS.map((id) => {
                const active = selectedId === id;
                const spec = DESKTOP_DOWNLOADS[id];
                const Icon =
                  id === 'windows' ? Monitor : id === 'linux' ? Terminal : Smartphone;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedId(id);
                      setDownloadedId(null);
                    }}
                    className={`px-2.5 py-2.5 rounded-xl border text-xs font-bold transition-all whitespace-nowrap flex items-center justify-center gap-1.5 ${
                      active
                        ? 'bg-[var(--spotify-green)] text-[var(--text-on-accent)] border-[var(--spotify-green)] shadow-md'
                        : 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{spec.title}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-3 px-3.5 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-between text-xs gap-2">
              <span className="truncate text-[var(--text-secondary)]">{activeSpec.requirements}</span>
              <span className="font-mono-tabular font-semibold text-[var(--text-primary)] shrink-0">
                {activeSpec.fileName}
              </span>
            </div>
          </div>

          {downloadedId && (
            <div className="mt-4 p-3 rounded-xl bg-[var(--pencil-green-soft)] text-[var(--accent-ink)] border border-[var(--spotify-green)]/40 text-xs flex items-center gap-2 font-bold">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Download started: {DESKTOP_DOWNLOADS[downloadedId].fileName}</span>
            </div>
          )}

          <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              type="button"
              disabled={isDownloading}
              onClick={() => void handlePrimaryDownload()}
              className="sketch-btn flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[var(--spotify-green)] text-[var(--text-on-accent)] disabled:opacity-60 text-sm font-bold whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isDownloading
                  ? 'Downloading...'
                  : `${activeSpec.ctaLabel} (${activeSpec.title})`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenDownloadSection();
              }}
              className="sketch-pill inline-flex items-center justify-center px-4 py-2.5 bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-sm font-semibold text-[var(--text-primary)] whitespace-nowrap"
            >
              All Platforms
            </button>
          </div>

          <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-end">
            <button
              type="button"
              onClick={onClose}
              className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              Continue in Web Player
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
