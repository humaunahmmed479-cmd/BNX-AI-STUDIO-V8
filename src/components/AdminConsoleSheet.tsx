import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Copy,
  Eye,
  KeyRound,
  Laptop,
  Lock,
  Mail,
  Plus,
  Power,
  Receipt,
  RotateCw,
  Search,
  Send,
  Shield,
  ShieldAlert,
  Sparkles,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import type {
  AdminTab,
  MailReplyItem,
  ProCodeRecord,
  SecurityAlert,
  SecurityStatusInfo,
  StudioMailItem,
  StudioProfile,
  StudioState,
  StudioVisibilityConfig,
  TaskModelMap,
  TransactionRecord,
  UserFeatureAccess,
  UserFilter,
  UserRecord,
} from '../types';
import {
  BUILTIN_PROFILES,
  DEFAULT_FEATURE_ACCESS,
  DEFAULT_VISIBILITY_CONFIG,
  MODEL_CATALOG,
  TASK_MODEL_GUIDE,
  autoCorrectModelId,
  todayStr,
} from '../lib/storage';
import {
  getFirebaseProjectInfo,
  subscribeMailReplies,
  syncSecurityVaultMetadataToFirestore,
} from '../lib/firebase';
import { sha256Hex } from '../lib/crypto';

interface AdminConsoleSheetProps {
  state: StudioState;
  firebaseUserActive: boolean;
  deviceId: string;
  securityStatus: SecurityStatusInfo;
  speakingTurnId: string | null;
  onRefreshSecurityStatus: () => Promise<void>;
  onLockApp?: () => void;
  onBanDevice: (deviceId: string, reason: string, targetUid?: string) => Promise<void>;
  onUnbanDevice: (deviceId: string) => Promise<void>;
  onAddUserTransaction: (params: {
    uid: string;
    type: TransactionRecord['type'];
    amount: number;
    note: string;
    proExpiresAt?: string;
  }) => Promise<void>;
  onSyncGlobalConfig?: (override?: Partial<StudioState>) => Promise<void>;
  onSyncUsersFromFirebase?: () => Promise<void>;
  onAdminUpdateUser?: (
    uid: string,
    patch: {
      role?: 'USER' | 'PRO';
      isPro?: boolean;
      banned?: boolean;
      isBanned?: boolean;
      dailyLimit?: number;
      balance?: number;
      proExpiresAt?: string;
      proExpiryDate?: string;
      features?: Partial<UserFeatureAccess>;
    }
  ) => Promise<void>;
  onSendAdminMail?: (params: {
    mode: 'broadcast' | 'direct';
    recipientUidOrEmail: string;
    subject: string;
    body: string;
  }) => Promise<void>;
  onReplyMail?: (mailId: string, text: string) => Promise<void>;
  onResolveMail?: (mailId: string, resolved: boolean) => Promise<void> | void;
  onSpeakText: (id: string, text: string) => void;
  onStopSpeak: () => void;
  onUpdateState: (updater: (prev: StudioState) => StudioState) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

const AdminMailThreadCard: React.FC<{
  rep: StudioMailItem;
  speakingTurnId: string | null;
  onSpeakText: (id: string, text: string) => void;
  onStopSpeak: () => void;
  onReplyMail?: (mailId: string, text: string) => Promise<void>;
  onResolveMail?: (mailId: string, resolved: boolean) => Promise<void> | void;
  onPrefillDirect: (rep: StudioMailItem) => void;
}> = ({
  rep,
  speakingTurnId,
  onSpeakText,
  onStopSpeak,
  onReplyMail,
  onResolveMail,
  onPrefillDirect,
}) => {
  const [cloudReplies, setCloudReplies] = useState<MailReplyItem[]>([]);
  const [replyInput, setReplyInput] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);

  useEffect(() => {
    const unsub = subscribeMailReplies(rep.id, (rows) => setCloudReplies(rows));
    return unsub;
  }, [rep.id]);

  const replies = React.useMemo(() => {
    const map = new Map<string, MailReplyItem>();
    for (const r of rep.replies || []) map.set(r.id, r);
    for (const r of cloudReplies) map.set(r.id, r);
    return Array.from(map.values());
  }, [cloudReplies, rep.replies]);

  const speakKey = `adm_mail_${rep.id}`;
  const isSpeaking = speakingTurnId === speakKey;

  const submitThreadReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onReplyMail || !replyInput.trim() || replyBusy) return;
    setReplyBusy(true);
    try {
      await onReplyMail(rep.id, replyInput.trim());
      setReplyInput('');
    } finally {
      setReplyBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold text-slate-900 dark:text-white">{rep.subject}</div>
          <div className="font-mono text-[11px] text-slate-500">
            {rep.authorName} · {rep.authorEmail} · UID: {rep.authorUid}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              isSpeaking ? onStopSpeak() : onSpeakText(speakKey, `${rep.subject}. ${rep.body}`)
            }
            title={isSpeaking ? 'Stop Voice' : 'Listen Voice (TTS)'}
            className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg border px-2 text-[11px] font-bold ${
              isSpeaking
                ? 'border-pink-500 bg-pink-500/15 text-pink-500'
                : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
            }`}
          >
            {isSpeaking ? <Square className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
            {isSpeaking ? 'Stop' : 'TTS'}
          </button>
          <button
            type="button"
            onClick={() => onPrefillDirect(rep)}
            className="min-h-[30px] rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-2.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-300"
          >
            Direct Mail
          </button>
          <button
            type="button"
            onClick={() => void onResolveMail?.(rep.id, !rep.resolved)}
            className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-[11px] font-semibold dark:border-slate-700"
          >
            <CheckCircle2 className="h-3 w-3 text-emerald-500" />
            {rep.resolved ? 'Resolved' : 'Mark Resolved'}
          </button>
        </div>
      </div>

      <p className="mt-1.5 whitespace-pre-wrap text-xs text-slate-600 dark:text-slate-300">
        {rep.body}
      </p>

      {replies.length > 0 && (
        <div className="mt-2.5 space-y-1.5 border-t border-slate-200 pt-2 dark:border-slate-800">
          {replies.map((r) => {
            const rKey = `adm_rep_${r.id}`;
            const rSpk = speakingTurnId === rKey;
            return (
              <div
                key={r.id}
                className={`rounded-lg border px-2.5 py-1.5 text-xs ${
                  r.authorRole === 'ADMIN'
                    ? 'border-cyan-500/35 bg-cyan-500/10'
                    : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">
                    {r.authorName}{' '}
                    <span className="font-mono text-[10px] text-cyan-500">[{r.authorRole}]</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => (rSpk ? onStopSpeak() : onSpeakText(rKey, r.text))}
                    className="flex h-6 w-6 items-center justify-center rounded border border-slate-200 text-slate-500 dark:border-slate-700"
                  >
                    {rSpk ? (
                      <Square className="h-2.5 w-2.5 text-pink-500" />
                    ) : (
                      <Volume2 className="h-3 w-3" />
                    )}
                  </button>
                </div>
                <p className="mt-0.5 text-slate-700 dark:text-slate-200">{r.text}</p>
              </div>
            );
          })}
        </div>
      )}

      {onReplyMail && (
        <form onSubmit={submitThreadReply} className="mt-2 flex gap-1.5">
          <input
            value={replyInput}
            onChange={(e) => setReplyInput(e.target.value)}
            placeholder="এই থ্রেডে সরাসরি ২-ওয়ে রিপ্লাই লিখুন…"
            className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900"
          />
          <button
            type="submit"
            disabled={replyBusy || !replyInput.trim()}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-xl bg-cyan-600 px-3 text-[11px] font-bold text-white disabled:opacity-50"
          >
            <Send className="h-3 w-3" /> Reply
          </button>
        </form>
      )}
    </div>
  );
};

