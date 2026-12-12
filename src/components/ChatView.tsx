import React from 'react';
import {
  Bookmark,
  Code2,
  Copy,
  ExternalLink,
  Eye,
  Globe,
  Music,
  Smartphone,
  Square,
  Volume2,
} from 'lucide-react';
import type { ChatTurn, ThinkAnimation } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';
import { ProcessingCoreOrb } from './ProcessingCoreOrb';

interface ChatViewProps {
  turns: ChatTurn[];
  thinkStyle: ThinkAnimation;
  speakingTurnId: string | null;
  onSpeakTurn: (turn: ChatTurn) => void;
  onStopSpeak: () => void;
  onCopy: (text: string) => void;
  onSaveTurn: (turn: ChatTurn) => void;
  onSaveMusic: (turn: ChatTurn) => void;
  onPreviewHtml: (html: string) => void;
  onSendToApk: (turn: ChatTurn) => void;
  scrollAnchorRef: React.RefObject<HTMLDivElement | null>;
}

export const ChatView: React.FC<ChatViewProps> = ({
  turns,
  thinkStyle,
  speakingTurnId,
  onSpeakTurn,
  onStopSpeak,
  onCopy,
  onSaveTurn,
  onSaveMusic,
  onPreviewHtml,
  onSendToApk,
  scrollAnchorRef,
}) => {
  if (!turns.length) {
    return (
      <div className="mx-auto flex min-h-[54vh] w-full max-w-3xl flex-col items-center justify-center px-4 py-8 text-center">
        <div className="mb-5">
          <ProcessingCoreOrb size={92} variant="orb" />
        </div>
        <h2 className="font-display text-2xl font-black tracking-wide bg-gradient-to-r from-cyan-400 via-indigo-400 to-pink-400 bg-clip-text text-transparent sm:text-3xl">
          BNX AI STUDIO
        </h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          আপনি কী বানাতে চান লিখুন — অ্যাপ, ওয়েবসাইট, গান, ফটো/ভিডিও বা প্রশ্ন।
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      {turns.map((turn) => {
        const htmlMatch = /```html\r?\n([\s\S]*?)```/i.exec(turn.response || '');
        const looksMusical =
          /\b(music|song|lyrics|beat|bpm|chord|melody|chorus|verse|rap|synth)\b|গান|মিউজিক|সুর|লিরিক্স/i.test(
            `${turn.prompt}\n${turn.response}`
          );
        const isSpeaking = speakingTurnId === turn.id;
        return (
          <div key={turn.id} className="flex flex-col gap-3">
            {/* User Bubble */}
            <div className="self-end max-w-[88%] sm:max-w-[78%] rounded-[22px] rounded-br-md border border-cyan-400/35 bg-gradient-to-br from-sky-500/15 via-indigo-500/15 to-fuchsia-500/15 px-4 py-3 text-sm leading-relaxed text-slate-900 dark:text-slate-100">
              <div className="whitespace-pre-wrap break-words">{turn.prompt}</div>
            </div>

            {/* AI Response Card */}
            <div className="rounded-[22px] rounded-bl-md border border-slate-200 bg-white/90 p-4 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 text-xs text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {turn.profileName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[11px]">{turn.model}</span>
                  <span aria-hidden="true">·</span>
                  <span>Thinking {turn.thinkingLevel}</span>
                </div>
                <div className="font-mono tabular-nums text-[11px]">
                  {turn.streaming ? 'Streaming…' : `${turn.ms} ms`}
                </div>
              </div>

              {turn.streaming && !turn.response ? (
                <div className="py-3">
                  <ProcessingCoreOrb
                    size={54}
                    variant={thinkStyle}
                    label="Processing Core Active…"
                  />
                </div>
              ) : (
                <MarkdownRenderer
                  content={turn.response}
                  onPreviewHtml={onPreviewHtml}
                  onCopy={onCopy}
                />
              )}

              {/* Grounding / Search Source Citations */}
              {!turn.streaming && turn.sources && turn.sources.length > 0 && (
                <div className="mt-3 rounded-2xl border border-cyan-500/25 bg-cyan-500/5 p-3">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-cyan-700 dark:text-cyan-300">
                    <Globe className="h-3.5 w-3.5" />
                    ওয়েব সোর্স ও রেফারেন্স ({turn.sources.length})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {turn.sources.map((src, idx) => (
                      <a
                        key={`${src.uri}-${idx}`}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-cyan-500/30 bg-white/80 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-cyan-500 dark:bg-slate-900/80 dark:text-slate-200"
                      >
                        <ExternalLink className="h-3 w-3 shrink-0 text-cyan-500" />
                        <span className="truncate max-w-[220px]">{src.title || src.uri}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {!turn.streaming && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => (isSpeaking ? onStopSpeak() : onSpeakTurn(turn))}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      isSpeaking
                        ? 'border-amber-500/50 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {isSpeaking ? (
                      <>
                        <Square className="h-3.5 w-3.5" />
                        Stop
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5" />
                        Listen
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onCopy(turn.response)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => onSaveTurn(turn)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    Save Project
                  </button>
                  {looksMusical && (
                    <button
                      type="button"
                      onClick={() => onSaveMusic(turn)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-pink-500/35 bg-pink-500/10 px-3 py-1.5 text-xs font-semibold text-pink-600 transition hover:bg-pink-500/20 dark:text-pink-300"
                    >
                      <Music className="h-3.5 w-3.5" />
                      Save to Music
                    </button>
                  )}
                  {htmlMatch && (
                    <button
                      type="button"
                      onClick={() => onPreviewHtml(htmlMatch[1])}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-700 transition hover:bg-cyan-500/20 dark:text-cyan-300"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Live Preview
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSendToApk(turn)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-violet-500/35 bg-violet-500/10 px-3 py-1.5 text-xs font-semibold text-violet-700 transition hover:bg-violet-500/20 dark:text-violet-300"
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    Package App
                  </button>
                  <span className="ml-auto hidden items-center gap-1 text-[11px] text-slate-400 sm:inline-flex">
                    <Code2 className="h-3.5 w-3.5" />
                    Auto-indexed
                  </span>
                </div>
              )}
            </div>
          </div>
        );
      })}
      <div ref={scrollAnchorRef} />
    </div>
  );
};
