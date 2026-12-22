import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FolderDown,
  GitBranch,
  Github,
  Globe,
  Layers,
  Loader2,
  Music,
  Play,
  Share2,
  ShieldAlert,
  Smartphone,
  Square,
  Terminal,
  Volume2,
  Wrench,
} from 'lucide-react';
import type { ChatTurn, ThinkAnimation, WatermarkSettings } from '../types';
import { bundleHtmlArtifacts, extractArtifactsFromMarkdown } from '../lib/artifacts';
import { bakeWatermarkOnCanvas } from '../lib/watermark';
import { ImageGenShimmerGrid } from './ImageGenShimmerGrid';
import { MarkdownRenderer } from './MarkdownRenderer';
import { ProcessingCoreOrb } from './ProcessingCoreOrb';

interface ChatViewProps {
  turns: ChatTurn[];
  thinkStyle: ThinkAnimation;
  speakingTurnId: string | null;
  githubReady: boolean;
  activeGithubRepo?: string;
  activeLiveDeployUrl?: string;
  userUid?: string;
  watermark?: WatermarkSettings;
  onSpeakTurn: (turn: ChatTurn) => void;
  onStopSpeak: () => void;
  onCopy: (text: string) => void;
  onSaveTurn: (turn: ChatTurn) => void;
  onSaveMusic: (turn: ChatTurn) => void;
  onPreviewHtml: (html: string) => void;
  onSendToApk: (turn: ChatTurn) => void;
  onBuildTurnApk: (turn: ChatTurn) => void;
  onRetryTurnAutoFix: (turn: ChatTurn) => void;
  onRunAutomationTurn?: (turn: ChatTurn) => void;
  onSaveMacroTurn?: (turn: ChatTurn) => void;
  onDiscardMediaTurn?: (turn: ChatTurn) => void;
  vanishingTurnIds?: Set<string>;
  onToast: (msg: string) => void;
  scrollAnchorRef: React.RefObject<HTMLDivElement | null>;
}

function isApkRelatedTurn(turn: ChatTurn): boolean {
  return /\b(apk|android|kotlin|jetpack\s*compose|webview)\b|এপিকে|অ্যান্ড্রয়েড|অ্যাপ\s*(তৈরি|বানা|বিল্ড)/i.test(
    `${turn.prompt}\n${turn.response}`
  );
}

