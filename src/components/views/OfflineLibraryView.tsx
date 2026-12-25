import React from 'react';
import { CloudOff, Download, HardDrive, Play, Trash2, Upload, Wifi } from 'lucide-react';
import type { AudioQuality, OfflineRecordMeta, Playlist, Track } from '../../types/music';
import { TrackRow } from '../TrackRow';
import {
  formatBytes,
  formatTotalDuration,
  calculateTracksDuration,
} from '../../utils/playerLogic';

interface OfflineLibraryViewProps {
  offlineRecords: Record<string, OfflineRecordMeta>;
  allTracks: Track[];
  curatedTracks: Track[];
  playlists: Playlist[];
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: ReadonlySet<string>;
  downloadingIds: ReadonlySet<string>;
  offlineMode: boolean;
  audioQuality: AudioQuality;
  onChangeAudioQuality: (q: AudioQuality) => void;
  onToggleOfflineMode: () => void;
  onPlayTrack: (track: Track, contextTracks: Track[]) => void;
  onToggleLike: (trackId: string) => void;
  onToggleDownload: (track: Track) => void;
  onDownloadStarterPack: () => void;
  onClearAllDownloads: () => void;
  onImportLocalFiles: (files: FileList) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (playlistId: string, trackId: string) => void;
}

export const OfflineLibraryView: React.FC<OfflineLibraryViewProps> = ({
  offlineRecords,
  allTracks,
  curatedTracks,
  playlists,
  currentTrack,
  isPlaying,
  likedIds,
  downloadingIds,
  offlineMode,
  audioQuality,
  onChangeAudioQuality,
  onToggleOfflineMode,
  onPlayTrack,
  onToggleLike,
  onToggleDownload,
  onDownloadStarterPack,
  onClearAllDownloads,
  onImportLocalFiles,
  onAddToQueue,
  onAddToPlaylist,
}) => {
  const downloadedIds = new Set(Object.keys(offlineRecords));
  const downloadedTracks: Track[] = Object.values(offlineRecords)
    .sort((a, b) => b.downloadedAt - a.downloadedAt)
    .map((rec) => allTracks.find((t) => t.id === rec.trackId) ?? rec.trackSnapshot);

  const totalBytes = Object.values(offlineRecords).reduce((sum, r) => sum + r.sizeBytes, 0);
  const totalSec = calculateTracksDuration(downloadedTracks);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onImportLocalFiles(e.target.files);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-8 pb-12 animate-sketch-reveal">
      <section className="spotify-panel bg-[var(--bg-surface-2)] p-6 md:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--spotify-green)]">
              Device Storage · Zero Ads · Works Offline
            </div>
            <h1 className="mt-1 font-display text-3xl md:text-4xl font-extrabold tracking-tight text-[var(--text-primary)]">
              Offline Library
            </h1>
            <p className="mt-2 text-sm text-[var(--text-secondary)] max-w-xl">
              Every song you download or import is saved locally for instant, full-length playback without an internet connection.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="group"
              aria-label="Audio quality"
              className="inline-flex items-center p-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
            >
              <button
                type="button"
                onClick={() => onChangeAudioQuality('320kbps')}
                aria-pressed={audioQuality === '320kbps'}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors whitespace-nowrap ${
                  audioQuality === '320kbps'
                    ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                320 kbps
              </button>
              <button
                type="button"
                onClick={() => onChangeAudioQuality('160kbps')}
                aria-pressed={audioQuality === '160kbps'}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors whitespace-nowrap ${
                  audioQuality === '160kbps'
                    ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                160 kbps
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleOfflineMode}
              aria-pressed={offlineMode}
              className={`sketch-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-bold whitespace-nowrap ${
                offlineMode
                  ? 'bg-[var(--spotify-green)] text-[var(--text-on-accent)] border-[var(--spotify-green)]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
              }`}
            >
              {offlineMode ? (
                <CloudOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Wifi className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{offlineMode ? 'Offline Mode: On' : 'Offline Mode: Off'}</span>
            </button>

            <label className="sketch-pill inline-flex items-center gap-2 px-4 py-2 bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-bold text-[var(--text-primary)] cursor-pointer whitespace-nowrap">
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Import Audio</span>
              <input
                type="file"
                accept="audio/*"
                multiple
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        <div className="mt-6 pt-5 border-t border-[var(--border-subtle)] grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <div className="text-xs text-[var(--text-muted)]">Downloaded Tracks</div>
            <div
              data-testid="offline-track-count"
              className="mt-1 font-mono-tabular text-2xl font-bold text-[var(--text-primary)]"
            >
              {downloadedTracks.length}
            </div>
          </div>

          <div>
            <div className="text-xs text-[var(--text-muted)]">Offline Storage Used</div>
            <div
              data-testid="offline-storage-size"
              className="mt-1 font-mono-tabular text-2xl font-bold text-[var(--text-primary)]"
            >
              {formatBytes(totalBytes)}
            </div>
          </div>

          <div>
            <div className="text-xs text-[var(--text-muted)]">Total Playback Time</div>
            <div className="mt-1 font-mono-tabular text-2xl font-bold text-[var(--text-primary)]">
              {formatTotalDuration(totalSec)}
            </div>
          </div>

          <div className="flex items-end justify-start sm:justify-end gap-2">
            {downloadedTracks.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => onPlayTrack(downloadedTracks[0], downloadedTracks)}
                  className="sketch-btn inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--spotify-green)] text-xs font-bold text-[var(--text-on-accent)] whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>Play Offline</span>
                </button>
                <button
                  type="button"
                  onClick={onClearAllDownloads}
                  aria-label="Clear all offline downloads"
                  className="sketch-pill inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-500 hover:bg-rose-500/10 border-rose-500/35 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {downloadedTracks.length === 0 ? (
        <section className="spotify-panel px-6 py-12 text-center">
          <HardDrive className="w-9 h-9 mx-auto text-[var(--spotify-green)]" aria-hidden="true" />
          <h2 className="mt-4 font-display text-2xl font-bold text-[var(--text-primary)]">
            No songs saved offline yet
          </h2>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            Click the download icon on any track, save our 4-track starter mix in one click, or import MP3/WAV files from your device.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onDownloadStarterPack}
              className="sketch-btn inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--spotify-green)] text-sm font-bold text-[var(--text-on-accent)] whitespace-nowrap"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Download 4-Track Starter Pack</span>
            </button>
          </div>
        </section>
      ) : (
        <section aria-labelledby="saved-tracks-heading">
          <div className="flex items-baseline justify-between mb-3">
            <h2
              id="saved-tracks-heading"
              className="font-display text-xl font-bold text-[var(--text-primary)]"
            >
              Saved on This Device
            </h2>
            {downloadedTracks.length < curatedTracks.length && (
              <button
                type="button"
                onClick={onDownloadStarterPack}
                className="text-xs font-bold text-[var(--spotify-green)] hover:underline"
              >
                Download starter pack
              </button>
            )}
          </div>

          <div className="spotify-panel p-2">
            <div className="border-b border-[var(--border-subtle)] px-3 pb-2 mb-1 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <span className="w-8 text-center">#</span>
              <span className="flex-1">Title</span>
              <span className="hidden lg:block w-44">Album</span>
              <span className="hidden sm:block w-20 text-right">Size</span>
              <span className="w-[144px] sm:w-[190px] text-right pr-10">Time</span>
            </div>

            <div className="space-y-0.5">
              {downloadedTracks.map((track, idx) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  index={idx}
                  isCurrent={currentTrack?.id === track.id}
                  isPlaying={isPlaying}
                  isLiked={likedIds.has(track.id)}
                  isDownloaded={downloadedIds.has(track.id)}
                  isDownloading={downloadingIds.has(track.id)}
                  isPlayable={true}
                  offlineSizeBytes={offlineRecords[track.id]?.sizeBytes}
                  playlists={playlists}
                  showAlbum
                  showSize
                  onPlay={(t) => onPlayTrack(t, downloadedTracks)}
                  onToggleLike={onToggleLike}
                  onToggleDownload={onToggleDownload}
                  onAddToQueue={onAddToQueue}
                  onAddToPlaylist={onAddToPlaylist}
                />
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
