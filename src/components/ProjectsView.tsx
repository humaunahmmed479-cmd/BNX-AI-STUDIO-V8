import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Download,
  ExternalLink,
  FileText,
  FolderArchive,
  GitBranch,
  HardDrive,
  Loader2,
  Package,
  RefreshCw,
  Smartphone,
  Trash2,
  Wrench,
} from 'lucide-react';
import type { ApkConfig, CachedBuildItem, SavedProject } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';
import { PWAInstallButton } from './PWAInstallButton';

interface ProjectsViewProps {
  isAdmin: boolean;
  adminEmail?: string;
  adminUid?: string;
  apkCfg: ApkConfig;
  githubRepo: string;
  projectNotes: string;
  history: SavedProject[];
  stagedHtml: string;
  onChangeApkCfg: (cfg: ApkConfig) => void;
  onChangeGithubRepo: (repo: string) => void;
  onChangeProjectNotes: (notes: string) => void;
  onLoadProjectToBuilder: (project: SavedProject) => void;
  onDeleteProject: (id: string) => void;
  onClearProjects: () => void;
  onToast: (msg: string) => void;
  onCopy: (text: string) => void;
  onPreviewHtml: (html: string) => void;
}

interface BuildStepState {
  label: string;
  status: 'wait' | 'active' | 'done';
  ms?: number;
}

interface GithubRunItem {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  htmlUrl: string;
  createdAt: string;
  commitMessage: string;
}

