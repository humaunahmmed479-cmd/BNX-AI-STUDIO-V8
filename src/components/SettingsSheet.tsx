import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Bot,
  CheckCircle2,
  Copy,
  Cpu,
  Crown,
  ExternalLink,
  FolderGit2,
  Globe,
  HardDrive,
  ImagePlus,
  KeyRound,
  Layers,
  Link2,
  Lock,
  LogOut,
  Mail,
  Mic,
  Palette,
  Play,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  Sparkles,
  Terminal,
  Trash2,
  UploadCloud,
  Volume2,
} from 'lucide-react';
import type {
  AiProviderId,
  AutomationPermissionsState,
  BgThemeId,
  DetectedAiModel,
  SavedMacro,
  SocialLinksConfig,
  StudioVisibilityConfig,
  ThemeMode,
  ThinkAnimation,
  UserRecord,
  VoiceGender,
  VoiceLanguage,
} from '../types';
import {
  DEDICATED_AGENT_BOT_MODELS,
  PAID_NEXT_LEVEL_MODELS,
  SUPER_FAST_MODELS,
} from '../lib/modelCatalog';
import {
  BAR_ACCENTS,
  BG_THEMES,
  DEFAULT_SOCIAL_LINKS,
  DEFAULT_VISIBILITY_CONFIG,
  MODEL_CATALOG,
  THEMES,
  THINK_STYLES,
  autoCorrectModelId,
  openSocialUrlWithAppFallback,
  validateSafeHttpsUrl,
} from '../lib/storage';
import {
  executeAppAutomation,
  getNativeAutomationBridge,
  readDeviceTelemetry,
  readNativePermissionStatus,
  unloadLocalModelMemory,
  validateSafeAutomationCommand,
} from '../lib/automation';
import {
  auth,
  changeFirebasePasswordWithReauth,
  getCurrentIdToken,
  sendCurrentEmailVerification,
  updateUserSecuritySettings,
  verifyPasswordForCurrentUser,
} from '../lib/firebase';
import {
  formatRemainingLockHours,
  isDisposableEmail,
  isEmailLockActive,
  maskEmailAddress,
  sha256HexClient,
} from '../lib/security';
import { ProcessingCoreOrb } from './ProcessingCoreOrb';
import {
  CORE_MODULE_FOLDERS,
  CORE_ZIP_FILENAME,
  downloadAndImportCoreZipFromDrive,
  type CoreImportResult,
} from '../lib/googleDriveCore';
import {
  SupportHeadsetIcon,
  TelegramVectorIcon,
  TikTokVectorIcon,
  YouTubeVectorIcon,
} from './BrandIcons';

interface SettingsSheetProps {
  user: UserRecord;
  isAdmin: boolean;
  isPro: boolean;
  isProActive: boolean;
  developerToken: string;
  onSetDeveloperToken?: (token: string) => void;
  hasSecurityPin: boolean;
  lockOnStart?: boolean;
  visibility?: StudioVisibilityConfig;
  socialLinks?: SocialLinksConfig;
  deviceId: string;
  theme: ThemeMode;
  bgTheme: BgThemeId;
  bgUrl: string;
  bgPhotoData: string;
  bgOpacity: number;
  selectedModel: string;
  think: ThinkAnimation;
  bar: string;
  ambientColorShift: boolean;
  overlayEnabled: boolean;
  voiceLanguage: VoiceLanguage;
  voiceGender: VoiceGender;
  customVoiceUrl: string;
  voicePitch: number;
  voiceRate: number;
  ttsEnabled: boolean;
  notificationsEnabled: boolean;
  enableWebSearch: boolean;
  masterAgentMode?: boolean;
  sycophancyEnabled?: boolean;
  canLinuxAi?: boolean;
  notificationPermission: string;
  micPermission: string;
  automationPermissions: AutomationPermissionsState;
  macros: SavedMacro[];
  onClose: () => void;
  onSetTheme: (theme: ThemeMode) => void;
  onSetBgTheme: (bgTheme: BgThemeId) => void;
  onSetBgUrl: (url: string) => void;
  onSetBgPhotoData: (dataUrl: string) => void;
  onSetBgOpacity: (opacity: number) => void;
  onSetSelectedModel: (modelId: string) => void;
  onSetThink: (think: ThinkAnimation) => void;
  onSetBar: (barId: string) => void;
  onSetVoiceLanguage: (lang: VoiceLanguage) => void;
  onSetVoiceGender: (gender: VoiceGender) => void;
  onSetCustomVoiceUrl: (url: string) => void;
  onSetVoicePitch: (pitch: number) => void;
  onSetVoiceRate: (rate: number) => void;
  onTestVoice: () => void;
  onToggleTts: () => void;
  onToggleNotificationsEnabled: () => void;
  onToggleWebSearch: () => void;
  onToggleMasterAgentMode?: () => void;
  onToggleSycophancy?: () => void;
  onToggleAmbientShift: () => void;
  onToggleOverlay: () => void;
  onUpdateAutomationPermissions: (next: AutomationPermissionsState) => void;
  onAddMacro: (macro: Omit<SavedMacro, 'id' | 'createdAt'>) => void;
  onDeleteMacro: (macroId: string) => void;
  onRequestNotifications: () => void;
  onRequestMic: () => void;
  activeModels?: DetectedAiModel[];
  activeProviders?: AiProviderId[];
  onRenameProfile?: (newName: string) => Promise<void> | void;
  onRefreshSecurityStatus?: () => Promise<void>;
  onLockApp?: () => void;
  onClearAllMemory: () => void;
  onOpenPro: () => void;
  onOpenAdmin: () => void;
  onOpenSupportHub: () => void;
  onOpenDeveloperOption: () => void;
  onOpenLinuxAi?: () => void;
  onOpenGithubImport: () => void;
  onOpenGithubPublish: () => void;
  onOpenMailbox: () => void;
  onLogout: () => void;
  onToast: (msg: string) => void;
}

