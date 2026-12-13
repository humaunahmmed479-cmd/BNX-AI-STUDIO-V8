import React from 'react';
import {
  Bookmark,
  CheckCircle2,
  Cloud,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Globe,
  Loader2,
  Music,
  Smartphone,
  Square,
  Volume2,
  Wrench,
} from 'lucide-react';
import type { ChatTurn, ThinkAnimation } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';
import { ProcessingCoreOrb } from './ProcessingCoreOrb';

interface ChatViewProps {
  turns: ChatTurn[];
  thinkStyle: ThinkAnimation;
  speakingTurnId: string | null;
  githubReady: boolean;
  onSpeakTurn: (turn: ChatTurn) => void;
  onStopSpeak: () => void;
  onCopy: (text: string) => void;
  onSaveTurn: (turn: ChatTurn) => void;
  onSaveMusic: (turn: ChatTurn) => void;
  onPreviewHtml: (html: string) => void;
  onSendToApk: (turn: ChatTurn) => void;
  onBuildTurnApk: (turn: ChatTurn) => void;
  onRetryTurnAutoFix: (turn: ChatTurn) => void;
  scrollAnchorRef: React.RefObject<HTMLDivElement | null>;
}

function isApkRelatedTurn(turn: ChatTurn): boolean {
  return /\b(apk|android|kotlin|jetpack\s*compose|webview)\b|এপিকে|অ্যান্ড্রয়েড|অ্যাপ\s*(তৈরি|বানা|বিল্ড)/i.test(
    `${turn.prompt}\n${turn.response}`
  );
}

export const ChatView: React.FC<ChatViewProps> = ({
  turns,
  thinkStyle,
  speakingTurnId,
  githubReady,
  onSpeakTurn,
  onStopSpeak,
  onCopy,
  onSaveTurn,
  onSaveMusic,
  onPreviewHtml,
  onSendToApk,
  onBuildTurnApk,
  onRetryTurnAutoFix,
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

              {/* Inline GitHub Actions APK Build & Direct Install Card */}
              {!turn.streaming && (turn.apkBuild || isApkRelatedTurn(turn)) && (
                <div className="mt-3 rounded-2xl border border-indigo-500/35 bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-cyan-500/10 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                      <Cloud className="h-4 w-4 text-indigo-500" />
                      <span>
                        {turn.apkBuild?.appName
                          ? `${turn.apkBuild.appName} — Cloud APK`
                          : 'Cloud APK Builder (GitHub Actions)'}
                      </span>
                    </div>

                    {turn.apkBuild?.status === 'success' && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" />
                        Ready to Install
                      </span>
                    )}
                    {(turn.apkBuild?.status === 'pushing' || turn.apkBuild?.status === 'building') && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-600 dark:text-cyan-300">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        {turn.apkBuild.status === 'pushing' ? 'Pushing…' : 'Building APK…'}
                      </span>
                    )}
                  </div>

                  {(!turn.apkBuild || turn.apkBuild.status === 'idle') && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      {githubReady ? (
                        <button
                          type="button"
                          onClick={() => onBuildTurnApk(turn)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 px-3.5 text-xs font-bold text-white shadow-sm transition hover:brightness-110"
                        >
                          <Cloud className="h-3.5 w-3.5" />
                          Build &amp; Get Install Button
                        </button>
                      ) : (
                        <>
                          <span className="text-[11px] text-slate-600 dark:text-slate-300">
                            অ্যাডমিন GitHub টোকেন (GITHUB_TOKEN_APK) যুক্ত করলে এখানেই সরাসরি বিল্ড ও ইনস্টল বাটন আসবে।
                          </span>
                          <a
                            href="/api/android/download-apk"
                            download="BNX_AI_STUDIO.apk"
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-[11px] font-bold text-white"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Install Base APK
                          </a>
                        </>
                      )}
                    </div>
                  )}

                  {(turn.apkBuild?.status === 'pushing' || turn.apkBuild?.status === 'building') && (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <span>
                        {turn.apkBuild.status === 'pushing'
                          ? 'প্রজেক্ট সেন্ট্রাল GitHub Actions-এ পাঠানো হচ্ছে…'
                          : 'GitHub Actions-এ APK কম্পাইল হচ্ছে — সম্পন্ন হলেই Install বাটন এখানে চলে আসবে।'}
                      </span>
                      {(turn.apkBuild.runHtmlUrl || turn.apkBuild.workflowUrl) && (
                        <a
                          href={turn.apkBuild.runHtmlUrl || turn.apkBuild.workflowUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-500 hover:underline"
                        >
                          Live Log <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  )}

                  {turn.apkBuild?.status === 'success' && turn.apkBuild.installUrl && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <a
                        href={turn.apkBuild.installUrl}
                        download={`${(turn.apkBuild.appName || 'BNX_App').replace(/[^a-zA-Z0-9_-]/g, '_')}.apk`}
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 text-xs font-bold text-white shadow-md transition hover:brightness-110"
                      >
                        <Download className="h-4 w-4" />
                        Install APK ({(turn.apkBuild.appName || 'BNX_App').replace(/[^a-zA-Z0-9_-]/g, '_')}.apk)
                        {turn.apkBuild.artifactSizeKb ? ` · ${turn.apkBuild.artifactSizeKb} KB` : ''}
                      </a>
                      {turn.apkBuild.zipDownloadUrl && (
                        <a
                          href={turn.apkBuild.zipDownloadUrl}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white/80 px-3 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          Artifact .zip
                        </a>
                      )}
                    </div>
                  )}

                  {turn.apkBuild?.status === 'failed' && (
                    <div className="mt-2 space-y-2">
                      <div className="text-xs text-rose-600 dark:text-rose-300">
                        {turn.apkBuild.error || 'APK বিল্ড ব্যর্থ হয়েছে।'}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {turn.apkBuild.errorLog && (turn.apkBuild.fixAttempt || 0) < 5 && (
                          <button
                            type="button"
                            onClick={() => onRetryTurnAutoFix(turn)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-rose-600 px-3 text-xs font-bold text-white"
                          >
                            <Wrench className="h-3.5 w-3.5" />
                            AI Auto-Fix &amp; Rebuild
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onBuildTurnApk(turn)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3 text-xs font-bold text-indigo-600 dark:text-indigo-300"
                        >
                          Retry Build
                        </button>
                      </div>
                    </div>
                  )}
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
