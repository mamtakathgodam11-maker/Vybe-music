import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, X } from 'lucide-react';
import type { Track } from '../types/music';
import { CoverArt } from './CoverArt';
import { SketchPauseIcon, SketchPlayIcon } from './SketchIcons';
import { formatTime } from '../utils/playerLogic';
import { fetchSongLyrics } from '../services/musicCatalogApi';

interface NowPlayingPanelProps {
  open: boolean;
  currentTrack: Track | null;
  isPlaying: boolean;
  queue: Track[];
  currentIndex: number;
  downloadedIds: ReadonlySet<string>;
  onClose: () => void;
  onSelectQueueIndex: (idx: number) => void;
  onRemoveQueueIndex: (idx: number) => void;
  onTogglePlay: () => void;
  onToggleDownload: (track: Track) => void;
}

export const NowPlayingPanel: React.FC<NowPlayingPanelProps> = ({
  open,
  currentTrack,
  isPlaying,
  queue,
  currentIndex,
  downloadedIds,
  onClose,
  onSelectQueueIndex,
  onRemoveQueueIndex,
  onTogglePlay,
  onToggleDownload,
}) => {
  const [tab, setTab] = useState<'queue' | 'lyrics'>('queue');
  const [liveLyrics, setLiveLyrics] = useState<string[] | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);

  useEffect(() => {
    if (!open || tab !== 'lyrics' || !currentTrack) return;
    if (currentTrack.lyrics && currentTrack.lyrics.length > 0) {
      setLiveLyrics(currentTrack.lyrics);
      setLyricsLoading(false);
      return;
    }
    if (!currentTrack.id.startsWith('saavn-')) {
      setLiveLyrics(null);
      return;
    }
    const controller = new AbortController();
    setLyricsLoading(true);
    fetchSongLyrics(currentTrack.id, controller.signal)
      .then((lines) => setLiveLyrics(lines))
      .catch(() => setLiveLyrics(null))
      .finally(() => setLyricsLoading(false));

    return () => controller.abort();
  }, [open, tab, currentTrack]);

  if (!open) return null;

  const upNext = queue
    .map((track, idx) => ({ track, idx }))
    .filter(({ idx }) => idx > currentIndex);

  return (
    <aside
      aria-label="Queue and now playing"
      data-testid="queue-panel"
      className="fixed inset-0 z-40 md:static md:inset-auto md:w-80 lg:w-88 shrink-0 spotify-panel flex flex-col h-full transition-colors duration-200 overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab('queue')}
            className={`sketch-pill px-3 py-1 text-xs font-bold whitespace-nowrap ${
              tab === 'queue'
                ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Queue
          </button>
          <button
            type="button"
            onClick={() => setTab('lyrics')}
            className={`sketch-pill px-3 py-1 text-xs font-bold whitespace-nowrap ${
              tab === 'lyrics'
                ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Lyrics
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close queue panel"
          className="w-8 h-8 rounded-full hover:bg-[var(--bg-surface-hover)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {currentTrack ? (
          <div>
            <div className="text-xs font-bold text-[var(--text-secondary)] mb-2">
              Now playing
            </div>
            <div className="rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] p-3.5">
              <CoverArt
                src={currentTrack.coverUrl}
                alt={`${currentTrack.title} cover art`}
                scaleCrop={currentTrack.coverScale}
                accentHex={currentTrack.accentHex}
                size="lg"
                className="w-full aspect-square rounded-lg"
              />
              <div className="mt-3.5 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-display text-lg font-bold text-[var(--text-primary)] truncate leading-tight">
                    {currentTrack.title}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                    {currentTrack.artist} · {currentTrack.album}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pause current song' : 'Play current song'}
                  className="sketch-btn w-9 h-9 bg-[var(--spotify-green)] text-[var(--text-on-accent)] flex items-center justify-center shrink-0"
                >
                  {isPlaying ? (
                    <SketchPauseIcon className="w-4 h-4" />
                  ) : (
                    <SketchPlayIcon className="w-4 h-4 translate-x-[1px]" />
                  )}
                </button>
              </div>

              <div className="mt-3 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>
                  {currentTrack.genre} · {currentTrack.year}
                </span>
                <button
                  type="button"
                  onClick={() => onToggleDownload(currentTrack)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] hover:text-[var(--spotify-green)]"
                >
                  {downloadedIds.has(currentTrack.id) ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--spotify-green)]" aria-hidden="true" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Save offline</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-[var(--bg-surface-2)] p-6 text-center text-sm text-[var(--text-secondary)]">
            Nothing playing yet. Choose any track to start listening.
          </div>
        )}

        {tab === 'queue' ? (
          <div>
            <div className="text-xs font-bold text-[var(--text-secondary)] mb-2">
              Next up ({upNext.length})
            </div>

            {upNext.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-3">
                No upcoming tracks in the queue.
              </p>
            ) : (
              <div className="space-y-1">
                {upNext.map(({ track, idx }) => (
                  <div
                    key={`${track.id}-${idx}`}
                    className="group flex items-center gap-2.5 p-2 rounded-lg hover:bg-[var(--bg-surface-hover)] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectQueueIndex(idx)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      <CoverArt
                        src={track.coverUrl}
                        alt={`${track.title} cover`}
                        scaleCrop={track.coverScale}
                        accentHex={track.accentHex}
                        size="sm"
                        className="w-9 h-9 rounded-md shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                          {track.title}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] truncate">
                          {track.artist}
                        </div>
                      </div>
                    </button>
                    <span className="font-mono-tabular text-[11px] text-[var(--text-muted)] shrink-0">
                      {formatTime(track.durationSec)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveQueueIndex(idx)}
                      aria-label={`Remove ${track.title} from queue`}
                      className="w-7 h-7 flex items-center justify-center rounded-full text-[var(--text-muted)] hover:text-rose-500 opacity-75 group-hover:opacity-100"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div>
            <div className="text-xs font-bold text-[var(--text-secondary)] mb-2.5">
              Lyrics
            </div>
            {lyricsLoading ? (
              <div className="space-y-2 py-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-5 rounded bg-[var(--bg-surface-2)] animate-pulse" />
                ))}
              </div>
            ) : liveLyrics && liveLyrics.length > 0 ? (
              <div className="sketch-notebook p-4 space-y-2.5 font-display text-lg font-bold leading-relaxed text-[var(--text-primary)]">
                {liveLyrics.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Lyrics aren&apos;t available for this track yet.
              </p>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
