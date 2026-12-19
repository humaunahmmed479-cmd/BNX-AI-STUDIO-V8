import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bookmark,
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
    <div className="mb-3 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/90 dark:border-slate-800 dark:bg-slate-950/65">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition hover:bg-slate-100/70 dark:hover:bg-slate-900/70"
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
        <div className="grid grid-cols-1 gap-1.5 border-t border-slate-200/80 px-3 py-2.5 sm:grid-cols-2 dark:border-slate-800/80">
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
      <div className="mb-1 rounded-2xl border border-indigo-500/35 bg-white/92 p-3 shadow-sm backdrop-blur-md dark:bg-slate-900/90">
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
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-3.5">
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

    return (
      <div className={`flex flex-col gap-2.5 transition-all ${isVanishing ? 'bnx-vanishing' : ''}`}>
            {/* User Bubble */}
            <div className="self-end max-w-[88%] sm:max-w-[78%] rounded-[20px] rounded-br-md border border-cyan-400/35 bg-gradient-to-br from-sky-500/15 via-indigo-500/15 to-fuchsia-500/15 px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 dark:text-slate-100">
              <div className="whitespace-pre-wrap break-words">{turn.prompt}</div>
            </div>

            {/* AI Response Card */}
            <div
              className={`cyber-card-glow rounded-[20px] rounded-bl-md border border-slate-200 bg-white/95 p-3.5 shadow-sm backdrop-blur-md dark:border-cyan-500/20 dark:bg-slate-900/90 sm:p-4 ${
                turn.streaming ? 'bnx-scan-overlay' : ''
              }`}
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 text-[11px] text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    {turn.profileName}
                  </span>
                  {turn.activeProvider && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-bold uppercase text-cyan-600 dark:text-cyan-400">
                        {turn.activeProvider}
                      </span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{turn.model}</span>
                  <span aria-hidden="true">·</span>
                  <span>{turn.thinkingLevel}</span>
                  {turn.fallbackUsed && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-600 dark:text-amber-400">Auto-Routed</span>
                    </>
                  )}
                </div>
                <div className="font-mono tabular-nums">
                  {turn.streaming ? 'Streaming…' : `${turn.ms} ms`}
                </div>
              </div>

              <BuildPipelineTracker
                turn={turn}
                liveElapsedSec={liveElapsedSec}
                hasArtifacts={artifacts.length > 0}
              />

              {turn.streaming && !turn.response ? (
                <div className="space-y-2 py-2">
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
                <MarkdownRenderer
                  content={turn.response}
                  isStreaming={turn.streaming}
                  onPreviewHtml={onPreviewHtml}
                  onCopy={onCopy}
                  onSaveProject={() => onSaveTurn(turn)}
                />
              )}

              {/* Autonomous Agent Interactive Live UI Preview Banner */}
              {!turn.streaming && bundledHtml && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-cyan-500/35 bg-gradient-to-r from-cyan-500/12 via-sky-500/10 to-indigo-500/12 px-3.5 py-2.5 dark:border-cyan-400/30">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                      <Eye className="h-4 w-4 shrink-0 text-cyan-500" />
                      <span>Autonomous Build Ready · Interactive Live UI Preview</span>
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                      {artifacts.length > 0 ? `${artifacts.length} verified code artifact(s)` : 'Self-verified runnable HTML5 bundle'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPreviewHtml(bundledHtml)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 px-3.5 text-xs font-bold text-white shadow-sm transition hover:brightness-110 active:scale-[0.98]"
                  >
                    <Eye className="h-4 w-4" />
                    Open Live Preview
                  </button>
                </div>
              )}

              {/* Generated Image Output */}
              {!turn.streaming && turn.generatedImageUrl && (
                <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <img
                    src={turn.generatedImageUrl}
                    alt={turn.prompt}
                    className="max-h-[380px] w-full rounded-xl object-contain bg-slate-950"
                  />
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <a
                      href={turn.generatedImageUrl}
                      download={`bnx_ai_${turn.id}.png`}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-3 text-xs font-bold text-white shadow-sm"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download Image
                    </a>
                    <button
                      type="button"
                      onClick={() => void onSaveGeneratedImage(turn)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-cyan-600 px-3 text-xs font-bold text-white"
                    >
                      <FolderDown className="h-3.5 w-3.5" />
                      Save Photo (Watermarked)
                    </button>
                    <button
                      type="button"
                      onClick={() => void onShareGeneratedImage(turn)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3 text-xs font-bold text-indigo-700 dark:text-indigo-300"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share
                    </button>
                    {onDiscardMediaTurn && (
                      <button
                        type="button"
                        onClick={() => onDiscardMediaTurn(turn)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 text-xs font-bold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-300"
                      >
                        Discard (Vanish)
                      </button>
                    )}
                    <span className="bnx-next-level-badge ml-auto inline-flex items-center rounded-full bg-gradient-to-r from-cyan-500 via-indigo-500 to-fuchsia-500 px-2.5 py-0.5 font-mono text-[10px] font-extrabold text-white">
                      Next Level
                    </span>
                  </div>
                </div>
              )}

              {/* Generated Video Output */}
              {!turn.streaming && turn.generatedVideoUrl && (
                <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <video
                    src={turn.generatedVideoUrl}
                    controls
                    playsInline
                    className="max-h-[380px] w-full rounded-xl bg-black"
                  />
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <a
                      href={turn.generatedVideoUrl}
                      download={`bnx_ai_video_${turn.id}.mp4`}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-3 text-xs font-bold text-white shadow-sm"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download Video
                    </a>
                    {onDiscardMediaTurn && (
                      <button
                        type="button"
                        onClick={() => onDiscardMediaTurn(turn)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 text-xs font-bold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-300"
                      >
                        Discard (Vanish)
                      </button>
                    )}
                    <span className="bnx-next-level-badge ml-auto inline-flex items-center rounded-full bg-gradient-to-r from-cyan-500 via-indigo-500 to-fuchsia-500 px-2.5 py-0.5 font-mono text-[10px] font-extrabold text-white">
                      Next Level
                    </span>
                  </div>
                </div>
              )}

              {/* High-Level HTML Security Notice */}
              {!turn.streaming && turn.highSecurityNotice && (
                <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-amber-500/45 bg-amber-500/12 p-3 text-xs text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                  <div className="space-y-1 leading-relaxed">
                    <div className="font-bold">
                      High-Level HTML Security Mode Active (BNX AI STUDIO Shield)
                    </div>
                    <p>{turn.highSecurityNotice}</p>
                  </div>
                </div>
              )}

              {/* Mode B: Universal App & Termux Automation Action Card (Glassmorphic) */}
              {!turn.streaming && turn.automationAction && (
                <div
                  className={`mt-3 rounded-2xl border p-3.5 backdrop-blur-md transition-all duration-200 ${
                    turn.automationAction.status === 'blocked'
                      ? 'border-rose-500/30 bg-rose-500/[0.07] dark:bg-rose-950/35'
                      : 'border-emerald-500/30 bg-white/80 dark:border-emerald-400/25 dark:bg-slate-900/75'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                      <span
                        className={`flex h-7 w-7 items-center justify-center rounded-xl border ${
                          turn.automationAction.status === 'blocked'
                            ? 'border-rose-500/30 bg-rose-500/15 text-rose-500'
                            : 'border-emerald-500/30 bg-emerald-500/15 text-emerald-500'
                        }`}
                      >
                        {turn.automationAction.status === 'blocked' ? (
                          <ShieldAlert className="h-3.5 w-3.5" />
                        ) : (
                          <Terminal className="h-3.5 w-3.5" />
                        )}
                      </span>
                      <span>
                        App Automation · {turn.automationAction.targetApp}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                      {turn.automationAction.status}
                    </span>
                  </div>
                  <div className="mt-2 rounded-xl border border-slate-200/80 bg-slate-950 px-3 py-2 font-mono text-[11px] text-cyan-300 dark:border-white/10">
                    {turn.automationAction.command}
                  </div>
                  {turn.automationAction.blockedReason && (
                    <p className="mt-1.5 text-[11px] text-rose-600 dark:text-rose-300">
                      {turn.automationAction.blockedReason}
                    </p>
                  )}
                  {turn.automationAction.status !== 'blocked' && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {onRunAutomationTurn && (
                        <button
                          type="button"
                          onClick={() => onRunAutomationTurn(turn)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white shadow-sm transition-all duration-200 hover:bg-emerald-500 active:scale-[0.98]"
                        >
                          <Play className="h-3.5 w-3.5" />
                          Execute Automation
                        </button>
                      )}
                      {onSaveMacroTurn && (
                        <button
                          type="button"
                          onClick={() => onSaveMacroTurn(turn)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-3.5 text-xs font-bold text-slate-700 transition-all duration-200 hover:border-cyan-500/40 dark:border-white/10 dark:bg-slate-800/80 dark:text-slate-200"
                        >
                          <Bookmark className="h-3.5 w-3.5" />
                          Save Macro
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Interactive Sources / References Drawer */}
              {!turn.streaming && mergedSources.length > 0 && (
                <div className="mt-3 rounded-2xl border border-cyan-500/25 bg-cyan-500/5 p-2.5">
                  <button
                    type="button"
                    onClick={() => setSourcesOpen((prev) => !prev)}
                    className="flex min-h-[36px] w-full items-center justify-between gap-2 rounded-xl px-1.5 text-left text-[11px] font-bold text-cyan-700 transition hover:bg-cyan-500/10 dark:text-cyan-300"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Globe className="h-3.5 w-3.5" />
                      Sources / References ({mergedSources.length})
                    </span>
                    {sourcesOpen ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                  {sourcesOpen && (
                    <div className="mt-2 flex flex-wrap gap-2 border-t border-cyan-500/15 pt-2">
                      {mergedSources.map((src, idx) => (
                        <a
                          key={`${src.uri}-${idx}`}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-cyan-500/30 bg-white/85 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:border-cyan-500 dark:bg-slate-900/85 dark:text-slate-200"
                        >
                          <ExternalLink className="h-3 w-3 shrink-0 text-cyan-500" />
                          <span className="max-w-[240px] truncate">{src.title || src.uri}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Inline GitHub Actions APK Build & Direct Install Card (Glassmorphic) */}
              {!turn.streaming && (turn.apkBuild || isApkRelatedTurn(turn)) && (
                <div className="mt-3 rounded-2xl border border-indigo-500/25 bg-white/80 p-3.5 backdrop-blur-md transition-all duration-200 dark:border-indigo-400/20 dark:bg-slate-900/75">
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
                <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white/70 p-1.5 backdrop-blur-md dark:border-white/10 dark:bg-slate-900/60">
                  <button
                    type="button"
                    onClick={() => (isSpeaking ? onStopSpeak() : onSpeakTurn(turn))}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-semibold transition-all duration-200 ${
                      isSpeaking
                        ? 'border-amber-500/50 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                        : 'border-slate-200/80 bg-white/80 text-slate-700 hover:border-cyan-500/50 dark:border-white/10 dark:bg-slate-800/80 dark:text-slate-200'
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
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-1 text-xs font-semibold text-slate-700 transition-all duration-200 hover:border-cyan-500/50 dark:border-white/10 dark:bg-slate-800/80 dark:text-slate-200"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => onSaveTurn(turn)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-1 text-xs font-semibold text-slate-700 transition-all duration-200 hover:border-cyan-500/50 dark:border-white/10 dark:bg-slate-800/80 dark:text-slate-200"
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    Save
                  </button>
                  {looksMusical && (
                    <button
                      type="button"
                      onClick={() => onSaveMusic(turn)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-pink-500/35 bg-pink-500/10 px-3 py-1 text-xs font-semibold text-pink-600 transition-all duration-200 hover:bg-pink-500/20 dark:text-pink-300"
                    >
                      <Music className="h-3.5 w-3.5" />
                      Music
                    </button>
                  )}
                  {bundledHtml && (
                    <button
                      type="button"
                      onClick={() => onPreviewHtml(bundledHtml)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-700 transition-all duration-200 hover:bg-cyan-500/20 dark:text-cyan-300"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Preview
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSendToApk(turn)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-violet-500/35 bg-violet-500/10 px-3 py-1 text-xs font-semibold text-violet-700 transition-all duration-200 hover:bg-violet-500/20 dark:text-violet-300"
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    APK Studio
                  </button>
                  <span className="ml-auto hidden items-center gap-1 pr-1.5 font-mono text-[11px] text-slate-400 tabular-nums sm:inline-flex">
                    <Code2 className="h-3.5 w-3.5" />
                    {artifacts.length > 0 ? `${artifacts.length} files` : 'Indexed'}
                  </span>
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
