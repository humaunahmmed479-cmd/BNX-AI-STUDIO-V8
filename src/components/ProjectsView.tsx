import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileCode2,
  FileText,
  FolderArchive,
  FolderDown,
  Gamepad2,
  GitBranch,
  Globe,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  MoreVertical,
  Package,
  Play,
  RefreshCw,
  Rocket,
  RotateCcw,
  Smartphone,
  Terminal,
  Trash2,
  Video,
  Wrench,
} from 'lucide-react';
import type {
  ApkConfig,
  CachedBuildItem,
  ProjectCategoryFilter,
  SavedProject,
  WatermarkSettings,
} from '../types';
import { inferProjectCategory } from '../lib/storage';
import { embedWatermarkInHtml } from '../lib/watermark';
import type { DeployTargetPayload } from './DeployChoiceModal';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ProjectsViewProps {
  isAdmin: boolean;
  adminEmail?: string;
  adminUid?: string;
  userUid?: string;
  canApkBuild?: boolean;
  netlifyToken?: string;
  replitToken?: string;
  watermark: WatermarkSettings;
  apkCfg: ApkConfig;
  githubRepo: string;
  projectNotes: string;
  history: SavedProject[];
  stagedHtml: string;
  onChangeApkCfg: (cfg: ApkConfig) => void;
  onChangeGithubRepo: (repo: string) => void;
  onChangeProjectNotes: (notes: string) => void;
  onLoadProjectToBuilder: (project: SavedProject) => void;
  onRenameProject: (id: string, nextTitle: string) => void;
  onSaveBuiltApkProject?: (project: SavedProject) => void;
  onStartPipelinePrompt?: (prompt: string) => void;
  onUpdateProjectDeploy?: (id: string, liveDeployUrl: string, provider: 'netlify' | 'replit' | 'render') => void;
  onRequestDeploy?: (target: DeployTargetPayload, projectId?: string) => void;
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

function formatMmSs(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

async function saveBlobDevice(blob: Blob, filename: string, onToast: (m: string) => void) {
  try {
    const pickerWin = window as unknown as {
      showSaveFilePicker?: (opts: { suggestedName: string }) => Promise<{
        createWritable: () => Promise<{ write: (b: Blob) => Promise<void>; close: () => Promise<void> }>;
      }>;
    };
    if (pickerWin.showSaveFilePicker) {
      const handle = await pickerWin.showSaveFilePicker({ suggestedName: filename });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      onToast(`ডিভাইসে সেভ হয়েছে: ${filename}`);
      return;
    }
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  onToast(`ডাউনলোড শুরু হয়েছে: ${filename}`);
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  isAdmin,
  adminEmail,
  adminUid,
  userUid,
  canApkBuild = true,
  netlifyToken = '',
  replitToken = '',
  watermark,
  apkCfg,
  githubRepo,
  projectNotes,
  history,
  stagedHtml,
  onChangeApkCfg,
  onChangeGithubRepo,
  onChangeProjectNotes,
  onLoadProjectToBuilder,
  onRenameProject,
  onSaveBuiltApkProject,
  onStartPipelinePrompt,
  onUpdateProjectDeploy,
  onRequestDeploy,
  onDeleteProject,
  onClearProjects,
  onToast,
  onCopy,
  onPreviewHtml,
}) => {
  const [deployingProjectId, setDeployingProjectId] = useState<string | null>(null);
  const [building, setBuilding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [steps, setSteps] = useState<BuildStepState[]>([]);
  const [latestBuild, setLatestBuild] = useState<CachedBuildItem | null>(null);
  const [cachedBuilds, setCachedBuilds] = useState<CachedBuildItem[]>([]);
  const [cacheDir, setCacheDir] = useState('');
  const [inspectProject, setInspectProject] = useState<SavedProject | null>(null);
  const [confirmClearProjects, setConfirmClearProjects] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Category filter & Three-dot menu state
  const [categoryFilter, setCategoryFilter] = useState<ProjectCategoryFilter>('all');
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  // GitHub Actions APK Factory State
  const [hasGithubToken, setHasGithubToken] = useState<boolean | null>(null);
  const [githubReady, setGithubReady] = useState<boolean>(false);
  const [centralRepo, setCentralRepo] = useState<string>('');
  const [suggestedRepo, setSuggestedRepo] = useState<string>('');
  const [savingCentralRepo, setSavingCentralRepo] = useState(false);
  const [ghPushing, setGhPushing] = useState(false);
  const [ghBuildStartMs, setGhBuildStartMs] = useState<number | null>(null);
  const [ghTimerSec, setGhTimerSec] = useState(0);
  const [ghRuns, setGhRuns] = useState<GithubRunItem[]>([]);
  const [ghLoadingRuns, setGhLoadingRuns] = useState(false);
  const [ghAppDir, setGhAppDir] = useState('');
  const [ghErrorMsg, setGhErrorMsg] = useState('');
  const [selectedRunId, setSelectedRunId] = useState<number | null>(null);
  const [runArtifacts, setRunArtifacts] = useState<GithubArtifactItem[]>([]);
  const [runErrorLog, setRunErrorLog] = useState('');
  const [autoFixing, setAutoFixing] = useState(false);
  const [fixAttempt, setFixAttempt] = useState(0);
  const [savingApkDevice, setSavingApkDevice] = useState(false);
  const [rerunningRunId, setRerunningRunId] = useState<number | null>(null);
  const [showOsCache, setShowOsCache] = useState(false);

  const liveOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const directDownloadHref = `/api/android/direct-download?appName=${encodeURIComponent(
    apkCfg.appName || 'BNX AI Studio'
  )}&packageId=${encodeURIComponent(apkCfg.pkg || 'com.bnx.aistudio')}&versionName=${encodeURIComponent(
    apkCfg.ver || '1.0.0'
  )}&targetSdk=${encodeURIComponent(apkCfg.targetSdk || '35')}&backendUrl=${encodeURIComponent(
    liveOrigin
  )}`;

  const cleanApkFileName = `${(apkCfg.appName || 'BNX_AI_Studio').replace(/[^a-zA-Z0-9_-]/g, '_')}.apk`;
  const cleanFileName = `${(apkCfg.appName || 'BNX_AI_Studio').replace(/[^a-zA-Z0-9_-]/g, '_')}_Android_Source.zip`;

  const hasActiveGhRun = ghRuns.some(
    (r) => r.status === 'in_progress' || r.status === 'queued'
  );

  useEffect(() => {
    if (!ghPushing && !hasActiveGhRun) return;
    if (!ghBuildStartMs) {
      setGhBuildStartMs(Date.now());
      setGhTimerSec(0);
    }
    const tid = window.setInterval(() => {
      setGhTimerSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(tid);
  }, [ghPushing, hasActiveGhRun, ghBuildStartMs]);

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
      if (data.centralRepo) setCentralRepo(data.centralRepo);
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

  const categorizedCounts = useMemo(() => {
    const counts = { all: history.length, apps: 0, html: 0, photo: 0 };
    for (const h of history) {
      const cat = inferProjectCategory(h);
      counts[cat] += 1;
    }
    return counts;
  }, [history]);

  const filteredHistory = useMemo(() => {
    if (categoryFilter === 'all') return history;
    return history.filter((item) => inferProjectCategory(item) === categoryFilter);
  }, [history, categoryFilter]);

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
        body: JSON.stringify({ adminEmail, adminUid, repo: targetRepo }),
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

  const inspectGithubRun = async (runId: number, repoOverride?: string) => {
    const targetRepo = isAdmin ? (repoOverride ?? githubRepo).trim() : centralRepo;
    setSelectedRunId(runId);
    setRunArtifacts([]);
    setRunErrorLog('');
    try {
      const params = new URLSearchParams({
        runId: String(runId),
        appName: apkCfg.appName || 'BNX_AI_Studio',
      });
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
      if (list.length > 0) {
        await inspectGithubRun(list[0].id, data.repo || targetRepo);
      }
    } catch (err: unknown) {
      setGhErrorMsg(err instanceof Error ? err.message : 'GitHub runs fetch failed.');
    } finally {
      setGhLoadingRuns(false);
    }
  };

  const handleBuildOnGithubActions = async (projectOverride?: SavedProject) => {
    if (!canApkBuild && !isAdmin) {
      onToast('অ্যাডমিন আপনার অ্যাকাউন্টের APK বিল্ড সুবিধা বন্ধ রেখেছেন।');
      return;
    }
    const targetRepo = isAdmin ? (projectOverride?.githubRepo || githubRepo).trim() : '';
    if (isAdmin && !targetRepo && !centralRepo) {
      onToast('প্রথমে GitHub রিপোজিটরি লিখুন (যেমন: username/apk-factory)');
      return;
    }
    const cfgToUse = projectOverride?.apkCfg
      ? { ...apkCfg, ...projectOverride.apkCfg }
      : apkCfg;

    setGhPushing(true);
    setGhBuildStartMs(Date.now());
    setGhTimerSec(0);
    setGhErrorMsg('');

    try {
      const res = await fetch('/api/github/apk-build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isAdmin ? { repo: targetRepo, adminEmail, adminUid } : {}),
          appName: cfgToUse.appName,
          packageId: cfgToUse.pkg,
          versionName: cfgToUse.ver,
          versionCode: (cfgToUse.versionCode || 1) + (projectOverride ? 1 : 0),
          targetSdk: Number(cfgToUse.targetSdk) || 35,
          backendUrl: liveOrigin,
          defaultThinkingLevel: cfgToUse.thinkingPower,
          templateStyle: cfgToUse.templateStyle || 'compose',
          embeddedHtml: projectOverride?.embeddedHtml || stagedHtml,
          projectNotes: projectOverride?.projectNotes || projectNotes,
          existingAppDir: projectOverride?.appDir || ghAppDir || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (data.repo) setCentralRepo(data.repo);
      if (data.appDir) setGhAppDir(data.appDir);
      onChangeApkCfg({ ...cfgToUse, versionCode: data.versionCode || cfgToUse.versionCode });

      if (onSaveBuiltApkProject) {
        onSaveBuiltApkProject({
          id: projectOverride?.id || `app_${Date.now()}`,
          title: cfgToUse.appName,
          category: 'apps',
          buildStatus: 'building',
          prompt: projectOverride?.prompt || `${cfgToUse.appName} (${cfgToUse.pkg})`,
          res:
            projectOverride?.res ||
            `Android App Source synced to ${data.appDir || 'GitHub'}\n\nPackage: ${cfgToUse.pkg} v${cfgToUse.ver}`,
          model: 'gemini-4-neon',
          profile: 'APK Factory',
          ms: 0,
          at: new Date().toLocaleString(),
          appDir: data.appDir,
          githubRepo: data.repo,
          apkCfg: cfgToUse,
          files: projectOverride?.files,
          chatContext: projectOverride?.chatContext,
          embeddedHtml: projectOverride?.embeddedHtml || stagedHtml,
          projectNotes: projectOverride?.projectNotes || projectNotes,
          lastBuiltAt: new Date().toLocaleString(),
        });
      }

      onToast(
        projectOverride?.appDir
          ? `সোর্স থেকে আপডেট ও Rebuild শুরু হয়েছে (${data.appDir})`
          : 'GitHub Actions-এ প্রজেক্ট পুশ ও APK বিল্ড শুরু হয়েছে!'
      );
      window.setTimeout(() => fetchGithubRuns(data.repo || targetRepo), 2200);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'GitHub Actions build trigger failed.';
      setGhErrorMsg(msg);
      onToast(msg);
    } finally {
      setGhPushing(false);
    }
  };

  const handleSaveArtifactApkToDevice = async (installUrl: string) => {
    if (savingApkDevice) return;
    setSavingApkDevice(true);
    try {
      const res = await fetch(installUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      await saveBlobDevice(blob, cleanApkFileName, onToast);
    } catch {
      onToast('সরাসরি Install APK বাটন থেকে ডাউনলোড করুন।');
    } finally {
      setSavingApkDevice(false);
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

  const handleRerunGithubRun = async (runId: number) => {
    if (rerunningRunId) return;
    setRerunningRunId(runId);
    try {
      const targetRepo = isAdmin ? githubRepo.trim() : centralRepo;
      const res = await fetch('/api/github/rerun', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isAdmin ? { repo: targetRepo, adminEmail, adminUid } : {}),
          runId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      onToast(`Workflow run #${runId} পুনরায় শুরু হয়েছে!`);
      window.setTimeout(() => fetchGithubRuns(targetRepo), 2200);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Workflow rerun failed');
    } finally {
      setRerunningRunId(null);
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
          backendUrl: liveOrigin,
          defaultThinkingLevel: apkCfg.thinkingPower,
          templateStyle: apkCfg.templateStyle || 'compose',
          embeddedHtml: stagedHtml,
          projectNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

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
      onToast(err instanceof Error ? err.message : 'Build packaging failed.');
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

  const handleDownloadProjectFile = async (proj: SavedProject) => {
    const cat = inferProjectCategory(proj);
    const baseName = (proj.title || proj.prompt || 'bnx_project')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 32);

    if (cat === 'photo' && proj.imageUrl) {
      const res = await fetch(proj.imageUrl);
      const blob = await res.blob();
      await saveBlobDevice(blob, `${baseName}.png`, onToast);
      return;
    }

    const htmlMatch = /```html\r?\n([\s\S]*?)```/i.exec(proj.res || '');
    if (proj.embeddedHtml || htmlMatch) {
      const rawHtml = proj.embeddedHtml || htmlMatch?.[1] || proj.res;
      const markedHtml = embedWatermarkInHtml(rawHtml, watermark, userUid);
      await saveBlobDevice(new Blob([markedHtml], { type: 'text/html' }), `${baseName}.html`, onToast);
      return;
    }

    await saveBlobDevice(
      new Blob([proj.res || ''], { type: 'text/plain;charset=utf-8' }),
      `${baseName}.md`,
      onToast
    );
  };

  const handleDeployProjectLive = async (
    proj: SavedProject,
    provider: 'netlify' | 'replit'
  ) => {
    if (deployingProjectId) return;
    setDeployingProjectId(proj.id);
    try {
      const htmlMatch = /```html\r?\n([\s\S]*?)```/i.exec(proj.res || '');
      const rawHtml = proj.embeddedHtml || htmlMatch?.[1] || '';
      if (provider === 'netlify') {
        const res = await fetch('/api/deploy/netlify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(netlifyToken.trim() ? { 'X-User-Netlify-Token': netlifyToken.trim() } : {}),
          },
          body: JSON.stringify({
            siteName: proj.title || 'bnx-app',
            files: proj.files || {},
            html: rawHtml,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        onUpdateProjectDeploy?.(proj.id, data.deployUrl, 'netlify');
        if (inspectProject?.id === proj.id) {
          setInspectProject({ ...proj, liveDeployUrl: data.deployUrl, deployProvider: 'netlify' });
        }
        onToast(`Netlify লাইভ হয়েছে: ${data.deployUrl}`);
      } else {
        const res = await fetch('/api/deploy/replit', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(replitToken.trim() ? { 'X-User-Replit-Token': replitToken.trim() } : {}),
          },
          body: JSON.stringify({
            title: proj.title || 'BNX Studio Workspace',
            files: proj.files || (rawHtml ? { 'index.html': rawHtml } : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        onUpdateProjectDeploy?.(proj.id, data.replUrl, 'replit');
        if (inspectProject?.id === proj.id) {
          setInspectProject({ ...proj, liveDeployUrl: data.replUrl, deployProvider: 'replit' });
        }
        onToast(`Replit Workspace প্রস্তুত: ${data.runnerCommand}`);
      }
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : `${provider} deployment failed.`);
    } finally {
      setDeployingProjectId(null);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-500/30 bg-gradient-to-r from-cyan-500/10 via-indigo-500/10 to-purple-500/10 p-4 backdrop-blur-md">
        <div className="min-w-0 flex-1">
          <div className="font-display text-base font-bold text-slate-900 dark:text-white">
            BNX Projects, Apps &amp; APK Factory
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            সেভ করা সব Apps, HTML ও Photo প্রজেক্ট এখান থেকে রিবিল্ড, Netlify/Replit লাইভ ডিপ্লয়, GitHub সিঙ্ক ও ডিভাইসে সেভ করুন।
          </p>
        </div>
        <a
          href={directDownloadHref}
          download={cleanFileName}
          className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3.5 text-xs font-bold text-cyan-700 transition hover:bg-cyan-500/25 dark:text-cyan-200"
        >
          <FolderArchive className="h-3.5 w-3.5" />
          Android Source (.zip)
        </a>
      </div>

      {/* Heavy Build Starter Pipelines (CLI Batch Game & GitHub Actions Social Video App) */}
      {onStartPipelinePrompt && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <button
            type="button"
            onClick={() =>
              onStartPipelinePrompt(
                'Build a complete 2D / Mid-Size 3D WebGL Game (CLI Batch Mode) in a single self-contained HTML5 + Canvas/Three.js architecture with touch + keyboard controls, score HUD, sound effects, pause/restart, and zero external broken assets. Wrap with ready APK WebView export.'
              )
            }
            className="flex items-start gap-3 rounded-2xl border border-indigo-500/30 bg-white/90 p-3.5 text-left shadow-sm transition hover:border-indigo-400 dark:border-indigo-500/25 dark:bg-slate-900/85"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-500">
              <Gamepad2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-xs font-bold text-slate-900 dark:text-white">
                2D / Mid-Size 3D Game (CLI Batch Mode)
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                Canvas2D / Three.js ও টাচ কন্ট্রোলসহ সম্পূর্ণ ইন্টারঅ্যাক্টিভ গেম ও APK সোর্স তৈরি শুরু করুন।
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              onStartPipelinePrompt(
                'Build a TikTok-Style Vertical Short Video Social App (GitHub Actions Pipeline + Android APK Ready) with vertical swipe feed, auto-play controls, double-tap like animation, comment drawer, share sheet, and Firebase/Cloudinary-ready media feed layout.'
              )
            }
            className="flex items-start gap-3 rounded-2xl border border-fuchsia-500/30 bg-white/90 p-3.5 text-left shadow-sm transition hover:border-fuchsia-400 dark:border-fuchsia-500/25 dark:bg-slate-900/85"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-fuchsia-500/15 text-fuchsia-500">
              <Video className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-xs font-bold text-slate-900 dark:text-white">
                TikTok-Style Social Video App (GitHub Actions Pipeline)
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                ভার্টিকাল ভিডিও ফিড, লাইক-কমেন্ট-শেয়ার এবং Cloud APK বিল্ড পাইপলাইনসহ পূর্ণ অ্যাপ তৈরি করুন।
              </p>
            </div>
          </button>
        </div>
      )}

      {/* Categorized Saved Projects Grid (Apps / HTML / Photo + Three-dot Menu) */}
      <div className="rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Saved Projects ({filteredHistory.length})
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

        {/* Category Filter Tabs */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: `All (${categorizedCounts.all})` },
              { id: 'apps', label: `Apps (${categorizedCounts.apps})`, icon: <Smartphone className="h-3.5 w-3.5" /> },
              { id: 'html', label: `HTML (${categorizedCounts.html})`, icon: <FileCode2 className="h-3.5 w-3.5" /> },
              { id: 'photo', label: `Photo (${categorizedCounts.photo})`, icon: <ImageIcon className="h-3.5 w-3.5" /> },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setCategoryFilter(t.id)}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition ${
                categoryFilter === t.id
                  ? 'bg-cyan-600 text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-600 hover:border-cyan-400 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {'icon' in t ? t.icon : null}
              {t.label}
            </button>
          ))}
        </div>

        {filteredHistory.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            এই ক্যাটাগরিতে এখনো কোনো প্রজেক্ট নেই। চ্যাট থেকে Save করলে বা APK/Photo তৈরি করলে এখানে সোর্সসহ জমা থাকবে।
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredHistory.map((item) => {
              const cat = inferProjectCategory(item);
              const displayTitle = item.title || item.apkCfg?.appName || item.prompt;
              const isMenuOpen = menuOpenId === item.id;
              const filesCount = item.files
                ? Object.keys(item.files).length
                : item.embeddedHtml
                ? 1
                : 0;
              const resolvedStatus =
                item.buildStatus ||
                (item.lastInstallUrl
                  ? 'apk_built'
                  : item.embeddedHtml
                  ? 'web_ready'
                  : 'draft');
              const statusLabel =
                resolvedStatus === 'apk_built'
                  ? 'APK Built'
                  : resolvedStatus === 'web_ready'
                  ? 'Web Ready'
                  : resolvedStatus === 'building'
                  ? 'Building'
                  : 'Draft';

              return (
                <div
                  key={item.id}
                  onClick={() => setInspectProject(item)}
                  className="relative flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/85 p-3.5 transition hover:border-cyan-400 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          <span className="font-bold text-slate-700 dark:text-slate-200">
                            {cat.toUpperCase()}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              resolvedStatus === 'apk_built'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : resolvedStatus === 'web_ready'
                                ? 'text-cyan-600 dark:text-cyan-400'
                                : resolvedStatus === 'building'
                                ? 'text-amber-600 dark:text-amber-300'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {statusLabel}
                          </span>
                          {filesCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{filesCount} files</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{item.at}</span>
                        </div>

                        {renamingId === item.id ? (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="mt-1 flex items-center gap-1.5"
                          >
                            <input
                              value={renameText}
                              onChange={(e) => setRenameText(e.target.value)}
                              className="flex-1 rounded-lg border border-cyan-500 bg-white px-2 py-1 text-xs dark:bg-slate-900"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (renameText.trim()) onRenameProject(item.id, renameText.trim());
                                setRenamingId(null);
                              }}
                              className="rounded-lg bg-cyan-600 px-2.5 py-1 text-[11px] font-bold text-white"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <div className="mt-0.5 line-clamp-1 text-sm font-bold text-slate-900 dark:text-white">
                            {displayTitle}
                          </div>
                        )}
                      </div>

                      {/* Three-dot Menu Trigger */}
                      <div className="relative" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          aria-label="Project options"
                          onClick={() => setMenuOpenId(isMenuOpen ? null : item.id)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-cyan-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>

                        {isMenuOpen && (
                          <div className="absolute right-0 top-9 z-30 w-48 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                            <button
                              type="button"
                              onClick={() => {
                                setMenuOpenId(null);
                                onLoadProjectToBuilder(item);
                              }}
                              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <Play className="h-3.5 w-3.5 text-cyan-500" />
                              Reopen / Edit in Chat
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMenuOpenId(null);
                                setRenamingId(item.id);
                                setRenameText(displayTitle);
                              }}
                              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <Edit3 className="h-3.5 w-3.5 text-indigo-500" />
                              Rename Project
                            </button>
                            {(cat === 'apps' || item.apkCfg || item.appDir) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setMenuOpenId(null);
                                  void handleBuildOnGithubActions(item);
                                }}
                                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                <Cloud className="h-3.5 w-3.5 text-emerald-500" />
                                Rebuild APK from Source
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setMenuOpenId(null);
                                void handleDownloadProjectFile(item);
                              }}
                              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <FolderDown className="h-3.5 w-3.5 text-amber-500" />
                              Download Code / File
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMenuOpenId(null);
                                setConfirmDeleteId(item.id);
                              }}
                              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {item.imageUrl && (
                      <img
                        src={item.imageUrl}
                        alt={displayTitle}
                        className="mt-2 h-28 w-full rounded-xl object-cover"
                      />
                    )}
                    <div className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                      {item.res}
                    </div>

                    {(item.githubRepo || item.appDir || item.liveDeployUrl) && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400"
                      >
                        {item.liveDeployUrl && (
                          <a
                            href={item.liveDeployUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-teal-500/35 bg-teal-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-teal-600 hover:underline dark:text-teal-300"
                          >
                            <Globe className="h-3 w-3" />
                            {item.deployProvider === 'replit'
                              ? 'Replit Live'
                              : item.deployProvider === 'render'
                              ? 'Render Live'
                              : 'Netlify Live'}
                          </a>
                        )}
                        {item.githubRepo && (
                          <a
                            href={`https://github.com/${item.githubRepo}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-indigo-600 hover:underline dark:text-indigo-400"
                          >
                            <GitBranch className="h-3 w-3" />
                            {item.githubRepo}
                          </a>
                        )}
                        {item.appDir && (
                          <span className="font-mono text-slate-400">{item.appDir}</span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* One-Click Resume & Direct Actions */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-2 dark:border-slate-800/80"
                  >
                    <button
                      type="button"
                      onClick={() => onLoadProjectToBuilder(item)}
                      className="inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap rounded-lg bg-cyan-600 px-2.5 text-[11px] font-bold text-white transition hover:bg-cyan-500"
                    >
                      <Play className="h-3 w-3" />
                      Reopen / Edit
                    </button>
                    {item.embeddedHtml && (
                      <button
                        type="button"
                        onClick={() => onPreviewHtml(item.embeddedHtml!)}
                        className="inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:border-cyan-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <Eye className="h-3 w-3 text-cyan-500" />
                        Preview
                      </button>
                    )}
                    {(item.embeddedHtml || item.files) && (
                      <button
                        type="button"
                        disabled={deployingProjectId === item.id}
                        onClick={() => {
                          if (onRequestDeploy) {
                            const htmlMatch = /```html\r?\n([\s\S]*?)```/i.exec(item.res || '');
                            const rawHtml = item.embeddedHtml || htmlMatch?.[1] || '';
                            onRequestDeploy(
                              {
                                title: displayTitle,
                                siteName: displayTitle,
                                html: rawHtml,
                                files: item.files || (rawHtml ? { 'index.html': rawHtml } : {}),
                                repoUrl: item.githubRepo
                                  ? `https://github.com/${item.githubRepo}`
                                  : undefined,
                              },
                              item.id
                            );
                          } else {
                            void handleDeployProjectLive(item, 'netlify');
                          }
                        }}
                        className="inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap rounded-lg border border-teal-500/40 bg-teal-500/10 px-2.5 text-[11px] font-bold text-teal-700 hover:bg-teal-500/20 disabled:opacity-50 dark:text-teal-300"
                      >
                        <Rocket className="h-3 w-3" />
                        {deployingProjectId === item.id ? 'Deploying…' : 'Deploy Live'}
                      </button>
                    )}
                    {item.lastInstallUrl && (
                      <a
                        href={item.lastInstallUrl}
                        download={`${displayTitle.replace(/[^a-zA-Z0-9_-]/g, '_')}.apk`}
                        className="inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-600 px-2.5 text-[11px] font-bold text-white hover:bg-emerald-500"
                      >
                        <Download className="h-3 w-3" />
                        APK
                      </a>
                    )}
                  </div>

                  {confirmDeleteId === item.id && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="mt-2 flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 p-2 text-xs"
                    >
                      <span className="flex-1 font-semibold text-rose-600 dark:text-rose-300">
                        প্রজেক্টটি মুছবেন?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteProject(item.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[30px] rounded-lg bg-rose-600 px-2.5 font-bold text-white"
                      >
                        হ্যাঁ
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[30px] rounded-lg border border-slate-300 px-2 dark:border-slate-700"
                      >
                        না
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* GitHub Actions APK Factory Card */}
      <div className="rounded-2xl border border-indigo-500/35 bg-white/90 p-4 shadow-sm backdrop-blur-md dark:border-indigo-500/30 dark:bg-slate-900/85 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Cloud className="h-5 w-5 text-indigo-500" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                GitHub Actions APK Factory (Cloud Gradle Builder)
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {isAdmin
                ? 'অ্যাডমিনের GITHUB_TOKEN_APK ব্যবহার করে সেন্ট্রাল রিপোতে সব ইউজারের Gradle প্রজেক্ট পুশ ও রিয়েল APK বিল্ড হয়।'
                : 'অ্যাডমিনের সেন্ট্রাল GitHub Cloud সার্ভারের মাধ্যমে আপনার প্রজেক্টের রিয়েল Android APK তৈরি হয়।'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(ghPushing || hasActiveGhRun) && (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500/15 px-2.5 py-1 font-mono text-[11px] font-bold text-cyan-600 tabular-nums dark:text-cyan-300">
                <Clock className="h-3.5 w-3.5" />
                {formatMmSs(ghTimerSec)}
              </span>
            )}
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
                  : 'GITHUB_TOKEN_APK Missing'
                : githubReady
                ? 'Cloud APK Factory Ready'
                : 'Admin Setup Pending'}
            </span>
          </div>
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
                ? 'অটো-কানেক্টেড — সরাসরি বাটনে চাপ দিয়ে APK বিল্ড ও সেভ করুন।'
                : 'অ্যাডমিন সার্ভার কনফিগার করলেই ক্লাউড APK বিল্ড চালু হবে।'}
            </div>
          )}

          <button
            type="button"
            disabled={ghPushing || (!isAdmin && !githubReady)}
            onClick={() => void handleBuildOnGithubActions()}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 px-4 text-xs font-bold text-white shadow-md transition hover:brightness-110 disabled:opacity-55"
          >
            {ghPushing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Cloud className="h-4 w-4" />}
            {ghPushing ? `Building (${formatMmSs(ghTimerSec)})…` : 'Push & Build APK on GitHub Actions'}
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
                      {run.status === 'completed' && (
                        <button
                          type="button"
                          disabled={rerunningRunId === run.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleRerunGithubRun(run.id);
                          }}
                          title="Rerun workflow"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-0.5 text-[10px] font-bold text-slate-600 hover:border-indigo-500 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300"
                        >
                          <RotateCcw className={`h-3 w-3 ${rerunningRunId === run.id ? 'animate-spin' : ''}`} />
                          Rerun
                        </button>
                      )}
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
                      <>
                        <a
                          href={art.installApkUrl}
                          download={cleanApkFileName}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-3.5 text-xs font-bold text-white hover:brightness-110"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download APK ({cleanApkFileName})
                        </a>
                        <button
                          type="button"
                          disabled={savingApkDevice}
                          onClick={() => void handleSaveArtifactApkToDevice(art.installApkUrl!)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 text-xs font-bold text-emerald-700 dark:text-emerald-300"
                        >
                          <FolderDown className="h-3.5 w-3.5" />
                          {savingApkDevice ? 'Saving…' : 'Save to Device'}
                        </button>
                      </>
                    )}
                    <a
                      href={art.downloadUrl}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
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
      <div className="rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-cyan-500" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Native Android APK Project Studio
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Kotlin + Jetpack Compose অথবা WebView টেমপ্লেট, Gradle Wrapper এবং &quot;Built with BNX AI STUDIO&quot; ক্রেডিটসহ পূর্ণ প্রজেক্ট।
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
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              value={apkCfg.appName}
              onChange={(e) => onChangeApkCfg({ ...apkCfg, appName: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Package ID
            </label>
            <input
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              value={apkCfg.pkg}
              onChange={(e) => onChangeApkCfg({ ...apkCfg, pkg: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Version
            </label>
            <input
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              value={apkCfg.ver}
              onChange={(e) => onChangeApkCfg({ ...apkCfg, ver: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Target SDK
            </label>
            <input
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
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
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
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
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-indigo-500 to-pink-500 px-5 text-xs font-bold text-white shadow-md shadow-indigo-500/20 transition hover:brightness-110 disabled:opacity-60 sm:flex-none"
          >
            {building ? <Loader2 className="h-4 w-4 animate-spin" /> : <Package className="h-4 w-4" />}
            {building ? 'Packaging in Cache…' : 'Package Android Project (Cache ZIP)'}
          </button>

          {latestBuild && (
            <a
              href={`/api/android/download/${encodeURIComponent(latestBuild.buildId)}`}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 text-xs font-bold text-emerald-700 transition hover:bg-emerald-500/25 dark:text-emerald-300"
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
      <div className="rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85 sm:p-5">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-cyan-500" />
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            PROJECT_NOTES.md (Project Memory)
          </h3>
        </div>
        <textarea
          rows={4}
          value={projectNotes}
          onChange={(e) => onChangeProjectNotes(e.target.value)}
          className="mt-2.5 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100"
        />
      </div>

      {/* Collapsible Temporary OS Cache & ZIP Utilities */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white/90 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
        <button
          type="button"
          onClick={() => setShowOsCache((v) => !v)}
          className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40 sm:px-5"
        >
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-violet-500" />
            <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Local OS Cache &amp; Temporary ZIP Utilities ({cachedBuilds.length})
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>{showOsCache ? 'Hide' : 'Show'}</span>
            {showOsCache ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </div>
        </button>

        {showOsCache && (
          <div className="border-t border-slate-200 p-4 dark:border-slate-800 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {cacheDir && (
                <p className="truncate font-mono text-[11px] text-slate-400">
                  Cache path: {cacheDir}
                </p>
              )}
              {cachedBuilds.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearCache}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-semibold text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear Cache
                </button>
              )}
            </div>

            {cachedBuilds.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">No cached ZIP artifacts yet.</p>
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
        )}
      </div>

      {/* Saved Project Inspector Modal with Quick Three-Dot / Action Buttons */}
      {inspectProject && (
        <div
          onClick={() => setInspectProject(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[86vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-cyan-600 dark:text-cyan-400">
                  <span>{inferProjectCategory(inspectProject).toUpperCase()}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {inspectProject.buildStatus === 'apk_built'
                      ? 'APK Built'
                      : inspectProject.buildStatus === 'web_ready'
                      ? 'Web Ready'
                      : inspectProject.lastInstallUrl
                      ? 'APK Built'
                      : inspectProject.embeddedHtml
                      ? 'Web Ready'
                      : 'Draft'}
                  </span>
                  {inspectProject.files && Object.keys(inspectProject.files).length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {Object.keys(inspectProject.files).length} files
                      </span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{inspectProject.at}</span>
                </div>
                <h3 className="mt-0.5 font-display text-base font-bold text-slate-900 dark:text-white">
                  {inspectProject.title || inspectProject.prompt}
                </h3>
                {inspectProject.githubRepo && (
                  <a
                    href={`https://github.com/${inspectProject.githubRepo}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    <GitBranch className="h-3 w-3" />
                    {inspectProject.githubRepo}
                    {inspectProject.appDir ? ` / ${inspectProject.appDir}` : ''}
                  </a>
                )}
              </div>
            </div>
            {inspectProject.imageUrl && (
              <img
                src={inspectProject.imageUrl}
                alt={inspectProject.title || inspectProject.prompt}
                className="mt-3 max-h-[320px] w-full rounded-2xl object-contain bg-slate-950"
              />
            )}
            <div className="mt-3">
              <MarkdownRenderer
                content={inspectProject.res}
                onCopy={onCopy}
                onPreviewHtml={onPreviewHtml}
              />
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  onLoadProjectToBuilder(inspectProject);
                  setInspectProject(null);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-cyan-600 px-3.5 text-xs font-bold text-white"
              >
                <Play className="h-3.5 w-3.5" />
                Reopen / Edit in Chat
              </button>
              {inspectProject.lastInstallUrl && (
                <a
                  href={inspectProject.lastInstallUrl}
                  download={`${(inspectProject.title || 'BNX_App').replace(/[^a-zA-Z0-9_-]/g, '_')}.apk`}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download APK
                </a>
              )}
              {(inferProjectCategory(inspectProject) === 'apps' ||
                inspectProject.apkCfg ||
                inspectProject.appDir) && (
                <button
                  type="button"
                  onClick={() => {
                    const target = inspectProject;
                    setInspectProject(null);
                    void handleBuildOnGithubActions(target);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-bold text-white"
                >
                  <Cloud className="h-3.5 w-3.5" />
                  Rebuild APK from Source
                </button>
              )}
              {inspectProject.liveDeployUrl && (
                <a
                  href={inspectProject.liveDeployUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 text-xs font-bold text-white"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open Live Site
                </a>
              )}
              {(inspectProject.embeddedHtml || inspectProject.files) && (
                <>
                  <button
                    type="button"
                    disabled={deployingProjectId === inspectProject.id}
                    onClick={() => {
                      if (onRequestDeploy) {
                        const htmlMatch = /```html\r?\n([\s\S]*?)```/i.exec(inspectProject.res || '');
                        const rawHtml = inspectProject.embeddedHtml || htmlMatch?.[1] || '';
                        onRequestDeploy(
                          {
                            title: inspectProject.title || 'BNX App',
                            siteName: inspectProject.title || 'bnx-app',
                            html: rawHtml,
                            files:
                              inspectProject.files || (rawHtml ? { 'index.html': rawHtml } : {}),
                            repoUrl: inspectProject.githubRepo
                              ? `https://github.com/${inspectProject.githubRepo}`
                              : undefined,
                          },
                          inspectProject.id
                        );
                      } else {
                        void handleDeployProjectLive(inspectProject, 'netlify');
                      }
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-teal-500/40 bg-teal-500/10 px-3 text-xs font-bold text-teal-700 dark:text-teal-300"
                  >
                    <Rocket className="h-3.5 w-3.5" />
                    Deploy Live (Netlify / Render)
                  </button>
                  <button
                    type="button"
                    disabled={deployingProjectId === inspectProject.id}
                    onClick={() => void handleDeployProjectLive(inspectProject, 'replit')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-orange-500/40 bg-orange-500/10 px-3 text-xs font-bold text-orange-700 dark:text-orange-300"
                  >
                    <Terminal className="h-3.5 w-3.5" />
                    Run Replit
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => void handleDownloadProjectFile(inspectProject)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                <FolderDown className="h-3.5 w-3.5" />
                Download
              </button>
              <button
                type="button"
                onClick={() => setInspectProject(null)}
                className="min-h-[38px] rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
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
