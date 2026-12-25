import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Heart,
  ListMusic,
  LogIn,
  LogOut,
  Pencil,
  UserPlus,
} from 'lucide-react';
import type { NavDestination } from '../../types/music';
import {
  AVATAR_PENCIL_COLORS,
  buildProfileFromAuth,
  validateAuthForm,
  type UserProfile,
} from '../../utils/sketchPreferences';

interface ProfileAuthViewProps {
  mode: 'profile' | 'login' | 'signup';
  profile: UserProfile;
  likedCount: number;
  offlineCount: number;
  playlistsCount: number;
  recentCount: number;
  onUpdateProfile: (next: UserProfile) => void;
  onNavigate: (dest: NavDestination) => void;
  onNotify: (message: string) => void;
}

export const ProfileAuthView: React.FC<ProfileAuthViewProps> = ({
  mode,
  profile,
  likedCount,
  offlineCount,
  playlistsCount,
  recentCount,
  onUpdateProfile,
  onNavigate,
  onNotify,
}) => {
  const [authTab, setAuthTab] = useState<'login' | 'signup'>(
    mode === 'signup' ? 'signup' : 'login'
  );
  const [nameInput, setNameInput] = useState(profile.name);
  const [emailInput, setEmailInput] = useState(profile.email);
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(profile.name);
  const [editBio, setEditBio] = useState(profile.bio);
  const [editColor, setEditColor] = useState(profile.avatarColor);

  const initials = (profile.name || 'VY')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateAuthForm({
      mode: authTab,
      name: nameInput,
      email: emailInput,
      password: passwordInput,
    });
    if (!check.valid) {
      setAuthError(check.error ?? 'Please check your details.');
      return;
    }
    const nextProfile = buildProfileFromAuth({
      mode: authTab,
      name: nameInput,
      email: emailInput,
      current: profile,
    });
    onUpdateProfile(nextProfile);
    setPasswordInput('');
    setAuthError(null);
    onNotify(
      authTab === 'signup'
        ? `Welcome to Vybe Music, ${nextProfile.name}!`
        : `Signed in as ${nextProfile.name}.`
    );
    onNavigate({ type: 'profile' });
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = editName.trim();
    if (cleanName.length < 2) {
      onNotify('Display name must be at least 2 characters.');
      return;
    }
    onUpdateProfile({
      ...profile,
      name: cleanName,
      bio: editBio.trim() || 'Curating ad-free playlists & listening offline.',
      avatarColor: editColor,
    });
    setEditing(false);
    onNotify('Profile updated.');
  };

  const handleSignOut = () => {
    onUpdateProfile({
      ...profile,
      isAuthenticated: false,
      email: '',
    });
    onNotify('Signed out. Listening in local mode.');
  };

  if (mode === 'login' || mode === 'signup') {
    return (
      <div className="max-w-md mx-auto py-4 pb-12 animate-sketch-reveal">
        <div className="spotify-panel bg-[var(--bg-surface-2)] p-6 md:p-8 shadow-xl">
          <div className="flex flex-col items-center text-center">
            <img
              src="/vybe-logo.png?v=6"
              alt="Vybe Music"
              className="w-14 h-14 rounded-2xl object-cover shadow-md"
            />
            <h1 className="mt-4 font-display text-2xl md:text-3xl font-extrabold tracking-tight text-[var(--text-primary)]">
              {authTab === 'login' ? 'Log in to Vybe' : 'Sign up for Vybe'}
            </h1>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
              Personalize your profile, playlists, and preferences — saved locally for instant offline access.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Account access mode"
            className="mt-6 grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'login'}
              onClick={() => {
                setAuthTab('login');
                setAuthError(null);
              }}
              className={`rounded-full py-2 text-xs font-bold transition-colors ${
                authTab === 'login'
                  ? 'bg-[var(--spotify-green)] text-[var(--text-on-accent)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Log In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'signup'}
              onClick={() => {
                setAuthTab('signup');
                setAuthError(null);
              }}
              className={`rounded-full py-2 text-xs font-bold transition-colors ${
                authTab === 'signup'
                  ? 'bg-[var(--spotify-green)] text-[var(--text-on-accent)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Sign Up
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4" noValidate>
            {authTab === 'signup' && (
              <div>
                <label
                  htmlFor="auth-name-input"
                  className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                >
                  Display Name
                </label>
                <input
                  id="auth-name-input"
                  type="text"
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    if (authError) setAuthError(null);
                  }}
                  placeholder="e.g. Maya Vance"
                  className="sketch-input sketch-input-rect w-full px-3.5 py-2.5 text-sm font-medium"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email-input"
                className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
              >
                Email Address
              </label>
              <input
                id="auth-email-input"
                type="email"
                value={emailInput}
                onChange={(e) => {
                  setEmailInput(e.target.value);
                  if (authError) setAuthError(null);
                }}
                placeholder="you@example.com"
                className="sketch-input w-full px-3.5 py-2.5 text-sm font-medium"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password-input"
                className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
              >
                Password
              </label>
              <input
                id="auth-password-input"
                type="password"
                value={passwordInput}
                onChange={(e) => {
                  setPasswordInput(e.target.value);
                  if (authError) setAuthError(null);
                }}
                placeholder="Minimum 6 characters"
                className="sketch-input w-full px-3.5 py-2.5 text-sm font-medium"
              />
            </div>

            {authError && (
              <p role="alert" className="text-xs font-semibold text-rose-500">
                {authError}
              </p>
            )}

            <button
              type="submit"
              className="sketch-btn w-full py-2.5 text-sm font-bold bg-[var(--spotify-green)] text-[var(--text-on-accent)] flex items-center justify-center gap-2"
            >
              {authTab === 'login' ? (
                <>
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>Sign In</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  <span>Create Account</span>
                </>
              )}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] text-center">
            <button
              type="button"
              onClick={() => onNavigate({ type: 'home' })}
              className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
            >
              Continue listening as Guest
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-12 max-w-4xl animate-sketch-reveal">
      <section className="spotify-panel bg-[var(--bg-surface-2)] p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-5 min-w-0">
          <div
            className="w-20 h-20 md:w-24 md:h-24 rounded-full flex items-center justify-center font-display text-3xl font-extrabold text-white shrink-0 shadow-lg"
            style={{ backgroundColor: profile.avatarColor }}
          >
            {initials || 'VY'}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--spotify-green)]">
                {profile.isAuthenticated ? 'Signed-In Account' : 'Listener Profile'}
              </span>
              {profile.isAuthenticated && (
                <CheckCircle2 className="w-4 h-4 text-[var(--spotify-green)]" aria-hidden="true" />
              )}
            </div>
            <h1 className="mt-1 font-display text-3xl md:text-4xl font-extrabold tracking-tight text-[var(--text-primary)] truncate">
              {profile.name}
            </h1>
            <div className="mt-1 text-xs font-mono-tabular text-[var(--text-muted)]">
              {profile.handle} {profile.email ? `· ${profile.email}` : `· Member since ${profile.joinedAt}`}
            </div>
            <p className="mt-2 text-sm text-[var(--text-secondary)] max-w-xl">{profile.bio}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setEditName(profile.name);
              setEditBio(profile.bio);
              setEditColor(profile.avatarColor);
              setEditing((prev) => !prev);
            }}
            className="sketch-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)]"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{editing ? 'Cancel Edit' : 'Edit Profile'}</span>
          </button>

          {profile.isAuthenticated ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="sketch-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-rose-500 hover:bg-rose-500/10 border-rose-500/35"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate({ type: 'auth', mode: 'login' })}
              className="sketch-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[var(--spotify-green)] text-[var(--text-on-accent)]"
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Log In / Sign Up</span>
            </button>
          )}
        </div>
      </section>

      {editing && (
        <form onSubmit={handleSaveProfile} className="spotify-panel bg-[var(--bg-surface-2)] p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Edit Profile
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="profile-name-edit"
                className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
              >
                Display Name
              </label>
              <input
                id="profile-name-edit"
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="sketch-input sketch-input-rect w-full px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Avatar Accent Colour
              </span>
              <div className="flex items-center gap-2 pt-1">
                {AVATAR_PENCIL_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Select avatar colour ${hex}`}
                    onClick={() => setEditColor(hex)}
                    className={`w-8 h-8 rounded-full border-2 transition-transform ${
                      editColor === hex
                        ? 'scale-110 border-[var(--text-primary)]'
                        : 'border-transparent opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>
          </div>
          <div>
            <label
              htmlFor="profile-bio-edit"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              Music Bio
            </label>
            <textarea
              id="profile-bio-edit"
              rows={2}
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
              className="sketch-input w-full px-3.5 py-2 text-sm resize-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="sketch-pill px-4 py-2 text-xs font-bold text-[var(--text-primary)] bg-[var(--bg-surface)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="sketch-btn px-5 py-2 text-xs font-bold bg-[var(--spotify-green)] text-[var(--text-on-accent)]"
            >
              Save Profile
            </button>
          </div>
        </form>
      )}

      {/* Listening Stats */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          {
            label: 'Liked Songs',
            count: likedCount,
            soft: 'var(--pencil-pink-soft)',
            color: 'var(--pencil-pink)',
            icon: Heart,
            dest: { type: 'liked' } as NavDestination,
          },
          {
            label: 'Offline Saved',
            count: offlineCount,
            soft: 'var(--pencil-green-soft)',
            color: 'var(--spotify-green)',
            icon: Download,
            dest: { type: 'offline' } as NavDestination,
          },
          {
            label: 'Playlists',
            count: playlistsCount,
            soft: 'var(--pencil-purple-soft)',
            color: 'var(--pencil-purple)',
            icon: ListMusic,
            dest: { type: 'playlists' } as NavDestination,
          },
          {
            label: 'Recently Played',
            count: recentCount,
            soft: 'var(--pencil-cyan-soft)',
            color: 'var(--pencil-cyan)',
            icon: Clock,
            dest: { type: 'recent' } as NavDestination,
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <button
              key={stat.label}
              type="button"
              onClick={() => onNavigate(stat.dest)}
              className="spotify-card p-5 text-left"
            >
              <div
                className="w-10 h-10 rounded-lg flex items-center justify-center"
                style={{ backgroundColor: stat.soft, color: stat.color }}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="mt-3 font-mono-tabular text-3xl font-bold text-[var(--text-primary)]">
                {stat.count}
              </div>
              <div className="text-xs font-semibold text-[var(--text-secondary)] mt-0.5">
                {stat.label}
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
};
