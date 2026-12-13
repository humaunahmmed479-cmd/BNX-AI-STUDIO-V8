import React, { useEffect, useState } from 'react';
import { ArrowLeft, Plus, RotateCw, Shield, Trash2 } from 'lucide-react';
import type {
  AdminTab,
  ProCodeRecord,
  SecurityAlert,
  StudioProfile,
  StudioState,
  UserFilter,
  UserRecord,
} from '../types';
import { BUILTIN_PROFILES, MODEL_CATALOG, todayStr } from '../lib/storage';
import { sha256Hex } from '../lib/crypto';

interface AdminConsoleSheetProps {
  state: StudioState;
  onUpdateState: (updater: (prev: StudioState) => StudioState) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const AdminConsoleSheet: React.FC<AdminConsoleSheetProps> = ({
  state,
  onUpdateState,
  onClose,
  onToast,
}) => {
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
  const [savingRepo, setSavingRepo] = useState(false);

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
      onToast(`Central GitHub repo saved (${data.centralRepo})`);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Failed saving central repo');
    } finally {
      setSavingRepo(false);
    }
  };

  const proCount = state.users.filter((u) => u.role === 'PRO' || u.role === 'ADMIN').length;
  const bannedCount = state.users.filter((u) => u.banned).length;
  const openAlerts = state.alerts.filter((a) => !a.resolved).length;

  const allProfiles: StudioProfile[] = [
    ...BUILTIN_PROFILES.map((p) => ({
      ...p,
      enabled: !state.disabledBuiltinIds.includes(p.id),
    })),
    ...state.customProfiles,
  ];

  const tabs: Array<{ id: AdminTab; label: string }> = [
    { id: 'overview', label: 'Overview & App' },
    { id: 'models', label: 'Models & Thinking' },
    { id: 'users', label: 'Users & Ban' },
    { id: 'pro', label: 'PRO Codes' },
    { id: 'mail', label: `Mailbox (${openAlerts})` },
  ];

  const filteredUsers = state.users.filter((u) => {
    if (state.userFilter === 'ALL') return true;
    if (state.userFilter === 'BANNED') return u.banned;
    if (state.userFilter === 'PRO') return u.role === 'PRO' || u.role === 'ADMIN';
    return u.role === 'USER' && !u.banned;
  });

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
    };
    onUpdateState((prev) => ({ ...prev, users: [...prev.users, rec] }));
    setNewUserModal(false);
    setNuName('');
    setNuEmail('');
    onToast('User added');
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-slate-50 text-slate-900 dark:bg-[#070B14] dark:text-slate-100">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
        <button
          type="button"
          onClick={onClose}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-2 font-display text-base font-bold">
          <Shield className="h-4 w-4 text-cyan-500" />
          Master Admin Console
        </div>
        <button
          type="button"
          onClick={() => onToast('Console synced')}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
        >
          <RotateCw className="h-4 w-4" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-5">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              { label: 'Users', val: state.users.length },
              { label: 'PRO / Admin', val: proCount },
              { label: 'Banned', val: bannedCount },
              { label: 'Saved Projects', val: state.history.length },
              { label: 'Open Alerts', val: openAlerts },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 text-center dark:border-slate-800 dark:bg-slate-900/85"
              >
                <div className="font-display text-2xl font-extrabold text-cyan-500 tabular-nums">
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
                className={`min-h-[38px] rounded-full px-4 text-xs font-bold whitespace-nowrap transition ${
                  state.adminTab === tab.id
                    ? 'bg-gradient-to-r from-cyan-500 via-purple-500 to-pink-500 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          {state.adminTab === 'overview' && (
            <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/85">
              <h3 className="font-display text-base font-bold">Global App Controls</h3>

              <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                <div>
                  <div className="text-sm font-bold">Maintenance Mode</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Restrict non-admin users from sending AI requests
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateState((prev) => ({ ...prev, maintenanceMode: !prev.maintenanceMode }))
                  }
                  className={`min-h-[38px] rounded-xl px-4 text-xs font-bold ${
                    state.maintenanceMode
                      ? 'bg-rose-500 text-white'
                      : 'border border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-200'
                  }`}
                >
                  {state.maintenanceMode ? 'Active (ON)' : 'OFF'}
                </button>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Default Free User Daily Quota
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
                      onUpdateState((prev) => ({
                        ...prev,
                        freeDailyLimit: Math.max(1, Number(freeLim) || 100),
                      }));
                      onToast('Free daily limit updated');
                    }}
                    className="min-h-[40px] rounded-xl bg-cyan-600 px-4 text-xs font-bold text-white"
                  >
                    Save
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Global Announcement Banner
                </label>
                <div className="flex gap-2">
                  <input
                    value={ann}
                    onChange={(e) => setAnn(e.target.value)}
                    placeholder="Broadcast message to all studio users…"
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateState((prev) => ({ ...prev, announcement: ann.trim() }));
                      onToast('Announcement updated');
                    }}
                    className="min-h-[40px] rounded-xl bg-cyan-600 px-4 text-xs font-bold text-white"
                  >
                    Set
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-indigo-500/25 bg-indigo-500/5 p-3.5">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Central GitHub APK Repo (Shared for All Users)
                  </label>
                  <span
                    className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                      serverHasGhToken
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                    }`}
                  >
                    {serverHasGhToken === null
                      ? 'Checking token…'
                      : serverHasGhToken
                      ? 'GITHUB_TOKEN_APK Connected'
                      : 'Set GITHUB_TOKEN_APK in Render Env'}
                  </span>
                </div>
                <p className="mb-2 text-[11px] text-slate-500 dark:text-slate-400">
                  সব ইউজারের APK বিল্ড এই সেন্ট্রাল GitHub রিপো ও অ্যাডমিনের সার্ভার টোকেন ব্যবহার করে হবে।
                </p>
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
                    className="min-h-[40px] rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white disabled:opacity-55"
                  >
                    {savingRepo ? 'Saving…' : 'Save'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {state.adminTab === 'models' && (
            <div className="space-y-4">
              <div className="rounded-3xl border border-cyan-500/35 bg-white p-5 dark:bg-slate-900/85">
                <h3 className="font-display text-base font-bold">Gemini Engine &amp; Active Model Control</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  API credentials are securely managed via server environment secrets (Settings &gt; Secrets). Select the active Gemini model used across BNX AI STUDIO:
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {MODEL_CATALOG.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        onUpdateState((prev) => ({ ...prev, selectedModel: m.id }));
                        onToast(`Default model set to ${m.id}`);
                      }}
                      className={`rounded-2xl border p-3 text-left transition ${
                        state.selectedModel === m.id
                          ? 'border-cyan-500 bg-cyan-500/10'
                          : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/50'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>{m.label}</span>
                        <span className="font-mono text-[10px] text-cyan-500">{m.era}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{m.bestFor}</div>
                      <div className="mt-0.5 font-mono text-[10px] text-slate-400">{m.id}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/85">
                <h3 className="mb-3 font-display text-base font-bold">
                  Studio Profiles ({allProfiles.length})
                </h3>
                <div className="space-y-2">
                  {allProfiles.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50"
                    >
                      <div>
                        <div className="text-sm font-bold">{p.name}</div>
                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {p.modelId} · Thinking {p.thinkingLevel} · {p.desc}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleProfile(p)}
                          className="min-h-[34px] rounded-lg border border-slate-300 px-3 text-xs font-semibold dark:border-slate-700"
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
                            className="min-h-[34px] rounded-lg border border-rose-500/30 px-2.5 text-xs font-semibold text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
                  <h4 className="mb-2.5 font-display text-sm font-bold">Add Custom Studio Profile</h4>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      value={newProfName}
                      onChange={(e) => setNewProfName(e.target.value)}
                      placeholder="Profile name"
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                    />
                    <select
                      value={newProfModel}
                      onChange={(e) => setNewProfModel(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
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
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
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
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="button"
                    onClick={handleAddProfile}
                    className="mt-2.5 min-h-[40px] w-full rounded-xl bg-indigo-600 text-xs font-bold text-white hover:bg-indigo-500"
                  >
                    Add Studio Profile
                  </button>
                </div>
              </div>
            </div>
          )}

          {state.adminTab === 'users' && (
            <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/85">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-base font-bold">
                  Users ({filteredUsers.length}/{state.users.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setNewUserModal(true)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 text-xs font-bold text-cyan-600 dark:text-cyan-300"
                >
                  <Plus className="h-3.5 w-3.5" /> Add User
                </button>
              </div>

              <div className="mb-3 flex gap-1.5">
                {(['ALL', 'PRO', 'FREE', 'BANNED'] as UserFilter[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => onUpdateState((prev) => ({ ...prev, userFilter: f }))}
                    className={`min-h-[34px] rounded-full px-3.5 text-xs font-bold ${
                      state.userFilter === f
                        ? 'bg-cyan-600 text-white'
                        : 'border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                {filteredUsers.map((u) => (
                  <div
                    key={u.uid}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50"
                  >
                    <div>
                      <div className="text-sm font-bold">
                        {u.displayName}{' '}
                        <span className="font-mono text-xs text-cyan-500">
                          · {u.role} {u.banned ? '· BANNED' : ''}
                        </span>
                      </div>
                      <div className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {u.email} · {u.dailyCount}/{u.dailyLimit}
                      </div>
                    </div>

                    {u.role !== 'ADMIN' && (
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateState((prev) => ({
                              ...prev,
                              users: prev.users.map((x) =>
                                x.uid === u.uid
                                  ? {
                                      ...x,
                                      role: x.role === 'PRO' ? 'USER' : 'PRO',
                                      dailyLimit: x.role === 'PRO' ? prev.freeDailyLimit : 500,
                                    }
                                  : x
                              ),
                            }))
                          }
                          className="min-h-[32px] rounded-lg border border-slate-300 px-2.5 text-xs font-semibold dark:border-slate-700"
                        >
                          {u.role === 'PRO' ? 'Make Free' : 'Make PRO'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateState((prev) => ({
                              ...prev,
                              users: prev.users.map((x) =>
                                x.uid === u.uid ? { ...x, banned: !x.banned } : x
                              ),
                            }))
                          }
                          className="min-h-[32px] rounded-lg border border-rose-500/35 px-2.5 text-xs font-semibold text-rose-500"
                        >
                          {u.banned ? 'Unban' : 'Ban'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {state.adminTab === 'pro' && (
            <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/85">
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

          {state.adminTab === 'mail' && (
            <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/85">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-base font-bold">Security &amp; VIP Mailbox</h3>
                {state.alerts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onUpdateState((prev) => ({ ...prev, alerts: [] }))}
                    className="min-h-[34px] rounded-xl border border-rose-500/35 px-3 text-xs font-semibold text-rose-500"
                  >
                    Clear All
                  </button>
                )}
              </div>
              {state.alerts.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">No alerts or VIP requests.</p>
              ) : (
                <div className="space-y-2">
                  {state.alerts.map((a: SecurityAlert) => (
                    <div
                      key={a.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50"
                    >
                      <div>
                        <div
                          className={`text-sm font-bold ${
                            a.resolved ? 'text-emerald-500' : 'text-amber-500'
                          }`}
                        >
                          {a.action}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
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
                          className="min-h-[32px] rounded-lg border border-slate-300 px-2.5 text-xs font-semibold dark:border-slate-700"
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
                          className="min-h-[32px] rounded-lg border border-rose-500/35 px-2.5 text-xs font-semibold text-rose-500"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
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