function formatDurationMmSs(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

async function saveBlobToDevice(blob: Blob, suggestedName: string, onToast: (m: string) => void) {
  try {
    const pickerWin = window as unknown as {
      showSaveFilePicker?: (opts: {
        suggestedName: string;
        types?: Array<{ description: string; accept: Record<string, string[]> }>;
      }) => Promise<{
        createWritable: () => Promise<{ write: (b: Blob) => Promise<void>; close: () => Promise<void> }>;
      }>;
    };
    if (pickerWin.showSaveFilePicker) {
      const handle = await pickerWin.showSaveFilePicker({ suggestedName });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      onToast(`ডিভাইসে সেভ হয়েছে: ${suggestedName}`);
      return;
    }
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = suggestedName;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  onToast(`ডাউনলোড শুরু হয়েছে: ${suggestedName}`);
}

function splitThinkingTrace(rawText: string): { thinking: string; answer: string; isThinkingOpen: boolean } {
  if (!rawText) return { thinking: '', answer: '', isThinkingOpen: false };
  const closedMatch = rawText.match(/<think>([\s\S]*?)<\/think>/i);
  if (closedMatch) {
    const thinking = closedMatch[1].trim();
    const answer = rawText.replace(closedMatch[0], '').trim();
    return { thinking, answer, isThinkingOpen: false };
  }
  const openIdx = rawText.search(/<think>/i);
  if (openIdx >= 0) {
    const thinking = rawText.slice(openIdx + 7).trim();
    const answer = rawText.slice(0, openIdx).trim();
    return { thinking, answer, isThinkingOpen: true };
  }
  return { thinking: '', answer: rawText, isThinkingOpen: false };
}

function formatProviderBadgeLabel(provider?: string): string {
  switch ((provider || '').toLowerCase()) {
    case 'hf':
      return 'HUGGING FACE';
    case 'openrouter':
      return 'OPENROUTER';
    case 'groq':
      return 'GROQ';
    case 'grok':
      return 'GROK';
    case 'agentrouter':
      return 'AGENT ROUTER';
    case 'gemini':
      return 'GEMINI';
    default:
      return (provider || '').toUpperCase();
  }
}

const ThinkingProcessBlock: React.FC<{
  thinking: string;
  streaming: boolean;
  stillOpen: boolean;
  durationMs?: number;
}> = ({ thinking, streaming, stillOpen, durationMs }) => {
  const active = streaming && stillOpen;
  const [expanded, setExpanded] = useState(active);
  const [elapsedTenths, setElapsedTenths] = useState(0);

  useEffect(() => {
    if (!active) {
      setExpanded(false);
      return;
    }
    const start = Date.now();
    const id = window.setInterval(() => {
      setElapsedTenths(Math.floor((Date.now() - start) / 100));
    }, 100);
    return () => window.clearInterval(id);
  }, [active]);

  if (!thinking) return null;

  const displaySec = active
    ? (elapsedTenths / 10).toFixed(1)
    : ((durationMs && durationMs > 0 ? durationMs : Math.max(800, elapsedTenths * 100)) / 1000).toFixed(1);
  const progressPct = active
    ? Math.min(96, Math.max(18, Math.round(18 + elapsedTenths * 2.2)))
    : 100;
  const stageLabel =
    progressPct < 45
      ? 'Analyzing Prompt'
      : progressPct < 78
      ? 'Planning Structure'
      : 'Building Architecture';

  return (
    <div className="relative mb-3 overflow-hidden rounded-2xl border border-cyan-400/35 bg-slate-950/90 text-slate-100 shadow-[0_6px_22px_-12px_rgba(34,211,238,0.55)] backdrop-blur-xl">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-[11px] font-semibold transition hover:bg-white/5"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              active
                ? 'bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.95)] animate-pulse'
                : 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]'
            }`}
          />
          {active ? (
            <>
              <span className="font-bold text-white tabular-nums">Thinking ({displaySec}s)</span>
              <span className="text-cyan-300/75">→</span>
              <span className="truncate text-slate-300">Analyzing Prompt</span>
              {progressPct >= 45 && (
                <>
                  <span className="text-cyan-300/75">→</span>
                  <span className="truncate text-cyan-100">{stageLabel}</span>
                </>
              )}
              <span className="font-mono text-[10px] font-bold text-cyan-300 tabular-nums">
                [{progressPct}%] ⚡
              </span>
            </>
          ) : (
            <span className="text-slate-200 tabular-nums">
              Thought for {displaySec} seconds
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {active && (
            <span className="hidden items-center gap-0.5 sm:inline-flex" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((dotIdx) => (
                <span
                  key={dotIdx}
                  className="h-1 w-1 rounded-full bg-cyan-300/65 animate-pulse"
                  style={{ animationDelay: `${dotIdx * 140}ms` }}
                />
              ))}
            </span>
          )}
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
          )}
        </div>
      </button>

      {active && (
        <div className="relative h-[3px] w-full overflow-hidden bg-slate-800/80">
          <div
            className="bnx-think-wave-line h-full transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
          <span className="bnx-think-wave-dot absolute top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-cyan-200" />
        </div>
      )}

      {expanded && (
        <div className="max-h-56 overflow-y-auto border-t border-cyan-500/20 bg-slate-950/70 px-3.5 py-2.5 whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-slate-300">
          {thinking}
        </div>
      )}
    </div>
  );
};

const BuildPipelineTracker: React.FC<{
  turn: ChatTurn;
  liveElapsedSec: number;
  hasArtifacts: boolean;
}> = ({ turn, liveElapsedSec, hasArtifacts }) => {
  const isApkFlow = Boolean(turn.apkBuild) || isApkRelatedTurn(turn);
  const isActive =
    turn.streaming ||
    turn.apkBuild?.status === 'pushing' ||
    turn.apkBuild?.status === 'building';

  const [open, setOpen] = useState(isActive);

  useEffect(() => {
    if (isActive) setOpen(true);
  }, [isActive]);

  if (!isActive && !isApkFlow && !hasArtifacts && turn.buildTrack !== 'deep') {
    return null;
  }

  const apkStatus = turn.apkBuild?.status;
  const stageSteps = isApkFlow
    ? ([
        {
          id: 'structure',
          label: '1. কোড ও প্রজেক্ট স্ট্রাকচার প্রস্তুত হচ্ছে...',
          status:
            turn.streaming || (apkStatus === undefined && isApkFlow)
              ? turn.streaming
                ? 'active'
                : 'done'
              : 'done',
        },
        {
          id: 'push',
          label: '2. GitHub রিপোজিটরিতে ফাইল পুশ হচ্ছে...',
          status:
            apkStatus === 'pushing'
              ? 'active'
              : apkStatus === 'building' || apkStatus === 'success' || apkStatus === 'failed'
              ? 'done'
              : 'wait',
        },
        {
          id: 'compile',
          label:
            turn.apkBuild?.fixAttempt && turn.apkBuild.fixAttempt > 0
              ? `3. GitHub Actions-এ APK কম্পাইল হচ্ছে... (Auto-Heal #${turn.apkBuild.fixAttempt}/3)`
              : '3. GitHub Actions-এ APK কম্পাইল হচ্ছে...',
          status:
            apkStatus === 'building'
              ? 'active'
              : apkStatus === 'success'
              ? 'done'
              : apkStatus === 'failed'
              ? 'failed'
              : 'wait',
        },
        {
          id: 'download',
          label: '4. APK ডাউনলোড লিংক তৈরি হচ্ছে...',
          status:
            apkStatus === 'success'
              ? turn.apkBuild?.installUrl
                ? 'done'
                : 'active'
              : apkStatus === 'failed'
              ? 'failed'
              : 'wait',
        },
      ] as Array<{ id: string; label: string; status: 'done' | 'active' | 'wait' | 'failed' }>)
    : ([
        {
          id: 'planning',
          label: '1. কোড ও প্রজেক্ট স্ট্রাকচার প্রস্তুত হচ্ছে...',
          status: turn.streaming && !turn.response ? 'active' : 'done',
        },
        {
          id: 'coding',
          label: '2. সোর্স কোড ও আর্টিফ্যাক্ট লেখা হচ্ছে...',
          status: turn.streaming
            ? turn.response
              ? 'active'
              : 'wait'
            : 'done',
        },
      ] as Array<{ id: string; label: string; status: 'done' | 'active' | 'wait' | 'failed' }>);

  const activeLabel =
    stageSteps.find((s) => s.status === 'active')?.label ||
    (apkStatus === 'success'
      ? 'APK ডাউনলোড লিংক প্রস্তুত'
      : apkStatus === 'failed'
      ? 'বিল্ডে সমস্যা হয়েছে — Retry করুন'
      : 'সব ধাপ সম্পন্ন হয়েছে');

  return (
    <div className="mb-3 border-l-2 border-cyan-500/60 bg-transparent pl-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 py-1.5 text-left text-xs transition hover:text-cyan-600 dark:hover:text-cyan-400"
      >
        <div className="flex min-w-0 items-center gap-2">
          {isActive ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-cyan-500" />
          ) : (
            <Layers className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
          )}
          <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
            {activeLabel}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
          {liveElapsedSec > 0 && <span>{formatDurationMmSs(liveElapsedSec)}</span>}
          {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </div>
      </button>
      {open && (
        <div className="grid grid-cols-1 gap-1.5 border-t border-slate-200/60 py-2 sm:grid-cols-2 dark:border-slate-800/70">
          {stageSteps.map((step) => (
            <div
              key={step.id}
              className="flex items-center gap-2 text-[11px] font-medium text-slate-700 dark:text-slate-300"
            >
              {step.status === 'done' ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              ) : step.status === 'active' ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-cyan-500" />
              ) : step.status === 'failed' ? (
                <Wrench className="h-3.5 w-3.5 shrink-0 text-rose-500" />
              ) : (
                <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              )}
              <span
                className={
                  step.status === 'active'
                    ? 'font-bold text-cyan-600 dark:text-cyan-300'
                    : step.status === 'failed'
                    ? 'font-bold text-rose-500'
                    : ''
                }
              >
                {step.label}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const ChatView: React.FC<ChatViewProps> = ({
  turns,
  thinkStyle,
  speakingTurnId,
  githubReady,
  activeGithubRepo,
  activeLiveDeployUrl,
  userUid,
  watermark,
  onSpeakTurn,
  onStopSpeak,
  onCopy,
  onSaveTurn,
  onSaveMusic,
  onPreviewHtml,
  onSendToApk,
  onBuildTurnApk,
  onRetryTurnAutoFix,
  onRunAutomationTurn,
  onSaveMacroTurn,
  onDiscardMediaTurn,
  vanishingTurnIds,
  onToast,
  scrollAnchorRef,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [savingApkTurnId, setSavingApkTurnId] = useState<string | null>(null);

  const handleShareGeneratedImage = useCallback(async (turn: ChatTurn) => {
    if (!turn.generatedImageUrl) return;
    try {
      const resp = await fetch(turn.generatedImageUrl);
      const blob = await resp.blob();
      const file = new File([blob], `bnx_ai_${turn.id}.png`, { type: blob.type || 'image/png' });
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };
      if (nav.share && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          title: turn.prompt.slice(0, 60) || 'BNX AI Image',
          text: 'Created with BNX AI STUDIO',
          files: [file],
        });
        onToast('ছবি শেয়ার করা হয়েছে');
        return;
      }
      if (navigator.clipboard && 'ClipboardItem' in window) {
        await navigator.clipboard.write([new ClipboardItem({ [blob.type || 'image/png']: blob })]);
        onToast('ছবি ক্লিপবোর্ডে কপি হয়েছে');
        return;
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
    }
    const a = document.createElement('a');
    a.href = turn.generatedImageUrl;
    a.download = `bnx_ai_${turn.id}.png`;
    a.click();
    onToast('ডাউনলোড করা হয়েছে — এখন শেয়ার করতে পারেন');
  }, [onToast]);

  const hasActiveApkBuild = turns.some(
    (t) => t.apkBuild?.status === 'pushing' || t.apkBuild?.status === 'building'
  );

  useEffect(() => {
    if (!hasActiveApkBuild) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasActiveApkBuild]);

  const handleSaveApkToDevice = useCallback(async (turn: ChatTurn) => {
    if (!turn.apkBuild?.installUrl || savingApkTurnId) return;
    setSavingApkTurnId(turn.id);
    try {
      const res = await fetch(turn.apkBuild.installUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const fileName = `${(turn.apkBuild.appName || 'BNX_App').replace(/[^a-zA-Z0-9_-]/g, '_')}.apk`;
      await saveBlobToDevice(blob, fileName, onToast);
    } catch {
      onToast('সরাসরি APK ডাউনলোড বাটন থেকে সেভ করুন।');
    } finally {
      setSavingApkTurnId(null);
    }
  }, [onToast, savingApkTurnId]);

  const handleSaveGeneratedImage = useCallback(async (turn: ChatTurn) => {
    if (!turn.generatedImageUrl) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = async () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width || 1024;
      canvas.height = img.height || 1024;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      if (watermark) {
        bakeWatermarkOnCanvas(ctx, canvas.width, canvas.height, watermark, userUid);
      }
      canvas.toBlob(async (blob) => {
        if (!blob) return;
        await saveBlobToDevice(blob, `bnx_ai_photo_${turn.id}.png`, onToast);
      }, 'image/png');
    };
    img.src = turn.generatedImageUrl;
  }, [onToast, userUid, watermark]);

  const latestApkTurn = [...turns].reverse().find((t) => Boolean(t.apkBuild));
  const resolvedRepoSlug = (latestApkTurn?.apkBuild?.repo || activeGithubRepo || '').trim();
  const latestApkStatus = latestApkTurn?.apkBuild?.status;
  const latestElapsed =
    latestApkTurn?.apkBuild?.status === 'pushing' || latestApkTurn?.apkBuild?.status === 'building'
      ? latestApkTurn.apkBuild.startedAtMs
        ? Math.max(0, Math.floor((nowMs - latestApkTurn.apkBuild.startedAtMs) / 1000))
        : latestApkTurn.apkBuild.elapsedSec || 0
      : latestApkTurn?.apkBuild?.elapsedSec || 0;

  const liveRepoCard =
    resolvedRepoSlug || latestApkTurn ? (
      <div className="mb-2 border-b border-slate-200/80 pb-3 dark:border-slate-800/80">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-500">
              <Github className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                Active Repository &amp; Cloud APK Tracker
              </div>
              {resolvedRepoSlug ? (
                <a
                  href={`https://github.com/${resolvedRepoSlug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex max-w-full items-center gap-1 truncate font-mono text-xs font-bold text-cyan-600 hover:underline dark:text-cyan-400"
                >
                  <GitBranch className="h-3 w-3 shrink-0" />
                  <span className="truncate">{resolvedRepoSlug}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              ) : (
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {githubReady ? 'GitHub Cloud Builder Ready' : 'GitHub Repo Sync Idle'}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeLiveDeployUrl && (
              <a
                href={activeLiveDeployUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-teal-500/40 bg-teal-500/15 px-3 text-xs font-bold text-teal-700 hover:brightness-110 dark:text-teal-300"
              >
                <Globe className="h-3.5 w-3.5" />
                Live URL
              </a>
            )}
            {latestElapsed > 0 && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] font-bold text-slate-600 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <Clock className="h-3 w-3 text-cyan-500" />
                {formatDurationMmSs(latestElapsed)}
              </span>
            )}
            {latestApkTurn?.apkBuild?.status === 'success' && latestApkTurn.apkBuild.installUrl && (
              <a
                href={latestApkTurn.apkBuild.installUrl}
                download={`${(latestApkTurn.apkBuild.appName || 'BNX_App').replace(/[^a-zA-Z0-9_-]/g, '_')}.apk`}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-3 text-xs font-bold text-white shadow-sm hover:brightness-110"
              >
                <Download className="h-3.5 w-3.5" />
                Download APK (.apk)
              </a>
            )}
          </div>
        </div>

        {latestApkTurn?.apkBuild && (
          <div className="mt-2.5 grid grid-cols-1 gap-1.5 border-t border-slate-200/80 pt-2.5 sm:grid-cols-2 dark:border-slate-800">
            {[
              {
                label: '1. কোড ও প্রজেক্ট স্ট্রাকচার প্রস্তুত হচ্ছে...',
                state: 'done' as const,
              },
              {
                label: '2. GitHub রিপোজিটরিতে ফাইল পুশ হচ্ছে...',
                state:
                  latestApkStatus === 'pushing'
                    ? ('active' as const)
                    : latestApkStatus === 'building' ||
                      latestApkStatus === 'success' ||
                      latestApkStatus === 'failed'
                    ? ('done' as const)
                    : ('wait' as const),
              },
              {
                label: '3. GitHub Actions-এ APK কম্পাইল হচ্ছে...',
                state:
                  latestApkStatus === 'building'
                    ? ('active' as const)
                    : latestApkStatus === 'success'
                    ? ('done' as const)
                    : latestApkStatus === 'failed'
                    ? ('failed' as const)
                    : ('wait' as const),
              },
              {
                label: '4. APK ডাউনলোড লিংক তৈরি হচ্ছে...',
                state:
                  latestApkStatus === 'success'
                    ? ('done' as const)
                    : latestApkStatus === 'failed'
                    ? ('failed' as const)
                    : ('wait' as const),
              },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center gap-2 text-[11px] font-medium text-slate-700 dark:text-slate-300"
              >
                {item.state === 'done' ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                ) : item.state === 'active' ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-cyan-500" />
                ) : item.state === 'failed' ? (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                ) : (
                  <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                )}
                <span
                  className={
                    item.state === 'active'
                      ? 'font-bold text-cyan-600 dark:text-cyan-300'
                      : item.state === 'failed'
                      ? 'font-bold text-rose-500'
                      : ''
                  }
                >
                  {item.label}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    ) : null;

  if (!turns.length) {
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col">
        {liveRepoCard}
        <div className="mx-auto flex min-h-[48vh] w-full max-w-3xl flex-col items-center justify-center px-4 py-6 text-center">
          <div className="mb-4">
            <ProcessingCoreOrb size={84} variant="orb" />
          </div>
          <h2 className="font-display text-2xl font-black tracking-wide bg-gradient-to-r from-cyan-400 via-indigo-400 to-pink-400 bg-clip-text text-transparent sm:text-3xl">
            BNX AI STUDIO
          </h2>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400 sm:text-sm">
            অ্যান্ড্রয়েড অ্যাপ, কোড, ফটো, গান বা প্রশ্ন লিখুন — তৈরি হলেই সরাসরি APK বিল্ড, লাইভ প্রিভিউ ও সেভ করুন।
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-0.5">
      {liveRepoCard}
      {turns.map((turn) => (
        <ChatTurnCard
          key={turn.id}
          turn={turn}
          thinkStyle={thinkStyle}
          isSpeaking={speakingTurnId === turn.id}
          githubReady={githubReady}
          nowMs={nowMs}
          savingApkTurnId={savingApkTurnId}
          onSpeakTurn={onSpeakTurn}
          onStopSpeak={onStopSpeak}
          onCopy={onCopy}
          onSaveTurn={onSaveTurn}
          onSaveMusic={onSaveMusic}
          onPreviewHtml={onPreviewHtml}
          onSendToApk={onSendToApk}
          onBuildTurnApk={onBuildTurnApk}
          onRetryTurnAutoFix={onRetryTurnAutoFix}
          onRunAutomationTurn={onRunAutomationTurn}
          onSaveMacroTurn={onSaveMacroTurn}
          onDiscardMediaTurn={onDiscardMediaTurn}
          isVanishing={Boolean(vanishingTurnIds?.has(turn.id))}
          onSaveApkToDevice={handleSaveApkToDevice}
          onSaveGeneratedImage={handleSaveGeneratedImage}
          onShareGeneratedImage={handleShareGeneratedImage}
        />
      ))}
      <div ref={scrollAnchorRef} />
    </div>
  );
};

interface ChatTurnCardProps {
  turn: ChatTurn;
  thinkStyle: ThinkAnimation;
  isSpeaking: boolean;
  githubReady: boolean;
  nowMs: number;
  savingApkTurnId: string | null;
  onSpeakTurn: (turn: ChatTurn) => void;
  onStopSpeak: () => void;
  onCopy: (text: string) => void;
  onSaveTurn: (turn: ChatTurn) => void;
  onSaveMusic: (turn: ChatTurn) => void;
  onPreviewHtml: (html: string) => void;
  onSendToApk: (turn: ChatTurn) => void;
  onBuildTurnApk: (turn: ChatTurn) => void;
  onRetryTurnAutoFix: (turn: ChatTurn) => void;
  onRunAutomationTurn?: (turn: ChatTurn) => void;
  onSaveMacroTurn?: (turn: ChatTurn) => void;
  onDiscardMediaTurn?: (turn: ChatTurn) => void;
  isVanishing?: boolean;
  onSaveApkToDevice: (turn: ChatTurn) => void;
  onSaveGeneratedImage: (turn: ChatTurn) => void;
  onShareGeneratedImage: (turn: ChatTurn) => void;
}

const ChatTurnCard: React.FC<ChatTurnCardProps> = memo(
  ({
    turn,
    thinkStyle,
    isSpeaking,
    githubReady,
    nowMs,
    savingApkTurnId,
    onSpeakTurn,
    onStopSpeak,
    onCopy,
    onSaveTurn,
    onSaveMusic,
    onPreviewHtml,
    onSendToApk,
    onBuildTurnApk,
    onRetryTurnAutoFix,
    onRunAutomationTurn,
    onSaveMacroTurn,
    onDiscardMediaTurn,
    isVanishing = false,
    onSaveApkToDevice,
    onSaveGeneratedImage,
    onShareGeneratedImage,
  }) => {
    const [sourcesOpen, setSourcesOpen] = useState(false);
    const [copiedPrompt, setCopiedPrompt] = useState(false);
    const [copiedResponse, setCopiedResponse] = useState(false);

    const handleCopyPrompt = () => {
      onCopy(turn.prompt);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 1500);
    };

    const handleCopyResponse = () => {
      onCopy(turn.response);
      setCopiedResponse(true);
      window.setTimeout(() => setCopiedResponse(false), 1500);
    };

    const artifacts = useMemo(() => {
      if (turn.streaming && !turn.response) return [];
      return extractArtifactsFromMarkdown(turn.response || '');
    }, [turn.response, turn.streaming]);

    const bundledHtml = useMemo(
      () => (turn.streaming ? null : bundleHtmlArtifacts(artifacts)),
      [artifacts, turn.streaming]
    );

    const mergedSources = useMemo(() => {
      const list = [...(turn.sources || [])];
      const seen = new Set(list.map((s) => s.uri));
      const mdLinkRe = /\[([^\]]{2,80})\]\((https?:\/\/[^\s)]+)\)/g;
      let match: RegExpExecArray | null;
      const text = turn.response || '';
      while ((match = mdLinkRe.exec(text)) !== null) {
        const uri = match[2];
        if (!seen.has(uri) && !uri.includes('localhost')) {
          seen.add(uri);
          list.push({ title: match[1].trim(), uri });
        }
        if (list.length >= 12) break;
      }
      return list;
    }, [turn.response, turn.sources]);

    const looksMusical = useMemo(
      () =>
        /\b(music|song|lyrics|beat|bpm|chord|melody|chorus|verse|rap|synth)\b|গান|মিউজিক|সুর|লিরিক্স/i.test(
          `${turn.prompt}\n${turn.response}`
        ),
      [turn.prompt, turn.response]
    );

    const buildStarted = turn.apkBuild?.startedAtMs;
    const liveElapsedSec =
      turn.apkBuild?.status === 'pushing' || turn.apkBuild?.status === 'building'
        ? buildStarted
          ? Math.max(0, Math.floor((nowMs - buildStarted) / 1000))
          : turn.apkBuild.elapsedSec || 0
        : turn.apkBuild?.elapsedSec || 0;

    const isHeavyBuildTurn = useMemo(() => {
      if (turn.isGeneratingImage || turn.generatedImageUrl) return false;
      if (turn.apkBuild || isApkRelatedTurn(turn) || turn.buildTrack === 'deep') return true;
      if (artifacts.length > 0) return true;
      if (/```(?:html|css|js|jsx|ts|tsx|kotlin|java|python|xml|gradle|bash|sh|sql|yaml|json)/i.test(turn.response || '')) {
        return true;
      }
      return /\b(build an app|create an app|full[- ]?stack|html5|android apk|apk build|web app|dashboard app|portfolio site|landing page|write code|source code|multi-file|compile|react app|flutter|kotlin|node\.js|express server|debug)\b|অ্যাপ তৈরি|ওয়েবসাইট তৈরি|গেম তৈরি|এপিকে তৈরি|কোড লিখে/i.test(
        turn.prompt || ''
      );
    }, [turn, artifacts.length]);

    const isNewsTurn = useMemo(
      () =>
        !turn.isGeneratingImage &&
        /\b(news|latest|headline|today|breaking|update|current events)\b|খবর|আজকের|সর্বশেষ|তাজা\s*খবর|হেডলাইন/i.test(
          turn.prompt || ''
        ),
      [turn.prompt, turn.isGeneratingImage]
    );

    return (
      <div className={`flex flex-col gap-3 transition-all ${isVanishing ? 'bnx-vanishing' : ''}`}>
            {/* User Prompt — Clean Flat Tonal Pill with One-Tap Copy */}
            <div className="self-end max-w-[90%] sm:max-w-[78%]">
              <div className="rounded-2xl rounded-br-sm bg-slate-200/80 px-4 py-2.5 text-[14px] leading-relaxed text-slate-900 dark:bg-slate-800/85 dark:text-slate-100">
                <div className="whitespace-pre-wrap break-words">{turn.prompt}</div>
              </div>
              <div className="mt-1 flex justify-end">
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-400 transition hover:text-slate-700 dark:hover:text-slate-200"
                  title="Copy prompt"
                >
                  {copiedPrompt ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-500" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* AI Response — Clean Flat Margin-Free Full-Bleed Layout (DeepSeek / ChatGPT Style) */}
            <div
              className={`border-b border-slate-200/70 pb-5 dark:border-slate-800/70 ${
                turn.streaming
                  ? 'border-l-2 border-l-cyan-500 pl-3 dark:border-l-cyan-400'
                  : ''
              }`}
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 dark:text-slate-500">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {turn.profileName}
                  </span>
                  {turn.activeProvider && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="rounded bg-cyan-500/12 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-cyan-600 dark:text-cyan-400">
                        {formatProviderBadgeLabel(turn.activeProvider)}
                      </span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[10px]">{turn.model}</span>
                  {turn.fallbackUsed && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-500">Auto-Routed</span>
                    </>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {isHeavyBuildTurn && turn.streaming && (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-cyan-500">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Thinking
                    </span>
                  )}
                  {isHeavyBuildTurn && !turn.streaming && turn.ms > 0 && (
                    <span className="font-mono text-[10px] tabular-nums">
                      {turn.ms} ms
                    </span>
                  )}
                </div>
              </div>

              {isHeavyBuildTurn && (
                <BuildPipelineTracker
                  turn={turn}
                  liveElapsedSec={liveElapsedSec}
                  hasArtifacts={artifacts.length > 0}
                />
              )}

              {isNewsTurn && (
                <div className="mb-2 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/12 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]" />
                    {new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </span>
                </div>
              )}

              {turn.streaming && !turn.response ? (
                turn.isGeneratingImage ? (
                  <ImageGenShimmerGrid label="Creating image..." />
                ) : isHeavyBuildTurn ? (
                  <div className="space-y-2 py-3">
                    <ProcessingCoreOrb
                      size={48}
                      variant={thinkStyle}
                      label="Processing Core Active…"
                    />
                    <div className="flex justify-center">
                      <span className="bnx-next-level-badge inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-cyan-500 via-indigo-500 to-fuchsia-500 px-2.5 py-0.5 font-mono text-[10px] font-extrabold tracking-wider text-white uppercase">
                        Next Level
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 py-2 text-cyan-500" aria-label="Responding">
                    <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
                    <span className="h-2 w-2 rounded-full bg-indigo-400 animate-pulse [animation-delay:150ms]" />
                    <span className="h-2 w-2 rounded-full bg-fuchsia-400 animate-pulse [animation-delay:300ms]" />
                  </div>
                )
              ) : (() => {
                const parsed = splitThinkingTrace(turn.response);
                return (
                  <>
                    {(isHeavyBuildTurn || parsed.thinking) && parsed.thinking && (
                      <ThinkingProcessBlock
                        thinking={parsed.thinking}
                        streaming={turn.streaming}
                        stillOpen={parsed.isThinkingOpen}
                        durationMs={turn.ms}
                      />
                    )}
                    {parsed.answer ? (
                      <MarkdownRenderer
                        content={parsed.answer}
                        isStreaming={turn.streaming}
                        onPreviewHtml={onPreviewHtml}
                        onCopy={onCopy}
                        onSaveProject={() => onSaveTurn(turn)}
                      />
                    ) : null}
                  </>
                );
              })()}

              {/* MODEL 01 • White Frosted Glass Project Build Preview Banner + 4 Corner-Bracketed Tiles */}
              {!turn.streaming && bundledHtml && (
                <div className="mt-3 overflow-hidden rounded-2xl border border-white/30 bg-slate-900/75 shadow-[0_14px_38px_-14px_rgba(15,23,42,0.85)] backdrop-blur-2xl">
                  <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white/88 px-3.5 py-2.5 text-slate-900 backdrop-blur-xl">
                    <div className="flex min-w-0 items-center gap-2 text-xs font-extrabold tracking-tight sm:text-[13px]">
                      <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cyan-500/15 text-cyan-600">
                        <CheckCircle2 className="h-4 w-4" />
                      </span>
                      <span className="truncate">
                        Project Successfully Built • Ready to Run
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onPreviewHtml(bundledHtml)}
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border border-slate-300/80 bg-white px-3.5 text-[11px] font-extrabold tracking-wide text-slate-900 shadow-sm transition hover:border-cyan-400 hover:text-cyan-700 active:scale-95"
                    >
                      <Eye className="h-3.5 w-3.5 text-cyan-600" />
                      PREVIEW / RUN
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-4">
                    <button
                      type="button"
                      onClick={() => onPreviewHtml(bundledHtml)}
                      className="bnx-corner-tile flex flex-col items-center justify-center gap-1.5 rounded-xl border border-white/20 px-2.5 py-3 text-center transition hover:border-cyan-400/65 active:scale-95"
                    >
                      <Smartphone className="h-5 w-5 text-cyan-300 drop-shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
                      <span className="font-mono text-[10px] font-bold tracking-wider text-slate-100 uppercase">
                        PREVIEW
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onPreviewHtml(bundledHtml)}
                      className="bnx-corner-tile flex flex-col items-center justify-center gap-1.5 rounded-xl border border-white/20 px-2.5 py-3 text-center transition hover:border-cyan-400/65 active:scale-95"
                    >
                      <Play className="h-5 w-5 text-sky-300 drop-shadow-[0_0_8px_rgba(56,189,248,0.8)]" />
                      <span className="font-mono text-[10px] font-bold tracking-wider text-slate-100 uppercase">
                        PLAY / RUN
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        githubReady && turn.apkBuild?.status === 'success' && turn.apkBuild.installUrl
                          ? void onSaveApkToDevice(turn)
                          : onBuildTurnApk(turn)
                      }
                      className="bnx-corner-tile flex flex-col items-center justify-center gap-1.5 rounded-xl border border-white/20 px-2.5 py-3 text-center transition hover:border-emerald-400/65 active:scale-95"
                    >
                      <Download className="h-5 w-5 text-emerald-300 drop-shadow-[0_0_8px_rgba(52,211,153,0.75)]" />
                      <span className="font-mono text-[10px] font-bold tracking-wider text-slate-100 uppercase">
                        APK DOWNLOAD
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleCopyResponse}
                      className="bnx-corner-tile flex flex-col items-center justify-center gap-1.5 rounded-xl border border-white/20 px-2.5 py-3 text-center transition hover:border-indigo-400/65 active:scale-95"
                    >
                      <Code2 className="h-5 w-5 text-indigo-200 drop-shadow-[0_0_8px_rgba(165,180,252,0.75)]" />
                      <span className="font-mono text-[10px] font-bold tracking-wider text-slate-100 uppercase">
                        {copiedResponse ? 'COPIED' : 'VIEW CODE'}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* Generated Image Output — Clean Borderless Inline Layer */}
              {!turn.streaming && turn.generatedImageUrl && (
                <div className="mt-2">
                  <img
                    src={turn.generatedImageUrl}
                    alt={turn.prompt}
                    className="max-h-[460px] w-auto max-w-full rounded-xl object-contain"
                  />
                  <div className="mt-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    Your BNX AI STUDIO image is ready! ⚡
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <a
                      href={turn.generatedImageUrl}
                      download={`bnx_ai_${turn.id}.png`}
                      className="inline-flex items-center gap-1 transition hover:text-cyan-600 dark:hover:text-cyan-400"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </a>
                    <button
                      type="button"
                      onClick={() => void onSaveGeneratedImage(turn)}
                      className="inline-flex items-center gap-1 transition hover:text-cyan-600 dark:hover:text-cyan-400"
                    >
                      <FolderDown className="h-3.5 w-3.5" />
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => void onShareGeneratedImage(turn)}
                      className="inline-flex items-center gap-1 transition hover:text-cyan-600 dark:hover:text-cyan-400"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share
                    </button>
                    {onDiscardMediaTurn && (
                      <button
                        type="button"
                        onClick={() => onDiscardMediaTurn(turn)}
                        className="inline-flex items-center gap-1 text-rose-500/80 transition hover:text-rose-500"
                      >
                        Discard
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Generated Video Output — Clean Borderless Inline Layer */}
              {!turn.streaming && turn.generatedVideoUrl && (
                <div className="mt-2">
                  <video
                    src={turn.generatedVideoUrl}
                    controls
                    playsInline
                    className="max-h-[380px] w-full rounded-xl bg-black"
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <a
                      href={turn.generatedVideoUrl}
                      download={`bnx_ai_video_${turn.id}.mp4`}
                      className="inline-flex items-center gap-1 transition hover:text-cyan-600 dark:hover:text-cyan-400"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </a>
                    {onDiscardMediaTurn && (
                      <button
                        type="button"
                        onClick={() => onDiscardMediaTurn(turn)}
                        className="inline-flex items-center gap-1 text-rose-500/80 transition hover:text-rose-500"
                      >
                        Discard
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* High-Level HTML Security Notice */}
              {!turn.streaming && turn.highSecurityNotice && (
                <div className="mt-3 flex items-start gap-2.5 border-l-2 border-amber-500 py-1 pl-3 text-xs text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                  <div className="space-y-0.5 leading-relaxed">
                    <div className="font-bold">
                      High-Level HTML Security Mode Active
                    </div>
                    <p className="text-amber-700/90 dark:text-amber-200/85">{turn.highSecurityNotice}</p>
                  </div>
                </div>
              )}

              {/* Mode B: Universal App & Termux Automation Action Block */}
              {!turn.streaming && turn.automationAction && (
                <div
                  className={`mt-3 border-l-2 py-1.5 pl-3 transition-all duration-200 ${
                    turn.automationAction.status === 'blocked'
                      ? 'border-rose-500'
                      : 'border-emerald-500'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                      {turn.automationAction.status === 'blocked' ? (
                        <ShieldAlert className="h-3.5 w-3.5 text-rose-500" />
                      ) : (
                        <Terminal className="h-3.5 w-3.5 text-emerald-500" />
                      )}
                      <span>
                        App Automation · {turn.automationAction.targetApp}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                      {turn.automationAction.status}
                    </span>
                  </div>
                  <div className="mt-1.5 overflow-x-auto rounded-lg bg-slate-950 px-3 py-2 font-mono text-[11px] text-cyan-300">
                    {turn.automationAction.command}
                  </div>
                  {turn.automationAction.blockedReason && (
                    <p className="mt-1.5 text-[11px] text-rose-600 dark:text-rose-300">
                      {turn.automationAction.blockedReason}
                    </p>
                  )}
                  {turn.automationAction.status !== 'blocked' && (
                    <div className="mt-2 flex flex-wrap gap-3 text-xs font-semibold">
                      {onRunAutomationTurn && (
                        <button
                          type="button"
                          onClick={() => onRunAutomationTurn(turn)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white transition hover:bg-emerald-500 active:scale-[0.98]"
                        >
                          <Play className="h-3.5 w-3.5" />
                          Execute Automation
                        </button>
                      )}
                      {onSaveMacroTurn && (
                        <button
                          type="button"
                          onClick={() => onSaveMacroTurn(turn)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 text-slate-600 transition hover:text-cyan-600 dark:text-slate-300 dark:hover:text-cyan-400"
                        >
                          <Bookmark className="h-3.5 w-3.5" />
                          Save Macro
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Structured Live News Cards with Reference Images & Source Pills */}
              {!turn.streaming && mergedSources.length > 0 && (
                <div className="mt-3 space-y-2 border-t border-slate-200/70 pt-2.5 text-[11px] dark:border-slate-800/70">
                  {(isNewsTurn || mergedSources.some((s) => Boolean(s.imageUrl))) && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {(sourcesOpen ? mergedSources : mergedSources.slice(0, 4))
                        .filter((src) => isNewsTurn || Boolean(src.imageUrl))
                        .map((src, idx) => (
                          <a
                            key={`card-${src.uri}-${idx}`}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group flex items-center gap-2.5 overflow-hidden rounded-xl border border-slate-200/80 bg-white/80 p-2 transition hover:border-cyan-400 dark:border-slate-800 dark:bg-slate-900/75"
                          >
                            {src.imageUrl ? (
                              <img
                                src={src.imageUrl}
                                alt={src.title}
                                loading="lazy"
                                className="h-14 w-16 shrink-0 rounded-lg object-cover bg-slate-800"
                              />
                            ) : (
                              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-cyan-500/12 text-cyan-500">
                                <Globe className="h-5 w-5" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="line-clamp-2 text-[11px] font-bold leading-snug text-slate-800 group-hover:text-cyan-600 dark:text-slate-100 dark:group-hover:text-cyan-300">
                                {src.title || src.uri}
                              </div>
                              <div className="mt-0.5 truncate font-mono text-[10px] text-slate-400">
                                {(() => {
                                  try {
                                    return new URL(src.uri).hostname.replace(/^www\./, '');
                                  } catch {
                                    return src.uri;
                                  }
                                })()}
                              </div>
                            </div>
                          </a>
                        ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <button
                      type="button"
                      onClick={() => setSourcesOpen((prev) => !prev)}
                      className="inline-flex items-center gap-1 font-semibold text-cyan-600 hover:underline dark:text-cyan-400"
                    >
                      <Globe className="h-3 w-3" />
                      Sources ({mergedSources.length})
                      {sourcesOpen ? (
                        <ChevronUp className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                    </button>
                    {(sourcesOpen ? mergedSources : mergedSources.slice(0, 4)).map((src, idx) => (
                      <a
                        key={`${src.uri}-${idx}`}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex max-w-[200px] items-center gap-1 truncate rounded-full border border-slate-200 bg-slate-100/80 px-2.5 py-0.5 text-[10px] font-medium text-slate-700 transition hover:border-cyan-400 hover:text-cyan-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:text-cyan-300"
                      >
                        <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-70" />
                        <span className="truncate">{src.title || src.uri}</span>
                      </a>
                    ))}
                    {!sourcesOpen && mergedSources.length > 4 && (
                      <button
                        type="button"
                        onClick={() => setSourcesOpen(true)}
                        className="text-slate-400 hover:text-cyan-500"
                      >
                        +{mergedSources.length - 4} more
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Inline GitHub Actions APK Build & Direct Install Card */}
              {!turn.streaming && (turn.apkBuild || isApkRelatedTurn(turn)) && (
                <div className="mt-3 rounded-2xl border border-indigo-400/45 bg-slate-50 p-3.5 transition-all duration-200 dark:border-indigo-400/35 dark:bg-[#0D1426]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                      <span className="flex h-7 w-7 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-500">
                        <Cloud className="h-3.5 w-3.5" />
                      </span>
                      <span>
                        {turn.apkBuild?.appName
                          ? `${turn.apkBuild.appName} — Cloud APK`
                          : 'Cloud APK Builder'}
                      </span>
                    </div>

                    {turn.apkBuild?.status === 'success' && (
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Ready{liveElapsedSec > 0 ? ` · ${formatDurationMmSs(liveElapsedSec)}` : ''}
                      </span>
                    )}
                    {(turn.apkBuild?.status === 'pushing' || turn.apkBuild?.status === 'building') && (
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-cyan-600 tabular-nums dark:text-cyan-300">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <Clock className="h-3 w-3" />
                        <span>{formatDurationMmSs(liveElapsedSec)}</span>
                        <span>· {turn.apkBuild.status === 'pushing' ? 'Pushing' : 'Building'}</span>
                      </span>
                    )}
                  </div>

                  {(!turn.apkBuild || turn.apkBuild.status === 'idle') && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      {githubReady ? (
                        <button
                          type="button"
                          onClick={() => onBuildTurnApk(turn)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 px-3.5 text-xs font-bold text-white shadow-sm transition-all duration-200 hover:brightness-110 active:scale-[0.98]"
                        >
                          <Cloud className="h-3.5 w-3.5" />
                          Build &amp; Get APK
                        </button>
                      ) : (
                        <>
                          <span className="text-[11px] text-slate-600 dark:text-slate-300">
                            অ্যাডমিন GitHub রিপো ও GITHUB_TOKEN_APK যুক্ত করলে এখানেই সরাসরি APK বিল্ড হবে।
                          </span>
                          <button
                            type="button"
                            onClick={() => onSendToApk(turn)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-3 text-[11px] font-bold text-indigo-600 transition-all duration-200 hover:bg-indigo-500/20 dark:text-indigo-300"
                          >
                            <Smartphone className="h-3.5 w-3.5" />
                            Android Studio Source
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {(turn.apkBuild?.status === 'pushing' || turn.apkBuild?.status === 'building') && (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <span>
                        {turn.apkBuild.status === 'pushing'
                          ? turn.apkBuild.fixAttempt && turn.apkBuild.fixAttempt > 0
                            ? `Auto-Heal #${turn.apkBuild.fixAttempt}/3: AI ফিক্স কমিন্ট করা হচ্ছে…`
                            : 'সেন্ট্রাল GitHub Actions-এ পাঠানো হচ্ছে…'
                          : 'APK কম্পাইল হচ্ছে — সম্পন্ন হলেই ডাউনলোড ও সেভ বাটন আসবে।'}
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
                      {bundledHtml && (
                        <button
                          type="button"
                          onClick={() => onPreviewHtml(bundledHtml)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3 text-xs font-bold text-cyan-700 transition-all duration-200 hover:bg-cyan-500/20 dark:text-cyan-300"
                        >
                          <Eye className="h-4 w-4" />
                          Live Preview
                        </button>
                      )}
                      <a
                        href={turn.apkBuild.installUrl}
                        download={`${(turn.apkBuild.appName || 'BNX_App').replace(/[^a-zA-Z0-9_-]/g, '_')}.apk`}
                        className="inline-flex min-h-[38px] items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-3.5 text-xs font-bold text-white shadow-sm transition-all duration-200 hover:brightness-110"
                      >
                        <Download className="h-4 w-4" />
                        Download APK
                        {turn.apkBuild.artifactSizeKb ? ` (${turn.apkBuild.artifactSizeKb} KB)` : ''}
                      </a>
                      <button
                        type="button"
                        disabled={savingApkTurnId === turn.id}
                        onClick={() => void onSaveApkToDevice(turn)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 text-xs font-bold text-emerald-700 transition-all duration-200 hover:bg-emerald-500/20 dark:text-emerald-300"
                      >
                        <FolderDown className="h-3.5 w-3.5" />
                        {savingApkTurnId === turn.id ? 'Saving…' : 'Save to Device'}
                      </button>
                      {turn.apkBuild.zipDownloadUrl && (
                        <a
                          href={turn.apkBuild.zipDownloadUrl}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-3 text-[11px] font-semibold text-slate-700 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200"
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
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-3 text-xs font-bold text-indigo-600 dark:text-indigo-300"
                        >
                          Retry Build
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {!turn.streaming && (
                <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <button
                    type="button"
                    onClick={() => (isSpeaking ? onStopSpeak() : onSpeakTurn(turn))}
                    className={`inline-flex items-center gap-1 rounded-md px-1.5 py-1 transition ${
                      isSpeaking
                        ? 'text-amber-500'
                        : 'hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800/70 dark:hover:text-white'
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
                    onClick={handleCopyResponse}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 transition hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800/70 dark:hover:text-white"
                  >
                    {copiedResponse ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSaveTurn(turn)}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 transition hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800/70 dark:hover:text-white"
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    Save
                  </button>
                  {looksMusical && (
                    <button
                      type="button"
                      onClick={() => onSaveMusic(turn)}
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-pink-500 transition hover:bg-pink-500/10"
                    >
                      <Music className="h-3.5 w-3.5" />
                      Music
                    </button>
                  )}
                  {bundledHtml && (
                    <button
                      type="button"
                      onClick={() => onPreviewHtml(bundledHtml)}
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-cyan-600 transition hover:bg-cyan-500/10 dark:text-cyan-400"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Preview
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSendToApk(turn)}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-violet-600 transition hover:bg-violet-500/10 dark:text-violet-400"
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    APK
                  </button>
                  {artifacts.length > 0 && (
                    <span className="ml-auto hidden items-center gap-1 font-mono text-[10px] text-slate-400 tabular-nums sm:inline-flex">
                      <Code2 className="h-3 w-3" />
                      {artifacts.length} files
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
    );
  },
  (prev, next) =>
    prev.turn === next.turn &&
    prev.isSpeaking === next.isSpeaking &&
    prev.isVanishing === next.isVanishing &&
    prev.thinkStyle === next.thinkStyle &&
    prev.githubReady === next.githubReady &&
    prev.savingApkTurnId === next.savingApkTurnId &&
    (prev.turn.apkBuild?.status === 'pushing' ||
    prev.turn.apkBuild?.status === 'building' ||
    next.turn.apkBuild?.status === 'pushing' ||
    next.turn.apkBuild?.status === 'building'
      ? prev.nowMs === next.nowMs
      : true)
);