export const AdminConsoleSheet: React.FC<AdminConsoleSheetProps> = ({
  state,
  firebaseUserActive,
  deviceId,
  securityStatus,
  speakingTurnId,
  onRefreshSecurityStatus,
  onLockApp,
  onBanDevice,
  onUnbanDevice,
  onAddUserTransaction,
  onSyncGlobalConfig,
  onSyncUsersFromFirebase,
  onAdminUpdateUser,
  onSendAdminMail,
  onReplyMail,
  onResolveMail,
  onSpeakText,
  onStopSpeak,
  onUpdateState,
  onClose,
  onToast,
}) => {
  const fbInfo = getFirebaseProjectInfo();
  const [freeLim, setFreeLim] = useState(String(state.freeDailyLimit));
  const [ann, setAnn] = useState(state.announcement);
  const [newProfName, setNewProfName] = useState('');
  const [newProfModel, setNewProfModel] = useState('gemini-4-hydrogen');
  const [newProfThinking, setNewProfThinking] = useState<'HIGH' | 'XHIGH' | 'MEDIUM'>('HIGH');
  const [newProfSys, setNewProfSys] = useState('');
  const [newUserModal, setNewUserModal] = useState(false);
  const [nuName, setNuName] = useState('');
  const [nuEmail, setNuEmail] = useState('');
  const [nuRole, setNuRole] = useState<'USER' | 'PRO'>('USER');
  const [pcCode, setPcCode] = useState('');
  const [pcMax, setPcMax] = useState('25');
  const [centralRepo, setCentralRepo] = useState(state.githubRepo || '');
  const [serverHasGhToken, setServerHasGhToken] = useState<boolean | null>(null);
  const [serverHasGeminiKey, setServerHasGeminiKey] = useState<boolean | null>(null);
  const [savingRepo, setSavingRepo] = useState(false);

  // Model Auto-Corrector state
  const [modelCheckInput, setModelCheckInput] = useState(state.selectedModel || 'gemini-4-hydrogen');

  // Users search & inline edits (balance, limit, PRO expiry, transactions)
  const [userSearch, setUserSearch] = useState('');
  const [editingBalance, setEditingBalance] = useState<Record<string, string>>({});
  const [editingLimit, setEditingLimit] = useState<Record<string, string>>({});
  const [editingExpiry, setEditingExpiry] = useState<Record<string, string>>({});
  const [txOpenUid, setTxOpenUid] = useState<string | null>(null);
  const [txType, setTxType] = useState<TransactionRecord['type']>('credit');
  const [txAmount, setTxAmount] = useState('100');
  const [txNote, setTxNote] = useState('');
  const [txExpiry, setTxExpiry] = useState('');
  const [txBusy, setTxBusy] = useState(false);

  // Security Vault, PIN, Security Code, Visibility & Device Ban controls
  const [newPinInput, setNewPinInput] = useState('');
  const [encryptPinToggle, setEncryptPinToggle] = useState(true);
  const [lockOnStartToggle, setLockOnStartToggle] = useState(securityStatus.lockOnStart !== false);
  useEffect(() => {
    setLockOnStartToggle(securityStatus.lockOnStart !== false);
  }, [securityStatus.lockOnStart]);
  const [verifyPinInput, setVerifyPinInput] = useState('');
  const [verifyCodeInput, setVerifyCodeInput] = useState('');
  const [pinCheckStatus, setPinCheckStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [visSaving, setVisSaving] = useState(false);
  const [banDeviceIdInput, setBanDeviceIdInput] = useState('');
  const [banDeviceReasonInput, setBanDeviceReasonInput] = useState('');
  const [secBusy, setSecBusy] = useState(false);

  // Watermark local editor
  const [wmText, setWmText] = useState(state.watermark?.text || 'BNX AI STUDIO');

  // Admin Mail Composer
  const [mailMode, setMailMode] = useState<'broadcast' | 'direct'>('broadcast');
  const [mailTarget, setMailTarget] = useState('');
  const [mailSubject, setMailSubject] = useState('');
  const [mailBody, setMailBody] = useState('');
  const [sendingMail, setSendingMail] = useState(false);

  useEffect(() => {
    fetch('/api/github/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        setServerHasGhToken(Boolean(data.hasToken));
        if (data.centralRepo && !centralRepo) {
          setCentralRepo(data.centralRepo);
        } else if (data.suggestedRepo && !centralRepo) {
          setCentralRepo(data.suggestedRepo);
        }
      })
      .catch(() => {});
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setServerHasGeminiKey(Boolean(d.hasApiKey));
      })
      .catch(() => {});
  }, []);

  const handleSaveCentralRepo = async () => {
    const clean = centralRepo.trim();
    if (!clean) return onToast('Enter GitHub repo (e.g. username/apk-factory)');
    setSavingRepo(true);
    try {
      const res = await fetch('/api/admin/github-repo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminEmail: state.sessionUser?.email,
          adminUid: state.sessionUser?.uid,
          repo: clean,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setCentralRepo(data.centralRepo);
      onUpdateState((prev) => ({ ...prev, githubRepo: data.centralRepo }));
      if (firebaseUserActive && onSyncGlobalConfig) {
        await onSyncGlobalConfig({ githubRepo: data.centralRepo });
      }
      onToast(`Central GitHub repo saved (${data.centralRepo})`);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Failed saving central repo');
    } finally {
      setSavingRepo(false);
    }
  };

  const proCount = state.users.filter((u) => u.role === 'PRO' || u.role === 'ADMIN').length;
  const bannedCount = state.users.filter((u) => u.banned).length;
  const userReports = state.mails.filter((m) => m.type === 'report');
  const openReports = userReports.filter((r) => !r.resolved).length;
  const openAlerts = state.alerts.filter((a) => !a.resolved).length + openReports;

  const allProfiles: StudioProfile[] = [
    ...BUILTIN_PROFILES.map((p) => ({
      ...p,
      enabled: !state.disabledBuiltinIds.includes(p.id),
    })),
    ...state.customProfiles,
  ];

  const tabs: Array<{ id: AdminTab; label: string }> = [
    { id: 'overview', label: 'Overview & Security' },
    { id: 'models', label: 'API Models' },
    { id: 'users', label: 'Users & Access' },
    { id: 'pro', label: 'PRO Codes' },
    { id: 'mail', label: `Mailbox (${openAlerts})` },
  ];

  const searchLower = userSearch.trim().toLowerCase();
  const filteredUsers = state.users.filter((u) => {
    if (state.userFilter === 'BANNED' && !u.banned) return false;
    if (state.userFilter === 'PRO' && u.role !== 'PRO' && u.role !== 'ADMIN') return false;
    if (state.userFilter === 'FREE' && (u.role !== 'USER' || u.banned)) return false;
    if (searchLower) {
      return (
        u.uid.toLowerCase().includes(searchLower) ||
        u.email.toLowerCase().includes(searchLower) ||
        u.displayName.toLowerCase().includes(searchLower)
      );
    }
    return true;
  });

  const handleTaskModelChange = (key: keyof TaskModelMap, modelId: string) => {
    const nextTaskModels = { ...state.taskModels, [key]: modelId };
    onUpdateState((prev) => ({
      ...prev,
      taskModels: nextTaskModels,
    }));
    void onSyncGlobalConfig?.({ taskModels: nextTaskModels });
    onToast(`${key} model updated: ${modelId}`);
  };

  const handleAddProfile = () => {
    const name = newProfName.trim();
    if (!name) return onToast('Enter a profile name.');
    const profile: StudioProfile = {
      id: `cp_${Date.now()}`,
      name,
      modelId: newProfModel,
      thinkingLevel: newProfThinking,
      enabled: true,
      desc: `Custom Studio (${newProfThinking} Thinking)`,
      sys: newProfSys.trim() || `You are ${name}, an expert high-thinking BNX AI Studio assistant.`,
    };
    onUpdateState((prev) => ({ ...prev, customProfiles: [...prev.customProfiles, profile] }));
    setNewProfName('');
    setNewProfSys('');
    onToast(`Added "${name}"`);
  };

  const handleToggleProfile = (p: StudioProfile) => {
    onUpdateState((prev) => {
      if (p.builtin) {
        const exists = prev.disabledBuiltinIds.includes(p.id);
        return {
          ...prev,
          disabledBuiltinIds: exists
            ? prev.disabledBuiltinIds.filter((x) => x !== p.id)
            : [...prev.disabledBuiltinIds, p.id],
        };
      }
      return {
        ...prev,
        customProfiles: prev.customProfiles.map((cp) =>
          cp.id === p.id ? { ...cp, enabled: !cp.enabled } : cp
        ),
      };
    });
  };

  const handleCreateProCode = async () => {
    const clean = pcCode.trim();
    const maxUses = Math.max(1, Number(pcMax) || 25);
    if (clean.length < 4) return onToast('Code must be at least 4 characters.');
    const codeHash = await sha256Hex(clean);
    if (state.proCodes.some((c) => c.codeHash === codeHash)) {
      return onToast('This code already exists.');
    }
    const item: ProCodeRecord = {
      id: `c_${Date.now()}`,
      codeHash,
      label: `${clean} (Max ${maxUses})`,
      active: true,
      maxUses,
      usedCount: 0,
    };
    onUpdateState((prev) => ({ ...prev, proCodes: [item, ...prev.proCodes] }));
    setPcCode('');
    onToast(`Created PRO code "${clean}"`);
  };

  const handleAddUser = () => {
    const displayName = nuName.trim();
    const email = nuEmail.trim().toLowerCase();
    if (!displayName || !email) return onToast('Enter name and email.');
    const rec: UserRecord = {
      uid: `u_${Date.now()}`,
      displayName,
      email,
      role: nuRole,
      banned: false,
      dailyLimit: nuRole === 'PRO' ? 500 : state.freeDailyLimit,
      dailyCount: 0,
      lastDate: todayStr(),
      balance: nuRole === 'PRO' ? 2000 : 500,
      features: { ...DEFAULT_FEATURE_ACCESS },
    };
    onUpdateState((prev) => ({ ...prev, users: [...prev.users, rec] }));
    setNewUserModal(false);
    setNuName('');
    setNuEmail('');
    onToast('User added');
  };

  const handleSendMailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSendAdminMail || !mailSubject.trim() || !mailBody.trim() || sendingMail) return;
    if (mailMode === 'direct' && !mailTarget.trim()) {
      onToast('একক ইউজারের UID অথবা Gmail লিখুন।');
      return;
    }
    setSendingMail(true);
    try {
      await onSendAdminMail({
        mode: mailMode,
        recipientUidOrEmail: mailTarget.trim(),
        subject: mailSubject.trim(),
        body: mailBody.trim(),
      });
      setMailSubject('');
      setMailBody('');
    } finally {
      setSendingMail(false);
    }
  };

  const modelCheckResult = autoCorrectModelId(modelCheckInput);

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-slate-50 text-slate-900 dark:bg-[#070B14] dark:text-slate-100">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
        <button
          type="button"
          onClick={onClose}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
          aria-label="Back"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-2 font-display text-base font-bold">
          <Shield className="h-4 w-4 text-cyan-500" />
          Master Admin Console
        </div>
        <button
          type="button"
          onClick={() => void onSyncGlobalConfig?.()}
          title="Sync All Config"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
        >
          <RotateCw className="h-4 w-4" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {[
              { label: 'Users', val: state.users.length },
              { label: 'PRO / Admin', val: proCount },
              { label: 'Banned', val: bannedCount },
              { label: 'Projects', val: state.history.length },
              { label: 'Inbox / Alerts', val: openAlerts },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-slate-200 bg-white p-3 text-center dark:border-slate-800 dark:bg-slate-900/85"
              >
                <div className="font-display text-xl font-extrabold text-cyan-500 tabular-nums">
                  {stat.val}
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {stat.label}
                </div>
              </div>
            ))}
          </div>

          {/* Section Tabs */}
          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onUpdateState((prev) => ({ ...prev, adminTab: tab.id }))}
                className={`min-h-[36px] rounded-xl px-3.5 text-xs font-bold whitespace-nowrap transition ${
                  state.adminTab === tab.id
                    ? 'bg-gradient-to-r from-cyan-500 via-purple-500 to-pink-500 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* OVERVIEW & ANTI-TAMPER WATERMARK */}
          {state.adminTab === 'overview' && (
            <div className="space-y-4">
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/85">
                <h3 className="font-display text-base font-bold">Global App Controls</h3>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="flex items-start gap-2.5">
                    <Power
                      className={`mt-0.5 h-5 w-5 ${
                        state.maintenanceMode ? 'text-rose-500' : 'text-emerald-500'
                      }`}
                    />
                    <div>
                      <div className="text-sm font-bold">
                        App ON / OFF Kill-Switch{' '}
                        <span
                          className={`ml-1 rounded-md px-2 py-0.5 font-mono text-[10px] font-extrabold ${
                            state.maintenanceMode
                              ? 'bg-rose-500/15 text-rose-500'
                              : 'bg-emerald-500/15 text-emerald-500'
                          }`}
                        >
                          {state.maintenanceMode ? 'APP LOCKED (OFF)' : 'SYSTEM ONLINE (ON)'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        অ্যাপ চালু/বন্ধ (Maintenance Lock) এখান থেকে রিমোটলি নিয়ন্ত্রণ করুন
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextVal = !state.maintenanceMode;
                      onUpdateState((prev) => ({ ...prev, maintenanceMode: nextVal }));
                      void onSyncGlobalConfig?.({ maintenanceMode: nextVal });
                      onToast(nextVal ? 'App Locked (Maintenance OFF)' : 'App Online (ON)');
                    }}
                    className={`min-h-[38px] rounded-xl px-4 text-xs font-bold text-white shadow ${
                      state.maintenanceMode
                        ? 'bg-rose-600 hover:bg-rose-500'
                        : 'bg-emerald-600 hover:bg-emerald-500'
                    }`}
                  >
                    {state.maintenanceMode ? 'Turn App ON' : 'Turn App OFF'}
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">
                      Default Free Daily Quota
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={1}
                        value={freeLim}
                        onChange={(e) => setFreeLim(e.target.value)}
                        className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const nextLim = Math.max(1, Number(freeLim) || 100);
                          onUpdateState((prev) => ({ ...prev, freeDailyLimit: nextLim }));
                          void onSyncGlobalConfig?.({ freeDailyLimit: nextLim });
                          onToast('Free daily limit updated');
                        }}
                        className="min-h-[38px] rounded-xl bg-cyan-600 px-3.5 text-xs font-bold text-white"
                      >
                        Save
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">
                      Global Announcement Banner
                    </label>
                    <div className="flex gap-2">
                      <input
                        value={ann}
                        onChange={(e) => setAnn(e.target.value)}
                        placeholder="Broadcast banner…"
                        className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const nextAnn = ann.trim();
                          onUpdateState((prev) => ({ ...prev, announcement: nextAnn }));
                          void onSyncGlobalConfig?.({ announcement: nextAnn });
                          onToast('Announcement updated');
                        }}
                        className="min-h-[38px] rounded-xl bg-cyan-600 px-3.5 text-xs font-bold text-white"
                      >
                        Set
                      </button>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        Firebase Global Sync ({fbInfo.projectId})
                      </div>
                      <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        DB: {fbInfo.databaseId}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!firebaseUserActive}
                      onClick={() => void onSyncGlobalConfig?.()}
                      className="min-h-[34px] rounded-xl bg-cyan-600 px-3 text-xs font-bold text-white disabled:opacity-50"
                    >
                      {firebaseUserActive ? 'Sync to Firebase' : 'Google Sign-In Required'}
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 p-3">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Central GitHub APK Repo (All Users)
                    </label>
                    <span
                      className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                        serverHasGhToken
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                      }`}
                    >
                      {serverHasGhToken === null
                        ? 'Checking…'
                        : serverHasGhToken
                        ? 'GITHUB_TOKEN_APK Connected'
                        : 'Set GITHUB_TOKEN_APK in Secrets'}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={centralRepo}
                      onChange={(e) => setCentralRepo(e.target.value)}
                      placeholder="username/apk-factory"
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                    <button
                      type="button"
                      disabled={savingRepo}
                      onClick={handleSaveCentralRepo}
                      className="min-h-[38px] rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white disabled:opacity-55"
                    >
                      {savingRepo ? 'Saving…' : 'Save'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Anti-Tamper Multi-Layer Watermark Protection */}
              <div className="space-y-3 rounded-2xl border border-emerald-500/30 bg-white p-4 dark:bg-slate-900/85">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Lock className="h-4 w-4 text-emerald-500" />
                    <h3 className="font-display text-sm font-bold">
                      Anti-Tamper Multi-Layer Watermark
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextWm = {
                        ...state.watermark,
                        enabled: !state.watermark.enabled,
                      };
                      onUpdateState((prev) => ({ ...prev, watermark: nextWm }));
                      void onSyncGlobalConfig?.({ watermark: nextWm });
                    }}
                    className={`min-h-[32px] rounded-xl px-3 text-xs font-bold ${
                      state.watermark.enabled
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'border border-slate-300 text-slate-500 dark:border-slate-700'
                    }`}
                  >
                    {state.watermark.enabled ? 'Watermark Active' : 'Disabled'}
                  </button>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  ইমেজ ও ভিডিও এক্সপোর্টের পিক্সেলের ভেতর ডায়াগোনাল + কর্নার ক্রিপ্টোগ্রাফিক ওয়াটারমার্ক এম্বেড থাকে যাতে কেউ সহজে মুছে ফেলতে না পারে।
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Watermark Label</label>
                    <div className="flex gap-2">
                      <input
                        value={wmText}
                        onChange={(e) => setWmText(e.target.value)}
                        className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const nextWm = {
                            ...state.watermark,
                            text: wmText.trim() || 'BNX AI STUDIO',
                          };
                          onUpdateState((prev) => ({ ...prev, watermark: nextWm }));
                          void onSyncGlobalConfig?.({ watermark: nextWm });
                          onToast('Watermark label saved');
                        }}
                        className="min-h-[36px] rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white"
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-xs font-semibold">
                      <span>Opacity &amp; Anti-Crop Lattice</span>
                      <span className="font-mono tabular-nums">
                        {Math.round((state.watermark.opacity || 0.24) * 100)}%
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={0.12}
                        max={0.65}
                        step={0.02}
                        value={state.watermark.opacity}
                        onChange={(e) => {
                          const nextWm = {
                            ...state.watermark,
                            opacity: Number(e.target.value),
                          };
                          onUpdateState((prev) => ({ ...prev, watermark: nextWm }));
                        }}
                        className="flex-1 accent-emerald-500"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const nextWm = {
                            ...state.watermark,
                            lockTamper: !state.watermark.lockTamper,
                          };
                          onUpdateState((prev) => ({ ...prev, watermark: nextWm }));
                          void onSyncGlobalConfig?.({ watermark: nextWm });
                        }}
                        className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-bold ${
                          state.watermark.lockTamper
                            ? 'bg-emerald-600 text-white'
                            : 'border border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {state.watermark.lockTamper ? 'Lattice On' : 'Corner Only'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Server & Database UI Visibility Control (Hide / Unhide) */}
              <div className="space-y-3 rounded-2xl border border-cyan-500/35 bg-white p-4 dark:bg-slate-900/85">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Eye className="h-4 w-4 text-cyan-500" />
                    <div>
                      <h3 className="font-display text-sm font-bold">
                        UI Visibility Manager (Hide / Unhide — Server &amp; Firestore)
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        ইউজারদের জন্য যেকোনো ট্যাব বা অপশন রিয়েল-টাইমে হাইড বা আনহাইড করুন। সেভ করলে সার্ভার ও ফায়ারবেসে সিঙ্ক হবে।
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateState((prev) => ({
                          ...prev,
                          uiVisibility: { ...DEFAULT_VISIBILITY_CONFIG },
                        }));
                        onToast('সব অপশন Visible করা হয়েছে — Save চাপুন');
                      }}
                      className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-bold dark:border-slate-700"
                    >
                      Show All
                    </button>
                    <button
                      type="button"
                      disabled={visSaving}
                      onClick={async () => {
                        setVisSaving(true);
                        const nextVis: StudioVisibilityConfig = {
                          ...DEFAULT_VISIBILITY_CONFIG,
                          ...(state.uiVisibility || {}),
                        };
                        try {
                          const r = await fetch('/api/app-config/visibility', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              adminEmail: state.sessionUser?.email,
                              adminUid: state.sessionUser?.uid,
                              visibility: nextVis,
                            }),
                          });
                          const d = await r.json();
                          if (!r.ok) throw new Error(d.error || 'Server visibility save failed');
                          if (onSyncGlobalConfig) {
                            await onSyncGlobalConfig({ uiVisibility: nextVis });
                          }
                          onToast('Hide / Unhide কনফিগারেশন সার্ভার ও ডাটাবেসে সেভ হয়েছে!');
                        } catch (err) {
                          onToast(
                            err instanceof Error ? err.message : 'Visibility সেভ করতে সমস্যা হয়েছে'
                          );
                        } finally {
                          setVisSaving(false);
                        }
                      }}
                      className="rounded-lg bg-cyan-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-cyan-500 disabled:opacity-50"
                    >
                      {visSaving ? 'Saving…' : 'Save & Sync'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {(
                    [
                      { key: 'showSocialLinks', label: 'Social Links (YT/TT/TG)' },
                      { key: 'showSupportHub', label: 'Support Hub & Portal' },
                      { key: 'showDeveloperOption', label: 'Developer Option' },
                      { key: 'showMailbox', label: 'Mailbox Button' },
                      { key: 'showMusicHistory', label: 'Music History' },
                      { key: 'showVoiceCallControls', label: 'Voice, Call & Speaker' },
                      { key: 'showScreenShare', label: 'Screen Share' },
                      { key: 'showProjectsTab', label: 'Projects Tab' },
                      { key: 'showMediaTab', label: 'Media Studio Tab' },
                      { key: 'showCodeTab', label: 'Code Tab' },
                      { key: 'showProUpgrade', label: 'PRO / VIP Upgrades' },
                      { key: 'showOverlayOrb', label: 'Floating AI Orb' },
                    ] as Array<{ key: keyof StudioVisibilityConfig; label: string }>
                  ).map((item) => {
                    const currentVis = {
                      ...DEFAULT_VISIBILITY_CONFIG,
                      ...(state.uiVisibility || {}),
                    };
                    const enabled = currentVis[item.key];
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() =>
                          onUpdateState((prev) => ({
                            ...prev,
                            uiVisibility: {
                              ...DEFAULT_VISIBILITY_CONFIG,
                              ...(prev.uiVisibility || {}),
                              [item.key]: !enabled,
                            },
                          }))
                        }
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold transition ${
                          enabled
                            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                        }`}
                      >
                        <span>{item.label}</span>
                        <span className="rounded-md bg-black/15 px-2 py-0.5 font-mono text-[10px] uppercase">
                          {enabled ? 'Visible' : 'Hidden'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Secure PIN, Encrypt PIN & Security Code Vault */}
              <div className="space-y-3 rounded-2xl border border-indigo-500/35 bg-white p-4 dark:bg-slate-900/85">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-indigo-500" />
                    <h3 className="font-display text-sm font-bold">
                      Secure PIN, Encrypt PIN &amp; Security Code Manager
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {securityStatus.hasPin && onLockApp && (
                      <button
                        type="button"
                        onClick={onLockApp}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-0.5 text-[10px] font-bold text-white hover:bg-amber-500"
                      >
                        <Lock className="h-3 w-3" /> Lock App Now
                      </button>
                    )}
                    <span
                      className={`rounded-lg px-2 py-0.5 font-mono text-[10px] font-bold ${
                        securityStatus.hasPin
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {securityStatus.hasPin
                        ? securityStatus.pinEncrypted
                          ? 'PIN Active · AES-256 Encrypted'
                          : 'PIN Active · Scrypt Hashed'
                        : 'PIN Not Set'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {/* Set / Encrypt / Disable PIN */}
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                    <div className="text-xs font-bold">Set / Update Server Security PIN</div>
                    <input
                      type="password"
                      value={newPinInput}
                      onChange={(e) => setNewPinInput(e.target.value)}
                      placeholder="নতুন ৪-১৬ অক্ষরের পিন লিখুন (a-z, 0-9)…"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
                    />
                    <label className="flex items-center gap-2 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={encryptPinToggle}
                        onChange={(e) => setEncryptPinToggle(e.target.checked)}
                        className="rounded accent-indigo-500"
                      />
                      Encrypt PIN with AES-256-GCM Vault
                    </label>
                    <label className="flex items-center gap-2 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={lockOnStartToggle}
                        onChange={(e) => {
                          const nextVal = e.target.checked;
                          setLockOnStartToggle(nextVal);
                          if (securityStatus.hasPin) {
                            void fetch('/api/security/pin-reset', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                adminEmail: state.sessionUser?.email,
                                adminUid: state.sessionUser?.uid,
                                action: 'toggle-lock',
                                lockOnStart: nextVal,
                              }),
                            })
                              .then(() => onRefreshSecurityStatus())
                              .then(() =>
                                onToast(
                                  nextVal ? 'Startup PIN Lock চালু হয়েছে' : 'Startup PIN Lock বন্ধ হয়েছে'
                                )
                              )
                              .catch(() => {});
                          }
                        }}
                        className="rounded accent-indigo-500"
                      />
                      Require PIN on App Startup (Lock-on-Start)
                    </label>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        disabled={secBusy || !newPinInput.trim()}
                        onClick={() => {
                          const clean = newPinInput.trim();
                          if (!/^[a-zA-Z0-9]{4,16}$/.test(clean)) {
                            onToast('পিন অবশ্যই ৪ থেকে ১৬ অক্ষরের (শুধু অক্ষর/সংখ্যা) হতে হবে।');
                            return;
                          }
                          setSecBusy(true);
                          fetch('/api/security/pin-set', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              adminEmail: state.sessionUser?.email,
                              adminUid: state.sessionUser?.uid,
                              pin: clean,
                              encryptPin: encryptPinToggle,
                              lockOnStart: lockOnStartToggle,
                            }),
                          })
                            .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
                            .then(async ({ ok, d }) => {
                              if (!ok) throw new Error(d.error || 'PIN save failed');
                              setNewPinInput('');
                              if (firebaseUserActive) {
                                void syncSecurityVaultMetadataToFirestore({
                                  hasPin: true,
                                  pinEncrypted: Boolean(d.pinEncrypted),
                                  securityCode: String(d.securityCode || securityStatus.securityCode),
                                }).catch(() => {});
                              }
                              await onRefreshSecurityStatus();
                              onToast('Security PIN সার্ভারে এনক্রিপ্ট করে সেভ হয়েছে!');
                            })
                            .catch((e) => onToast(e instanceof Error ? e.message : 'PIN সেভ ব্যর্থ'))
                            .finally(() => setSecBusy(false));
                        }}
                        className="min-h-[34px] flex-1 rounded-xl bg-indigo-600 text-xs font-bold text-white disabled:opacity-50"
                      >
                        Save &amp; Encrypt PIN
                      </button>
                      {securityStatus.hasPin && (
                        <button
                          type="button"
                          disabled={secBusy}
                          onClick={() => {
                            setSecBusy(true);
                            fetch('/api/security/pin-reset', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                adminEmail: state.sessionUser?.email,
                                adminUid: state.sessionUser?.uid,
                                action: 'clear',
                              }),
                            })
                              .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
                              .then(async ({ ok, d }) => {
                                if (!ok) throw new Error(d.error || 'Disable failed');
                                if (firebaseUserActive) {
                                  void syncSecurityVaultMetadataToFirestore({
                                    hasPin: false,
                                    pinEncrypted: Boolean(d.pinEncrypted),
                                    securityCode: String(
                                      d.securityCode || securityStatus.securityCode
                                    ),
                                  }).catch(() => {});
                                }
                                try {
                                  sessionStorage.removeItem('bnx_pin_unlocked');
                                } catch {
                                  // ignore
                                }
                                await onRefreshSecurityStatus();
                                onToast(d.message || 'সিকিউরিটি পিন ডিজেবল হয়েছে!');
                              })
                              .catch((e) => onToast(e instanceof Error ? e.message : 'PIN ডিজেবল ব্যর্থ'))
                              .finally(() => setSecBusy(false));
                          }}
                          className="min-h-[34px] rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 text-xs font-bold text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
                        >
                          Disable PIN
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Verify PIN & Security Code */}
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">Active Security Code</span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (navigator.clipboard && securityStatus.securityCode) {
                              void navigator.clipboard.writeText(securityStatus.securityCode);
                              onToast('Security Code কপি হয়েছে');
                            }
                          }}
                          className="rounded-lg border border-slate-300 px-2 py-0.5 text-[10px] font-bold dark:border-slate-700"
                        >
                          Copy
                        </button>
                        <button
                          type="button"
                          disabled={secBusy}
                          onClick={() => {
                            setSecBusy(true);
                            fetch('/api/security/code-rotate', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                adminEmail: state.sessionUser?.email,
                                adminUid: state.sessionUser?.uid,
                              }),
                            })
                              .then((r) => r.json())
                              .then(async (d) => {
                                if (d.error) throw new Error(d.error);
                                if (firebaseUserActive) {
                                  void syncSecurityVaultMetadataToFirestore({
                                    hasPin: securityStatus.hasPin,
                                    pinEncrypted: securityStatus.pinEncrypted,
                                    securityCode: String(d.securityCode || ''),
                                  }).catch(() => {});
                                }
                                await onRefreshSecurityStatus();
                                onToast(`নতুন Security Code: ${d.securityCode}`);
                              })
                              .catch((e) => onToast(e instanceof Error ? e.message : 'Rotate ব্যর্থ'))
                              .finally(() => setSecBusy(false));
                          }}
                          className="rounded-lg bg-cyan-600 px-2 py-0.5 text-[10px] font-bold text-white"
                        >
                          Rotate
                        </button>
                      </div>
                    </div>
                    <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1.5 font-mono text-xs font-extrabold text-cyan-600 dark:text-cyan-300">
                      {securityStatus.securityCode || 'BNX-SEC-XXXX'}
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="password"
                        value={verifyPinInput}
                        onChange={(e) => {
                          setVerifyPinInput(e.target.value);
                          setPinCheckStatus(null);
                        }}
                        placeholder="Verify PIN…"
                        className="w-1/2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          fetch('/api/security/pin-verify', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ pin: verifyPinInput.trim() }),
                          })
                            .then((r) => r.json())
                            .then((d) => {
                              const ok = Boolean(d.valid);
                              const msg = d.message || (ok ? 'Verified' : 'Invalid PIN');
                              setPinCheckStatus({ ok, msg });
                              onToast(msg);
                            })
                            .catch(() => setPinCheckStatus({ ok: false, msg: 'Verify error' }));
                        }}
                        className="rounded-lg border border-slate-300 px-2.5 text-[11px] font-bold dark:border-slate-700"
                      >
                        Check PIN
                      </button>
                      <input
                        value={verifyCodeInput}
                        onChange={(e) => {
                          setVerifyCodeInput(e.target.value);
                          setPinCheckStatus(null);
                        }}
                        placeholder="Code…"
                        className="w-1/2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          fetch('/api/security/code-verify', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ code: verifyCodeInput.trim() }),
                          })
                            .then((r) => r.json())
                            .then((d) => {
                              const ok = Boolean(d.valid);
                              const msg = d.message || (ok ? 'Code Valid' : 'Invalid Code');
                              setPinCheckStatus({ ok, msg });
                              onToast(msg);
                            })
                            .catch(() => setPinCheckStatus({ ok: false, msg: 'Verify error' }));
                        }}
                        className="rounded-lg border border-slate-300 px-2.5 text-[11px] font-bold dark:border-slate-700"
                      >
                        Check
                      </button>
                    </div>
                    {pinCheckStatus && (
                      <div
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                          pinCheckStatus.ok
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                            : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                        }`}
                      >
                        {pinCheckStatus.msg}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Banned Devices Registry */}
              <div className="space-y-3 rounded-2xl border border-rose-500/35 bg-white p-4 dark:bg-slate-900/85">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-rose-500" />
                    <h3 className="font-display text-sm font-bold">
                      Banned Devices Registry ({state.bannedDevices.length})
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-500">
                    <Laptop className="h-3 w-3" /> Your Device: {deviceId}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <input
                    value={banDeviceIdInput}
                    onChange={(e) => setBanDeviceIdInput(e.target.value)}
                    placeholder="Device ID (e.g. bnx_dev_...)"
                    className="min-w-[170px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <input
                    value={banDeviceReasonInput}
                    onChange={(e) => setBanDeviceReasonInput(e.target.value)}
                    placeholder="ব্যান করার কারণ…"
                    className="min-w-[170px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="button"
                    disabled={!banDeviceIdInput.trim()}
                    onClick={() => {
                      const target = banDeviceIdInput.trim();
                      const reason = banDeviceReasonInput.trim() || 'Banned by Master Admin';
                      void onBanDevice(target, reason).then(() => {
                        setBanDeviceIdInput('');
                        setBanDeviceReasonInput('');
                      });
                    }}
                    className="min-h-[36px] rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white disabled:opacity-50"
                  >
                    Ban Device
                  </button>
                </div>

                {state.bannedDevices.length === 0 ? (
                  <p className="py-2 text-center text-xs text-slate-500">
                    বর্তমানে কোনো ডিভাইস ব্যান করা নেই।
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {state.bannedDevices.map((bd) => (
                      <div
                        key={bd.deviceId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/25 bg-rose-500/5 px-3 py-2 text-xs"
                      >
                        <div>
                          <div className="font-mono font-bold text-rose-600 dark:text-rose-400">
                            {bd.deviceId}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {bd.reason} {bd.targetUid ? `· UID: ${bd.targetUid}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void onUnbanDevice(bd.deviceId)}
                          className="min-h-[30px] rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400"
                        >
                          Unban Device
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* API MODELS: TASK ROUTER + AUTO-CORRECTOR */}
          {state.adminTab === 'models' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-cyan-500/35 bg-white p-4 dark:bg-slate-900/85">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold">
                    Admin Task-Based API Model Router
                  </h3>
                  <span
                    className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                      serverHasGeminiKey
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                    }`}
                  >
                    {serverHasGeminiKey === null
                      ? 'Checking API…'
                      : serverHasGeminiKey
                      ? 'API Key Active (Secrets)'
                      : 'Set GEMINI_API_KEY in Settings > Secrets'}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  অ্যাডমিনের গোপন <code className="font-mono">GEMINI_API_KEY</code> ও <code className="font-mono">GITHUB_TOKEN_APK</code> নিরাপদ <span className="font-semibold">Settings &gt; Secrets</span> থেকে সব ইউজারের জন্য কার্যকর থাকে। এখান থেকে প্রতিটি কাজের জন্য সেরা মডেল সেট করুন:
                </p>

                <div className="mt-3 space-y-2.5">
                  {TASK_MODEL_GUIDE.map((item) => (
                    <div
                      key={item.key}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/75 p-3 dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {item.desc} · Recommended:{' '}
                          <span className="font-mono text-cyan-600 dark:text-cyan-400">
                            {item.recommended}
                          </span>
                        </div>
                      </div>
                      <select
                        value={state.taskModels[item.key]}
                        onChange={(e) => handleTaskModelChange(item.key, e.target.value)}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      >
                        {MODEL_CATALOG.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.id}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Fuzzy Model Typo & Legacy Auto-Corrector */}
              <div className="rounded-2xl border border-indigo-500/35 bg-white p-4 dark:bg-slate-900/85">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <Sparkles className="h-4 w-4 text-indigo-500" />
                  Smart Model Name Auto-Corrector &amp; Tester
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  মডেলের নামে বানান ভুল বা পুরনো মডেল লিখলে এটি স্বয়ংক্রিয়ভাবে সঠিক ও কার্যকর মডেল সাজেস্ট ও কপি করার সুবিধা দেবে।
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <input
                    value={modelCheckInput}
                    onChange={(e) => setModelCheckInput(e.target.value)}
                    placeholder="যেমন: gemini-1.5-pro বা gemini-4-hydrgen"
                    className="min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (navigator.clipboard) void navigator.clipboard.writeText(modelCheckResult.corrected);
                      onToast(`কপি হয়েছে: ${modelCheckResult.corrected}`);
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-xs font-bold dark:border-slate-700"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy Fixed
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setModelCheckInput(modelCheckResult.corrected);
                      onUpdateState((prev) => ({
                        ...prev,
                        selectedModel: modelCheckResult.corrected,
                      }));
                      void onSyncGlobalConfig?.({ selectedModel: modelCheckResult.corrected });
                      onToast(`সক্রিয় মডেল সেট হয়েছে: ${modelCheckResult.corrected}`);
                    }}
                    className="min-h-[38px] rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white"
                  >
                    Apply as Default
                  </button>
                </div>
                <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                  <strong>{modelCheckResult.corrected}</strong> — {modelCheckResult.reason}
                </div>
              </div>

              {/* Global Default API Model Grid */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/85">
                <h3 className="mb-2.5 font-display text-sm font-bold">
                  Primary Global API Model ({state.selectedModel})
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {MODEL_CATALOG.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        onUpdateState((prev) => ({ ...prev, selectedModel: m.id }));
                        void onSyncGlobalConfig?.({ selectedModel: m.id });
                        onToast(`Default API Model: ${m.id}`);
                      }}
                      className={`rounded-xl border p-3 text-left transition ${
                        state.selectedModel === m.id
                          ? 'border-cyan-500 bg-cyan-500/10'
                          : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/50'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>{m.label}</span>
                        <span className="font-mono text-[10px] text-cyan-500">{m.era}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {m.bestFor}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-slate-400">{m.id}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Studio Profiles */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/85">
                <h3 className="mb-3 font-display text-sm font-bold">
                  Studio Profiles ({allProfiles.length})
                </h3>
                <div className="space-y-2">
                  {allProfiles.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50"
                    >
                      <div>
                        <div className="text-sm font-bold">{p.name}</div>
                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {p.modelId} · Thinking {p.thinkingLevel}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleProfile(p)}
                          className="min-h-[32px] rounded-lg border border-slate-300 px-3 text-xs font-semibold dark:border-slate-700"
                        >
                          {p.enabled ? 'Disable' : 'Enable'}
                        </button>
                        {!p.builtin && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateState((prev) => ({
                                ...prev,
                                customProfiles: prev.customProfiles.filter((cp) => cp.id !== p.id),
                              }))
                            }
                            className="min-h-[32px] rounded-lg border border-rose-500/30 px-2.5 text-xs font-semibold text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
                  <h4 className="mb-2 font-display text-xs font-bold">Add Custom Studio Profile</h4>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      value={newProfName}
                      onChange={(e) => setNewProfName(e.target.value)}
                      placeholder="Profile name"
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                    <select
                      value={newProfModel}
                      onChange={(e) => setNewProfModel(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                    >
                      {MODEL_CATALOG.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.id}
                        </option>
                      ))}
                    </select>
                    <select
                      value={newProfThinking}
                      onChange={(e) =>
                        setNewProfThinking(e.target.value as 'HIGH' | 'XHIGH' | 'MEDIUM')
                      }
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                    >
                      <option value="HIGH">Thinking HIGH</option>
                      <option value="XHIGH">Thinking XHIGH</option>
                      <option value="MEDIUM">Thinking MEDIUM</option>
                    </select>
                  </div>
                  <input
                    value={newProfSys}
                    onChange={(e) => setNewProfSys(e.target.value)}
                    placeholder="System instruction…"
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="button"
                    onClick={handleAddProfile}
                    className="mt-2 min-h-[38px] w-full rounded-xl bg-indigo-600 text-xs font-bold text-white hover:bg-indigo-500"
                  >
                    Add Studio Profile
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* USERS & INDIVIDUAL FEATURE CONTROLS */}
          {state.adminTab === 'users' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/85">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold">
                  Users, Credits &amp; Feature Controls ({filteredUsers.length}/{state.users.length})
                </h3>
                <div className="flex items-center gap-2">
                  {firebaseUserActive && onSyncUsersFromFirebase && (
                    <button
                      type="button"
                      onClick={() => void onSyncUsersFromFirebase()}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3 text-xs font-bold text-indigo-600 dark:text-indigo-300"
                    >
                      <RotateCw className="h-3.5 w-3.5" /> Sync Firebase
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setNewUserModal(true)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 text-xs font-bold text-cyan-600 dark:text-cyan-300"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add User
                  </button>
                </div>
              </div>

              <div className="mb-3 flex flex-wrap items-center gap-2">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search by UID, Gmail, or Name…"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div className="flex gap-1.5">
                  {(['ALL', 'PRO', 'FREE', 'BANNED'] as UserFilter[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => onUpdateState((prev) => ({ ...prev, userFilter: f }))}
                      className={`min-h-[34px] rounded-xl px-3 text-xs font-bold ${
                        state.userFilter === f
                          ? 'bg-cyan-600 text-white'
                          : 'border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                {filteredUsers.map((u) => {
                  const feats: UserFeatureAccess = {
                    ...DEFAULT_FEATURE_ACCESS,
                    ...(u.features || {}),
                  };
                  const balVal = editingBalance[u.uid] ?? String(u.balance ?? 500);
                  const limVal = editingLimit[u.uid] ?? String(u.dailyLimit ?? 100);

                  return (
                    <div
                      key={u.uid}
                      className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/50"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold">
                            {u.displayName}{' '}
                            <span className="font-mono text-xs text-cyan-500">
                              · {u.role} {u.banned ? '· BANNED' : ''}
                            </span>
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                            {u.email} · UID: {u.uid}
                            {u.deviceId ? ` · Device: ${u.deviceId}` : ''}
                            {u.proExpiresAt ? ` · PRO Expiry: ${u.proExpiresAt}` : ''}
                          </div>
                        </div>

                        {u.role !== 'ADMIN' && (
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const nextRole = u.role === 'PRO' ? 'USER' : 'PRO';
                                const nextPro = nextRole === 'PRO';
                                const nextLim = nextRole === 'USER' ? state.freeDailyLimit : 500;
                                onUpdateState((prev) => ({
                                  ...prev,
                                  users: prev.users.map((x) =>
                                    x.uid === u.uid
                                      ? { ...x, role: nextRole, isPro: nextPro, dailyLimit: nextLim }
                                      : x
                                  ),
                                }));
                                void onAdminUpdateUser?.(u.uid, {
                                  role: nextRole,
                                  isPro: nextPro,
                                  dailyLimit: nextLim,
                                });
                              }}
                              className="min-h-[32px] rounded-lg border border-slate-300 px-2.5 text-xs font-semibold dark:border-slate-700"
                            >
                              {u.role === 'PRO' ? 'Make Free' : 'Make PRO'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const nextBanned = !u.banned;
                                onUpdateState((prev) => ({
                                  ...prev,
                                  users: prev.users.map((x) =>
                                    x.uid === u.uid
                                      ? { ...x, banned: nextBanned, isBanned: nextBanned }
                                      : x
                                  ),
                                }));
                                void onAdminUpdateUser?.(u.uid, {
                                  banned: nextBanned,
                                  isBanned: nextBanned,
                                });
                              }}
                              className="min-h-[32px] rounded-lg border border-rose-500/35 px-2.5 text-xs font-semibold text-rose-500"
                            >
                              {u.banned ? 'Unban' : 'Ban'}
                            </button>
                            {u.deviceId && (
                              <button
                                type="button"
                                onClick={() =>
                                  void onBanDevice(
                                    u.deviceId!,
                                    `Banned via user ${u.email}`,
                                    u.uid
                                  )
                                }
                                className="min-h-[32px] rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 text-[11px] font-bold text-rose-500"
                              >
                                Ban Device
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {u.role !== 'ADMIN' && (
                        <div className="mt-3 space-y-2.5 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                          {/* Per-User Balance, Daily Limit & PRO Expiry Date */}
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <label className="flex items-center gap-1.5">
                              <span className="text-[11px] font-semibold text-slate-500">Balance:</span>
                              <input
                                type="number"
                                min={0}
                                value={balVal}
                                onChange={(e) =>
                                  setEditingBalance((p) => ({ ...p, [u.uid]: e.target.value }))
                                }
                                className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                              />
                            </label>
                            <label className="flex items-center gap-1.5">
                              <span className="text-[11px] font-semibold text-slate-500">Daily Quota:</span>
                              <input
                                type="number"
                                min={1}
                                value={limVal}
                                onChange={(e) =>
                                  setEditingLimit((p) => ({ ...p, [u.uid]: e.target.value }))
                                }
                                className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                const nextBal = Math.max(0, Number(balVal) || 0);
                                const nextLim = Math.max(1, Number(limVal) || 100);
                                onUpdateState((prev) => ({
                                  ...prev,
                                  users: prev.users.map((x) =>
                                    x.uid === u.uid ? { ...x, balance: nextBal, dailyLimit: nextLim } : x
                                  ),
                                }));
                                void onAdminUpdateUser?.(u.uid, {
                                  balance: nextBal,
                                  dailyLimit: nextLim,
                                });
                                onToast(`${u.displayName} ব্যালেন্স ও লিমিট আপডেট হয়েছে`);
                              }}
                              className="min-h-[28px] rounded-lg bg-cyan-600 px-2.5 text-[11px] font-bold text-white"
                            >
                              Save Credits
                            </button>

                            <label className="flex items-center gap-1.5">
                              <Calendar className="h-3.5 w-3.5 text-amber-500" />
                              <span className="text-[11px] font-semibold text-slate-500">PRO Expiry:</span>
                              <input
                                type="date"
                                value={editingExpiry[u.uid] ?? u.proExpiresAt ?? ''}
                                onChange={(e) =>
                                  setEditingExpiry((p) => ({ ...p, [u.uid]: e.target.value }))
                                }
                                className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                const nextExp = (editingExpiry[u.uid] ?? u.proExpiresAt ?? '').trim();
                                const grantsPro = Boolean(nextExp && nextExp >= todayStr());
                                const nextRole: 'USER' | 'PRO' = grantsPro
                                  ? 'PRO'
                                  : u.role === 'PRO'
                                  ? 'PRO'
                                  : 'USER';
                                const nextLim = grantsPro
                                  ? Math.max(u.dailyLimit || 100, 500)
                                  : u.dailyLimit;
                                onUpdateState((prev) => ({
                                  ...prev,
                                  users: prev.users.map((x) =>
                                    x.uid === u.uid
                                      ? {
                                          ...x,
                                          proExpiresAt: nextExp,
                                          proExpiryDate: nextExp,
                                          isPro: grantsPro ? true : nextRole === 'PRO',
                                          role: x.role === 'ADMIN' ? 'ADMIN' : nextRole,
                                          dailyLimit: nextLim,
                                        }
                                      : x
                                  ),
                                }));
                                void onAdminUpdateUser?.(u.uid, {
                                  proExpiresAt: nextExp,
                                  proExpiryDate: nextExp,
                                  ...(grantsPro ? { role: 'PRO', isPro: true, dailyLimit: nextLim } : {}),
                                });
                                onToast(
                                  nextExp
                                    ? `${u.displayName} PRO মেয়াদ ও স্ট্যাটাস আপডেট: ${nextExp}`
                                    : `${u.displayName} PRO মেয়াদ রিসেট হয়েছে`
                                );
                              }}
                              className="min-h-[28px] rounded-lg bg-amber-600 px-2.5 text-[11px] font-bold text-white"
                            >
                              Save Expiry
                            </button>
                          </div>

                          {/* Individual Feature Toggles (including Dual-Layer Developer/Command/App/Overlay) + Add Transaction */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(
                                [
                                  { key: 'photo', label: 'Photo' },
                                  { key: 'video', label: 'Video' },
                                  { key: 'coding', label: 'Coding' },
                                  { key: 'apkBuild', label: 'APK Build' },
                                  { key: 'developer', label: 'Developer' },
                                  { key: 'aiCommand', label: 'AI Command' },
                                  { key: 'aiApp', label: 'AI App' },
                                  { key: 'displayOver', label: 'Display Over' },
                                ] as Array<{ key: keyof UserFeatureAccess; label: string }>
                              ).map((fk) => {
                                const enabled = feats[fk.key];
                                return (
                                  <button
                                    key={fk.key}
                                    type="button"
                                    onClick={() => {
                                      const nextFeatures = { ...feats, [fk.key]: !enabled };
                                      onUpdateState((prev) => ({
                                        ...prev,
                                        users: prev.users.map((x) =>
                                          x.uid === u.uid ? { ...x, features: nextFeatures } : x
                                        ),
                                      }));
                                      void onAdminUpdateUser?.(u.uid, { features: nextFeatures });
                                      onToast(`${u.displayName} ${fk.label}: ${!enabled ? 'ON' : 'OFF'}`);
                                    }}
                                    className={`min-h-[28px] rounded-lg px-2.5 text-[11px] font-bold transition ${
                                      enabled
                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-rose-500/15 text-rose-600 line-through dark:text-rose-400'
                                    }`}
                                  >
                                    {fk.label}: {enabled ? 'ON' : 'OFF'}
                                  </button>
                                );
                              })}
                            </div>

                            <button
                              type="button"
                              onClick={() => setTxOpenUid(txOpenUid === u.uid ? null : u.uid)}
                              className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-2.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-300"
                            >
                              <Receipt className="h-3 w-3" />
                              Add Transaction
                            </button>
                          </div>

                          {/* Inline Add Transaction & History Ledger */}
                          {txOpenUid === u.uid && (
                            <div className="space-y-2 rounded-xl border border-indigo-500/30 bg-white p-3 dark:bg-slate-900">
                              <div className="text-xs font-bold text-indigo-600 dark:text-indigo-300">
                                New Server-Verified Transaction ({u.displayName})
                              </div>
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                                <select
                                  value={txType}
                                  onChange={(e) =>
                                    setTxType(e.target.value as TransactionRecord['type'])
                                  }
                                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                                >
                                  <option value="credit">Credit (+)</option>
                                  <option value="debit">Debit (-)</option>
                                  <option value="pro_grant">PRO Grant (+)</option>
                                  <option value="refund">Refund (+)</option>
                                </select>
                                <input
                                  type="number"
                                  min={0}
                                  value={txAmount}
                                  onChange={(e) => setTxAmount(e.target.value)}
                                  placeholder="Amount"
                                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                                />
                                <input
                                  value={txNote}
                                  onChange={(e) => setTxNote(e.target.value)}
                                  placeholder="Transaction note…"
                                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                                />
                                <input
                                  type="date"
                                  value={txExpiry}
                                  onChange={(e) => setTxExpiry(e.target.value)}
                                  title="Optional PRO Expiry Date"
                                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                                />
                              </div>
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setTxOpenUid(null)}
                                  className="rounded-lg border border-slate-300 px-3 py-1 text-xs dark:border-slate-700"
                                >
                                  Close
                                </button>
                                <button
                                  type="button"
                                  disabled={txBusy}
                                  onClick={() => {
                                    setTxBusy(true);
                                    void onAddUserTransaction({
                                      uid: u.uid,
                                      type: txType,
                                      amount: Math.max(0, Number(txAmount) || 0),
                                      note: txNote.trim() || `${txType.toUpperCase()} by Admin`,
                                      proExpiresAt: txExpiry.trim() || undefined,
                                    })
                                      .then(() => {
                                        setTxNote('');
                                        setTxExpiry('');
                                      })
                                      .finally(() => setTxBusy(false));
                                  }}
                                  className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-bold text-white disabled:opacity-50"
                                >
                                  {txBusy ? 'Saving…' : 'Record Transaction'}
                                </button>
                              </div>

                              {state.transactions.filter((t) => t.uid === u.uid).length > 0 && (
                                <div className="max-h-32 space-y-1 overflow-y-auto border-t border-slate-200 pt-2 dark:border-slate-800">
                                  {state.transactions
                                    .filter((t) => t.uid === u.uid)
                                    .slice(0, 8)
                                    .map((tx) => (
                                      <div
                                        key={tx.id}
                                        className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300"
                                      >
                                        <span>
                                          <strong className="uppercase">{tx.type}</strong> · {tx.note}
                                        </span>
                                        <span className="font-mono font-bold tabular-nums">
                                          {tx.type === 'debit' ? '-' : '+'}
                                          {tx.amount} (Bal: {tx.balanceAfter})
                                        </span>
                                      </div>
                                    ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* PRO CODES */}
          {state.adminTab === 'pro' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/85">
              <h3 className="font-display text-base font-bold">VIP PRO Passcodes</h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Codes are SHA-256 hashed locally. Starter passcode: <code className="font-mono">BNX-PRO-2026</code>
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <input
                  value={pcCode}
                  onChange={(e) => setPcCode(e.target.value)}
                  placeholder="New code (e.g. VIP-2027)"
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  type="number"
                  min={1}
                  value={pcMax}
                  onChange={(e) => setPcMax(e.target.value)}
                  className="w-24 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="button"
                  onClick={handleCreateProCode}
                  className="min-h-[40px] rounded-xl bg-cyan-600 px-4 text-xs font-bold text-white"
                >
                  Create
                </button>
              </div>
              <div className="mt-4 space-y-2">
                {state.proCodes.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50"
                  >
                    <div>
                      <div className="text-sm font-bold">{c.label}</div>
                      <div className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        Used {c.usedCount}/{c.maxUses} · {c.active ? 'Active' : 'Disabled'}
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateState((prev) => ({
                            ...prev,
                            proCodes: prev.proCodes.map((x) =>
                              x.id === c.id ? { ...x, active: !x.active } : x
                            ),
                          }))
                        }
                        className="min-h-[32px] rounded-lg border border-slate-300 px-2.5 text-xs font-semibold dark:border-slate-700"
                      >
                        {c.active ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateState((prev) => ({
                            ...prev,
                            proCodes: prev.proCodes.filter((x) => x.id !== c.id),
                          }))
                        }
                        className="min-h-[32px] rounded-lg border border-rose-500/35 px-2.5 text-xs font-semibold text-rose-500"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TWO-WAY MAILBOX: SEND TO ALL / SINGLE USER + USER REPORTS + ALERTS */}
          {state.adminTab === 'mail' && (
            <div className="space-y-4">
              {/* Send Message Composer */}
              <div className="rounded-2xl border border-cyan-500/35 bg-white p-4 dark:bg-slate-900/85">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-cyan-500" />
                    <h3 className="font-display text-sm font-bold">
                      Send Message / Alert to Users (মেইলবক্স)
                    </h3>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMailMode('broadcast')}
                      className={`min-h-[32px] rounded-xl px-3 text-xs font-bold ${
                        mailMode === 'broadcast'
                          ? 'bg-cyan-600 text-white'
                          : 'border border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      All Users
                    </button>
                    <button
                      type="button"
                      onClick={() => setMailMode('direct')}
                      className={`min-h-[32px] rounded-xl px-3 text-xs font-bold ${
                        mailMode === 'direct'
                          ? 'bg-indigo-600 text-white'
                          : 'border border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      Single User (UID / Gmail)
                    </button>
                  </div>
                </div>

                <form onSubmit={handleSendMailSubmit} className="space-y-2.5">
                  {mailMode === 'direct' && (
                    <input
                      value={mailTarget}
                      onChange={(e) => setMailTarget(e.target.value)}
                      placeholder="ইউজারের UID অথবা Gmail লিখুন…"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  )}
                  <input
                    value={mailSubject}
                    onChange={(e) => setMailSubject(e.target.value)}
                    placeholder="Subject / শিরোনাম…"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <textarea
                    rows={3}
                    value={mailBody}
                    onChange={(e) => setMailBody(e.target.value)}
                    placeholder="ইউজারদের ইনবক্সে পাঠানোর জন্য বার্তা লিখুন (সবার স্ক্রিনে লাল ডট সূচক দেখাবে)…"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="submit"
                    disabled={sendingMail || !mailSubject.trim() || !mailBody.trim()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 px-4 text-xs font-bold text-white disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {sendingMail
                      ? 'Sending…'
                      : mailMode === 'broadcast'
                      ? 'Broadcast to All Users'
                      : 'Send Direct Message'}
                  </button>
                </form>
              </div>

              {/* Incoming User Reports */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/85">
                <h3 className="mb-3 font-display text-sm font-bold">
                  User Reports &amp; Requests ({userReports.length})
                </h3>
                {userReports.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">
                    এখনো কোনো ইউজার রিপোর্ট আসেনি।
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {userReports.map((rep: StudioMailItem) => (
                      <AdminMailThreadCard
                        key={rep.id}
                        rep={rep}
                        speakingTurnId={speakingTurnId}
                        onSpeakText={onSpeakText}
                        onStopSpeak={onStopSpeak}
                        onReplyMail={onReplyMail}
                        onResolveMail={onResolveMail}
                        onPrefillDirect={(r) => {
                          setMailMode('direct');
                          setMailTarget(r.authorUid || r.authorEmail);
                          setMailSubject(`Re: ${r.subject}`);
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* System Security Alerts */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/85">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold">Security &amp; VIP Alerts</h3>
                  {state.alerts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onUpdateState((prev) => ({ ...prev, alerts: [] }))}
                      className="min-h-[32px] rounded-xl border border-rose-500/35 px-3 text-xs font-semibold text-rose-500"
                    >
                      Clear All
                    </button>
                  )}
                </div>
                {state.alerts.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">No alerts or VIP requests.</p>
                ) : (
                  <div className="space-y-2">
                    {state.alerts.map((a: SecurityAlert) => (
                      <div
                        key={a.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50"
                      >
                        <div>
                          <div
                            className={`text-xs font-bold ${
                              a.resolved ? 'text-emerald-500' : 'text-amber-500'
                            }`}
                          >
                            {a.action}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {a.details} · {a.time}
                          </div>
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateState((prev) => ({
                                ...prev,
                                alerts: prev.alerts.map((x) =>
                                  x.id === a.id ? { ...x, resolved: !x.resolved } : x
                                ),
                              }))
                            }
                            className="min-h-[30px] rounded-lg border border-slate-300 px-2.5 text-xs font-semibold dark:border-slate-700"
                          >
                            {a.resolved ? 'Reopen' : 'Resolve'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateState((prev) => ({
                                ...prev,
                                alerts: prev.alerts.filter((x) => x.id !== a.id),
                              }))
                            }
                            className="min-h-[30px] rounded-lg border border-rose-500/35 px-2.5 text-xs font-semibold text-rose-500"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add User Modal */}
      {newUserModal && (
        <div
          onClick={() => setNewUserModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <h3 className="font-display text-base font-bold">Add Studio User</h3>
            <input
              value={nuName}
              onChange={(e) => setNuName(e.target.value)}
              placeholder="Display Name"
              className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              value={nuEmail}
              onChange={(e) => setNuEmail(e.target.value)}
              placeholder="Email Address"
              className="mt-2.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <select
              value={nuRole}
              onChange={(e) => setNuRole(e.target.value as 'USER' | 'PRO')}
              className="mt-2.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="USER">FREE USER</option>
              <option value="PRO">PRO VIP</option>
            </select>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewUserModal(false)}
                className="min-h-[40px] rounded-xl border border-slate-300 px-4 text-xs font-semibold dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddUser}
                className="min-h-[40px] rounded-xl bg-cyan-600 px-4 text-xs font-bold text-white"
              >
                Add User
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