interface GithubArtifactItem {
  id: number;
  name: string;
  sizeBytes: number;
  expired: boolean;
  downloadUrl: string;
  installApkUrl?: string;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  isAdmin,
  adminEmail,
  adminUid,
  apkCfg,
  githubRepo,
  projectNotes,
  history,
  stagedHtml,
  onChangeApkCfg,
  onChangeGithubRepo,
  onChangeProjectNotes,
  onLoadProjectToBuilder,
  onDeleteProject,
  onClearProjects,
  onToast,
  onCopy,
  onPreviewHtml,
}) => {
  const [building, setBuilding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [steps, setSteps] = useState<BuildStepState[]>([]);
  const [latestBuild, setLatestBuild] = useState<CachedBuildItem | null>(null);
  const [cachedBuilds, setCachedBuilds] = useState<CachedBuildItem[]>([]);
  const [cacheDir, setCacheDir] = useState('');
  const [inspectProject, setInspectProject] = useState<SavedProject | null>(null);
  const [confirmClearProjects, setConfirmClearProjects] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // GitHub Actions APK Factory State (Central Admin Repo)
  const [hasGithubToken, setHasGithubToken] = useState<boolean | null>(null);
  const [githubReady, setGithubReady] = useState<boolean>(false);
  const [centralRepo, setCentralRepo] = useState<string>('');
  const [suggestedRepo, setSuggestedRepo] = useState<string>('');
  const [savingCentralRepo, setSavingCentralRepo] = useState(false);
  const [ghPushing, setGhPushing] = useState(false);
  const [ghRuns, setGhRuns] = useState<GithubRunItem[]>([]);
  const [ghLoadingRuns, setGhLoadingRuns] = useState(false);
  const [ghAppDir, setGhAppDir] = useState('');
  const [ghErrorMsg, setGhErrorMsg] = useState('');
  const [selectedRunId, setSelectedRunId] = useState<number | null>(null);
  const [runArtifacts, setRunArtifacts] = useState<GithubArtifactItem[]>([]);
  const [runErrorLog, setRunErrorLog] = useState('');
  const [autoFixing, setAutoFixing] = useState(false);
  const [fixAttempt, setFixAttempt] = useState(0);

  const directApkHref = `/api/android/download-apk?appName=${encodeURIComponent(
    apkCfg.appName || 'BNX AI Studio'
  )}`;
  const cleanApkFileName = `${(apkCfg.appName || 'BNX_AI_Studio').replace(/[^a-zA-Z0-9_-]/g, '_')}.apk`;

  const directDownloadHref = `/api/android/direct-download?appName=${encodeURIComponent(
    apkCfg.appName || 'BNX AI Studio'
  )}&packageId=${encodeURIComponent(apkCfg.pkg || 'com.bnx.aistudio')}&versionName=${encodeURIComponent(
    apkCfg.ver || '1.0.0'
  )}&targetSdk=${encodeURIComponent(apkCfg.targetSdk || '35')}`;

  const cleanFileName = `${(apkCfg.appName || 'BNX_AI_Studio').replace(/[^a-zA-Z0-9_-]/g, '_')}_Android_Source.zip`;

  const refreshCache = async () => {
    try {
      const res = await fetch('/api/android/cache');
      if (!res.ok) return;
      const data = await res.json();
      setCacheDir(data.cacheDir || '');
      setCachedBuilds(Array.isArray(data.builds) ? data.builds : []);
    } catch {
      // ignore
    }
  };

  const checkGithubStatus = async () => {
    try {
      const res = await fetch('/api/github/config');
      if (!res.ok) return;
      const data = await res.json();
      setHasGithubToken(Boolean(data.hasToken));
      setGithubReady(Boolean(data.ready));
      if (data.centralRepo) {
        setCentralRepo(data.centralRepo);
      }
      const fallback = data.centralRepo || data.suggestedRepo || '';
      if (fallback) {
        setSuggestedRepo(fallback);
        if (isAdmin && !githubRepo.trim()) {
          onChangeGithubRepo(fallback);
        }
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    refreshCache();
    checkGithubStatus();
  }, []);

  const handleSaveCentralRepo = async () => {
    if (!isAdmin) return;
    const targetRepo = githubRepo.trim();
    if (!targetRepo) {
      onToast('প্রথমে GitHub রিপোজিটরি লিখুন (যেমন: username/apk-factory)');
      return;
    }
    setSavingCentralRepo(true);
    try {
      const res = await fetch('/api/admin/github-repo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminEmail,
          adminUid,
          repo: targetRepo,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setCentralRepo(data.centralRepo);
      onChangeGithubRepo(data.centralRepo);
      setGithubReady(Boolean(hasGithubToken && data.centralRepo));
      onToast(`সেন্ট্রাল GitHub রিপো সেভ হয়েছে: ${data.centralRepo}`);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'সেন্ট্রাল রিপো সেভ ব্যর্থ হয়েছে');
    } finally {
      setSavingCentralRepo(false);
    }
  };

  const fetchGithubRuns = async (repoOverride?: string) => {
    const targetRepo = isAdmin ? (repoOverride ?? githubRepo).trim() : centralRepo;
    setGhLoadingRuns(true);
    setGhErrorMsg('');
    try {
      const params = new URLSearchParams();
      if (targetRepo) params.set('repo', targetRepo);
      if (isAdmin && adminEmail) params.set('adminEmail', adminEmail);
      if (isAdmin && adminUid) params.set('adminUid', adminUid);
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await fetch(`/api/github/runs${qs}`);
      const data = await res.json();
      if (!res.ok) {
        setGhErrorMsg(data.error || `HTTP ${res.status}`);
        return;
      }
      const list = Array.isArray(data.runs) ? (data.runs as GithubRunItem[]) : [];
      setGhRuns(list);
      if (list.length > 0 && !selectedRunId) {
        inspectGithubRun(list[0].id, data.repo || targetRepo);
      }
    } catch (err: unknown) {
      setGhErrorMsg(err instanceof Error ? err.message : 'GitHub runs fetch failed.');
    } finally {
      setGhLoadingRuns(false);
    }
  };

  const inspectGithubRun = async (runId: number, repoOverride?: string) => {
    const targetRepo = isAdmin ? (repoOverride ?? githubRepo).trim() : centralRepo;
    setSelectedRunId(runId);
    setRunArtifacts([]);
    setRunErrorLog('');
    try {
      const params = new URLSearchParams({ runId: String(runId) });
      if (targetRepo) params.set('repo', targetRepo);
      if (isAdmin && adminEmail) params.set('adminEmail', adminEmail);
      if (isAdmin && adminUid) params.set('adminUid', adminUid);
      const res = await fetch(`/api/github/run-details?${params.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      setRunArtifacts(Array.isArray(data.artifacts) ? data.artifacts : []);
      setRunErrorLog(data.errorLogExcerpt || '');
    } catch {
      // ignore
    }
  };

  const handleBuildOnGithubActions = async () => {
    const targetRepo = isAdmin ? githubRepo.trim() : '';
    if (isAdmin && !targetRepo && !centralRepo) {
      onToast('প্রথমে GitHub রিপোজিটরি লিখুন (যেমন: username/apk-factory)');
      return;
    }
    setGhPushing(true);
    setGhErrorMsg('');
    try {
      const res = await fetch('/api/github/apk-build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isAdmin ? { repo: targetRepo, adminEmail, adminUid } : {}),
          appName: apkCfg.appName,
          packageId: apkCfg.pkg,
          versionName: apkCfg.ver,
          versionCode: apkCfg.versionCode,
          targetSdk: Number(apkCfg.targetSdk) || 35,
          defaultThinkingLevel: apkCfg.thinkingPower,
          templateStyle: apkCfg.templateStyle || 'compose',
          embeddedHtml: stagedHtml,
          projectNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      if (data.repo) setCentralRepo(data.repo);
      setGhAppDir(data.appDir || '');
      onChangeApkCfg({ ...apkCfg, versionCode: data.versionCode || apkCfg.versionCode });
      onToast('GitHub Actions-এ প্রজেক্ট পুশ ও APK বিল্ড শুরু হয়েছে!');
      window.setTimeout(() => fetchGithubRuns(data.repo || targetRepo), 2200);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'GitHub Actions build trigger failed.';
      setGhErrorMsg(msg);
      onToast(msg);
    } finally {
      setGhPushing(false);
    }
  };

  const handleAutoFixBuild = async () => {
    if (!runErrorLog || autoFixing || fixAttempt >= 5) return;
    const nextAttempt = fixAttempt + 1;
    setAutoFixing(true);
    try {
      const cleanName = (apkCfg.appName || 'bnx_app')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
      const res = await fetch('/api/github/auto-fix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isAdmin ? { repo: githubRepo.trim(), adminEmail, adminUid } : {}),
          appDir: ghAppDir || `apps/${cleanName}`,
          errorLog: runErrorLog,
          attempt: nextAttempt,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Auto-fix failed');
      setFixAttempt(nextAttempt);
      onToast(`Auto-fix #${nextAttempt}: ${data.patchedCount} ফাইল আপডেট ও রিবিল্ড শুরু!`);
      window.setTimeout(() => fetchGithubRuns(), 2500);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Auto-fix failed');
    } finally {
      setAutoFixing(false);
    }
  };

  const handleBuildPackage = async () => {
    if (building) return;
    setBuilding(true);
    setProgress(12);
    setSteps([
      { label: 'Preparing OS cache build workspace', status: 'active' },
      { label: 'Generating Gradle + Kotlin/Compose Project', status: 'wait' },
      { label: 'Wiring AndroidManifest & Built with BNX AI STUDIO', status: 'wait' },
      { label: 'Compressing Android Studio bundle in cache', status: 'wait' },
    ]);

    try {
      const t0 = performance.now();
      await new Promise((r) => setTimeout(r, 150));
      setProgress(40);
      const t1 = performance.now();
      const res = await fetch('/api/android/package', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appName: apkCfg.appName,
          packageId: apkCfg.pkg,
          versionName: apkCfg.ver,
          versionCode: apkCfg.versionCode,
          targetSdk: Number(apkCfg.targetSdk) || 35,
          defaultThinkingLevel: apkCfg.thinkingPower,
          templateStyle: apkCfg.templateStyle || 'compose',
          embeddedHtml: stagedHtml,
          projectNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      setProgress(100);
      setSteps([
        { label: 'Preparing OS cache build workspace', status: 'done', ms: Math.round(performance.now() - t0) },
        { label: 'Generating Gradle + Kotlin/Compose Project', status: 'done', ms: Math.round(performance.now() - t1) },
        { label: 'Wiring AndroidManifest & Built with BNX AI STUDIO', status: 'done', ms: 35 },
        { label: 'Compressing Android Studio bundle in cache', status: 'done', ms: data.tookMs || 120 },
      ]);
      setLatestBuild(data);
      await refreshCache();
      onToast(`Cached Android Studio bundle ready (${data.tookMs} ms)`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Build packaging failed.';
      onToast(msg);
    } finally {
      setBuilding(false);
    }
  };

  const handleClearCache = async () => {
    try {
      const res = await fetch('/api/android/cache', { method: 'DELETE' });
      if (res.ok) {
        setCachedBuilds([]);
        setLatestBuild(null);
        onToast('Build cache cleared');
      }
    } catch {
      onToast('Failed to clear cache');
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      {/* Direct Signed APK & Phone Install Card */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-cyan-500/35 bg-gradient-to-r from-cyan-500/10 via-indigo-500/10 to-purple-500/10 p-5 backdrop-blur-md">
        <div className="min-w-0 flex-1">
          <div className="font-display text-base font-bold text-slate-900 dark:text-white">
            Direct Android APK Download &amp; Phone Install
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            সাইন করা <code className="font-mono">/BNX_AI_STUDIO.apk</code> রুট ফোল্ডারে প্রস্তুত আছে—১ ক্লিকে ডাউনলোড বা PWA ইনস্টল করুন।
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={directApkHref}
            download={cleanApkFileName}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 text-xs font-bold text-white shadow-md transition hover:brightness-110"
          >
            <Download className="h-3.5 w-3.5" />
            Download APK ({cleanApkFileName})
          </a>
          <PWAInstallButton />
          <a
            href={directDownloadHref}
            download={cleanFileName}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white/80 px-3.5 text-xs font-bold text-slate-700 transition hover:border-cyan-500 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200"
          >
            <FolderArchive className="h-3.5 w-3.5" />
            Source (.zip)
          </a>
        </div>
      </div>

      {/* GitHub Actions APK Factory Card */}
      <div className="rounded-3xl border border-indigo-500/35 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-indigo-500/30 dark:bg-slate-900/85">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Cloud className="h-5 w-5 text-indigo-500" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                GitHub Actions APK Factory (Cloud Gradle Builder)
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {isAdmin
                ? 'অ্যাডমিনের GITHUB_TOKEN_APK ব্যবহার করে সেন্ট্রাল apk-factory রিপোতে সব ইউজারের Gradle প্রজেক্ট পুশ ও রিয়েল APK বিল্ড করে।'
                : 'অ্যাডমিনের সেন্ট্রাল GitHub Cloud সার্ভারের মাধ্যমে আপনার প্রজেক্টের রিয়েল Android APK তৈরি হয় (আপনার কোনো GitHub অ্যাকাউন্ট বা টোকেন লাগবে না)।'}
            </p>
          </div>
          <span
            className={`rounded-xl px-2.5 py-1 text-[11px] font-bold ${
              hasGithubToken
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
            }`}
          >
            {hasGithubToken === null
              ? 'Checking Cloud…'
              : isAdmin
              ? hasGithubToken
                ? 'GITHUB_TOKEN_APK Connected'
                : 'GITHUB_TOKEN_APK Missing in Env'
              : githubReady
              ? 'Cloud APK Factory Ready'
              : 'Admin Setup Pending'}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-3">
          {isAdmin ? (
            <div className="min-w-[240px] flex-1">
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <GitBranch className="h-3.5 w-3.5 text-indigo-500" />
                Central GitHub Repository (owner/repo)
              </label>
              <div className="flex gap-2">
                <input
                  value={githubRepo}
                  onChange={(e) => onChangeGithubRepo(e.target.value)}
                  placeholder={suggestedRepo || 'username/apk-factory'}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <button
                  type="button"
                  disabled={savingCentralRepo}
                  onClick={handleSaveCentralRepo}
                  className="min-h-[40px] shrink-0 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3 text-xs font-bold text-indigo-600 hover:bg-indigo-500/20 disabled:opacity-50 dark:text-indigo-300"
                >
                  {savingCentralRepo ? 'Saving…' : 'Save Repo'}
                </button>
              </div>
            </div>
          ) : (
            <div className="min-w-[240px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
              <span className="font-semibold text-indigo-600 dark:text-indigo-400">Central Admin Cloud:</span>{' '}
              {githubReady
                ? 'অটো-কানেক্টেড — সরাসরি নিচের বাটনে চাপ দিয়ে APK বিল্ড ও ডাউনলোড করুন।'
                : 'অ্যাডমিন সার্ভার কনফিগার করলেই ক্লাউড APK বিল্ড চালু হবে।'}
            </div>
          )}

          <button
            type="button"
            disabled={ghPushing || (!isAdmin && !githubReady)}
            onClick={handleBuildOnGithubActions}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 px-4 text-xs font-bold text-white shadow-md transition hover:brightness-110 disabled:opacity-55"
          >
            {ghPushing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Cloud className="h-4 w-4" />}
            {ghPushing ? 'পুশ ও ট্রিগার হচ্ছে…' : 'Push & Build APK on GitHub Actions'}
          </button>

          <button
            type="button"
            disabled={ghLoadingRuns || (!isAdmin && !githubReady) || (isAdmin && !githubRepo.trim() && !centralRepo)}
            onClick={() => fetchGithubRuns()}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-xs font-bold text-slate-700 hover:border-indigo-500 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${ghLoadingRuns ? 'animate-spin' : ''}`} />
            Check Runs
          </button>
        </div>

        {ghErrorMsg && (
          <div className="mt-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300">
            {ghErrorMsg}
          </div>
        )}

        {ghRuns.length > 0 && (
          <div className="mt-4 space-y-2">
            <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
              সাম্প্রতিক GitHub Actions বিল্ডসমূহ
            </div>
            <div className="space-y-2">
              {ghRuns.slice(0, 4).map((run) => (
                <div
                  key={run.id}
                  onClick={() => inspectGithubRun(run.id)}
                  className={`cursor-pointer rounded-2xl border p-3 text-xs transition ${
                    selectedRunId === run.id
                      ? 'border-indigo-500 bg-indigo-500/10'
                      : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/60'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {run.commitMessage || run.name}
                    </span>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-lg px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                          run.conclusion === 'success'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : run.conclusion === 'failure'
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                            : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                        }`}
                      >
                        {run.conclusion || run.status}
                      </span>
                      <a
                        href={run.htmlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-indigo-500 hover:underline"
                        title="Open in GitHub"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {runArtifacts.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {runArtifacts.map((art) => (
                  <React.Fragment key={art.id}>
                    {art.installApkUrl && (
                      <a
                        href={art.installApkUrl}
                        download={cleanApkFileName}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-3.5 text-xs font-bold text-white hover:brightness-110"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Install APK ({cleanApkFileName})
                      </a>
                    )}
                    <a
                      href={art.downloadUrl}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 text-xs font-bold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {art.name}.zip ({Math.max(1, Math.round(art.sizeBytes / 1024))} KB)
                    </a>
                  </React.Fragment>
                ))}
              </div>
            )}

            {runErrorLog && (
              <div className="mt-3 space-y-2 rounded-2xl border border-rose-500/35 bg-rose-500/5 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-rose-600 dark:text-rose-300">
                    Build Failure Log Detected
                  </span>
                  <button
                    type="button"
                    disabled={autoFixing || fixAttempt >= 5}
                    onClick={handleAutoFixBuild}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-rose-600 px-3 text-xs font-bold text-white disabled:opacity-50"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    {autoFixing ? 'Auto-Fixing…' : `AI Auto-Fix & Retry (${fixAttempt}/5)`}
                  </button>
                </div>
                <pre className="max-h-40 overflow-auto rounded-xl bg-slate-950 p-2.5 font-mono text-[10px] text-rose-200">
                  {runErrorLog}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Native Android Build Studio Card */}
      <div className="rounded-3xl border border-slate-200 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-cyan-500" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Native Android APK Project Studio
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Kotlin + Jetpack Compose অথবা WebView টেমপ্লেট, Gradle Wrapper এবং &quot;Built with BNX AI STUDIO&quot; ক্রেডিটসহ পূর্ণ প্রজেক্ট তৈরি করে।
            </p>
          </div>
          <div className="text-right font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
            Target SDK {apkCfg.targetSdk} · Code #{apkCfg.versionCode}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              App Name
            </label>
            <input
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              value={apkCfg.appName}
              onChange={(e) => onChangeApkCfg({ ...apkCfg, appName: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Package ID
            </label>
            <input
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              value={apkCfg.pkg}
              onChange={(e) => onChangeApkCfg({ ...apkCfg, pkg: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Version
            </label>
            <input
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              value={apkCfg.ver}
              onChange={(e) => onChangeApkCfg({ ...apkCfg, ver: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Target SDK
            </label>
            <input
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              value={apkCfg.targetSdk}
              onChange={(e) => onChangeApkCfg({ ...apkCfg, targetSdk: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              UI Architecture
            </label>
            <select
              value={apkCfg.templateStyle || 'compose'}
              onChange={(e) =>
                onChangeApkCfg({
                  ...apkCfg,
                  templateStyle: e.target.value === 'webview' ? 'webview' : 'compose',
                })
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="compose">Kotlin + Jetpack Compose</option>
              <option value="webview">HTML5 WebView Wrapper</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={building}
            onClick={handleBuildPackage}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-indigo-500 to-pink-500 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-indigo-500/20 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-60 sm:flex-none"
          >
            {building ? <Loader2 className="h-4 w-4 animate-spin" /> : <Package className="h-4 w-4" />}
            {building ? 'Packaging in Cache…' : 'Package Android Project (Cache ZIP)'}
          </button>

          {latestBuild && (
            <a
              href={`/api/android/download/${encodeURIComponent(latestBuild.buildId)}`}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-sm font-bold text-emerald-700 transition hover:bg-emerald-500/25 dark:text-emerald-300"
            >
              <Download className="h-4 w-4" />
              Download ZIP ({Math.max(1, Math.round(latestBuild.sizeBytes / 1024))} KB)
            </a>
          )}
        </div>

        {stagedHtml && (
          <p className="mt-2.5 text-xs text-cyan-600 dark:text-cyan-400">
            Staged HTML asset attached ({stagedHtml.length} chars) — included in <code className="font-mono">app/src/main/assets/studio_preview.html</code>.
          </p>
        )}

        {steps.length > 0 && (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Cache Build Pipeline</span>
              <span className="font-mono tabular-nums text-cyan-600 dark:text-cyan-400">{progress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-purple-500 to-pink-500 transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
            <div className="mt-3 space-y-1.5">
              {steps.map((s) => (
                <div
                  key={s.label}
                  className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-xs dark:bg-slate-900"
                >
                  <span className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                    {s.status === 'done' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-500" />
                    )}
                    {s.label}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-400">
                    {s.status === 'done' ? `${s.ms ?? 0} ms` : 'Running'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* PROJECT_NOTES.md Memory Editor */}
      <div className="rounded-3xl border border-slate-200 bg-white/90 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-cyan-500" />
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            PROJECT_NOTES.md (Project Memory)
          </h3>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          এই প্রজেক্ট নোটগুলো আপনার লোকাল মেমোরিতে সেভ থাকবে এবং Android প্রজেক্ট ও GitHub রিপোতে স্বয়ংক্রিয়ভাবে যুক্ত হবে।
        </p>
        <textarea
          rows={5}
          value={projectNotes}
          onChange={(e) => onChangeProjectNotes(e.target.value)}
          className="mt-3 w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100"
        />
      </div>

      {/* OS Cache Artifacts List */}
      <div className="rounded-3xl border border-slate-200 bg-white/90 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-violet-500" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Cached Build Artifacts ({cachedBuilds.length})
            </h3>
          </div>
          {cachedBuilds.length > 0 && (
            <button
              type="button"
              onClick={handleClearCache}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Cache
            </button>
          )}
        </div>
        {cacheDir && (
          <p className="mt-1 truncate font-mono text-[11px] text-slate-400">
            Cache path: {cacheDir}
          </p>
        )}

        {cachedBuilds.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            No cached packages yet.
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {cachedBuilds.map((item) => (
              <div
                key={item.buildId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/50"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <FolderArchive className="h-4 w-4 shrink-0 text-cyan-500" />
                    <span className="truncate">{item.zipName}</span>
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                    {item.packageId} · SDK {item.targetSdk} · {Math.max(1, Math.round(item.sizeBytes / 1024))} KB
                  </div>
                </div>
                <a
                  href={`/api/android/download/${encodeURIComponent(item.buildId)}`}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-700 hover:bg-cyan-500/20 dark:text-cyan-300"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Saved AI Projects with Safe Delete Confirmation */}
      <div className="rounded-3xl border border-slate-200 bg-white/90 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Saved AI Projects ({history.length})
          </h3>
          {history.length > 0 && !confirmClearProjects && (
            <button
              type="button"
              onClick={() => setConfirmClearProjects(true)}
              className="min-h-[34px] rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:border-rose-400 hover:text-rose-500 dark:border-slate-700 dark:text-slate-300"
            >
              Clear All
            </button>
          )}
          {confirmClearProjects && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs">
              <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
              <span className="font-semibold text-rose-600 dark:text-rose-300">সব প্রজেক্ট মুছবেন?</span>
              <button
                type="button"
                onClick={() => {
                  onClearProjects();
                  setConfirmClearProjects(false);
                }}
                className="rounded-lg bg-rose-600 px-2.5 py-1 font-bold text-white"
              >
                হ্যাঁ, মুছুন
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearProjects(false)}
                className="rounded-lg border border-slate-300 px-2 py-1 text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                বাতিল
              </button>
            </div>
          )}
        </div>

        {history.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            চ্যাট থেকে যেকোনো AI উত্তর Save Project করলে এখানে জমা থাকবে।
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {history.map((item) => (
              <div
                key={item.id}
                onClick={() => setInspectProject(item)}
                className="cursor-pointer rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 transition hover:border-cyan-400 dark:border-slate-800 dark:bg-slate-950/60"
              >
                <div className="text-[11px] text-slate-400">
                  {item.at} · {item.profile} · <span className="font-mono tabular-nums">{item.ms} ms</span>
                </div>
                <div className="mt-1 line-clamp-1 text-sm font-bold text-slate-900 dark:text-white">
                  {item.prompt}
                </div>
                <div className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                  {item.res}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onLoadProjectToBuilder(item);
                    }}
                    className="min-h-[32px] rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300"
                  >
                    Load to Studio
                  </button>
                  {confirmDeleteId === item.id ? (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-1.5 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteProject(item.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[30px] rounded-lg bg-rose-600 px-2.5 font-bold text-white"
                      >
                        নিশ্চিত মুছুন
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[30px] rounded-lg border border-slate-300 px-2 dark:border-slate-700"
                      >
                        না
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteId(item.id);
                      }}
                      className="min-h-[32px] rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Saved Project Inspector Modal */}
      {inspectProject && (
        <div
          onClick={() => setInspectProject(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {inspectProject.prompt}
            </h3>
            <div className="mt-3">
              <MarkdownRenderer
                content={inspectProject.res}
                onCopy={onCopy}
                onPreviewHtml={onPreviewHtml}
              />
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setInspectProject(null)}
                className="min-h-[40px] rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
