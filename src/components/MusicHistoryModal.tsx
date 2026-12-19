import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Copy, Music, Play, Square, Terminal, Trash2 } from 'lucide-react';
import type { MusicHistoryItem } from '../types';

interface MusicHistoryModalProps {
  items: MusicHistoryItem[];
  canLinuxAi?: boolean;
  onOpenLinuxAi?: () => void;
  onClose: () => void;
  onCopy: (text: string) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onLoadPrompt: (prompt: string) => void;
}

const SCALE_FREQS: Record<MusicHistoryItem['scale'], number[]> = {
  C_MAJOR: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25],
  A_MINOR: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0],
  PENTATONIC: [261.63, 293.66, 329.63, 392.0, 440.0, 587.33],
  SYNTH_LOFI: [246.94, 293.66, 369.99, 440.0, 493.88, 587.33],
};

export const MusicHistoryModal: React.FC<MusicHistoryModalProps> = ({
  items,
  canLinuxAi = false,
  onOpenLinuxAi,
  onClose,
  onCopy,
  onDelete,
  onClearAll,
  onLoadPrompt,
}) => {
  const [playingId, setPlayingId] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const stopPlayback = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setPlayingId(null);
  };

  useEffect(() => {
    return () => stopPlayback();
  }, []);

  const togglePlay = (item: MusicHistoryItem) => {
    if (playingId === item.id) {
      stopPlayback();
      return;
    }
    stopPlayback();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    audioCtxRef.current = ctx;
    const notes = SCALE_FREQS[item.scale] || SCALE_FREQS.C_MAJOR;
    const stepMs = Math.max(180, Math.round(60000 / Math.max(60, Math.min(180, item.tempoBpm || 96)) / 2));
    let idx = 0;

    const triggerNote = () => {
      if (!audioCtxRef.current) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 4 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(notes[idx % notes.length], now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.14, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + stepMs / 1000);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + stepMs / 1000 + 0.02);
      idx += 1;
    };

    triggerNote();
    timerRef.current = window.setInterval(triggerNote, stepMs);
    setPlayingId(item.id);
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-slate-50 text-slate-900 dark:bg-[#070B14] dark:text-slate-100">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
        <button
          type="button"
          onClick={() => {
            stopPlayback();
            onClose();
          }}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 hover:border-cyan-500 dark:border-slate-700 dark:bg-slate-800"
          aria-label="Back"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-2 font-display text-base font-bold">
          <Music className="h-4 w-4 text-pink-500" />
          Music History ({items.length})
        </div>
        {items.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              stopPlayback();
              onClearAll();
            }}
            className="min-h-[34px] rounded-xl border border-rose-500/35 px-3 text-xs font-semibold text-rose-500"
          >
            Clear
          </button>
        ) : (
          <span className="w-10" />
        )}
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-5">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
          {canLinuxAi && onOpenLinuxAi && (
            <button
              type="button"
              onClick={() => {
                stopPlayback();
                onClose();
                onOpenLinuxAi();
              }}
              className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-gradient-to-r from-emerald-500/15 via-cyan-500/10 to-slate-900/20 p-3.5 text-left transition hover:border-emerald-400"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow">
                  <Terminal className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                    Linux AI — BNX AI STUDIO
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                    Admin-unlocked · AI Command Bot &amp; Direct Terminal / Termux Mode খুলুন
                  </div>
                </div>
              </div>
              <span className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white">
                Open
              </span>
            </button>
          )}
          {items.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white/90 p-10 text-center dark:border-slate-800 dark:bg-slate-900/85">
              <Music className="mx-auto mb-3 h-9 w-9 text-pink-500" />
              <h3 className="font-display text-base font-bold">No Music History Yet</h3>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                Ask BNX AI to write a song, lyrics, beat, or melody in Chat—your musical creations automatically appear here with live synth playback.
              </p>
            </div>
          ) : (
            items.map((item) => {
              const isPlaying = playingId === item.id;
              return (
                <div
                  key={item.id}
                  className="rounded-3xl border border-slate-200 bg-white/90 p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                        {item.title}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                        {item.createdAt} · {item.tempoBpm} BPM · {item.scale.replace('_', ' ')} · {item.model}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => togglePlay(item)}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-white transition ${
                        isPlaying
                          ? 'bg-rose-500 hover:bg-rose-400'
                          : 'bg-gradient-to-r from-pink-500 to-violet-600 hover:brightness-110'
                      }`}
                    >
                      {isPlaying ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      {isPlaying ? 'Stop Synth' : 'Play Synth'}
                    </button>
                  </div>

                  <p className="mt-2.5 line-clamp-4 whitespace-pre-wrap rounded-2xl border border-slate-100 bg-slate-50/80 p-3 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                    {item.content}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onCopy(item.content)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold dark:border-slate-700"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy Lyrics/Notes
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopPlayback();
                        onLoadPrompt(`Remix or continue this music track:\n${item.prompt}`);
                        onClose();
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3 text-xs font-semibold text-cyan-600 dark:text-cyan-300"
                    >
                      Remix in Chat
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (isPlaying) stopPlayback();
                        onDelete(item.id);
                      }}
                      className="ml-auto inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-rose-500/30 px-2.5 text-xs font-semibold text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
