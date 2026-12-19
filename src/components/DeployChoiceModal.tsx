import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  ExternalLink,
  Globe,
  Loader2,
  Rocket,
  Server,
  ShieldCheck,
  X,
} from 'lucide-react';

export interface DeployTargetPayload {
  title?: string;
  siteName?: string;
  html?: string;
  files?: Record<string, string>;
  repoUrl?: string;
}

export interface MultiCloudDeployResult {
  ok: boolean;
  provider: 'netlify' | 'render';
  deployMode: 'static' | 'backend';
  siteName: string;
  deployUrl: string;
  adminUrl?: string;
  filesDeployed?: number;
  failoverUsed?: boolean;
}

interface DeployChoiceModalProps {
  open: boolean;
  target: DeployTargetPayload | null;
  netlifyToken?: string;
  githubToken?: string;
  renderToken?: string;
  onClose: () => void;
  onDeployed: (result: MultiCloudDeployResult) => void;
}

export const DeployChoiceModal: React.FC<DeployChoiceModalProps> = ({
  open,
  target,
  netlifyToken = '',
  githubToken = '',
  renderToken = '',
  onClose,
  onDeployed,
}) => {
  const [deployMode, setDeployMode] = useState<'static' | 'backend'>('static');
  const [siteName, setSiteName] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [sessionRenderKey, setSessionRenderKey] = useState(renderToken);
  const [deploying, setDeploying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<MultiCloudDeployResult | null>(null);

  useEffect(() => {
    if (!open || !target) return;
    setSiteName((target.siteName || target.title || 'bnx-studio-app').slice(0, 48));
    setRepoUrl(target.repoUrl || '');
    setSessionRenderKey(renderToken);
    setErrorMsg(null);
    setResult(null);
    const fileKeys = Object.keys(target.files || {}).map((k) => k.toLowerCase());
    const looksBackend = fileKeys.some(
      (k) =>
        k === 'server.ts' ||
        k === 'server.js' ||
        k === 'package.json' ||
        k.startsWith('api/') ||
        k.startsWith('routes/')
    );
    setDeployMode(looksBackend ? 'backend' : 'static');
  }, [open, target, renderToken]);

  if (!open || !target) return null;

  const handleConfirmDeploy = async () => {
    if (deploying) return;
    setDeploying(true);
    setErrorMsg(null);
    setResult(null);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (netlifyToken.trim()) headers['x-user-netlify-token'] = netlifyToken.trim();
      if (githubToken.trim()) headers['x-user-github-token'] = githubToken.trim();
      if (sessionRenderKey.trim()) headers['x-user-render-token'] = sessionRenderKey.trim();

      const res = await fetch('/api/deploy/multi-cloud', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          deployMode,
          siteName: siteName.trim() || target.siteName || target.title || 'bnx-studio-app',
          html: target.html || '',
          files: target.files || {},
          repoUrl: repoUrl.trim(),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as Partial<MultiCloudDeployResult> & {
        error?: string;
      };

      if (!res.ok || !data.deployUrl) {
        throw new Error(data.error || `Multi-cloud deploy failed (${res.status})`);
      }

      const finalResult: MultiCloudDeployResult = {
        ok: true,
        provider: data.provider === 'render' ? 'render' : 'netlify',
        deployMode: data.deployMode === 'backend' ? 'backend' : deployMode,
        siteName: data.siteName || siteName || 'bnx-app',
        deployUrl: data.deployUrl,
        adminUrl: data.adminUrl,
        filesDeployed: data.filesDeployed,
        failoverUsed: Boolean(data.failoverUsed),
      };

      setResult(finalResult);
      onDeployed(finalResult);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'ডিপ্লয় ব্যর্থ হয়েছে।');
    } finally {
      setDeploying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Multi-Cloud Live Deployment"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/15 text-teal-500">
              <Rocket className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Multi-Cloud Live Deploy
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {target.title || 'BNX Project'} · Netlify ⇄ Render Auto-Failover
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:text-slate-900 dark:border-slate-800 dark:text-slate-400 dark:hover:text-white"
            aria-label="Close deploy modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Ask-first Deployment Mode Selector */}
          <div>
            <p className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-200">
              আপনার অ্যাপের ধরন বেছে নিন (Ask-First Routing):
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setDeployMode('static')}
                className={`flex flex-col items-start gap-1.5 rounded-2xl border p-3.5 text-left transition ${
                  deployMode === 'static'
                    ? 'border-teal-500 bg-teal-500/10 ring-1 ring-teal-500/50'
                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <Globe className="h-4 w-4 text-teal-500" />
                  <span className="rounded-md bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-bold text-teal-600 dark:text-teal-300">
                    NETLIFY → RENDER
                  </span>
                </div>
                <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Static Frontend
                </span>
                <span className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                  HTML/CSS/JS ও SPA সাইট। Netlify প্রাইমারি; ব্যর্থ হলে অটো-ফেইলওভার Render-এ।
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDeployMode('backend')}
                className={`flex flex-col items-start gap-1.5 rounded-2xl border p-3.5 text-left transition ${
                  deployMode === 'backend'
                    ? 'border-indigo-500 bg-indigo-500/10 ring-1 ring-indigo-500/50'
                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <Server className="h-4 w-4 text-indigo-500" />
                  <span className="rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-300">
                    RENDER → NETLIFY
                  </span>
                </div>
                <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Backend Server App
                </span>
                <span className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                  Express / API সহ ওয়েব সার্ভিস। Render প্রাইমারি; ব্যর্থ হলে Netlify ব্যাকআপ।
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Site / Service Name
              </span>
              <input
                type="text"
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
                placeholder="bnx-studio-live"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-teal-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                GitHub Repo URL (ঐচ্ছিক Render-এর জন্য)
              </span>
              <input
                type="text"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/user/repo"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-teal-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
              Render API Key Override (সেশন-অনলি · খালি রাখলে সার্ভার ভল্ট ব্যবহার হবে)
            </span>
            <input
              type="password"
              value={sessionRenderKey}
              onChange={(e) => setSessionRenderKey(e.target.value)}
              placeholder="rnd_... (optional session override)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
            />
          </label>

          {errorMsg && (
            <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-medium text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          {result && (
            <div className="space-y-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  {result.provider === 'render' ? 'Render' : 'Netlify'} লাইভ হয়েছে!
                </span>
                {result.failoverUsed && (
                  <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                    Auto-Failover Activated
                  </span>
                )}
              </div>
              <a
                href={result.deployUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-white/70 px-3 py-2 text-xs font-bold text-emerald-700 hover:bg-white dark:bg-slate-900/80 dark:text-emerald-300"
              >
                <span className="truncate">{result.deployUrl}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-teal-500" />
              {Object.keys(target.files || {}).length || (target.html ? 1 : 0)} ফাইল প্রস্তুত
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900"
              >
                Close
              </button>
              <button
                type="button"
                disabled={deploying}
                onClick={() => void handleConfirmDeploy()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-indigo-600 px-4 py-2 text-xs font-extrabold text-white shadow-md hover:opacity-95 disabled:opacity-60"
              >
                {deploying ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Deploying…
                  </>
                ) : (
                  <>
                    <Cloud className="h-3.5 w-3.5" />
                    Confirm & Deploy Live
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