export const SettingsSheet: React.FC<SettingsSheetProps> = ({
  user,
  isAdmin,
  isPro,
  isProActive,
  developerToken,
  onSetDeveloperToken,
  hasSecurityPin,
  lockOnStart = true,
  visibility = DEFAULT_VISIBILITY_CONFIG,
  socialLinks,
  deviceId,
  theme,
  bgTheme,
  bgUrl,
  bgPhotoData,
  bgOpacity,
  selectedModel,
  activeModels = [],
  activeProviders = [],
  onRenameProfile,
  think,
  bar,
  ambientColorShift,
  overlayEnabled,
  voiceLanguage,
  voiceGender,
  customVoiceUrl,
  voicePitch,
  voiceRate,
  ttsEnabled,
  notificationsEnabled,
  enableWebSearch,
  masterAgentMode = false,
  sycophancyEnabled = false,
  canLinuxAi = false,
  notificationPermission,
  micPermission,
  automationPermissions,
  macros,
  onClose,
  onSetTheme,
  onSetBgTheme,
  onSetBgUrl,
  onSetBgPhotoData,
  onSetBgOpacity,
  onSetSelectedModel,
  onSetThink,
  onSetBar,
  onSetVoiceLanguage,
  onSetVoiceGender,
  onSetCustomVoiceUrl,
  onSetVoicePitch,
  onSetVoiceRate,
  onTestVoice,
  onToggleTts,
  onToggleNotificationsEnabled,
  onToggleWebSearch,
  onToggleMasterAgentMode,
  onToggleSycophancy,
  onToggleAmbientShift,
  onToggleOverlay,
  onUpdateAutomationPermissions,
  onAddMacro,
  onDeleteMacro,
  onRequestNotifications,
  onRequestMic,
  onRefreshSecurityStatus,
  onLockApp,
  onClearAllMemory,
  onOpenPro,
  onOpenAdmin,
  onOpenSupportHub,
  onOpenDeveloperOption,
  onOpenLinuxAi,
  onOpenGithubImport,
  onOpenGithubPublish,
  onOpenMailbox,
  onLogout,
  onToast,
}) => {
  const [urlInput, setUrlInput] = useState(bgUrl);
  const [customModelInput, setCustomModelInput] = useState(selectedModel);
  const [voiceUrlInput, setVoiceUrlInput] = useState(customVoiceUrl);
  const [confirmClearMemory, setConfirmClearMemory] = useState(false);
  const [serverHasGeminiKey, setServerHasGeminiKey] = useState<boolean | null>(null);
  const [pinTestInput, setPinTestInput] = useState('');
  const [pinChecking, setPinChecking] = useState(false);
  const [pinResultState, setPinResultState] = useState<{ ok: boolean; msg: string } | null>(null);
  const [showPinRecovery, setShowPinRecovery] = useState(false);
  const [recoveryCodeInput, setRecoveryCodeInput] = useState('');
  const [recoveryNewPinInput, setRecoveryNewPinInput] = useState('');
  const [oldPassInput, setOldPassInput] = useState('');
  const [oldPassConfirmed, setOldPassConfirmed] = useState(false);
  const [newPassInput, setNewPassInput] = useState('');
  const [securityBusy, setSecurityBusy] = useState(false);
  const [securityFeedback, setSecurityFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [recEmailInput, setRecEmailInput] = useState('');
  const [recPhoneInput, setRecPhoneInput] = useState(user.recoveryPhone || '');
  const [recReauthPass, setRecReauthPass] = useState('');
  const [otpChallengeToken, setOtpChallengeToken] = useState('');
  const [otpCodeInput, setOtpCodeInput] = useState('');
  const [otpDeliveryInfo, setOtpDeliveryInfo] = useState('');
  const [devLockBusy, setDevLockBusy] = useState(false);
  const [ghTokenDraft, setGhTokenDraft] = useState(developerToken || '');
  const [driveImporting, setDriveImporting] = useState(false);
  const [driveProgress, setDriveProgress] = useState('');
  const [driveResult, setDriveResult] = useState<CoreImportResult | null>(null);
  const [driveError, setDriveError] = useState('');
  const [ggufStatus, setGgufStatus] = useState<{
    found: boolean;
    modelPath: string;
    fileName: string;
    sizeMb: number;
    allFilesAccess: boolean;
    candidatePaths: string[];
    safeToLoad: boolean;
    safetyWarning: string;
    ramAvailMb: number;
    ramTotalMb: number;
    cpuCores: number;
    thermalStatus: 'Normal' | 'Warm' | 'Hot';
    modelLoaded: boolean;
  }>({
    found: false,
    modelPath: '',
    fileName: 'tinyllama-1.1b-Q4_K_M.gguf',
    sizeMb: 0,
    allFilesAccess: false,
    candidatePaths: [
      '/storage/emulated/0/BNX_AI/models/tinyllama-1.1b-Q4_K_M.gguf',
      '<appExternalFilesDir>/tinyllama-1.1b-Q4_K_M.gguf',
    ],
    safeToLoad: true,
    safetyWarning: '',
    ramAvailMb: 0,
    ramTotalMb: 0,
    cpuCores: 0,
    thermalStatus: 'Normal',
    modelLoaded: false,
  });

  useEffect(() => {
    setGhTokenDraft(developerToken || '');
  }, [developerToken]);

  const refreshGgufStatus = () => {
    const telemetry = readDeviceTelemetry();
    try {
      const bridge = getNativeAutomationBridge();
      if (!bridge?.getLocalGgufStatus) {
        setGgufStatus((prev) => ({
          ...prev,
          safeToLoad: telemetry.safeToLoad,
          safetyWarning: telemetry.safetyWarning,
          ramAvailMb: telemetry.ramAvailMb,
          ramTotalMb: telemetry.ramTotalMb,
          cpuCores: telemetry.cpuCores,
          thermalStatus: telemetry.thermalStatus,
        }));
        return;
      }
      const parsed = JSON.parse(bridge.getLocalGgufStatus()) as Partial<typeof ggufStatus>;
      setGgufStatus({
        found: Boolean(parsed.found),
        modelPath: typeof parsed.modelPath === 'string' ? parsed.modelPath : '',
        fileName: typeof parsed.fileName === 'string' ? parsed.fileName : 'tinyllama-1.1b-Q4_K_M.gguf',
        sizeMb: typeof parsed.sizeMb === 'number' ? parsed.sizeMb : 0,
        allFilesAccess: Boolean(parsed.allFilesAccess),
        candidatePaths:
          Array.isArray(parsed.candidatePaths) && parsed.candidatePaths.length > 0
            ? parsed.candidatePaths
            : [
                '/storage/emulated/0/BNX_AI/models/tinyllama-1.1b-Q4_K_M.gguf',
                '<appExternalFilesDir>/tinyllama-1.1b-Q4_K_M.gguf',
              ],
        safeToLoad: parsed.safeToLoad !== false,
        safetyWarning: typeof parsed.safetyWarning === 'string' ? parsed.safetyWarning : '',
        ramAvailMb: Number(parsed.ramAvailMb) || telemetry.ramAvailMb,
        ramTotalMb: Number(parsed.ramTotalMb) || telemetry.ramTotalMb,
        cpuCores: Number(parsed.cpuCores) || telemetry.cpuCores,
        thermalStatus:
          parsed.thermalStatus === 'Hot' || parsed.thermalStatus === 'Warm'
            ? parsed.thermalStatus
            : telemetry.thermalStatus,
        modelLoaded: Boolean(parsed.modelLoaded),
      });
    } catch {
      // ignore invalid bridge payload
    }
  };

  useEffect(() => {
    refreshGgufStatus();
    const onGgufSelected = (ev: Event) => {
      const detail = (ev as CustomEvent<{ ok?: boolean; path?: string; error?: string }>).detail;
      refreshGgufStatus();
      if (detail?.ok) {
        onToast(`GGUF model copied to ${detail.path || 'external storage'}`);
      } else if (detail?.error) {
        onToast(detail.error);
      }
    };
    window.addEventListener('bnx-gguf-selected', onGgufSelected);
    return () => window.removeEventListener('bnx-gguf-selected', onGgufSelected);
  }, []);

  const handleImportCoreFromDrive = async () => {
    if (driveImporting) return;
    setDriveImporting(true);
    setDriveError('');
    setDriveResult(null);
    setDriveProgress('Google Drive-এ সংযুক্ত হচ্ছে…');
    try {
      const result = await downloadAndImportCoreZipFromDrive((msg) => setDriveProgress(msg));
      setDriveResult(result);
      setDriveProgress('');
      onToast(`${result.totalFilesImported}টি রিয়েল সোর্স ফাইল ইমপোর্ট সম্পন্ন হয়েছে।`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google Drive ইমপোর্ট ব্যর্থ হয়েছে।';
      setDriveError(msg);
      setDriveProgress('');
    } finally {
      setDriveImporting(false);
    }
  };

  useEffect(() => {
    setRecPhoneInput(user.recoveryPhone || '');
  }, [user.recoveryPhone]);
  const [macroName, setMacroName] = useState('');
  const [macroApp, setMacroApp] = useState('Termux');
  const [macroCmd, setMacroCmd] = useState('');
  const photoUploadRef = useRef<HTMLInputElement | null>(null);

  const canRunAutomation =
    isAdmin || (Boolean(user.features?.developer) && Boolean(user.features?.aiCommand));
  const liveAutoPerms = readNativePermissionStatus(automationPermissions);
  const hasNativeBridge = Boolean(getNativeAutomationBridge());

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setServerHasGeminiKey(Boolean(d.hasApiKey));
      })
      .catch(() => {});
  }, []);

  const modelCheck = autoCorrectModelId(customModelInput);

  const [profileGearOpen, setProfileGearOpen] = useState(false);
  const [profileGearTab, setProfileGearTab] = useState<'pin' | 'rename' | 'models'>('models');
  const [renameDraft, setRenameDraft] = useState(user.displayName);

  useEffect(() => {
    setRenameDraft(user.displayName);
  }, [user.displayName]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL('image/jpeg', 0.82);
          onSetBgPhotoData(compressed);
          onToast('Custom background photo applied');
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 z-40 flex h-[100dvh] flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#070B14] dark:text-slate-100">
      <header className="shrink-0 flex items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-4 pt-[max(1.1rem,calc(env(safe-area-inset-top)+0.7rem))] pb-3 backdrop-blur-md dark:border-purple-500/20 dark:bg-[#0a0f1f]/95">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-slate-100 px-3 text-xs font-bold text-slate-800 transition hover:border-cyan-400 active:scale-95 dark:bg-slate-800/90 dark:text-cyan-200"
          aria-label="Exit Profile Settings"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back</span>
        </button>
        <h2 className="font-display min-w-0 truncate text-center text-sm font-bold sm:text-base">
          Profile &amp; Settings
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[42px] shrink-0 items-center rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:border-cyan-400 dark:border-slate-700 dark:text-slate-300"
        >
          Done
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 bnx-safe-bottom">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-3.5">
          {/* Profile Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center dark:border-slate-800 dark:bg-slate-900/85">
            <img
              src={user.photoURL || '/app-icon.jpg'}
              alt={user.displayName || 'BNX AI STUDIO'}
              referrerPolicy="no-referrer"
              onError={(e) => {
                const img = e.currentTarget;
                if (!img.src.endsWith('/app-icon.jpg')) {
                  img.src = '/app-icon.jpg';
                }
              }}
              className="mx-auto mb-2.5 h-14 w-14 shrink-0 aspect-square rounded-2xl border border-cyan-400/50 object-cover shadow-md"
            />
            <div className="font-display text-base font-bold">{user.displayName}</div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{user.email}</div>
            <div className="mt-1.5 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {isAdmin ? 'MASTER ADMIN' : isProActive ? 'PRO VIP' : 'FREE TIER'} · Quota {user.dailyCount}/{user.dailyLimit} · Balance {user.balance ?? 500}
            </div>
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                onClick={() => setProfileGearOpen((v) => !v)}
                aria-label="Profile Settings Menu"
                title="Pin Chat, Rename Profile & Active API/Models"
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition ${
                  profileGearOpen
                    ? 'border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <Settings className={`h-4 w-4 transition-transform ${profileGearOpen ? 'rotate-45' : ''}`} />
                <span>Profile Settings</span>
              </button>
            </div>

            {/* Dedicated Glowing Agent Mode Toggle */}
            <div
              className={`mt-4 flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                masterAgentMode
                  ? 'bnx-agent-glow border-cyan-400/80 bg-gradient-to-r from-cyan-500/15 via-purple-500/15 to-fuchsia-500/15'
                  : 'border-purple-500/30 bg-slate-50 dark:bg-slate-950/75'
              }`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border transition-all ${
                    masterAgentMode
                      ? 'border-cyan-300/70 bg-gradient-to-br from-cyan-500 to-purple-600 text-white shadow-[0_0_20px_rgba(34,211,238,0.65)]'
                      : 'border-purple-500/35 bg-purple-500/10 text-purple-400'
                  }`}
                >
                  <Bot className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                      Agent Mode
                    </span>
                    <span
                      className={`rounded-md px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                        masterAgentMode
                          ? 'bg-cyan-500/25 text-cyan-200'
                          : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {masterAgentMode ? 'AUTONOMOUS ON' : 'OFF'}
                    </span>
                  </div>
                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {masterAgentMode
                      ? 'Full app locked to autonomous Plan → Code → Debug → Build execution'
                      : 'Switch entire studio into autonomous multi-step Agent execution'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={masterAgentMode}
                aria-label="Toggle Agent Mode"
                onClick={() => onToggleMasterAgentMode?.()}
                className={`relative inline-flex h-7 w-13 shrink-0 items-center rounded-full border transition-all ${
                  masterAgentMode
                    ? 'border-cyan-300/80 bg-gradient-to-r from-cyan-400 via-purple-500 to-fuchsia-500 shadow-[0_0_16px_rgba(34,211,238,0.55)]'
                    : 'border-slate-300 bg-slate-200 dark:border-slate-700 dark:bg-slate-800'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    masterAgentMode ? 'translate-x-7' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {profileGearOpen && (
              <div className="mt-3.5 rounded-2xl border border-cyan-500/35 bg-slate-50 p-3 text-left dark:bg-slate-950/85">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Profile Quick Actions
                  </div>
                  <div className="flex gap-1">
                    {(
                      [
                        { id: 'pin', label: 'Pin' },
                        { id: 'rename', label: 'Rename' },
                        { id: 'models', label: `Models (${activeModels.length})` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setProfileGearTab(tab.id)}
                        className={`min-h-[34px] rounded-xl px-3 text-[11px] font-bold transition ${
                          profileGearTab === tab.id
                            ? 'bg-cyan-600 text-white'
                            : 'border border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {profileGearTab === 'pin' && (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">Security PIN Protection</span>
                      <span className={hasSecurityPin ? 'font-bold text-emerald-500' : 'text-amber-500'}>
                        {hasSecurityPin ? 'Active' : 'Not Set'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {hasSecurityPin && onLockApp && (
                        <button
                          type="button"
                          onClick={onLockApp}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-amber-600 px-3 text-xs font-bold text-white"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          Lock App Now
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={onOpenAdmin}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 text-xs font-bold text-cyan-600 dark:text-cyan-300"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          Configure PIN in Admin Console
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {profileGearTab === 'rename' && (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Display Name / Workspace
                    </label>
                    <div className="flex gap-2">
                      <input
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        placeholder="Enter your name or workspace"
                        maxLength={80}
                        className="min-h-[40px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const clean = renameDraft.trim();
                          if (!clean) {
                            onToast('নাম খালি রাখা যাবে না।');
                            return;
                          }
                          if (onRenameProfile) void onRenameProfile(clean);
                        }}
                        className="min-h-[40px] rounded-xl bg-cyan-600 px-3.5 text-xs font-bold text-white hover:bg-cyan-500"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                )}

                {profileGearTab === 'models' && (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between px-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      <span>Active API Keys ({activeProviders.length}/6)</span>
                      <span className="font-mono text-cyan-600 dark:text-cyan-400">{selectedModel}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 px-1">
                      {(
                        [
                          { id: 'gemini', label: 'Gemini' },
                          { id: 'groq', label: 'Groq' },
                          { id: 'hf', label: 'Hugging Face' },
                          { id: 'grok', label: 'Grok' },
                          { id: 'openrouter', label: 'OpenRouter' },
                          { id: 'agentrouter', label: 'Agent Router' },
                        ] as const
                      ).map((p) => {
                        const isOn = activeProviders.includes(p.id);
                        return (
                          <span
                            key={`gear-prov-${p.id}`}
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10px] font-bold ${
                              isOn
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isOn ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                              }`}
                            />
                            {p.label}
                          </span>
                        );
                      })}
                    </div>
                    {activeModels.length === 0 ? (
                      <div className="p-2 text-xs text-amber-600 dark:text-amber-300">
                        কোনো সক্রিয় API Token পাওয়া যায়নি। Admin Console &gt; API Vault থেকে টোকেন যোগ করুন।
                      </div>
                    ) : (
                      <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                        {activeModels.map((m) => {
                          const active = selectedModel === m.id;
                          return (
                            <button
                              key={`gear-model-${m.provider}-${m.id}`}
                              type="button"
                              onClick={() => {
                                onSetSelectedModel(m.id);
                                setCustomModelInput(m.id);
                                onToast(`Switched to ${m.providerLabel}: ${m.id}`);
                              }}
                              className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-left text-xs transition ${
                                active
                                  ? 'border-cyan-500 bg-cyan-500/12 font-bold text-cyan-700 dark:text-cyan-300'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-cyan-400 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-200'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="truncate font-semibold">{m.label}</div>
                                <div className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                  {m.providerLabel} · {m.id}
                                </div>
                              </div>
                              <span className="shrink-0 font-mono text-[10px] uppercase">
                                {active ? 'Active' : 'Use'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Dedicated Agent Bot (Separate from LangChain / CrewAI routers) */}
                    <div className="space-y-1.5 border-t border-slate-200 pt-2 dark:border-slate-800">
                      <div className="flex items-center justify-between px-1">
                        <span className="flex items-center gap-1 text-[10px] font-extrabold tracking-wider text-emerald-600 uppercase dark:text-emerald-400">
                          <Bot className="h-3 w-3" /> Agent Bot (Autonomous)
                        </span>
                        <span className="font-mono text-[9px] text-slate-400">Standalone</span>
                      </div>
                      <div className="space-y-1">
                        {DEDICATED_AGENT_BOT_MODELS.map((m) => {
                          const active = selectedModel === m.id;
                          return (
                            <button
                              key={`gear-agent-${m.id}`}
                              type="button"
                              onClick={() => {
                                onSetSelectedModel(m.id);
                                setCustomModelInput(m.id);
                                onToast(`Locked Agent Bot: ${m.label}`);
                              }}
                              className={`flex min-h-[38px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-left text-xs transition ${
                                active
                                  ? 'border-emerald-500 bg-emerald-500/12 font-bold text-emerald-700 dark:text-emerald-300'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-400 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-200'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="truncate font-semibold">{m.label}</div>
                                <div className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                  {m.providerLabel} · Dedicated
                                </div>
                              </div>
                              <span className="shrink-0 font-mono text-[10px] uppercase">
                                {active ? 'Locked' : 'Use'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Paid / Next-Level Models (below existing list) */}
                    <div className="space-y-1.5 border-t border-slate-200 pt-2 dark:border-slate-800">
                      <div className="flex items-center justify-between px-1">
                        <span className="flex items-center gap-1 text-[10px] font-extrabold tracking-wider text-amber-600 uppercase dark:text-amber-400">
                          <Crown className="h-3 w-3" /> Paid / Next-Level Models
                        </span>
                        <span className="font-mono text-[9px] text-slate-400">Groq · Agent Router</span>
                      </div>
                      <div className="space-y-1">
                        {PAID_NEXT_LEVEL_MODELS.map((m) => {
                          const active = selectedModel === m.id;
                          return (
                            <button
                              key={`gear-paid-${m.id}`}
                              type="button"
                              onClick={() => {
                                onSetSelectedModel(m.id);
                                setCustomModelInput(m.id);
                                onToast(`Selected ${m.label} (${m.providerLabel})`);
                              }}
                              className={`flex min-h-[38px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-left text-xs transition ${
                                active
                                  ? 'border-amber-500 bg-amber-500/12 font-bold text-amber-700 dark:text-amber-300'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-amber-400 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-200'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="truncate font-semibold">{m.label}</div>
                                <div className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                  {m.providerLabel} · {m.tier}
                                </div>
                              </div>
                              <span className="shrink-0 font-mono text-[10px] uppercase">
                                {active ? 'Active' : 'Use'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Super Fast Models (below Paid / Next-Level) */}
                    <div className="space-y-1.5 border-t border-slate-200 pt-2 dark:border-slate-800">
                      <div className="flex items-center justify-between px-1">
                        <span className="flex items-center gap-1 text-[10px] font-extrabold tracking-wider text-cyan-600 uppercase dark:text-cyan-400">
                          <Sparkles className="h-3 w-3" /> Super Fast Models
                        </span>
                        <span className="font-mono text-[9px] text-slate-400">Free &amp; Pro</span>
                      </div>
                      <div className="space-y-1">
                        {SUPER_FAST_MODELS.map((m) => {
                          const active = selectedModel === m.id;
                          return (
                            <button
                              key={`gear-fast-${m.id}`}
                              type="button"
                              onClick={() => {
                                onSetSelectedModel(m.id);
                                setCustomModelInput(m.id);
                                onToast(`Selected ${m.label} (${m.providerLabel})`);
                              }}
                              className={`flex min-h-[38px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-left text-xs transition ${
                                active
                                  ? 'border-cyan-500 bg-cyan-500/12 font-bold text-cyan-700 dark:text-cyan-300'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-cyan-400 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-200'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="truncate font-semibold">{m.label}</div>
                                <div className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                  {m.providerLabel} · {m.tier}
                                </div>
                              </div>
                              <span className="shrink-0 font-mono text-[10px] uppercase">
                                {active ? 'Active' : 'Use'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
            <div className="mt-1 flex flex-wrap items-center justify-center gap-2 font-mono text-[10px] text-slate-500 dark:text-slate-400">
              <span>Device: {deviceId}</span>
              {user.proExpiresAt && (
                <span
                  className={`rounded-md px-2 py-0.5 font-bold ${
                    isProActive
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'bg-rose-500/15 text-rose-500'
                  }`}
                >
                  {isProActive ? `PRO Valid Until ${user.proExpiresAt}` : `PRO Expired (${user.proExpiresAt})`}
                </span>
              )}
            </div>

            <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
              {(isAdmin || visibility.showProUpgrade) && (!isPro || !isProActive) && (
                <button
                  type="button"
                  onClick={onOpenPro}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 via-purple-500 to-pink-500 px-3.5 text-xs font-bold text-white"
                >
                  <Crown className="h-3.5 w-3.5" />
                  Upgrade to PRO
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-bold text-white hover:bg-indigo-500"
                >
                  <Shield className="h-3.5 w-3.5" />
                  Master Admin Console
                </button>
              )}
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 text-xs font-bold text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>

            <div className="mt-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/90 p-3 text-left dark:border-slate-800 dark:bg-slate-950/60">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-cyan-500" />
                  <div>
                    <div className="text-xs font-bold">Language · ভাষা</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      AI উত্তর ও ভয়েস অটো-ডিটেক্ট বা নির্দিষ্ট ভাষা নির্বাচন করুন
                    </div>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'auto' as const, label: 'Auto-Detect' },
                  { id: 'bn-BD' as const, label: 'বাংলা (BN)' },
                  { id: 'en-US' as const, label: 'English (EN)' },
                ].map((l) => (
                  <button
                    key={`profile-lang-${l.id}`}
                    type="button"
                    onClick={() => {
                      onSetVoiceLanguage(l.id);
                      onToast(`Language: ${l.label}`);
                    }}
                    className={`min-h-[34px] rounded-xl px-2 text-[11px] font-bold transition ${
                      voiceLanguage === l.id
                        ? 'bg-cyan-600 text-white shadow-sm'
                        : 'border border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            {(isAdmin || visibility.showSocialLinks) && (
              <div className="mt-3.5 border-t border-slate-200/80 pt-3 dark:border-slate-800">
                <div className="mb-2 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                  Official Creator Channels &amp; Support
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      openSocialUrlWithAppFallback(
                        'youtube',
                        socialLinks?.youtube || DEFAULT_SOCIAL_LINKS.youtube
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-600 transition hover:scale-[1.02] dark:text-rose-300"
                  >
                    <YouTubeVectorIcon className="h-4 w-4" />
                    YouTube
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openSocialUrlWithAppFallback(
                        'tiktok',
                        socialLinks?.tiktok || DEFAULT_SOCIAL_LINKS.tiktok
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-fuchsia-500/35 bg-slate-900 px-3 py-1.5 text-xs font-bold text-white transition hover:scale-[1.02]"
                  >
                    <TikTokVectorIcon className="h-4 w-4" />
                    TikTok
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openSocialUrlWithAppFallback(
                        'telegram',
                        socialLinks?.telegram || DEFAULT_SOCIAL_LINKS.telegram
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/35 bg-sky-500/10 px-3 py-1.5 text-xs font-bold text-sky-600 transition hover:scale-[1.02] dark:text-sky-300"
                  >
                    <TelegramVectorIcon className="h-4 w-4" />
                    Telegram
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Always-Visible GitHub Token Card (Available for ALL Users, not Admin-locked) */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-cyan-500" />
                <div>
                  <h3 className="font-display text-sm font-bold">GitHub Token</h3>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    Session memory only — repo, workflow স্কোপ দিয়ে নিজের টোকেন তৈরি ও সংযুক্ত করুন
                  </p>
                </div>
              </div>
              <a
                href="https://github.com/settings/tokens/new?description=BNX-AI-STUDIO&scopes=repo,workflow"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-bold text-white transition hover:bg-slate-700 dark:bg-cyan-600 dark:hover:bg-cyan-500"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Generate GitHub Token</span>
              </a>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="password"
                value={ghTokenDraft}
                onChange={(e) => setGhTokenDraft(e.target.value)}
                placeholder="ghp_... (paste your personal GitHub token)"
                autoComplete="off"
                spellCheck={false}
                className="min-h-[38px] flex-1 min-w-[200px] rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <button
                type="button"
                onClick={() => {
                  const clean = ghTokenDraft.trim();
                  if (!clean) {
                    onToast('একটি বৈধ GitHub Token দিন।');
                    return;
                  }
                  onSetDeveloperToken?.(clean);
                  onToast('GitHub Token বর্তমান সেশনে সংযুক্ত হয়েছে।');
                }}
                className="min-h-[38px] rounded-xl bg-cyan-600 px-3.5 text-xs font-bold text-white hover:bg-cyan-500"
              >
                Attach
              </button>
              {developerToken && (
                <button
                  type="button"
                  onClick={() => {
                    setGhTokenDraft('');
                    onSetDeveloperToken?.('');
                    onToast('GitHub Token সেশন থেকে মুছে ফেলা হয়েছে।');
                  }}
                  className="min-h-[38px] rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 text-xs font-bold text-rose-600 hover:bg-rose-500/20 dark:text-rose-300"
                >
                  Clear
                </button>
              )}
            </div>
            {developerToken && (
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>GitHub Token active in this session</span>
              </div>
            )}
          </div>

          {/* Import Local Model (.gguf) — Offline External Storage Card (NEVER bundled inside APK assets) */}
          <div className="space-y-3 rounded-2xl border border-emerald-500/35 bg-white p-4 shadow-sm dark:border-emerald-500/30 dark:bg-slate-900/85">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
                  <HardDrive className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold">
                    Import Local Model (.gguf)
                  </h3>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    ইন্টারনেট ছাড়াই চালাতে Quantized .gguf ফাইল (যেমন Q4_K_M) ফোন স্টোরেজ থেকে যুক্ত করুন
                  </p>
                </div>
              </div>
              <span
                className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold ${
                  ggufStatus.found
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                }`}
              >
                {ggufStatus.found ? `Ready · ${ggufStatus.sizeMb} MB` : 'No model loaded'}
              </span>
            </div>

            {/* Live Device Safety Guard Summary */}
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-center font-mono text-[10px] dark:border-slate-800 dark:bg-slate-950/70">
              <div>
                <div className="text-[9px] text-slate-500 uppercase">Free RAM</div>
                <div className="font-bold text-slate-800 dark:text-slate-100">
                  {ggufStatus.ramTotalMb > 0
                    ? `${ggufStatus.ramAvailMb}/${ggufStatus.ramTotalMb} MB`
                    : 'Auto'}
                </div>
              </div>
              <div>
                <div className="text-[9px] text-slate-500 uppercase">CPU</div>
                <div className="font-bold text-slate-800 dark:text-slate-100">
                  {ggufStatus.cpuCores > 0 ? `${ggufStatus.cpuCores} Cores` : 'Auto'}
                </div>
              </div>
              <div>
                <div className="text-[9px] text-slate-500 uppercase">Thermal</div>
                <div
                  className={`font-bold ${
                    ggufStatus.thermalStatus === 'Hot'
                      ? 'text-rose-500'
                      : ggufStatus.thermalStatus === 'Warm'
                      ? 'text-amber-500'
                      : 'text-emerald-500'
                  }`}
                >
                  {ggufStatus.thermalStatus}
                </div>
              </div>
            </div>

            {ggufStatus.safetyWarning && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-700 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{ggufStatus.safetyWarning}</span>
              </div>
            )}

            <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-mono text-[10px] text-slate-600 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-300">
              {ggufStatus.found ? (
                <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{ggufStatus.modelPath}</span>
                </div>
              ) : (
                ggufStatus.candidatePaths.map((p) => (
                  <div key={p} className="flex items-center justify-between gap-2">
                    <span className="truncate">{p}</span>
                    {p.startsWith('/storage/') && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(p).catch(() => {});
                          onToast('Model path copied');
                        }}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-300 px-1.5 py-0.5 text-[9px] font-bold hover:border-cyan-500 dark:border-slate-700"
                      >
                        <Copy className="h-2.5 w-2.5" />
                        Copy
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const bridge = getNativeAutomationBridge();
                  if (bridge?.openGgufFilePicker) {
                    bridge.openGgufFilePicker();
                  } else {
                    onToast('ফাইল পিকার Android APK বিল্ডে সক্রিয় হয়।');
                  }
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-500"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                Upload .gguf Model
              </button>
              <button
                type="button"
                onClick={() => {
                  const bridge = getNativeAutomationBridge();
                  if (bridge?.requestAllFilesAccess) {
                    bridge.requestAllFilesAccess();
                  } else {
                    onToast('All Files Access পারমিশন Android 11+ APK-তে পাওয়া যায়।');
                  }
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-xs font-bold text-slate-700 hover:border-cyan-500 dark:border-slate-700 dark:text-slate-200"
              >
                <Shield className="h-3.5 w-3.5" />
                {ggufStatus.allFilesAccess ? 'Storage Granted' : 'Allow Storage'}
              </button>
              <button
                type="button"
                onClick={() => {
                  refreshGgufStatus();
                  onToast('ডিভাইস মেমোরি ও স্টোরেজ স্ট্যাটাস রিফ্রেশ হয়েছে');
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-xs font-semibold text-slate-600 hover:border-cyan-500 dark:border-slate-700 dark:text-slate-300"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Scan
              </button>
              <button
                type="button"
                onClick={() => {
                  unloadLocalModelMemory();
                  refreshGgufStatus();
                  onToast('RAM ক্লিন ও লোকাল মডেল আনলোড করা হয়েছে');
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 text-xs font-bold text-rose-600 hover:bg-rose-500/20 dark:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Unload &amp; Free RAM
              </button>
            </div>
          </div>

          {/* Real Google Drive Archive Importer (`BNX-AI-STUDIO-core.zip`) */}
          {isAdmin && (
            <div className="space-y-2.5 rounded-2xl border border-indigo-500/35 bg-white p-4 shadow-sm dark:bg-slate-900/85">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FolderGit2 className="h-4 w-4 text-indigo-500" />
                  <div>
                    <h3 className="font-display text-sm font-bold">
                      Google Drive Core Importer ({CORE_ZIP_FILENAME})
                    </h3>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      কোনো ডামি কোড ছাড়া শুধু আপনার Drive-এর ৮টি সোর্স ফোল্ডার ইমপোর্ট করে (README, test ও .gguf বাদ দিয়ে)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={driveImporting}
                  onClick={() => void handleImportCoreFromDrive()}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${driveImporting ? 'animate-spin' : ''}`} />
                  {driveImporting ? 'Importing…' : `Connect & Import`}
                </button>
              </div>

              <div className="flex flex-wrap gap-1">
                {CORE_MODULE_FOLDERS.map((folder) => (
                  <span
                    key={folder}
                    className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  >
                    {folder}
                    {driveResult?.modules[folder] ? ` (${driveResult.modules[folder]})` : ''}
                  </span>
                ))}
              </div>

              {driveProgress && (
                <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-700 dark:text-cyan-300">
                  {driveProgress}
                </div>
              )}

              {driveError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{driveError}</span>
                </div>
              )}

              {driveResult && (
                <div className="space-y-1 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">
                  <div className="flex items-center gap-1.5 font-bold">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      Imported {driveResult.totalFilesImported} real files · Skipped{' '}
                      {driveResult.skippedDocsAndTests} docs/tests
                    </span>
                  </div>
                  {driveResult.stagedDir && (
                    <div className="font-mono text-[10px] opacity-85">
                      Staged at: {driveResult.stagedDir}
                    </div>
                  )}
                  {driveResult.skippedGgufFiles.length > 0 && (
                    <div className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                      Safely excluded .gguf from APK: {driveResult.skippedGgufFiles.join(', ')}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Unhidden Pro Workspace: Support Hub, Developer Option, GitHub Sync & Mailbox */}
          {(isAdmin ||
            visibility.showSupportHub ||
            visibility.showDeveloperOption ||
            visibility.showMailbox ||
            hasSecurityPin) && (
            <div className="space-y-2.5 rounded-2xl border border-cyan-500/30 bg-white p-4 shadow-sm dark:bg-slate-900/85">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold">
                Support Hub, Developer Option &amp; GitHub Sync
              </h3>
              <span className="rounded-lg bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-600 dark:text-cyan-400">
                V3.0 PRO
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={onOpenSupportHub}
                className="flex items-center justify-between gap-3 rounded-xl border border-cyan-500/35 bg-gradient-to-r from-cyan-500/10 to-indigo-500/10 p-3 text-left transition hover:border-cyan-400"
              >
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-cyan-500/20 to-indigo-600/25 border border-cyan-400/35 shadow">
                    <SupportHeadsetIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold">Support Hub</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      Telegram, YouTube, TikTok &amp; Ticket
                    </div>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={onOpenDeveloperOption}
                className="flex items-center justify-between gap-3 rounded-xl border border-indigo-500/35 bg-indigo-500/10 p-3 text-left transition hover:border-indigo-400"
              >
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow">
                    <Terminal className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold">Developer Option</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      {isAdmin || user.features?.developer
                        ? developerToken
                          ? 'Session Token Active'
                          : 'Unlocked · Attach Token'
                        : 'Locked · Request Access'}
                    </div>
                  </div>
                </div>
              </button>

              {canLinuxAi && onOpenLinuxAi && (
                <button
                  type="button"
                  onClick={onOpenLinuxAi}
                  className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-left transition hover:border-emerald-400"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow">
                      <Terminal className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold">Linux AI Workspace</div>
                      <div className="text-[10px] text-emerald-700 dark:text-emerald-300">
                        Unlocked · Command Bot &amp; Termux
                      </div>
                    </div>
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenGithubImport}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-cyan-500 dark:border-slate-800 dark:bg-slate-950/50"
              >
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-slate-800">
                    <FolderGit2 className="h-4 w-4 text-cyan-400" />
                  </div>
                  <div>
                    <div className="text-xs font-bold">Import from GitHub</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      রিপোজিটরি কোড চ্যাটে আনুন
                    </div>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={onOpenGithubPublish}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-emerald-500 dark:border-slate-800 dark:bg-slate-950/50"
              >
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                    <UploadCloud className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold">Publish to New GitHub Repo</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      প্রজেক্ট সরাসরি গিটহাবে পাঠান
                    </div>
                  </div>
                </div>
              </button>
            </div>

            {/* Dedicated Interactive AI Model Selector Box (Direct Instant Switch + Auto-Fallback) */}
            <div className="rounded-2xl border border-cyan-500/30 bg-slate-50/90 p-3 dark:bg-slate-950/60">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold tracking-tight text-slate-900 dark:text-white">
                    AI Model
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    Tap to switch instantly · Smart Auto-Fallback active
                  </div>
                </div>
                <span className="truncate rounded-md bg-cyan-500/12 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-600 dark:text-cyan-300">
                  {selectedModel}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {(
                  [
                    {
                      provider: 'gemini' as AiProviderId,
                      name: 'Gemini',
                      subtitle: 'Google Flash/Pro',
                      targetModel: 'gemini-4-hydrogen',
                      color: 'text-sky-500 bg-sky-500/12',
                      icon: (
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                          <path d="M12 2c.6 5.2 4.8 9.4 10 10-5.2.6-9.4 4.8-10 10-.6-5.2-4.8-9.4-10-10 5.2-.6 9.4-4.8 10-10z" />
                        </svg>
                      ),
                    },
                    {
                      provider: 'grok' as AiProviderId,
                      name: 'Grok',
                      subtitle: 'xAI Realtime',
                      targetModel: 'grok-3-fast',
                      color: 'text-slate-900 bg-slate-200 dark:text-white dark:bg-slate-800',
                      icon: (
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                          <path d="M5 19L19 5M9 5l10 10M5 9l10 10" />
                        </svg>
                      ),
                    },
                    {
                      provider: 'hf' as AiProviderId,
                      name: 'Hugging Face',
                      subtitle: 'FLUX & Qwen',
                      targetModel: 'meta-llama/Llama-3.3-70B-Instruct',
                      color: 'text-amber-500 bg-amber-500/15',
                      icon: (
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="12" cy="12" r="9" />
                          <path d="M9 10h.01M15 10h.01M8.5 14.5c1 1.3 2.2 2 3.5 2s2.5-.7 3.5-2" />
                        </svg>
                      ),
                    },
                    {
                      provider: 'openrouter' as AiProviderId,
                      name: 'OpenRouter',
                      subtitle: 'Multi-Model Hub',
                      targetModel: 'openrouter/openai/gpt-4o-mini',
                      color: 'text-indigo-500 bg-indigo-500/12',
                      icon: (
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="6" cy="12" r="2.2" />
                          <circle cx="18" cy="6" r="2.2" />
                          <circle cx="18" cy="18" r="2.2" />
                          <path d="M8.2 11l7.6-4M8.2 13l7.6 4" />
                        </svg>
                      ),
                    },
                    {
                      provider: 'agentrouter' as AiProviderId,
                      name: 'Agent Router',
                      subtitle: 'Multi-Agent Router',
                      targetModel: 'agentrouter/deepseek-v3',
                      color: 'text-emerald-600 bg-emerald-500/12 dark:text-emerald-400',
                      icon: (
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 3l6.5 3.7v7.5L12 18l-6.5-3.8V6.7L12 3z" />
                          <circle cx="12" cy="10.5" r="2.4" />
                        </svg>
                      ),
                    },
                    {
                      provider: 'ollama' as AiProviderId,
                      name: 'Ollama',
                      subtitle: 'Local / Self-Hosted LLM',
                      targetModel: 'ollama/llama3.2',
                      color: 'text-cyan-600 bg-cyan-500/12 dark:text-cyan-300',
                      icon: (
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="5" y="4" width="14" height="16" rx="5" />
                          <circle cx="9.5" cy="10.5" r="1.2" fill="currentColor" />
                          <circle cx="14.5" cy="10.5" r="1.2" fill="currentColor" />
                          <path d="M9 15h6" />
                        </svg>
                      ),
                    },
                  ]
                ).map((item) => {
                  const providerMatch = activeModels.find((m) => m.provider === item.provider);
                  const resolvedModelId = providerMatch?.id || item.targetModel;
                  const isConfigured = activeProviders.includes(item.provider);
                  const isSelected =
                    selectedModel === resolvedModelId ||
                    (item.provider === 'gemini' && selectedModel.toLowerCase().startsWith('gemini')) ||
                    (item.provider === 'ollama' && selectedModel.toLowerCase().startsWith('ollama/')) ||
                    (item.provider === 'grok' && selectedModel.toLowerCase().startsWith('grok')) ||
                    (item.provider === 'openrouter' && selectedModel.toLowerCase().startsWith('openrouter/')) ||
                    (item.provider === 'agentrouter' &&
                      (selectedModel.toLowerCase().startsWith('agentrouter/') ||
                        selectedModel.toLowerCase().includes('gpt-'))) ||
                    (item.provider === 'hf' &&
                      selectedModel.includes('/') &&
                      !selectedModel.startsWith('ollama/') &&
                      !selectedModel.startsWith('openrouter/') &&
                      !selectedModel.startsWith('agentrouter/'));
                  return (
                    <button
                      key={`profile-model-${item.provider}`}
                      type="button"
                      onClick={() => {
                        onSetSelectedModel(resolvedModelId);
                        setCustomModelInput(resolvedModelId);
                        onToast(
                          isConfigured
                            ? `${item.name} সংযুক্ত হয়েছে (${resolvedModelId})`
                            : `${item.name} নির্বাচিত — কী না থাকলে অটো-ফলব্যাক চালু থাকবে`
                        );
                      }}
                      className={`group flex min-h-[58px] items-center gap-2.5 rounded-xl border p-2.5 text-left transition ${
                        isSelected
                          ? 'border-cyan-500 bg-cyan-500/10 ring-1 ring-cyan-500/35'
                          : 'border-slate-200 bg-white hover:border-cyan-400 dark:border-slate-800 dark:bg-slate-900'
                      }`}
                    >
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${item.color}`}
                      >
                        {item.icon}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
                            {item.name}
                          </span>
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              isConfigured
                                ? 'bg-emerald-500'
                                : 'bg-slate-300 dark:bg-slate-600'
                            }`}
                            title={isConfigured ? 'Active API Connected' : 'Fallback Ready'}
                          />
                        </div>
                        <div className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                          {isConfigured ? item.subtitle : 'Auto-Fallback'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenMailbox}
              className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-bold transition hover:border-cyan-500 dark:border-slate-800 dark:bg-slate-950/50"
            >
              <span className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-cyan-500" />
                Two-Way Mailbox, Voice Reply &amp; Studio AI Bot
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-indigo-500">
                <Bot className="h-3.5 w-3.5" /> Open
              </span>
            </button>

            {hasSecurityPin && (
              <div className="space-y-2.5 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-300">
                    <KeyRound className="h-3.5 w-3.5" />
                    Security PIN Verification ({lockOnStart ? 'Startup Lock ON' : 'Manual Lock'})
                  </div>
                  <div className="flex items-center gap-1.5">
                    {onLockApp && (
                      <button
                        type="button"
                        onClick={onLockApp}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-amber-500"
                      >
                        <Lock className="h-3 w-3" /> Lock Now
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowPinRecovery((v) => !v)}
                      className="rounded-lg border border-amber-500/40 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300"
                    >
                      {showPinRecovery ? 'Hide Reset' : 'Reset via Code'}
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="password"
                    value={pinTestInput}
                    onChange={(e) => {
                      setPinTestInput(e.target.value);
                      setPinResultState(null);
                    }}
                    placeholder="সিকিউরিটি পিন যাচাই করুন…"
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-900"
                  />
                  <button
                    type="button"
                    disabled={pinChecking || !pinTestInput.trim()}
                    onClick={() => {
                      setPinChecking(true);
                      fetch('/api/security/pin-verify', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ pin: pinTestInput.trim() }),
                      })
                        .then((r) => r.json())
                        .then((d) => {
                          const ok = Boolean(d.valid);
                          const msg = d.message || (ok ? 'Verified' : 'Invalid PIN');
                          setPinResultState({ ok, msg });
                          onToast(msg);
                        })
                        .catch(() =>
                          setPinResultState({ ok: false, msg: 'যাচাই করা যায়নি।' })
                        )
                        .finally(() => setPinChecking(false));
                    }}
                    className="min-h-[34px] rounded-xl bg-amber-600 px-3 text-xs font-bold text-white disabled:opacity-50"
                  >
                    {pinChecking ? 'Checking…' : 'Verify PIN'}
                  </button>
                </div>

                {showPinRecovery && (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-white/80 p-2.5 dark:border-slate-700 dark:bg-slate-900/80">
                    <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Master Security Code দিয়ে পিন রিসেট বা বন্ধ করুন
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={recoveryCodeInput}
                        onChange={(e) => setRecoveryCodeInput(e.target.value)}
                        placeholder="BNX-SEC-XXXX-XXXX"
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs uppercase dark:border-slate-700 dark:bg-slate-950"
                      />
                      <input
                        type="password"
                        value={recoveryNewPinInput}
                        onChange={(e) => setRecoveryNewPinInput(e.target.value)}
                        placeholder="নতুন পিন (খালি = Disable)"
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={pinChecking || !recoveryCodeInput.trim()}
                      onClick={() => {
                        const cleanNew = recoveryNewPinInput.trim();
                        if (cleanNew && !/^[a-zA-Z0-9]{4,16}$/.test(cleanNew)) {
                          setPinResultState({
                            ok: false,
                            msg: 'নতুন পিন অবশ্যই ৪–১৬ অক্ষরের হতে হবে।',
                          });
                          return;
                        }
                        setPinChecking(true);
                        fetch('/api/security/pin-reset', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            securityCode: recoveryCodeInput.trim().toUpperCase(),
                            action: cleanNew ? 'reset' : 'clear',
                            newPin: cleanNew,
                            encryptPin: true,
                          }),
                        })
                          .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
                          .then(async ({ ok, d }) => {
                            if (!ok) {
                              setPinResultState({
                                ok: false,
                                msg: d.error || 'Security Code সঠিক নয়।',
                              });
                              return;
                            }
                            setRecoveryCodeInput('');
                            setRecoveryNewPinInput('');
                            setShowPinRecovery(false);
                            setPinResultState({
                              ok: true,
                              msg: d.message || 'PIN আপডেট হয়েছে!',
                            });
                            if (onRefreshSecurityStatus) await onRefreshSecurityStatus();
                            onToast(d.message || 'PIN রিসেট সম্পন্ন!');
                          })
                          .catch(() =>
                            setPinResultState({ ok: false, msg: 'সার্ভারে সংযোগ করা যায়নি।' })
                          )
                          .finally(() => setPinChecking(false));
                      }}
                      className="min-h-[32px] w-full rounded-lg bg-indigo-600 text-xs font-bold text-white disabled:opacity-50"
                    >
                      {recoveryNewPinInput.trim() ? 'Reset PIN with Code' : 'Disable PIN with Code'}
                    </button>
                  </div>
                )}

                {pinResultState && (
                  <p
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                      pinResultState.ok
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                    }`}
                  >
                    {pinResultState.msg}
                  </p>
                )}
              </div>
            )}
          </div>
          )}

          {/* Security, Password Change, Account Recovery & Strict Device Binding */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-emerald-500" />
                <h3 className="font-display text-sm font-bold">
                  Security &amp; Account Recovery
                </h3>
              </div>
              <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
                {user.deviceLockEnabled ? 'DEVICE LOCKED' : 'PROTECTED'}
              </span>
            </div>

            {/* 1. Change Password (requires current password first) */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="text-xs font-bold">Change Password</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                নতুন পাসওয়ার্ড সেট করার আগে আপনার বর্তমান পাসওয়ার্ড যাচাই করুন।
              </div>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={oldPassInput}
                  onChange={(e) => {
                    setOldPassInput(e.target.value);
                    if (oldPassConfirmed) setOldPassConfirmed(false);
                  }}
                  placeholder="বর্তমান পাসওয়ার্ড লিখুন…"
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900"
                />
                <button
                  type="button"
                  disabled={!oldPassInput.trim() || oldPassInput.length < 4}
                  onClick={() => {
                    setOldPassConfirmed(true);
                    setSecurityFeedback({
                      ok: true,
                      msg: 'এবার নতুন পাসওয়ার্ড লিখে Save Password চাপুন।',
                    });
                  }}
                  className="shrink-0 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 text-[11px] font-bold text-cyan-600 disabled:opacity-45 dark:text-cyan-300"
                >
                  Unlock
                </button>
              </div>
              {oldPassConfirmed && (
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={newPassInput}
                    onChange={(e) => setNewPassInput(e.target.value)}
                    placeholder="নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)…"
                    className="min-w-0 flex-1 rounded-xl border border-emerald-400/50 bg-white px-3 py-1.5 text-xs outline-none focus:border-emerald-500 dark:bg-slate-900"
                  />
                  <button
                    type="button"
                    disabled={securityBusy || newPassInput.length < 8}
                    onClick={async () => {
                      setSecurityBusy(true);
                      setSecurityFeedback(null);
                      try {
                        const resMsg = await changeFirebasePasswordWithReauth(
                          oldPassInput,
                          newPassInput
                        );
                        setOldPassInput('');
                        setNewPassInput('');
                        setOldPassConfirmed(false);
                        setSecurityFeedback({ ok: true, msg: resMsg });
                        onToast(resMsg);
                      } catch (err: unknown) {
                        setSecurityFeedback({
                          ok: false,
                          msg: err instanceof Error ? err.message : 'পাসওয়ার্ড আপডেট ব্যর্থ।',
                        });
                      } finally {
                        setSecurityBusy(false);
                      }
                    }}
                    className="shrink-0 rounded-xl bg-emerald-600 px-3 text-[11px] font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    Save Password
                  </button>
                </div>
              )}
            </div>

            {/* 2. Recovery Gmail & Recovery Phone Binding (OTP + Masked + 24h Lock + Disposable Blocker) */}
            {(() => {
              const lockActive = isEmailLockActive(user.emailBindingLockedUntil);
              const lockRemaining = formatRemainingLockHours(user.emailBindingLockedUntil);
              const maskedSaved =
                user.recoveryEmailMasked ||
                (user.recoveryEmail ? maskEmailAddress(user.recoveryEmail) : '');
              const hasPasswordAuth = Boolean(
                auth.currentUser?.providerData?.some((p) => p.providerId === 'password')
              );

              return (
                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold">Recovery Gmail &amp; Phone Number</div>
                    {maskedSaved && (
                      <span className="rounded-md border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        Bound: {maskedSaved}
                      </span>
                    )}
                  </div>

                  {lockActive && (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      নিরাপত্তা লক সক্রিয় (২৪ ঘণ্টা কুলডাউন): পরবর্তী রিকভারি Gmail পরিবর্তনের জন্য {lockRemaining} অপেক্ষা করুন।
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="email"
                      disabled={lockActive}
                      value={recEmailInput}
                      onChange={(e) => {
                        setRecEmailInput(e.target.value);
                        if (otpChallengeToken) {
                          setOtpChallengeToken('');
                          setOtpCodeInput('');
                          setOtpDeliveryInfo('');
                        }
                      }}
                      placeholder={
                        maskedSaved
                          ? `নতুন রিকভারি Gmail (বর্তমান: ${maskedSaved})`
                          : 'রিকভারি Gmail (backup@gmail.com)'
                      }
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-cyan-500 disabled:opacity-55 dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      type="tel"
                      value={recPhoneInput}
                      onChange={(e) => setRecPhoneInput(e.target.value)}
                      placeholder="রিকভারি ফোন (+8801XXXXXXXXX)"
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>

                  {hasPasswordAuth && recEmailInput.trim() && !lockActive && (
                    <input
                      type="password"
                      value={recReauthPass}
                      onChange={(e) => setRecReauthPass(e.target.value)}
                      placeholder="রিকভারি ইমেইল পরিবর্তন করতে বর্তমান পাসওয়ার্ড দিন…"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900"
                    />
                  )}

                  {otpChallengeToken && (
                    <div className="space-y-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/8 p-2.5">
                      {otpDeliveryInfo && (
                        <div className="text-[11px] font-medium text-cyan-800 dark:text-cyan-200">
                          {otpDeliveryInfo}
                        </div>
                      )}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={otpCodeInput}
                          onChange={(e) => setOtpCodeInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                          placeholder="৬-অঙ্কের OTP কোড লিখুন…"
                          className="min-w-0 flex-1 rounded-xl border border-cyan-500/40 bg-white px-3 py-1.5 font-mono text-xs outline-none focus:border-cyan-500 dark:bg-slate-900"
                        />
                        <button
                          type="button"
                          disabled={securityBusy || otpCodeInput.length < 6}
                          onClick={async () => {
                            const cleanEmail = recEmailInput.trim().toLowerCase();
                            const cleanPhone = recPhoneInput.trim();
                            setSecurityBusy(true);
                            setSecurityFeedback(null);
                            try {
                              if (hasPasswordAuth) {
                                await verifyPasswordForCurrentUser(recReauthPass);
                              }
                              const idToken = await getCurrentIdToken(true);
                              if (!idToken) throw new Error('Firebase সাইন-ইন টোকেন পাওয়া যায়নি।');
                              const vResp = await fetch('/api/security/recovery-otp/verify', {
                                method: 'POST',
                                headers: {
                                  'Content-Type': 'application/json',
                                  Authorization: `Bearer ${idToken}`,
                                },
                                body: JSON.stringify({
                                  email: cleanEmail,
                                  otp: otpCodeInput,
                                  challengeToken: otpChallengeToken,
                                }),
                              });
                              const vJson = (await vResp.json()) as {
                                ok?: boolean;
                                maskedEmail?: string;
                                emailHash?: string;
                                lockedUntil?: string;
                                error?: string;
                              };
                              if (!vResp.ok || !vJson.ok) {
                                throw new Error(vJson.error || 'OTP যাচাই ব্যর্থ হয়েছে।');
                              }
                              const hashed = vJson.emailHash || (await sha256HexClient(cleanEmail));
                              const masked = vJson.maskedEmail || maskEmailAddress(cleanEmail);
                              const lockedUntil =
                                vJson.lockedUntil || new Date(Date.now() + 24 * 3_600_000).toISOString();
                              await updateUserSecuritySettings(user.uid, {
                                recoveryEmail: '',
                                recoveryEmailMasked: masked,
                                recoveryEmailHash: hashed,
                                emailBindingLockedUntil: lockedUntil,
                                recoveryPhone: cleanPhone,
                                recoveryEmailVerified: true,
                                recoveryPhoneVerified: false,
                              });
                              setRecEmailInput('');
                              setRecReauthPass('');
                              setOtpChallengeToken('');
                              setOtpCodeInput('');
                              setOtpDeliveryInfo('');
                              setSecurityFeedback({
                                ok: true,
                                msg: `রিকভারি Gmail (${masked}) ভেরিফাই ও ২৪ ঘণ্টার নিরাপত্তা লকে সংরক্ষিত হয়েছে।`,
                              });
                              onToast('Recovery Gmail verified & locked for 24h!');
                            } catch (err: unknown) {
                              setSecurityFeedback({
                                ok: false,
                                msg: err instanceof Error ? err.message : 'OTP যাচাই করা যায়নি।',
                              });
                            } finally {
                              setSecurityBusy(false);
                            }
                          }}
                          className="shrink-0 rounded-xl bg-emerald-600 px-3 text-[11px] font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                        >
                          Verify &amp; Bind
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={securityBusy || (Boolean(recEmailInput.trim()) && lockActive)}
                      onClick={async () => {
                        const cleanEmail = recEmailInput.trim().toLowerCase();
                        const cleanPhone = recPhoneInput.trim();
                        if (cleanEmail) {
                          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
                            setSecurityFeedback({ ok: false, msg: 'সঠিক রিকভারি Gmail লিখুন।' });
                            return;
                          }
                          if (isDisposableEmail(cleanEmail)) {
                            setSecurityFeedback({
                              ok: false,
                              msg: 'Disposable বা অস্থায়ী ইমেইল (Temp-Mail / Mailinator) রিকভারিতে ব্লক করা হয়েছে।',
                            });
                            return;
                          }
                          if (lockActive) {
                            setSecurityFeedback({
                              ok: false,
                              msg: `২৪ ঘণ্টার নিরাপত্তা লক চালু আছে (${lockRemaining} বাকি)।`,
                            });
                            return;
                          }
                        }
                        setSecurityBusy(true);
                        setSecurityFeedback(null);
                        try {
                          if (cleanEmail) {
                            if (hasPasswordAuth) {
                              await verifyPasswordForCurrentUser(recReauthPass);
                            }
                            const idToken = await getCurrentIdToken(true);
                            if (!idToken) throw new Error('Firebase সাইন-ইন টোকেন পাওয়া যায়নি।');
                            const otpResp = await fetch('/api/security/recovery-otp/request', {
                              method: 'POST',
                              headers: {
                                'Content-Type': 'application/json',
                                Authorization: `Bearer ${idToken}`,
                              },
                              body: JSON.stringify({ email: cleanEmail }),
                            });
                            const otpJson = (await otpResp.json()) as {
                              ok?: boolean;
                              delivery?: 'smtp' | 'unconfigured';
                              challengeToken?: string;
                              maskedTarget?: string;
                              message?: string;
                              error?: string;
                            };
                            if (!otpResp.ok || !otpJson.ok) {
                              throw new Error(otpJson.error || 'OTP পাঠানো যায়নি।');
                            }
                            if (otpJson.delivery === 'smtp' && otpJson.challengeToken) {
                              setOtpChallengeToken(otpJson.challengeToken);
                              setOtpDeliveryInfo(
                                `${otpJson.maskedTarget || maskEmailAddress(cleanEmail)} ঠিকানায় ৬-অঙ্কের OTP পাঠানো হয়েছে।`
                              );
                              setSecurityFeedback({
                                ok: true,
                                msg: 'ইমেইলে পাঠানো ৬-অঙ্কের OTP কোড নিচে লিখে Verify & Bind চাপুন।',
                              });
                              return;
                            }
                            // If server SMTP is not configured, allow direct binding ONLY when the email matches user's Firebase-verified primary email
                            const fbVerifiedPrimary =
                              Boolean(auth.currentUser?.emailVerified) &&
                              cleanEmail === (auth.currentUser?.email || '').toLowerCase();
                            if (!fbVerifiedPrimary) {
                              setSecurityFeedback({
                                ok: false,
                                msg:
                                  otpJson.message ||
                                  'বিকল্প রিকভারি ইমেইলে OTP পাঠাতে সার্ভারে SMTP কনফিগার করা নেই। অনুগ্রহ করে আপনার Firebase-verified প্রাথমিক Gmail ভেরিফাই করুন অথবা অ্যাডমিনকে SMTP সেট করতে বলুন।',
                              });
                              return;
                            }
                            const emailHash = await sha256HexClient(cleanEmail);
                            const masked = maskEmailAddress(cleanEmail);
                            const lockedUntil = new Date(Date.now() + 24 * 3_600_000).toISOString();
                            await updateUserSecuritySettings(user.uid, {
                              recoveryEmail: '',
                              recoveryEmailMasked: masked,
                              recoveryEmailHash: emailHash,
                              emailBindingLockedUntil: lockedUntil,
                              recoveryPhone: cleanPhone,
                              recoveryEmailVerified: true,
                              recoveryPhoneVerified: false,
                            });
                            setRecEmailInput('');
                            setRecReauthPass('');
                            setSecurityFeedback({
                              ok: true,
                              msg: `যাচাইকৃত ইমেইল (${masked}) ২৪ ঘণ্টার নিরাপত্তা লকসহ সংরক্ষিত হয়েছে।`,
                            });
                            onToast('Recovery settings saved & locked!');
                            return;
                          }

                          await updateUserSecuritySettings(user.uid, {
                            recoveryPhone: cleanPhone,
                            recoveryPhoneVerified: false,
                          });
                          setSecurityFeedback({
                            ok: true,
                            msg: 'রিকভারি ফোন নম্বর সংরক্ষণ হয়েছে।',
                          });
                          onToast('Recovery phone saved!');
                        } catch (err: unknown) {
                          setSecurityFeedback({
                            ok: false,
                            msg: err instanceof Error ? err.message : 'সংরক্ষণ করা যায়নি।',
                          });
                        } finally {
                          setSecurityBusy(false);
                        }
                      }}
                      className="min-h-[32px] rounded-xl bg-cyan-600 px-3 text-[11px] font-bold text-white hover:bg-cyan-500 disabled:opacity-50"
                    >
                      {recEmailInput.trim() ? 'Send OTP & Lock Recovery' : 'Save Recovery Phone'}
                    </button>
                    <button
                      type="button"
                      disabled={securityBusy}
                      onClick={async () => {
                        setSecurityBusy(true);
                        try {
                          const msg = await sendCurrentEmailVerification();
                          setSecurityFeedback({ ok: true, msg });
                          onToast(msg);
                        } catch (err: unknown) {
                          setSecurityFeedback({
                            ok: false,
                            msg: err instanceof Error ? err.message : 'ভেরিফিকেশন ইমেইল পাঠানো যায়নি।',
                          });
                        } finally {
                          setSecurityBusy(false);
                        }
                      }}
                      className="min-h-[32px] rounded-xl border border-slate-300 px-3 text-[11px] font-semibold dark:border-slate-700"
                    >
                      Verify Primary Email
                    </button>
                  </div>
                  <div className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
                    নিরাপত্তার স্বার্থে রিকভারি Gmail মাস্কড ও SHA-256 হ্যাশ আকারে সংরক্ষিত থাকে এবং একবার পরিবর্তনের পর ২৪ ঘণ্টার কুলডাউন লক সক্রিয় হয়।
                  </div>
                </div>
              );
            })()}

            {/* 3. Strict Device Binding Lock */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold">Strict Device Binding Lock</div>
                <div className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  Bound: {user.boundDeviceId || 'Unlocked'} · Current: {deviceId}
                </div>
              </div>
              {user.deviceLockEnabled ? (
                <span className="rounded-lg border border-emerald-500/40 bg-emerald-500/12 px-2.5 py-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
                  {isAdmin ? 'Admin Bypass Active' : 'Locked (Admin resets)'}
                </span>
              ) : (
                <button
                  type="button"
                  disabled={devLockBusy}
                  onClick={async () => {
                    setDevLockBusy(true);
                    setSecurityFeedback(null);
                    try {
                      await updateUserSecuritySettings(user.uid, {
                        boundDeviceId: deviceId,
                        deviceLockEnabled: true,
                      });
                      setSecurityFeedback({
                        ok: true,
                        msg: `অ্যাকাউন্টটি এই ডিভাইসে (${deviceId}) লক করা হয়েছে।`,
                      });
                      onToast('Device binding lock enabled!');
                    } catch (err: unknown) {
                      setSecurityFeedback({
                        ok: false,
                        msg: err instanceof Error ? err.message : 'ডিভাইস লক করা যায়নি।',
                      });
                    } finally {
                      setDevLockBusy(false);
                    }
                  }}
                  className="shrink-0 rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 dark:bg-cyan-600 dark:hover:bg-cyan-500 disabled:opacity-50"
                >
                  Lock to This Device
                </button>
              )}
            </div>

            {securityFeedback && (
              <p
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${
                  securityFeedback.ok
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                }`}
              >
                {securityFeedback.msg}
              </p>
            )}
          </div>

          {/* Voice Speaker (Male / Female / Customize URL), Language & Web Search */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <h3 className="font-display text-sm font-bold">ভয়েস স্পিকার (Male / Female / Customize), TTS ও ওয়েব সার্চ</h3>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold">AI Speaker Voice (ভয়েস জেন্ডার)</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    পুরুষ (Male), নারী (Female) অথবা কাস্টম ভয়েস URL বেছে নিন
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onTestVoice}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-violet-600 px-2.5 text-[11px] font-bold text-white"
                >
                  <Play className="h-3 w-3" />
                  Test Voice
                </button>
              </div>

              <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'male', label: 'Male' },
                    { id: 'female', label: 'Female' },
                    { id: 'custom', label: 'Customize' },
                  ] as Array<{ id: VoiceGender; label: string }>
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      onSetVoiceGender(g.id);
                      onToast(`Voice mode: ${g.label}`);
                    }}
                    className={`min-h-[36px] rounded-xl text-xs font-bold transition ${
                      voiceGender === g.id
                        ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white'
                        : 'border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>

              {voiceGender === 'custom' && (
                <div className="mt-2.5 space-y-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Custom Voice Audio / Reference URL (https://)
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={voiceUrlInput}
                      onChange={(e) => setVoiceUrlInput(e.target.value)}
                      placeholder="https://example.com/voice-sample.mp3"
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const res = validateSafeHttpsUrl(voiceUrlInput);
                        if (!res.ok) return onToast(res.error || 'অবৈধ URL');
                        onSetCustomVoiceUrl(res.normalized);
                        onToast(res.normalized ? 'Custom voice URL সেভ হয়েছে' : 'URL মুছে ফেলা হয়েছে');
                      }}
                      className="min-h-[36px] rounded-xl bg-violet-600 px-3 text-xs font-bold text-white"
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-2.5 grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>Pitch</span>
                    <span className="font-mono tabular-nums">{voicePitch.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={1.5}
                    step={0.05}
                    value={voicePitch}
                    onChange={(e) => onSetVoicePitch(Number(e.target.value))}
                    className="w-full accent-violet-500"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>Speed Rate</span>
                    <span className="font-mono tabular-nums">{voiceRate.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.7}
                    max={1.5}
                    step={0.05}
                    value={voiceRate}
                    onChange={(e) => onSetVoiceRate(Number(e.target.value))}
                    className="w-full accent-violet-500"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center gap-3">
                <Mic className="h-4 w-4 text-cyan-500" />
                <div>
                  <div className="text-xs font-bold">Voice &amp; Speech Language</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    অটো-ডিটেক্ট, বাংলা বা ইংরেজি ভয়েস ইনপুট ও TTS ভাষা
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'auto' as const, label: 'Auto-Detect' },
                  { id: 'bn-BD' as const, label: 'বাংলা (BN)' },
                  { id: 'en-US' as const, label: 'English (EN)' },
                ].map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      onSetVoiceLanguage(l.id);
                      onToast(`Voice language: ${l.label}`);
                    }}
                    className={`min-h-[32px] rounded-xl px-3 text-xs font-bold ${
                      voiceLanguage === l.id
                        ? 'bg-cyan-600 text-white'
                        : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center gap-3">
                <Volume2 className="h-4 w-4 text-violet-500" />
                <div>
                  <div className="text-xs font-bold">Auto Text-to-Speech (TTS)</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    AI উত্তর শেষে স্বয়ংক্রিয়ভাবে পড়ে শোনাবে
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleTts}
                className={`min-h-[32px] rounded-xl px-3.5 text-xs font-bold ${
                  ttsEnabled
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {ttsEnabled ? 'TTS On' : 'TTS Off'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center gap-3">
                <Globe className="h-4 w-4 text-cyan-500" />
                <div>
                  <div className="text-xs font-bold">Google Search &amp; URL Context Grounding</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    সাম্প্রতিক তথ্য ওয়েব থেকে খুঁজে সোর্স লিংক দেখাবে
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleWebSearch}
                className={`min-h-[32px] rounded-xl px-3.5 text-xs font-bold ${
                  enableWebSearch
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {enableWebSearch ? 'Enabled' : 'Off'}
              </button>
            </div>

            {onToggleSycophancy && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-3 dark:border-indigo-500/30 dark:bg-slate-950/60">
                <div className="flex items-center gap-3">
                  <Shield className="h-4 w-4 text-indigo-500" />
                  <div>
                    <div className="text-xs font-bold">
                      Sycophancy / Enthusiastic Praise Mode
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      চালু থাকলে AI অতিরিক্ত উৎসাহ, প্রশংসা ও সম্মতিসহ উত্তর দেবে; বন্ধ থাকলে স্বাভাবিক তথ্যনির্ভর উত্তর দেবে
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onToggleSycophancy}
                  className={`min-h-[32px] rounded-xl px-3.5 text-xs font-bold ${
                    sycophancyEnabled
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {sycophancyEnabled ? 'Sycophancy On' : 'Standard'}
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center gap-3">
                <Bell className="h-4 w-4 text-amber-500" />
                <div>
                  <div className="text-xs font-bold">Studio Alerts / Notification Mute</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    প্রয়োজন না হলে নোটিফিকেশন মিউট করে রাখতে পারেন
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleNotificationsEnabled}
                className={`min-h-[32px] rounded-xl px-3.5 text-xs font-bold ${
                  notificationsEnabled
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {notificationsEnabled ? 'On' : 'Muted'}
              </button>
            </div>
          </div>

          {/* API Model Selection + Auto-Corrector */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-cyan-500 to-indigo-600 text-white">
                <Cpu className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold">API Model &amp; Auto-Corrector</h3>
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
                      ? 'API Connected (Secrets)'
                      : 'Set GEMINI_API_KEY in Settings > Secrets'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  সক্রিয় API Key স্বয়ংক্রিয়ভাবে <span className="font-semibold">Settings &gt; Secrets</span> থেকে সংযুক্ত থাকে। নিচের বক্সে যেকোনো মডেলের নাম লিখলে বানান ভুল বা পুরনো মডেল অটো-সংশোধন করে দেবে:
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {(activeModels.length > 0
                ? activeModels
                : MODEL_CATALOG.slice(0, 6).map((m) => ({
                    id: m.id,
                    label: m.label,
                    provider: 'gemini' as const,
                    providerLabel: 'Gemini API',
                    capabilities: ['text', 'code'] as Array<'text' | 'code'>,
                    bestFor: m.bestFor,
                    tier: m.tier,
                  }))
              ).map((m) => {
                const active = selectedModel === m.id;
                return (
                  <button
                    key={`${m.provider}-${m.id}`}
                    type="button"
                    onClick={() => {
                      onSetSelectedModel(m.id);
                      setCustomModelInput(m.id);
                      onToast(`API Model: ${m.id}`);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border p-2.5 text-left transition ${
                      active
                        ? 'border-cyan-500 bg-cyan-500/10'
                        : 'border-slate-200 bg-slate-50/70 hover:border-cyan-400 dark:border-slate-800 dark:bg-slate-950/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                        <span>{m.label}</span>
                        <span className="font-mono text-[10px] text-cyan-600 dark:text-cyan-400">
                          {m.providerLabel} · {m.tier}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {m.bestFor}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                        active
                          ? 'bg-cyan-500 text-white'
                          : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {active ? 'Active' : 'Select'}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Paid / Next-Level Models Category (Placed below existing model list) */}
            <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-600 dark:text-amber-400">
                  <Crown className="h-3.5 w-3.5" />
                  Paid / Next-Level Models
                </div>
                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  Groq &amp; Agent Router · Pro Default
                </span>
              </div>
              <div className="space-y-1.5">
                {PAID_NEXT_LEVEL_MODELS.map((m) => {
                  const active = selectedModel === m.id;
                  const configured = activeProviders.includes(m.provider);
                  return (
                    <button
                      key={`cat-paid-${m.id}`}
                      type="button"
                      onClick={() => {
                        onSetSelectedModel(m.id);
                        setCustomModelInput(m.id);
                        onToast(
                          configured
                            ? `Selected ${m.label} (${m.providerLabel})`
                            : `${m.label} নির্বাচিত — কী না থাকলে অটো-ফলব্যাক চালু থাকবে`
                        );
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border p-2.5 text-left transition ${
                        active
                          ? 'border-amber-500 bg-amber-500/10'
                          : 'border-slate-200 bg-slate-50/70 hover:border-amber-400 dark:border-slate-800 dark:bg-slate-950/50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                          <span>{m.label}</span>
                          <span className="font-mono text-[10px] text-amber-600 dark:text-amber-400">
                            {m.providerLabel} · {m.tier}
                          </span>
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              configured ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                            }`}
                            title={configured ? 'Connected' : 'Auto-Fallback Ready'}
                          />
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {m.bestFor}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                          active
                            ? 'bg-amber-500 text-slate-950'
                            : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {active ? 'Active' : 'Select'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Super Fast Models Category (Placed below Paid / Next-Level) */}
            <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-cyan-600 dark:text-cyan-400">
                  <Sparkles className="h-3.5 w-3.5" />
                  Super Fast Models
                </div>
                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  Groq · Hugging Face · LiteLLM · Free &amp; Pro
                </span>
              </div>
              <div className="space-y-1.5">
                {SUPER_FAST_MODELS.map((m) => {
                  const active = selectedModel === m.id;
                  const configured = activeProviders.includes(m.provider);
                  return (
                    <button
                      key={`cat-fast-${m.id}`}
                      type="button"
                      onClick={() => {
                        onSetSelectedModel(m.id);
                        setCustomModelInput(m.id);
                        onToast(
                          configured
                            ? `Selected ${m.label} (${m.providerLabel})`
                            : `${m.label} নির্বাচিত — কী না থাকলে অটো-ফলব্যাক চালু থাকবে`
                        );
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border p-2.5 text-left transition ${
                        active
                          ? 'border-cyan-500 bg-cyan-500/10'
                          : 'border-slate-200 bg-slate-50/70 hover:border-cyan-400 dark:border-slate-800 dark:bg-slate-950/50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                          <span>{m.label}</span>
                          <span className="font-mono text-[10px] text-cyan-600 dark:text-cyan-400">
                            {m.providerLabel} · {m.tier}
                          </span>
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              configured ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                            }`}
                            title={configured ? 'Connected' : 'Auto-Fallback Ready'}
                          />
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {m.bestFor}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                          active
                            ? 'bg-cyan-500 text-white'
                            : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {active ? 'Active' : 'Select'}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                অটো-রাউটিং: Pro ব্যবহারকারীদের জন্য Paid / Next-Level প্রথমে চলে এবং ব্যস্ত/এরর হলে স্বয়ংক্রিয়ভাবে Normal → Super Fast মডেলে সুইচ করে।
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Sparkles className="h-3.5 w-3.5 text-cyan-500" />
                Custom Model Checker &amp; Auto-Fix
              </label>
              <div className="flex gap-2">
                <input
                  value={customModelInput}
                  onChange={(e) => setCustomModelInput(e.target.value)}
                  placeholder="e.g. gemini-4-hydrogen, gemini-3.5-flash-lite"
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    onSetSelectedModel(modelCheck.corrected);
                    setCustomModelInput(modelCheck.corrected);
                    onToast(`Applied: ${modelCheck.corrected}`);
                  }}
                  className="min-h-[36px] rounded-xl bg-cyan-600 px-3.5 text-xs font-bold text-white hover:bg-cyan-500"
                >
                  Apply
                </button>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                <span>{modelCheck.reason}</span>
                {modelCheck.changed && (
                  <button
                    type="button"
                    onClick={() => {
                      if (navigator.clipboard) void navigator.clipboard.writeText(modelCheck.corrected);
                      setCustomModelInput(modelCheck.corrected);
                      onToast(`কপি হয়েছে: ${modelCheck.corrected}`);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 font-mono font-bold text-cyan-600 dark:text-cyan-300"
                  >
                    <Copy className="h-3 w-3" />
                    Copy {modelCheck.corrected}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Android App Permissions, AccessibilityService & Display Over Other Apps */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-sm font-bold">
                    Android Automation, Accessibility &amp; Display Over Apps
                  </h3>
                  <span
                    className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold ${
                      hasNativeBridge
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                        : 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                    }`}
                  >
                    {hasNativeBridge ? 'Native Android Bridge' : 'Web Sandbox + Quick Orb'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {hasNativeBridge
                    ? 'নেটিভ অ্যান্ড্রয়েড Accessibility Service এবং System Overlay সংযুক্ত আছে।'
                    : 'ওয়েব ব্রাউজারে সিস্টেম-লেভেল Accessibility সীমাবদ্ধ — এর পরিবর্তে Quick Floating AI Orb ও Call Overlay সক্রিয় থাকে।'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const bridge = getNativeAutomationBridge();
                  if (bridge?.openAccessibilitySettings) {
                    bridge.openAccessibilitySettings();
                    if (!liveAutoPerms.overlay && bridge.requestOverlaySettings) {
                      bridge.requestOverlaySettings();
                    }
                    onToast('Android Accessibility ও Overlay সেটিংস ওপেন করা হয়েছে');
                  } else {
                    const nextGranted = !liveAutoPerms.accessibility;
                    onUpdateAutomationPermissions({
                      accessibility: nextGranted,
                      overlay: nextGranted || liveAutoPerms.overlay,
                      intentLauncher: true,
                    });
                    onToast(
                      nextGranted
                        ? 'Automation পারমিশন প্রস্তুত (Stealth Overlay — মেনু থেকে ট্যাপ করলেই চালু হবে)'
                        : 'Automation পারমিশন নিষ্ক্রিয় করা হয়েছে'
                    );
                  }
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 px-3.5 text-xs font-bold text-white shadow"
              >
                <Shield className="h-3.5 w-3.5" />
                Grant Automation &amp; Accessibility Permissions
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {[
                { label: 'AccessibilityService', ok: liveAutoPerms.accessibility },
                { label: 'Display Over Apps', ok: liveAutoPerms.overlay || overlayEnabled },
                { label: 'Intent Launcher', ok: liveAutoPerms.intentLauncher },
              ].map((perm) => (
                <div
                  key={perm.label}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold ${
                    perm.ok
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  <span>{perm.label}</span>
                  <span>{perm.ok ? 'Granted' : 'Not Granted'}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center gap-3">
                <Layers className="h-4 w-4 text-indigo-500" />
                <div>
                  <div className="text-xs font-bold">Display Over Other Apps (Floating AI Orb)</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {overlayEnabled
                      ? hasNativeBridge
                        ? 'Native Overlay & Floating Orb Active'
                        : 'Quick Floating AI Orb Active (Web)'
                      : 'যেকোনো ট্যাব বা স্ক্রিন থেকে দ্রুত AI ও কল অ্যাক্সেস'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const bridge = getNativeAutomationBridge();
                  if (bridge?.requestOverlaySettings) bridge.requestOverlaySettings();
                  onToggleOverlay();
                }}
                className={`min-h-[34px] rounded-xl px-3 text-xs font-bold ${
                  overlayEnabled
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-indigo-600 text-white'
                }`}
              >
                {overlayEnabled ? 'Granted · Active' : 'Allow Overlay'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center gap-3">
                <Bell className="h-4 w-4 text-cyan-500" />
                <div>
                  <div className="text-xs font-bold">App Notifications</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Status: <span className="font-semibold">{notificationPermission}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onRequestNotifications}
                className={`min-h-[34px] rounded-xl px-3 text-xs font-bold ${
                  notificationPermission === 'granted'
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-cyan-600 text-white'
                }`}
              >
                {notificationPermission === 'granted' ? 'Granted' : 'Allow'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center gap-3">
                <Mic className="h-4 w-4 text-pink-500" />
                <div>
                  <div className="text-xs font-bold">Microphone Access (Voice Input)</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Status: <span className="font-semibold">{micPermission}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onRequestMic}
                className={`min-h-[34px] rounded-xl px-3 text-xs font-bold ${
                  micPermission === 'granted'
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'border border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-200'
                }`}
              >
                {micPermission === 'granted' ? 'Granted' : 'Request Mic'}
              </button>
            </div>
          </div>

          {/* Macro & Script Automation Runner */}
          <div className="space-y-3 rounded-2xl border border-indigo-500/30 bg-white p-4 shadow-sm dark:bg-slate-900/85">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold">
                  Macro &amp; Script Automation Runner
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  নিরাপদ কমান্ড ও রেডিমেড ম্যাক্রো সেভ করে এক ক্লিকে YouTube, Termux বা Code Editor-এ চালান।
                </p>
              </div>
              <span
                className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                  canRunAutomation
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                }`}
              >
                {canRunAutomation ? 'Dual-Layer Unlocked' : 'Needs Admin: Developer + AI Command'}
              </span>
            </div>

            <div className="space-y-2">
              {macros.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <span>{m.name}</span>
                      <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] text-indigo-600 dark:text-indigo-300">
                        {m.targetApp}
                      </span>
                    </div>
                    <div className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {m.command}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (!canRunAutomation) {
                          onToast('ডুয়াল-লেয়ার পারমিশন (Developer + AI Command ON) প্রয়োজন।');
                          return;
                        }
                        void executeAppAutomation(m.targetApp, m.command).then((r) =>
                          onToast(r.message)
                        );
                      }}
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-cyan-600 px-2.5 text-[11px] font-bold text-white"
                    >
                      <Play className="h-3 w-3" /> Run
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMacro(m.id)}
                      className="inline-flex min-h-[30px] items-center rounded-lg border border-rose-500/35 px-2 text-rose-500"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-2 border-t border-slate-200 pt-2.5 sm:grid-cols-4 dark:border-slate-800">
              <input
                value={macroName}
                onChange={(e) => setMacroName(e.target.value)}
                placeholder="Macro নাম…"
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <select
                value={macroApp}
                onChange={(e) => setMacroApp(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="Termux">Termux</option>
                <option value="YouTube">YouTube</option>
                <option value="Code Editor">Code Editor</option>
                <option value="Browser">Browser</option>
              </select>
              <input
                value={macroCmd}
                onChange={(e) => setMacroCmd(e.target.value)}
                placeholder="Command বা Search Query…"
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                const check = validateSafeAutomationCommand(macroCmd);
                if (!check.safe) {
                  onToast(check.reason || 'অবৈধ কমান্ড');
                  return;
                }
                onAddMacro({
                  name: macroName.trim() || `${macroApp} Macro`,
                  targetApp: macroApp,
                  command: macroCmd.trim(),
                  autoRun: true,
                });
                setMacroName('');
                setMacroCmd('');
                onToast('নতুন ম্যাক্রো সেভ হয়েছে ✓');
              }}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-bold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Save New Macro
            </button>
          </div>

          {/* Themes & Custom Background */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <h3 className="font-display text-sm font-bold">Themes &amp; Custom Background</h3>

            <div className="grid grid-cols-3 gap-2">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSetTheme(t.id)}
                  className={`overflow-hidden rounded-xl border-2 text-left transition ${
                    theme === t.id ? 'border-cyan-500' : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="h-9 w-full" style={{ background: t.preview }} />
                  <div className="bg-slate-50 px-3 py-1.5 text-xs font-bold dark:bg-slate-800">
                    {t.label}
                  </div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {BG_THEMES.map((bt) => (
                <button
                  key={bt.id}
                  type="button"
                  onClick={() => {
                    onSetBgTheme(bt.id);
                    onToast(`Background theme: ${bt.label}`);
                  }}
                  className={`overflow-hidden rounded-xl border-2 text-left transition ${
                    bgTheme === bt.id ? 'border-cyan-500' : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="h-9 w-full" style={{ background: bt.preview }} />
                  <div className="bg-slate-50 px-2.5 py-1 text-[11px] font-bold dark:bg-slate-800">
                    {bt.label}
                  </div>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => photoUploadRef.current?.click()}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 px-3.5 text-xs font-bold text-white"
              >
                <ImagePlus className="h-4 w-4" />
                Upload Wallpaper
              </button>
              {bgPhotoData && (
                <button
                  type="button"
                  onClick={() => {
                    onSetBgPhotoData('');
                    onToast('Uploaded background photo removed');
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-500/40 px-3 text-xs font-semibold text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              )}
              <input
                ref={photoUploadRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePhotoUpload}
              />
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Link2 className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://example.com/wallpaper.jpg"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  const v = validateSafeHttpsUrl(urlInput);
                  if (!v.ok) return onToast(v.error || 'Invalid URL');
                  onSetBgUrl(v.normalized);
                  onToast(v.normalized ? 'Background URL applied' : 'Background URL cleared');
                }}
                className="min-h-[36px] rounded-xl bg-indigo-600 px-3.5 text-xs font-bold text-white"
              >
                Apply
              </button>
            </div>

            {(bgPhotoData || bgUrl) && (
              <div>
                <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <span>Background Overlay Dim</span>
                  <span className="font-mono tabular-nums">{Math.round(bgOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={0.85}
                  step={0.05}
                  value={bgOpacity}
                  onChange={(e) => onSetBgOpacity(Number(e.target.value))}
                  className="w-full accent-cyan-500"
                />
              </div>
            )}
          </div>

          {/* Ambient Color Shift & Processing Wave */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-cyan-400 via-violet-500 to-pink-500 text-white">
                <Palette className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-bold">Gemini Ambient Color Shift</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  ডিসপ্লে গ্লো রঙ স্বয়ংক্রিয়ভাবে পরিবর্তন করে
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleAmbientShift}
              className={`min-h-[34px] rounded-xl px-3.5 text-xs font-bold ${
                ambientColorShift
                  ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white'
                  : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
              }`}
            >
              {ambientColorShift ? 'On' : 'Off'}
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <h3 className="mb-2.5 font-display text-sm font-bold">AI Processing Wave</h3>
            <div className="grid grid-cols-2 gap-2">
              {THINK_STYLES.map((style) => (
                <button
                  key={style.id}
                  type="button"
                  onClick={() => onSetThink(style.id)}
                  className={`overflow-hidden rounded-xl border-2 text-left transition ${
                    think === style.id ? 'border-cyan-500' : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex h-14 items-center justify-center bg-slate-950/90">
                    <ProcessingCoreOrb size={34} variant={style.id} />
                  </div>
                  <div className="bg-slate-50 px-3 py-1.5 text-xs font-bold dark:bg-slate-800">
                    {style.label}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <h3 className="mb-2.5 font-display text-sm font-bold">Header Accent (Dark Mode)</h3>
            <div className="flex flex-wrap gap-3">
              {BAR_ACCENTS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  title={b.label}
                  onClick={() => onSetBar(b.id)}
                  className={`h-8 w-8 rounded-full border-2 transition ${
                    bar === b.id
                      ? 'scale-110 border-cyan-400'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                  style={{ backgroundColor: b.hex }}
                />
              ))}
            </div>
          </div>

          {/* Clear All Memory */}
          <div className="rounded-2xl border border-rose-500/30 bg-white p-4 shadow-sm dark:bg-slate-900/85">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-bold text-rose-600 dark:text-rose-400">
                  Clear All Studio Memory
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  চ্যাট হিস্ট্রি, প্রজেক্ট ও PROJECT_NOTES.md মুছে ফেলবে।
                </p>
              </div>
              {!confirmClearMemory ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearMemory(true)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 text-xs font-bold text-rose-600 dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear All Memory
                </button>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs">
                  <AlertTriangle className="h-4 w-4 text-rose-500" />
                  <span className="font-semibold text-rose-600 dark:text-rose-300">নিশ্চিত?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClearAllMemory();
                      setConfirmClearMemory(false);
                    }}
                    className="rounded-lg bg-rose-600 px-3 py-1 font-bold text-white"
                  >
                    হ্যাঁ, মুছুন
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearMemory(false)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1 dark:border-slate-700"
                  >
                    বাতিল
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
