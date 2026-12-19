import React, { useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Copy,
  FolderGit2,
  Globe,
  KeyRound,
  Lock,
  Play,
  Rocket,
  Send,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import type { UserFeatureAccess } from '../types';

interface DeveloperControllerModalProps {
  isAdmin: boolean;
  hasDeveloperAccess: boolean;
  features?: UserFeatureAccess;
  developerToken: string;
  netlifyToken: string;
  replitToken: string;
  githubRepo: string;
  deviceId: string;
  onSetDeveloperToken: (token: string) => void;
  onSetNetlifyToken: (token: string) => void;
  onSetReplitToken: (token: string) => void;
  onRequestDeveloperAccess: () => Promise<void> | void;
  onOpenGithubImport: () => void;
  onOpenGithubPublish: () => void;
  onDeployNetlify?: () => Promise<void> | void;
  onRequestMultiCloudDeploy?: () => void;
  onDeployReplit?: () => Promise<void> | void;
  onVerifyRepoBuild?: (repoFullName: string, command: string) => Promise<void> | void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const DeveloperControllerModal: React.FC<DeveloperControllerModalProps> = ({
  isAdmin,
  hasDeveloperAccess,
  features,
  developerToken,
  netlifyToken,
  replitToken,
  githubRepo,
  deviceId,
  onSetDeveloperToken,
  onSetNetlifyToken,
  onSetReplitToken,
  onRequestDeveloperAccess,
  onOpenGithubImport,
  onOpenGithubPublish,
  onDeployNetlify,
  onRequestMultiCloudDeploy,
  onDeployReplit,
  onVerifyRepoBuild,
  onClose,
  onToast,
}) => {
  const authorized = isAdmin || hasDeveloperAccess;
  const [tokenInput, setTokenInput] = useState(developerToken);
  const [netlifyInput, setNetlifyInput] = useState(netlifyToken);
  const [replitInput, setReplitInput] = useState(replitToken);
  const [repoInput, setRepoInput] = useState(githubRepo);
  const [buildCmdInput, setBuildCmdInput] = useState('npm run build');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [requested, setRequested] = useState(false);

  const permBadges = [
    { label: 'Developer', on: isAdmin || Boolean(features?.developer) },
    { label: 'AI Command', on: isAdmin || Boolean(features?.aiCommand) },
    { label: 'AI App', on: isAdmin || Boolean(features?.aiApp) },
    { label: 'Display Over', on: isAdmin || Boolean(features?.displayOver) },
    {
      label: 'Linux AI',
      on: isAdmin || (Boolean(features?.developer) && Boolean(features?.linuxAi)),
    },
  ];

  const handleSaveGithubToken = () => {
    const clean = tokenInput.trim();
    if (clean && clean.length < 12) {
      onToast('সঠিক GitHub Personal Access Token দিন।');
      return;
    }
    onSetDeveloperToken(clean);
    onToast(
      clean
        ? 'আপনার সেশন-আইসোলেটেড GitHub টোকেন মেমোরিতে যুক্ত হয়েছে।'
        : 'ব্যক্তিগত সেশন GitHub টোকেন মুছে ফেলা হয়েছে।'
    );
  };

  const handleSaveNetlifyToken = () => {
    const clean = netlifyInput.trim();
    if (clean && clean.length < 12) {
      onToast('সঠিক Netlify Personal Access Token দিন।');
      return;
    }
    onSetNetlifyToken(clean);
    onToast(
      clean
        ? 'Netlify Token সেশন মেমোরিতে যুক্ত হয়েছে (Deploy Ready)।'
        : 'Netlify Token রিমুভ হয়েছে।'
    );
  };

  const handleSaveReplitToken = () => {
    const clean = replitInput.trim();
    if (clean && clean.length < 10) {
      onToast('সঠিক Replit API / Connect Token দিন।');
      return;
    }
    onSetReplitToken(clean);
    onToast(
      clean
        ? 'Replit Token সেশন মেমোরিতে যুক্ত হয়েছে (Cloud Runner Ready)।'
        : 'Replit Token রিমুভ হয়েছে।'
    );
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-indigo-500/35 bg-white shadow-2xl dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-tr from-indigo-500 via-violet-500 to-cyan-500 text-white shadow-lg shadow-indigo-500/30">
              <Terminal className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                Developer Token Hub &amp; Dual-Layer Gate
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {authorized
                  ? 'GitHub + Netlify + Replit Session Isolation'
                  : 'Admin Authorization Required'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Dual-Layer Admin Status Strip */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
              <span>Dual-Layer Admin Permissions (Layer 1 + Layer 2)</span>
              <span className="font-mono text-[10px] text-cyan-500">Server-Verified</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {permBadges.map((b) => (
                <div
                  key={b.label}
                  className={`rounded-xl border px-2.5 py-1.5 text-center text-[11px] font-bold ${
                    b.on
                      ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {b.label}: {b.on ? 'ON' : 'LOCKED'}
                </div>
              ))}
            </div>
          </div>

          {/* Device Fingerprint ID */}
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="min-w-0">
              <div className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                Current Device ID
              </div>
              <div className="truncate font-mono text-xs font-semibold text-slate-900 dark:text-cyan-300">
                {deviceId}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (navigator.clipboard) void navigator.clipboard.writeText(deviceId);
                onToast('Device ID কপি হয়েছে');
              }}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-[11px] font-bold dark:border-slate-700 dark:bg-slate-900"
            >
              <Copy className="h-3 w-3" /> Copy
            </button>
          </div>

          {authorized ? (
            <>
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                <div className="flex items-center gap-1.5 font-bold">
                  <ShieldCheck className="h-4 w-4" />
                  Isolated Token Memory Active
                </div>
                <p className="mt-1 text-[11px] opacity-90">
                  এখানে বসানো GitHub, Netlify এবং Replit টোকেন শুধু আপনার ব্রাউজার সেশন মেমোরিতে থাকবে (localStorage বা Firestore-এ নয়)।
                </p>
              </div>

              {/* 1. GitHub Token */}
              <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <KeyRound className="h-3.5 w-3.5 text-indigo-500" />
                  1. GitHub Token (Personal Session Scoped)
                </label>
                <input
                  type="password"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="ghp_... (মেমোরিতে থাকবে, localStorage-এ নয়)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleSaveGithubToken}
                    className="flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 text-xs font-bold text-white"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Attach GitHub Token
                  </button>
                  {developerToken && (
                    <button
                      type="button"
                      onClick={() => {
                        setTokenInput('');
                        onSetDeveloperToken('');
                        onToast('GitHub সেশন টোকেন রিমুভ হয়েছে');
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-rose-500/35 px-3 text-xs font-bold text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Clear
                    </button>
                  )}
                </div>
              </div>

              {/* 2. Netlify Token (Directly below GitHub Token) */}
              <div className="space-y-2 rounded-2xl border border-teal-500/30 bg-teal-500/5 p-4 dark:bg-slate-950/60">
                <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <Globe className="h-3.5 w-3.5 text-teal-500" />
                  2. Netlify Token (Live HTML &amp; Static Site Deploy)
                </label>
                <input
                  type="password"
                  value={netlifyInput}
                  onChange={(e) => setNetlifyInput(e.target.value)}
                  placeholder="nfp_... (Netlify Personal Access Token)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleSaveNetlifyToken}
                    className="flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-600 text-xs font-bold text-white"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Attach Netlify Token
                  </button>
                  {(onRequestMultiCloudDeploy || onDeployNetlify) && (
                    <button
                      type="button"
                      disabled={busyAction === 'netlify'}
                      onClick={() => {
                        if (onRequestMultiCloudDeploy) {
                          onRequestMultiCloudDeploy();
                        } else if (onDeployNetlify) {
                          setBusyAction('netlify');
                          Promise.resolve(onDeployNetlify()).finally(() => setBusyAction(null));
                        }
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-cyan-600 px-3.5 text-xs font-bold text-white disabled:opacity-50"
                    >
                      <Rocket className="h-3.5 w-3.5" />
                      {busyAction === 'netlify' ? 'Deploying…' : 'Deploy Live (Netlify / Render)'}
                    </button>
                  )}
                  {netlifyToken && (
                    <button
                      type="button"
                      onClick={() => {
                        setNetlifyInput('');
                        onSetNetlifyToken('');
                        onToast('Netlify Token রিমুভ হয়েছে');
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-rose-500/35 px-2.5 text-xs font-bold text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* 3. Replit Token (Directly below Netlify Token) */}
              <div className="space-y-2 rounded-2xl border border-orange-500/30 bg-orange-500/5 p-4 dark:bg-slate-950/60">
                <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <Sparkles className="h-3.5 w-3.5 text-orange-500" />
                  3. Replit Token (Cloud Workspace &amp; Runner Sync)
                </label>
                <input
                  type="password"
                  value={replitInput}
                  onChange={(e) => setReplitInput(e.target.value)}
                  placeholder="Replit API / Connect SID Token..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-xs outline-none focus:border-orange-500 dark:border-slate-700 dark:bg-slate-900"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleSaveReplitToken}
                    className="flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-orange-600 text-xs font-bold text-white"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Attach Replit Token
                  </button>
                  {onDeployReplit && (
                    <button
                      type="button"
                      disabled={busyAction === 'replit'}
                      onClick={() => {
                        setBusyAction('replit');
                        Promise.resolve(onDeployReplit()).finally(() => setBusyAction(null));
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-rose-600 px-3.5 text-xs font-bold text-white disabled:opacity-50"
                    >
                      <Play className="h-3.5 w-3.5" />
                      {busyAction === 'replit' ? 'Syncing…' : 'Sync / Run Replit'}
                    </button>
                  )}
                  {replitToken && (
                    <button
                      type="button"
                      onClick={() => {
                        setReplitInput('');
                        onSetReplitToken('');
                        onToast('Replit Token রিমুভ হয়েছে');
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-rose-500/35 px-2.5 text-xs font-bold text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Repo Build Command Runner & Auto Error Fixer */}
              {onVerifyRepoBuild && (
                <div className="space-y-2 rounded-2xl border border-cyan-500/30 bg-cyan-500/5 p-4 dark:bg-slate-950/60">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    Connected Repo Build Command &amp; Auto-Fix
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      value={repoInput}
                      onChange={(e) => setRepoInput(e.target.value)}
                      placeholder="owner/repo"
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      value={buildCmdInput}
                      onChange={(e) => setBuildCmdInput(e.target.value)}
                      placeholder="npm run build / ./gradlew assembleDebug"
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busyAction === 'verify'}
                    onClick={() => {
                      setBusyAction('verify');
                      Promise.resolve(
                        onVerifyRepoBuild(repoInput.trim(), buildCmdInput.trim())
                      ).finally(() => setBusyAction(null));
                    }}
                    className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl bg-cyan-600 text-xs font-bold text-white disabled:opacity-50"
                  >
                    <Terminal className="h-3.5 w-3.5" />
                    {busyAction === 'verify'
                      ? 'Checking Build & Auto-Fix…'
                      : 'Check Repo Build & Run AI Error Fix'}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenGithubImport();
                  }}
                  className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 text-xs font-bold text-cyan-600 dark:text-cyan-300"
                >
                  <FolderGit2 className="h-4 w-4" />
                  Import Repo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenGithubPublish();
                  }}
                  className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-xs font-bold text-emerald-600 dark:text-emerald-300"
                >
                  <Code2 className="h-4 w-4" />
                  Publish Project
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4">
              <div className="flex items-center gap-2 text-sm font-extrabold text-amber-600 dark:text-amber-300">
                <Lock className="h-4 w-4" />
                Developer Option এখনো অ্যাক্টিভেট করা হয়নি
              </div>
              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                GitHub, Netlify ও Replit টোকেন আইসোলেশন এবং অটোমেশন ব্যবহার করতে অ্যাডমিনের কাছ থেকে{' '}
                <strong>Developer + AI Command / AI App</strong> অনুমতি অন করতে হবে।
              </p>
              <ul className="list-disc space-y-1 pl-4 text-[11px] text-slate-600 dark:text-slate-300">
                <li>ভেরিফায়েড ইমেইল অ্যাকাউন্ট সক্রিয় থাকতে হবে।</li>
                <li>অ্যাডমিন কনসোল &gt; Users &amp; Access থেকে আপনার প্রোফাইলের Developer, AI Command, AI App ও Display Over সুইচ ON করতে হবে।</li>
                <li>আপনার ব্যক্তিগত টোকেন শুধু আপনার নিজের সেশন মেমোরিতে থাকবে।</li>
              </ul>

              <button
                type="button"
                disabled={requested}
                onClick={() => {
                  setRequested(true);
                  void onRequestDeveloperAccess();
                }}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-xs font-bold text-white disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                {requested
                  ? 'অনুরোধ অ্যাডমিনের কাছে পাঠানো হয়েছে ✓'
                  : 'Request Developer Access (Admin-কে জানান)'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
