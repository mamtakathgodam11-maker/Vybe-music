import React, { useState, useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { validatePlaylistName } from '../utils/playerLogic';

interface CreatePlaylistModalProps {
  open: boolean;
  existingNames: string[];
  onClose: () => void;
  onCreate: (name: string, description: string) => void;
}

export const CreatePlaylistModal: React.FC<CreatePlaylistModalProps> = ({
  open,
  existingNames,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setName('');
      setDescription('');
      setError(null);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = validatePlaylistName(name, existingNames);
    if (!result.valid) {
      setError(result.error ?? 'Invalid playlist name.');
      return;
    }
    onCreate(result.trimmed, description.trim());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 animate-sketch-reveal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-playlist-heading"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[var(--border-sketch-strong)] bg-[var(--bg-surface)] p-6"
        style={{ boxShadow: 'var(--brutal-shadow-modal)' }}
      >
        <div className="flex items-center justify-between gap-4">
          <h2
            id="create-playlist-heading"
            className="font-display text-2xl font-extrabold text-[var(--text-primary)] leading-none"
          >
            Create Playlist
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create playlist dialog"
            className="w-8 h-8 flex items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          <div>
            <label
              htmlFor="playlist-name-input"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              Playlist Name
            </label>
            <input
              ref={inputRef}
              id="playlist-name-input"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Late Night Mix"
              className="sketch-input sketch-input-rect w-full px-3.5 py-2.5 text-sm"
            />
            {error && (
              <p role="alert" className="mt-1.5 text-xs text-rose-500 font-medium">
                {error}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="playlist-desc-input"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              Description (optional)
            </label>
            <textarea
              id="playlist-desc-input"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add an optional description"
              className="sketch-input w-full px-3.5 py-2 text-sm resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="sketch-pill px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="sketch-btn px-5 py-2 bg-[var(--spotify-green)] text-[var(--text-on-accent)] text-xs font-bold"
            >
              Create
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
