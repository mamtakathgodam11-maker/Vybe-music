import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Monitor,
  RotateCcw,
  Smartphone,
  Terminal,
} from 'lucide-react';
import {
  DESKTOP_DOWNLOADS,
  getRecommendedAppDownload,
  type DesktopDownloadId,
  type UserPlatform,
} from '../../utils/platformDetect';

interface DownloadViewProps {
  platform: UserPlatform;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onInstallPWA: () => Promise<boolean>;
  onDownloadDesktop: (id: DesktopDownloadId) => Promise<boolean>;
}

const PLATFORM_ORDER: DesktopDownloadId[] = ['windows', 'android', 'ios', 'linux'];

const CARD_SOFT: Record<DesktopDownloadId, { bg: string; color: string }> = {
  windows: { bg: 'var(--pencil-cyan-soft)', color: 'var(--pencil-cyan)' },
  android: { bg: 'var(--pencil-green-soft)', color: 'var(--spotify-green)' },
  ios: { bg: 'var(--pencil-pink-soft)', color: 'var(--pencil-pink)' },
  linux: { bg: 'var(--pencil-yellow-soft)', color: 'var(--pencil-yellow)' },
};

export const DownloadView: React.FC<DownloadViewProps> = ({
  platform,
  isInstalled,
  onDownloadDesktop,
}) => {
  const recommended = getRecommendedAppDownload(platform);
  const [recentDownload, setRecentDownload] = useState<DesktopDownloadId | null>(null);
  const [downloadingId, setDownloadingId] = useState<DesktopDownloadId | null>(null);

  const handleDownload = async (id: DesktopDownloadId) => {
    setDownloadingId(id);
    try {
      const ok = await onDownloadDesktop(id);
      if (ok) {
        setRecentDownload(id);
      }
    } finally {
      setDownloadingId(null);
    }
  };

  const activeDownloadedSpec = recentDownload ? DESKTOP_DOWNLOADS[recentDownload] : null;

  return (
    <div className="space-y-8 pb-16 animate-sketch-reveal">
      {/* Spotify-Styled Download Hero */}
      <section
        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-6 md:p-10"
        style={{
          backgroundImage:
            'linear-gradient(125deg, color-mix(in srgb, var(--spotify-green) 18%, transparent) 0%, transparent 60%)',
        }}
      >
        <div className="max-w-2xl">
          <div className="flex items-center gap-4">
            <img
              src="/vybe-logo.png?v=6"
              alt="Vybe Music"
              className="w-16 h-16 rounded-2xl object-cover shadow-lg shrink-0"
            />
            <div className="min-w-0">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--spotify-green)]">
                Vybe Music · Free &amp; Ad-Free
              </span>
              <h1 className="mt-1 font-display text-3xl md:text-5xl font-extrabold tracking-tight text-[var(--text-primary)] leading-tight">
                Download Vybe Music
              </h1>
            </div>
          </div>
          <p className="mt-4 text-sm md:text-base text-[var(--text-secondary)] leading-relaxed">
            Choose your platform below to download Vybe Music directly for desktop or mobile.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={downloadingId !== null}
              onClick={() => void handleDownload(recommended.id)}
              className="sketch-btn inline-flex items-center gap-2 px-6 py-3 bg-[var(--spotify-green)] text-sm font-bold text-[var(--text-on-accent)] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {downloadingId === recommended.id
                  ? 'Downloading...'
                  : `${recommended.ctaLabel} for ${recommended.title}`}
              </span>
            </button>
          </div>

          <div className="mt-3 text-xs text-[var(--text-muted)] font-mono-tabular">
            {isInstalled
              ? 'Vybe Music is currently running as an installed app.'
              : recommended.fileName}
          </div>
        </div>
      </section>

      {/* Download Started Confirmation */}
      {activeDownloadedSpec && (
        <section
          role="status"
          data-testid="download-instructions-banner"
          className="spotify-panel bg-[var(--pencil-green-soft)] border-[var(--spotify-green)]/40 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[var(--spotify-green)]" aria-hidden="true" />
              <span>Download started: {activeDownloadedSpec.fileName}</span>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              {activeDownloadedSpec.installSteps[0]}
            </p>
          </div>
          <button
            type="button"
            disabled={downloadingId !== null}
            onClick={() => void handleDownload(activeDownloadedSpec.id)}
            className="sketch-btn inline-flex items-center gap-2 px-4 py-2 bg-[var(--spotify-green)] text-xs font-bold text-[var(--text-on-accent)] disabled:opacity-60 whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Download Again</span>
          </button>
        </section>
      )}

      {/* 4 Direct Platform Cards — Windows (.exe), Android (.apk), iOS (.ipa), Linux (.deb) ONLY */}
      <section aria-labelledby="platform-downloads-heading">
        <h2
          id="platform-downloads-heading"
          className="font-display text-2xl font-bold text-[var(--text-primary)] mb-4"
        >
          Select Your Platform
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {PLATFORM_ORDER.map((id) => {
            const spec = DESKTOP_DOWNLOADS[id];
            const isRecommended = recommended.id === id;
            const Icon =
              id === 'windows' ? Monitor : id === 'linux' ? Terminal : Smartphone;

            return (
              <div
                key={id}
                data-testid={`download-card-${id}`}
                className="spotify-card p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="w-11 h-11 rounded-lg flex items-center justify-center"
                      style={{
                        backgroundColor: CARD_SOFT[id].bg,
                        color: CARD_SOFT[id].color,
                      }}
                    >
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    {isRecommended && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[var(--pencil-green-soft)] text-[var(--spotify-green)] text-[11px] font-bold">
                        Recommended
                      </span>
                    )}
                  </div>

                  <h3 className="mt-4 font-display text-xl font-bold text-[var(--text-primary)]">
                    {spec.title}
                  </h3>
                  <div className="mt-1 font-mono-tabular text-[11px] text-[var(--text-muted)]">
                    {spec.requirements}
                  </div>
                  <p className="mt-2.5 text-sm text-[var(--text-secondary)] leading-relaxed">
                    {spec.subtitle}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
                  <button
                    type="button"
                    disabled={downloadingId !== null}
                    onClick={() => void handleDownload(id)}
                    aria-label={`${spec.ctaLabel} for ${spec.title}`}
                    className="sketch-btn w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold bg-[var(--spotify-green)] text-[var(--text-on-accent)] whitespace-nowrap disabled:opacity-60"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{downloadingId === id ? 'Downloading...' : spec.ctaLabel}</span>
                  </button>
                  <div className="text-[11px] text-[var(--text-muted)] font-mono-tabular text-center truncate">
                    {spec.fileName}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
