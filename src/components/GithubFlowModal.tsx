import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FolderGit2,
  GitBranch,
  Github,
  Loader2,
  RefreshCw,
  UploadCloud,
  X,
} from 'lucide-react';
import type { GithubRepoSummary } from '../types';
import { listUserConnectedRepos } from '../lib/firebase';

interface GithubFlowModalProps {
  initialMode: 'import' | 'publish';
  isAdmin?: boolean;
  userUid?: string;
  userEmail?: string;
  userName?: string;
  developerToken: string;
  hasDeveloperAccess: boolean;
  defaultRepoSlug?: string;
  publishFiles: Record<string, string>;
  publishTitle?: string;
  onClose: () => void;
  onImportedRepo: (data: {
    repo: string;
    branch: string;
    htmlUrl: string;
    files: Record<string, string>;
    previewHtml: string;
  }) => void;
  onPublishedRepo: (repoFullName: string, repoUrl: string) => void;
  onOpenDeveloperModal: () => void;
  onToast: (msg: string) => void;
}

export const GithubFlowModal: React.FC<GithubFlowModalProps> = ({
  initialMode,
  isAdmin = false,
  userUid = '',
  userEmail = '',
  userName = '',
  developerToken,
  hasDeveloperAccess,
  defaultRepoSlug = '',
  publishFiles,
  publishTitle = 'bnx-studio-project',
  onClose,
  onImportedRepo,
  onPublishedRepo,
  onOpenDeveloperModal,
  onToast,
}) => {
  const [tab, setTab] = useState<'import' | 'publish'>(initialMode);
  const [repos, setRepos] = useState<GithubRepoSummary[]>([]);
  const [tokenSource, setTokenSource] = useState<string>('checking');
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Import state
  const [importRepoInput, setImportRepoInput] = useState(defaultRepoSlug);
  const [importBranch, setImportBranch] = useState('');
  const [importing, setImporting] = useState(false);

  // Publish state
  const [publishMode, setPublishMode] = useState<'new' | 'existing'>('new');
  const [newRepoName, setNewRepoName] = useState(
    publishTitle
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'bnx-studio-app'
  );
  const [existingRepoInput, setExistingRepoInput] = useState(defaultRepoSlug);
  const [isPrivate, setIsPrivate] = useState(false);
  const [commitMsg, setCommitMsg] = useState('Publish project from BNX AI STUDIO V3.0 PRO');
  const [publishing, setPublishing] = useState(false);
  const [publishStep, setPublishStep] = useState<string>('');
  const [publishedResult, setPublishedResult] = useState<{
    fullName: string;
    repoUrl: string;
    filesCommitted: number;
  } | null>(null);

  const buildHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (hasDeveloperAccess && developerToken.trim()) {
      headers['X-User-Github-Token'] = developerToken.trim();
    }
    return headers;
  };

  const fetchRepos = async () => {
    setLoadingRepos(true);
    setErrorMsg('');
    try {
      const hasUserPat = Boolean(hasDeveloperAccess && developerToken.trim());
      const qs = new URLSearchParams();
      if (isAdmin && userEmail && userUid) {
        qs.set('adminEmail', userEmail);
        qs.set('adminUid', userUid);
      }
      const queryStr = qs.toString() ? `?${qs.toString()}` : '';

      const [apiResult, savedUserRepos] = await Promise.all([
        fetch(`/api/github/repos${queryStr}`, {
          headers: hasUserPat ? { 'X-User-Github-Token': developerToken.trim() } : undefined,
        })
          .then(async (r) => ({ ok: r.ok, status: r.status, data: await r.json() }))
          .catch(() => ({ ok: false, status: 500, data: {} as Record<string, unknown> })),
        userUid ? listUserConnectedRepos(userUid).catch(() => []) : Promise.resolve([]),
      ]);

      const merged = new Map<string, GithubRepoSummary>();
      if (apiResult.ok && Array.isArray(apiResult.data.repos)) {
        for (const r of apiResult.data.repos as GithubRepoSummary[]) {
          merged.set(r.fullName, r);
        }
      }
      for (const sr of savedUserRepos) {
        if (!merged.has(sr.repoFullName)) {
          merged.set(sr.repoFullName, {
            fullName: sr.repoFullName,
            name: sr.repoFullName.split('/').pop() || sr.repoFullName,
            private: sr.privateRepo,
            defaultBranch: sr.defaultBranch || 'main',
            htmlUrl: `https://github.com/${sr.repoFullName}`,
            updatedAt: sr.updatedAt,
          });
        }
      }

      if (!apiResult.ok && savedUserRepos.length === 0) {
        setTokenSource('none');
        setRepos([]);
        setErrorMsg(String(apiResult.data?.error || `HTTP ${apiResult.status}`));
        return;
      }

      setTokenSource(
        String(
          apiResult.data?.tokenSource ||
            (savedUserRepos.length > 0 ? 'user_connected' : 'none')
        )
      );
      setRepos(Array.from(merged.values()));
    } catch (err: unknown) {
      setTokenSource('none');
      setErrorMsg(err instanceof Error ? err.message : 'রিপোজিটরি তালিকা আনা যায়নি।');
    } finally {
      setLoadingRepos(false);
    }
  };

  useEffect(() => {
    void fetchRepos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [developerToken, userUid, isAdmin]);

  const handleImport = async () => {
    const clean = importRepoInput.trim();
    if (!clean) {
      setErrorMsg('রিপোজিটরির নাম লিখুন বা তালিকা থেকে সিলেক্ট করুন (owner/repo)।');
      return;
    }
    setImporting(true);
    setErrorMsg('');
    try {
      const resp = await fetch('/api/github/import', {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({
          repo: clean,
          branch: importBranch.trim() || undefined,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
      onImportedRepo({
        repo: data.repo,
        branch: data.branch,
        htmlUrl: data.htmlUrl,
        files: data.files || {},
        previewHtml: data.previewHtml || '',
      });
      onToast(`${data.repo} (${data.importedPaths?.length || 0} ফাইল) প্রজেক্টে ইমপোর্ট হয়েছে!`);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'ইমপোর্ট ব্যর্থ হয়েছে।');
    } finally {
      setImporting(false);
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    setErrorMsg('');
    setPublishedResult(null);
    setPublishStep(
      publishMode === 'new' ? 'নতুন GitHub রিপোজিটরি তৈরি হচ্ছে…' : 'বিদ্যমান রিপোজিটরি যাচাই হচ্ছে…'
    );
    try {
      const resp = await fetch('/api/github/publish', {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({
          repoName: publishMode === 'new' ? newRepoName.trim() : '',
          existingRepo: publishMode === 'existing' ? existingRepoInput.trim() : '',
          isPrivate,
          files: publishFiles,
          commitMessage: commitMsg.trim() || 'Publish from BNX AI STUDIO',
        }),
      });
      setPublishStep('ফাইলসমূহ GitHub-এ কমিট হচ্ছে…');
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
      setPublishedResult({
        fullName: data.fullName,
        repoUrl: data.repoUrl,
        filesCommitted: data.filesCommitted,
      });
      setPublishStep('পাবলিশ সম্পন্ন হয়েছে!');
      onPublishedRepo(data.fullName, data.repoUrl);
      onToast(`${data.fullName} GitHub-এ পাবলিশ হয়েছে!`);
    } catch (err: unknown) {
      setPublishStep('');
      setErrorMsg(err instanceof Error ? err.message : 'GitHub পাবলিশ ব্যর্থ হয়েছে।');
    } finally {
      setPublishing(false);
    }
  };

  const filesCount = Object.keys(publishFiles).length;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-900 text-white dark:bg-slate-800">
              <Github className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                GitHub Project Sync &amp; Publisher
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {userName ? `${userName} · ` : ''}Scope:{' '}
                <span className="font-mono font-semibold text-cyan-500">
                  {tokenSource === 'developer_session'
                    ? 'Developer Session Token'
                    : tokenSource === 'central_server'
                    ? 'Admin Central Token'
                    : tokenSource === 'user_connected'
                    ? 'Your Connected Repos'
                    : tokenSource === 'checking'
                    ? 'Checking…'
                    : 'Connect Dev Token or owner/repo'}
                </span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenDeveloperModal}
              className="rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-2.5 py-1.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-300"
            >
              Dev Token
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-2 border-b border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
          <button
            type="button"
            onClick={() => {
              setTab('import');
              setErrorMsg('');
            }}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition ${
              tab === 'import'
                ? 'bg-gradient-to-r from-cyan-500 to-indigo-600 text-white shadow'
                : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            <FolderGit2 className="h-4 w-4" />
            GitHub Import
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('publish');
              setErrorMsg('');
            }}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition ${
              tab === 'publish'
                ? 'bg-gradient-to-r from-emerald-500 to-cyan-600 text-white shadow'
                : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            <UploadCloud className="h-4 w-4" />
            Create / Publish Repo ({filesCount} files)
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {tab === 'import' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  value={importRepoInput}
                  onChange={(e) => setImportRepoInput(e.target.value)}
                  placeholder="owner/repository"
                  className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  value={importBranch}
                  onChange={(e) => setImportBranch(e.target.value)}
                  placeholder="branch (default: main)"
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <button
                type="button"
                disabled={importing || !importRepoInput.trim()}
                onClick={() => void handleImport()}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 text-xs font-bold text-white disabled:opacity-50"
              >
                {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderGit2 className="h-4 w-4" />}
                {importing ? 'রিপোজিটরি ইমপোর্ট হচ্ছে…' : 'Import into Chat & Builder'}
              </button>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    আপনার GitHub রিপোজিটরিসমূহ ({repos.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => void fetchRepos()}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-500"
                  >
                    <RefreshCw className={`h-3 w-3 ${loadingRepos ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>

                {loadingRepos ? (
                  <p className="py-4 text-center text-xs text-slate-500">লোড হচ্ছে…</p>
                ) : repos.length === 0 ? (
                  <p className="py-3 text-center text-xs text-slate-500">
                    কোনো রিপো তালিকাভুক্ত হয়নি — ম্যানুয়ালি <code className="font-mono">owner/repo</code> লিখুন।
                  </p>
                ) : (
                  <div className="max-h-48 space-y-1.5 overflow-y-auto">
                    {repos.map((r) => (
                      <button
                        key={r.fullName}
                        type="button"
                        onClick={() => {
                          setImportRepoInput(r.fullName);
                          setImportBranch(r.defaultBranch);
                        }}
                        className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                          importRepoInput === r.fullName
                            ? 'border-cyan-500 bg-cyan-500/10'
                            : 'border-slate-200 bg-white hover:border-cyan-400 dark:border-slate-800 dark:bg-slate-900'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate font-mono font-bold text-slate-900 dark:text-white">
                            {r.fullName}
                          </div>
                          <div className="flex items-center gap-2 text-[10px] text-slate-500">
                            <span className="inline-flex items-center gap-0.5">
                              <GitBranch className="h-2.5 w-2.5" /> {r.defaultBranch}
                            </span>
                            <span>{r.private ? 'Private' : 'Public'}</span>
                          </div>
                        </div>
                        <span className="rounded-lg bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-600 dark:text-cyan-400">
                          Select
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'publish' && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPublishMode('new')}
                  className={`flex-1 rounded-xl border py-2 text-xs font-bold ${
                    publishMode === 'new'
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Create New Repo
                </button>
                <button
                  type="button"
                  onClick={() => setPublishMode('existing')}
                  className={`flex-1 rounded-xl border py-2 text-xs font-bold ${
                    publishMode === 'existing'
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Push to Existing Repo
                </button>
              </div>

              {publishMode === 'new' ? (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    নতুন রিপোজিটরি নাম
                  </label>
                  <input
                    value={newRepoName}
                    onChange={(e) => setNewRepoName(e.target.value)}
                    placeholder="my-bnx-project"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={isPrivate}
                      onChange={(e) => setIsPrivate(e.target.checked)}
                      className="rounded accent-emerald-500"
                    />
                    Private Repository হিসেবে তৈরি করুন
                  </label>
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    বিদ্যমান রিপোজিটরি (owner/repo)
                  </label>
                  <input
                    value={existingRepoInput}
                    onChange={(e) => setExistingRepoInput(e.target.value)}
                    placeholder="username/repo"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Commit Message
                </label>
                <input
                  value={commitMsg}
                  onChange={(e) => setCommitMsg(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              {publishStep && (
                <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-600 dark:text-cyan-300">
                  {publishStep}
                </div>
              )}

              {publishedResult && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs">
                  <div className="flex items-center gap-2 font-bold text-emerald-600 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {publishedResult.fullName} ({publishedResult.filesCommitted} files)
                    </span>
                  </div>
                  <a
                    href={publishedResult.repoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white"
                  >
                    Open Repo <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}

              <button
                type="button"
                disabled={publishing}
                onClick={() => void handlePublish()}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-600 text-xs font-bold text-white disabled:opacity-50"
              >
                {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
                {publishing ? 'GitHub-এ পাবলিশ হচ্ছে…' : 'Publish to GitHub Now'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
