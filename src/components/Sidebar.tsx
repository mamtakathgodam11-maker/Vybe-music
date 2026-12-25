import React, { useState } from 'react';
import {
  Clock,
  CloudOff,
  Disc3,
  Download,
  Heart,
  Home,
  Library,
  ListMusic,
  Mic,
  Mic2,
  MonitorDown,
  Plus,
  Search,
  Settings,
  Sliders,
  Smartphone,
  Upload,
  UserRound,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { NavDestination, Playlist } from '../types/music';
import { usePWAInstall } from '../hooks/usePWA';

interface SidebarProps {
  destination: NavDestination;
  onNavigate: (dest: NavDestination) => void;
  playlists: Playlist[];
  likedCount: number;
  offlineCount: number;
  recentCount: number;
  offlineMode: boolean;
  browserOnline: boolean;
  onToggleOfflineMode: () => void;
  onOpenCreatePlaylist: () => void;
  onImportLocalFiles: (files: FileList) => void;
  onOpenDownloadPopup?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  destination,
  onNavigate,
  playlists,
  likedCount,
  offlineCount,
  recentCount,
  offlineMode,
  browserOnline,
  onToggleOfflineMode,
  onOpenCreatePlaylist,
  onImportLocalFiles,
  onOpenDownloadPopup,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSModal, setShowIOSModal] = useState(false);

  const isCurrent = (type: NavDestination['type'], id?: string) => {
    if (destination.type !== type) return false;
    if (type === 'playlist' && destination.type === 'playlist') {
      return destination.playlistId === id;
    }
    return true;
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onImportLocalFiles(e.target.files);
      e.target.value = '';
    }
  };

  const libraryItems: {
    type: NavDestination['type'];
    label: string;
    icon: React.ComponentType<{
      className?: string;
      'aria-hidden'?: boolean | 'true' | 'false';
    }>;
    badge?: number;
  }[] = [
    { type: 'library', label: 'Library Hub', icon: Library },
    { type: 'liked', label: 'Liked Songs', icon: Heart, badge: likedCount },
    { type: 'playlists', label: 'Playlists', icon: ListMusic, badge: playlists.length },
    { type: 'recent', label: 'Recently Played', icon: Clock, badge: recentCount },
    { type: 'artists', label: 'Artists', icon: UserRound },
    { type: 'albums', label: 'Albums', icon: Disc3 },
    { type: 'offline', label: 'Offline Library', icon: Download, badge: offlineCount },
  ];

  const navBtnClass = (active: boolean) =>
    `group relative w-full flex items-center justify-between gap-2 px-3 py-2 text-[13px] rounded-lg transition-all duration-150 whitespace-nowrap ${
      active
        ? 'bg-[var(--bg-surface-hover)] text-[var(--text-primary)] font-bold'
        : 'text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)]'
    }`;

  const isLyricsSearchActive =
    destination.type === 'search' && destination.searchMode === 'lyrics';
  const isRegularSearchActive =
    destination.type === 'search' && destination.searchMode !== 'lyrics';

  return (
    <aside
      aria-label="Primary navigation"
      className="hidden md:flex md:flex-col w-64 shrink-0 gap-2 h-full select-none z-20"
    >
      {/* Top Spotify Navigation Card: Brand + Home + Search + Find by Lyrics */}
      <div className="spotify-panel p-3 space-y-1 shrink-0">
        <button
          type="button"
          onClick={() => onNavigate({ type: 'home' })}
          className="w-full flex items-center gap-2.5 px-2 py-1.5 mb-1.5 text-left rounded-lg hover:bg-[var(--bg-surface-2)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--spotify-green)]"
        >
          <img
            src="/vybe-logo.png?v=6"
            alt=""
            aria-hidden="true"
            className="w-8 h-8 rounded-lg object-cover shrink-0 block shadow-sm"
          />
          <span className="font-display text-lg font-extrabold tracking-tight text-[var(--text-primary)] leading-none whitespace-nowrap">
            Vybe Music
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate({ type: 'home' })}
          aria-current={isCurrent('home') ? 'page' : undefined}
          className={navBtnClass(isCurrent('home'))}
        >
          {isCurrent('home') && (
            <span
              aria-hidden="true"
              className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-full bg-[var(--spotify-green)]"
            />
          )}
          <span className="flex items-center gap-3 min-w-0">
            <Home
              className={`w-[18px] h-[18px] shrink-0 transition-transform duration-150 group-hover:scale-110 ${
                isCurrent('home') ? 'text-[var(--spotify-green)]' : ''
              }`}
              aria-hidden="true"
            />
            <span>Home</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate({ type: 'search', searchMode: 'all' })}
          aria-current={isRegularSearchActive ? 'page' : undefined}
          className={navBtnClass(isRegularSearchActive)}
        >
          {isRegularSearchActive && (
            <span
              aria-hidden="true"
              className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-full bg-[var(--spotify-green)]"
            />
          )}
          <span className="flex items-center gap-3 min-w-0">
            <Search
              className={`w-[18px] h-[18px] shrink-0 transition-transform duration-150 group-hover:scale-110 ${
                isRegularSearchActive ? 'text-[var(--spotify-green)]' : ''
              }`}
              aria-hidden="true"
            />
            <span>Search</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate({ type: 'search', searchMode: 'lyrics' })}
          aria-current={isLyricsSearchActive ? 'page' : undefined}
          className={navBtnClass(isLyricsSearchActive)}
        >
          {isLyricsSearchActive && (
            <span
              aria-hidden="true"
              className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-full bg-[var(--spotify-green)]"
            />
          )}
          <span className="flex items-center gap-3 min-w-0">
            <Mic
              className={`w-[18px] h-[18px] shrink-0 transition-transform duration-150 group-hover:scale-110 ${
                isLyricsSearchActive ? 'text-[var(--spotify-green)]' : ''
              }`}
              aria-hidden="true"
            />
            <span className="truncate">Find by Lyrics</span>
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-[var(--pencil-green-soft)] text-[var(--accent-ink)] shrink-0">
            Sing
          </span>
        </button>
      </div>

      {/* Bottom Spotify Your Library Card */}
      <div className="spotify-panel flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* Library Header */}
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate({ type: 'library' })}
            className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <Library className="w-4 h-4" aria-hidden="true" />
            <span>Your Library</span>
          </button>
          <button
            type="button"
            onClick={onOpenCreatePlaylist}
            aria-label="Create new playlist"
            title="Create new playlist"
            className="w-7 h-7 rounded-full hover:bg-[var(--bg-surface-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Library + Tools + Playlists */}
        <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2.5 space-y-4">
          <nav className="space-y-0.5">
            {libraryItems.map((item) => {
              const Icon = item.icon;
              const active = isCurrent(item.type);
              return (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => onNavigate({ type: item.type } as NavDestination)}
                  aria-current={active ? 'page' : undefined}
                  className={navBtnClass(active)}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-full bg-[var(--spotify-green)]"
                    />
                  )}
                  <span className="flex items-center gap-3 min-w-0">
                    {item.type === 'liked' ? (
                      <span
                        className="w-5 h-5 rounded flex items-center justify-center shrink-0"
                        style={{
                          background: 'linear-gradient(135deg, #450AF5 0%, #C4EFD9 100%)',
                        }}
                      >
                        <Heart className="w-3 h-3 text-white fill-current" aria-hidden="true" />
                      </span>
                    ) : (
                      <Icon
                        className={`w-[17px] h-[17px] shrink-0 transition-transform duration-150 group-hover:scale-110 ${
                          active ? 'text-[var(--spotify-green)]' : ''
                        }`}
                        aria-hidden="true"
                      />
                    )}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="font-mono-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-secondary)] shrink-0">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Tools */}
          <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-0.5">
            <div className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Studio
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ type: 'lyrics' })}
              aria-current={isCurrent('lyrics') ? 'page' : undefined}
              className={navBtnClass(isCurrent('lyrics'))}
            >
              {isCurrent('lyrics') && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-full bg-[var(--spotify-green)]"
                />
              )}
              <span className="flex items-center gap-3">
                <Mic2 className="w-[17px] h-[17px] shrink-0" aria-hidden="true" />
                <span>Lyrics</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate({ type: 'equalizer' })}
              aria-current={isCurrent('equalizer') ? 'page' : undefined}
              className={navBtnClass(isCurrent('equalizer'))}
            >
              {isCurrent('equalizer') && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-full bg-[var(--spotify-green)]"
                />
              )}
              <span className="flex items-center gap-3">
                <Sliders className="w-[17px] h-[17px] shrink-0" aria-hidden="true" />
                <span>Equalizer</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate({ type: 'settings' })}
              aria-current={isCurrent('settings') ? 'page' : undefined}
              className={navBtnClass(isCurrent('settings'))}
            >
              {isCurrent('settings') && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-full bg-[var(--spotify-green)]"
                />
              )}
              <span className="flex items-center gap-3">
                <Settings className="w-[17px] h-[17px] shrink-0" aria-hidden="true" />
                <span>Settings</span>
              </span>
            </button>

            {!isInstalled && (
              <button
                type="button"
                onClick={() => onNavigate({ type: 'download' })}
                aria-current={isCurrent('download') ? 'page' : undefined}
                className={navBtnClass(isCurrent('download'))}
              >
                {isCurrent('download') && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-full bg-[var(--spotify-green)]"
                  />
                )}
                <span className="flex items-center gap-3">
                  <MonitorDown className="w-[17px] h-[17px] shrink-0" aria-hidden="true" />
                  <span>Download App</span>
                </span>
              </button>
            )}
          </div>

          {/* Offline Mode Toggle Card */}
          <div className="rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {offlineMode || !browserOnline ? (
                  <CloudOff className="w-4 h-4 shrink-0 text-[var(--accent-ink)]" aria-hidden="true" />
                ) : (
                  <Wifi className="w-4 h-4 text-[var(--text-primary)] shrink-0" aria-hidden="true" />
                )}
                <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                  Offline Mode
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={offlineMode}
                aria-label="Toggle Offline Mode"
                onClick={onToggleOfflineMode}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150 ${
                  offlineMode ? 'bg-[var(--spotify-green)]' : 'bg-[var(--slider-track)]'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform duration-150 ${
                    offlineMode ? 'translate-x-[18px]' : 'translate-x-[3px]'
                  }`}
                />
              </button>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-[var(--text-muted)]">
              {!browserOnline
                ? 'Offline · Playing cached tracks.'
                : offlineMode
                  ? 'Only downloaded tracks play.'
                  : 'Stream or save offline.'}
            </p>
          </div>

          {/* Custom Playlists */}
          <div>
            <div className="px-2 flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Playlists
              </span>
            </div>
            <div className="space-y-0.5">
              {playlists.map((pl) => {
                const active = isCurrent('playlist', pl.id);
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => onNavigate({ type: 'playlist', playlistId: pl.id })}
                    aria-current={active ? 'page' : undefined}
                    className={navBtnClass(active)}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-full bg-[var(--spotify-green)]"
                      />
                    )}
                    <span className="truncate">{pl.name}</span>
                    <span className="font-mono-tabular text-[11px] text-[var(--text-muted)] shrink-0">
                      {pl.trackIds.length}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={onOpenCreatePlaylist}
                className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] transition-colors text-left"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Create playlist</span>
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Utility Actions */}
        <div className="p-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)] space-y-2 shrink-0">
          <label className="w-full sketch-pill flex items-center justify-center gap-2 px-3 py-2 bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer">
            <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">Import Audio</span>
            <input
              type="file"
              accept="audio/*"
              multiple
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>

          {!isInstalled && (
            <button
              type="button"
              onClick={() => {
                if (onOpenDownloadPopup) {
                  onOpenDownloadPopup();
                } else if (isInstallable) {
                  void install();
                } else if (isIOS) {
                  setShowIOSModal(true);
                } else {
                  onNavigate({ type: 'download' });
                }
              }}
              className="sketch-btn w-full flex items-center justify-center gap-2 px-3 py-2 bg-[var(--spotify-green)] text-xs font-bold text-[var(--text-on-accent)] whitespace-nowrap"
            >
              {isIOS ? (
                <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <MonitorDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{isIOS ? 'Install on iOS' : 'Get Desktop App'}</span>
            </button>
          )}

          {!browserOnline && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--pencil-orange-soft)] text-[var(--pencil-orange)] text-[11px] font-semibold">
              <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Device offline</span>
            </div>
          )}
        </div>
      </div>

      {showIOSModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[var(--border-sketch-strong)] bg-[var(--bg-surface)] p-6">
            <h3 id="ios-install-title" className="font-display text-xl font-extrabold text-[var(--text-primary)]">
              Install Vybe Music on iOS
            </h3>
            <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed">
              Tap the Share icon in Safari, then choose Add to Home Screen for standalone offline playback.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSModal(false)}
              className="mt-5 sketch-btn w-full py-2.5 bg-[var(--spotify-green)] text-[var(--text-on-accent)] text-sm font-bold"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
