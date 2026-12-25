import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Quote, Search, Sparkles, X } from 'lucide-react';
import { normalizeLyricTranscript } from '../utils/lyricsSearch';

interface SpeechRecognitionAlternativeLike {
  transcript?: string;
}

interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  0?: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

const SAMPLE_LYRICS = [
  "I've been tryna call I've been on my own",
  'Now the day bleeds into nightfall',
  'Tell me why ain’t nothin’ but a heartache',
  'Kesariya tera ishq hai piya',
];

interface LyricsMicModalProps {
  open: boolean;
  initialQuery?: string;
  autoListen?: boolean;
  onClose: () => void;
  onSearchLyrics: (lyricPhrase: string) => void;
}

export const LyricsMicModal: React.FC<LyricsMicModalProps> = ({
  open,
  initialQuery = '',
  autoListen = false,
  onClose,
  onSearchLyrics,
}) => {
  const [lyricText, setLyricText] = useState(initialQuery);
  const [listening, setListening] = useState(false);
  const [micStatus, setMicStatus] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const stopListening = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop errors
    }
    recognitionRef.current = null;
    setListening(false);
  };

  const startListening = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setMicStatus(
        'Voice recognition is not supported in this browser. Type a few remembered lyric words below!'
      );
      setListening(false);
      return;
    }

    stopListening();
    try {
      const rec = new Ctor();
      rec.lang = 'en-US';
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i++) {
          combined += ` ${event.results[i]?.[0]?.transcript ?? ''}`;
        }
        const cleaned = normalizeLyricTranscript(combined);
        if (cleaned) {
          setLyricText(cleaned);
        }
        const last = event.results[event.results.length - 1];
        if (last?.isFinal && cleaned.length >= 2) {
          setListening(false);
          onSearchLyrics(cleaned);
          onClose();
        }
      };

      rec.onerror = (ev) => {
        setListening(false);
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setMicStatus('Microphone permission was blocked. Allow mic access or type the lyrics below.');
        } else if (ev.error === 'no-speech') {
          setMicStatus('No singing or speech heard. Tap the mic to try again or type the lyrics.');
        } else {
          setMicStatus('Could not capture voice right now. Type any lyric phrase below instead.');
        }
      };

      rec.onend = () => {
        setListening(false);
      };

      recognitionRef.current = rec;
      setMicStatus('Listening... sing or speak a line from the song');
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setMicStatus('Unable to start microphone. Type remembered lyrics below.');
    }
  };

  useEffect(() => {
    if (!open) {
      stopListening();
      return;
    }
    setLyricText(initialQuery);
    setMicStatus(null);
    if (autoListen) {
      startListening();
    } else {
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
    return () => {
      stopListening();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopListening();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeLyricTranscript(lyricText) || lyricText.trim();
    if (cleaned.length < 2) {
      setMicStatus('Enter or sing at least 2 characters of lyrics.');
      return;
    }
    stopListening();
    onSearchLyrics(cleaned);
    onClose();
  };

  return (
    <div
      data-testid="lyrics-mic-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lyrics-mic-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopListening();
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 animate-sketch-reveal"
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-sketch-strong)] p-6 text-[var(--text-primary)]"
        style={{ boxShadow: 'var(--brutal-shadow-modal)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-[var(--spotify-green)] text-[var(--text-on-accent)] flex items-center justify-center shrink-0">
              <Quote className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="lyrics-mic-heading" className="font-display text-xl font-extrabold leading-tight">
                Find Song by Lyrics
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Sing, speak, or type any remembered line
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopListening();
              onClose();
            }}
            aria-label="Close lyrics search dialog"
            className="w-8 h-8 rounded-full bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface-hover)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Sing / Voice Capture Control */}
        <div className="mt-5 p-4 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center gap-4">
          <button
            type="button"
            onClick={() => (listening ? stopListening() : startListening())}
            aria-label={listening ? 'Stop listening' : 'Tap to sing or speak lyrics'}
            data-testid="lyrics-mic-toggle"
            className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 transition-transform duration-150 hover:scale-105 active:scale-95 ${
              listening
                ? 'bg-rose-500 text-white shadow-lg'
                : 'bg-[var(--spotify-green)] text-[var(--text-on-accent)]'
            }`}
          >
            {listening ? (
              <MicOff className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Mic className="w-5 h-5" aria-hidden="true" />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-[var(--text-primary)]">
              {listening ? 'Listening to your voice…' : 'Sing or Speak Lyrics'}
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-snug">
              {micStatus ?? 'Tap the mic and sing or say a phrase you remember.'}
            </p>
          </div>
        </div>

        {/* Typed Lyrics Fallback / Refinement */}
        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="text"
              value={lyricText}
              onChange={(e) => setLyricText(e.target.value)}
              placeholder="Or type lyrics, e.g. I've been tryna call..."
              aria-label="Enter song lyrics to find"
              data-testid="lyrics-modal-input"
              className="sketch-input w-full pl-10 pr-4 py-2.5 text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_LYRICS.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  setLyricText(sample);
                  stopListening();
                  onSearchLyrics(sample);
                  onClose();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors truncate max-w-full"
              >
                <Sparkles className="w-3 h-3 text-[var(--spotify-green)] shrink-0" aria-hidden="true" />
                <span className="truncate">{sample}</span>
              </button>
            ))}
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                stopListening();
                onClose();
              }}
              className="sketch-pill px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="lyrics-modal-submit"
              className="sketch-btn px-5 py-2 bg-[var(--spotify-green)] text-[var(--text-on-accent)] text-xs font-extrabold"
            >
              Find Matching Song
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
