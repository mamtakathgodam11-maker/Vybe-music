import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LocateFixed, Mic2, Search } from 'lucide-react';
import { findActiveLyricIndex, type TrackLyricsPayload } from '../utils/syncedLyrics';
import { formatTime } from '../utils/playerLogic';

interface SyncedLyricsListProps {
  payload: TrackLyricsPayload | null;
  loading: boolean;
  currentTime: number;
  onSeek: (timeSec: number) => void;
  variant?: 'standard' | 'compact' | 'cinema';
  trackTitle?: string;
  onOpenLyricsSearch?: () => void;
}

function getScrollParent(el: HTMLElement | null): HTMLElement | null {
  let node: HTMLElement | null = el?.parentElement ?? null;
  while (node) {
    if (node.dataset.lyricsScrollContainer === 'true') return node;
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

export const SyncedLyricsList: React.FC<SyncedLyricsListProps> = ({
  payload,
  loading,
  currentTime,
  onSeek,
  variant = 'standard',
  trackTitle,
  onOpenLyricsSearch,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const hasInitialScrolledRef = useRef(false);
  const [autoFollow, setAutoFollow] = useState(true);
  const pauseTimerRef = useRef<number | null>(null);

  const isSynced = Boolean(payload?.isSynced && payload.syncedLines.length > 0);
  const syncedLines = payload?.syncedLines ?? [];
  const plainLines = payload?.plainLines ?? [];

  const activeIndex = useMemo(
    () => (isSynced ? findActiveLyricIndex(syncedLines, currentTime) : -1),
    [isSynced, syncedLines, currentTime]
  );

  // Reset scroll follow when lyrics change
  useEffect(() => {
    setAutoFollow(true);
    hasInitialScrolledRef.current = false;
    lineRefs.current = [];
  }, [payload]);

  useEffect(() => {
    return () => {
      if (pauseTimerRef.current !== null) window.clearTimeout(pauseTimerRef.current);
    };
  }, []);

  const scrollLineToCenter = (index: number, instant: boolean) => {
    const target = lineRefs.current[index];
    if (!target) return;
    const container = getScrollParent(target);
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const behavior: ScrollBehavior = instant || prefersReduced ? 'auto' : 'smooth';

    if (container) {
      const containerRect = container.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const targetCenterOffset =
        targetRect.top - containerRect.top + container.scrollTop - container.clientHeight / 2 + targetRect.height / 2;
      container.scrollTo({
        top: Math.max(0, targetCenterOffset),
        behavior,
      });
    } else {
      target.scrollIntoView({ behavior, block: 'center', inline: 'nearest' });
    }
  };

  // Center the active synced lyric line immediately on first appearance, then smoothly on changes
  useEffect(() => {
    if (!isSynced || !autoFollow || activeIndex < 0) return;
    const isInitial = !hasInitialScrolledRef.current;
    const rafId = window.requestAnimationFrame(() => {
      scrollLineToCenter(activeIndex, isInitial);
      hasInitialScrolledRef.current = true;
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [activeIndex, isSynced, autoFollow, payload]);

  const handleManualBrowse = () => {
    if (!isSynced) return;
    setAutoFollow(false);
    if (pauseTimerRef.current !== null) window.clearTimeout(pauseTimerRef.current);
    pauseTimerRef.current = window.setTimeout(() => {
      setAutoFollow(true);
    }, 6500);
  };

  const handleSyncNow = () => {
    if (pauseTimerRef.current !== null) window.clearTimeout(pauseTimerRef.current);
    setAutoFollow(true);
    if (activeIndex >= 0) {
      scrollLineToCenter(activeIndex, false);
    }
  };

  if (loading) {
    const widths = ['w-4/5', 'w-3/5', 'w-11/12', 'w-2/3', 'w-5/6', 'w-1/2', 'w-3/4'];
    return (
      <div
        className={`space-y-4 ${variant === 'cinema' ? 'max-w-3xl mx-auto py-8' : 'py-4'}`}
        aria-busy="true"
        aria-label="Loading lyrics"
      >
        {widths.map((w, i) => (
          <div
            key={i}
            className={`${
              variant === 'compact' ? 'h-5' : variant === 'cinema' ? 'h-10' : 'h-8'
            } rounded-md bg-[var(--bg-elevated)] animate-pulse ${w} ${
              variant === 'cinema' ? 'mx-auto' : ''
            }`}
          />
        ))}
      </div>
    );
  }

  if (isSynced) {
    const sizeClass =
      variant === 'cinema'
        ? 'text-2xl sm:text-3xl md:text-4xl lg:text-[2.6rem] leading-[1.32] text-center'
        : variant === 'compact'
          ? 'text-lg sm:text-xl leading-[1.4] text-left'
          : 'text-2xl sm:text-3xl md:text-[2.15rem] leading-[1.36] text-left';

    const spaceClass =
      variant === 'cinema'
        ? 'space-y-5 md:space-y-6 py-10 max-w-4xl mx-auto px-2'
        : variant === 'compact'
          ? 'space-y-3 py-6'
          : 'space-y-4 md:space-y-5 py-4 max-w-3xl';

    return (
      <div
        ref={rootRef}
        className="relative"
        onWheel={handleManualBrowse}
        onTouchMove={handleManualBrowse}
        data-testid="synced-lyrics-list"
      >
        {!autoFollow && (
          <div className="sticky top-2 z-10 flex justify-end mb-2 pointer-events-none">
            <button
              type="button"
              onClick={handleSyncNow}
              className="pointer-events-auto sketch-pill inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold bg-[var(--spotify-green)] text-[var(--text-on-accent)] shadow-md transition-transform duration-150 hover:scale-[1.03] active:scale-[0.98]"
            >
              <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sync</span>
            </button>
          </div>
        )}

        <div className={spaceClass} role="list" aria-label="Time-synced lyrics">
          {syncedLines.map((line, i) => {
            const isActive = i === activeIndex;
            const isPast = activeIndex >= 0 && i < activeIndex;
            return (
              <button
                key={`${line.timeSec}-${i}`}
                ref={(el) => {
                  lineRefs.current[i] = el;
                }}
                type="button"
                role="listitem"
                aria-current={isActive ? 'true' : undefined}
                data-active={isActive ? 'true' : 'false'}
                onClick={() => {
                  onSeek(line.timeSec);
                  setAutoFollow(true);
                  if (pauseTimerRef.current !== null) window.clearTimeout(pauseTimerRef.current);
                }}
                title={`Jump to ${formatTime(line.timeSec)}`}
                className={`group block w-full font-display font-extrabold tracking-tight rounded-lg px-2 py-1 transition-[opacity,transform,color] duration-200 focus-visible:outline-2 focus-visible:outline-[var(--spotify-green)] cursor-pointer ${sizeClass} ${
                  variant === 'cinema' ? 'origin-center' : 'origin-left'
                } ${
                  isActive
                    ? 'text-[var(--text-primary)] opacity-100 scale-[1.02]'
                    : isPast
                      ? 'text-[var(--text-secondary)] opacity-45 hover:opacity-85 hover:text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] opacity-65 hover:opacity-95 hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="inline-block">{line.text}</span>
                {variant !== 'compact' && (
                  <span className="ml-2.5 align-middle font-mono-tabular text-[11px] font-medium text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                    {formatTime(line.timeSec)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (plainLines.length > 0) {
    const plainSizeClass =
      variant === 'cinema'
        ? 'text-xl sm:text-2xl md:text-3xl leading-[1.45] text-center max-w-3xl mx-auto'
        : variant === 'compact'
          ? 'text-base sm:text-lg leading-[1.5] text-left'
          : 'text-xl sm:text-2xl md:text-[1.85rem] leading-[1.48] text-left max-w-3xl';

    return (
      <div
        className={`${variant === 'cinema' ? 'py-8 space-y-4' : 'py-2 space-y-3.5'} font-display font-bold text-[var(--text-primary)]`}
        data-testid="plain-lyrics-list"
      >
        <p
          className={`text-xs font-sans font-medium text-[var(--text-secondary)] mb-4 ${
            variant === 'cinema' ? 'text-center' : ''
          }`}
        >
          Lyrics · Live line sync isn&apos;t available for this version yet.
        </p>
        {plainLines.map((line, i) => (
          <p key={`${i}-${line.slice(0, 12)}`} className={plainSizeClass}>
            {line}
          </p>
        ))}
      </div>
    );
  }

  return (
    <div
      className={`py-10 space-y-3 ${
        variant === 'cinema' ? 'text-center max-w-lg mx-auto' : 'max-w-lg'
      }`}
      data-testid="empty-lyrics-state"
    >
      <div
        className={`w-11 h-11 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--spotify-green)] ${
          variant === 'cinema' ? 'mx-auto' : ''
        }`}
      >
        <Mic2 className="w-5 h-5" aria-hidden="true" />
      </div>
      <h3 className="font-display text-2xl font-extrabold text-[var(--text-primary)]">
        Lyrics aren&apos;t available yet
      </h3>
      <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
        We couldn&apos;t find verified lyrics for{' '}
        {trackTitle ? <>&ldquo;{trackTitle}&rdquo;</> : 'this track'}. You can still enjoy full-length ad-free playback or search by a line you remember.
      </p>
      {onOpenLyricsSearch && (
        <button
          type="button"
          onClick={onOpenLyricsSearch}
          className="sketch-btn inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-[var(--spotify-green)] text-[var(--text-on-accent)] mt-2"
        >
          <Search className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Find a song by lyrics</span>
        </button>
      )}
    </div>
  );
};
