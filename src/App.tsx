import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  Bot,
  Camera,
  ChevronUp,
  Download,
  FileUp,
  FolderKanban,
  Github,
  Globe,
  History,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Mic,
  MicOff,
  Music,
  Phone,
  Plus,
  Send,
  Settings,
  Shield,
  ShieldAlert,
  Sparkles,
  Square,
  Terminal,
  Unlock,
  UploadCloud,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  ActiveProvidersSummary,
  AiProviderId,
  AutomationPermissionsState,
  ChatTurn,
  DetectedAiModel,
  GroundingSource,
  ImageAttachment,
  MailReplyItem,
  MusicHistoryItem,
  SavedMacro,
  SavedProject,
  SecurityStatusInfo,
  SessionUser,
  SmsVerifyResult,
  SpeedMode,
  StudioMailItem,
  StudioProfile,
  StudioState,
  StudioVisibilityConfig,
  TransactionRecord,
  TurnApkBuildState,
  UserFeatureAccess,
  UserRecord,
} from './types';
import {
  ADMIN_UIDS,
  APP_VERSION_CODE,
  APP_VERSION_NAME,
  BAR_ACCENTS,
  BG_THEMES,
  BUILTIN_PROFILES,
  DEFAULT_FEATURE_ACCESS,
  DEFAULT_OTA_UPDATE,
  DEFAULT_PAYMENT_GATEWAY,
  DEFAULT_PROJECT_NOTES,
  DEFAULT_SOCIAL_LINKS,
  DEFAULT_VISIBILITY_CONFIG,
  OWNER_EMAIL,
  OWNER_IDENTITY_PROFILE,
  SPEED_CONFIG,
  UNIFIED_STUDIO_SYSTEM_PROMPT,
  getOrCreateDeviceId,
  getProviderForModelId,
  inferBuildTrack,
  inferProjectCategory,
  isOwnerIdentityPrompt,
  isProActiveForUser,
  isVideoGenPrompt,
  loadStudioState,
  resolveEffectiveVoiceLang,
  resolveTaskModel,
  sanitizeExternalHttpUrl,
  saveStudioState,
  todayStr,
} from './lib/storage';
import {
  type BnxNativeBridge,
  type DeviceTelemetrySnapshot,
  type PendingSharePayload,
  detectDualModeRequest,
  executeAppAutomation,
  readDeviceTelemetry,
  readNativePermissionStatus,
  unloadLocalModelMemory,
  validateSafeAutomationCommand,
} from './lib/automation';
import {
  bundleHtmlArtifacts,
  extractArtifactsFromMarkdown,
  extractProjectFilesMap,
} from './lib/artifacts';
import { bakeWatermarkOnImageDataUrl } from './lib/watermark';
import { sha256Hex } from './lib/crypto';
import {
  setIntegrityAdminBypass,
  subscribeIntegrityStatus,
  verifyAppIntegrity,
  type IntegrityStatus,
} from './lib/integrity';
import {
  PERMISSIONS_ONBOARDED_KEY,
  PermissionSetupGate,
} from './components/PermissionSetupGate';
import {
  ChatHistoryDrawer,
  type SavedChatSession,
} from './components/ChatHistoryDrawer';
import {
  addMailReplyToFirestore,
  adminAddTransactionToFirestore,
  adminBanDeviceInFirestore,
  adminListAllUsers,
  adminListBannedDevices,
  adminUnbanDeviceInFirestore,
  adminUpdateUserAccess,
  auth,
  deleteUserProjectFromFirestore,
  ensureUserProfileDoc,
  incrementUserDailyUsage,
  listAccessibleMails,
  listUserSavedProjects,
  listUserTransactions,
  markMailReadInFirestore,
  purgeExpiredSmsTransactionsInFirestore,
  redeemVipTransactionAtomic,
  resolveMailInFirestore,
  saveGlobalAppConfig,
  saveUserProjectToFirestore,
  sendFirebasePasswordReset,
  signInWithGooglePopup,
  signOutFirebase,
  submitAlertToFirestore,
  submitMailToFirestore,
  subscribeAccessibleMails,
  subscribeBannedDevice,
  subscribeFirebaseAuth,
  subscribeGlobalAppConfig,
  subscribeUserProfile,
  updateUserDisplayNameInFirestore,
  upsertConnectedRepoInFirestore,
  verifySmsPaymentTransactionAtomic,
} from './lib/firebase';
import {
  getCachedValue,
  purgeExpiredTempMedia,
  purgeTempMediaEntry,
  registerTempMedia,
  setCachedValue,
} from './lib/cacheAndQueue';
import { SplashScreen } from './components/SplashScreen';
import { LoginScreen } from './components/LoginScreen';
import {
  generateSmartOfflineReply,
  queryLocalOllamaChat,
  startOllamaAutoMonitor,
} from './lib/ollamaAuto';
import { ChatView } from './components/ChatView';
import { ProjectsView } from './components/ProjectsView';
import { CodeView } from './components/CodeView';
import { PillNavbar } from './components/PillNavbar';
import { SettingsSheet } from './components/SettingsSheet';
import { MusicHistoryModal } from './components/MusicHistoryModal';
import { VipProModal, type SmsVerifyRequestPayload } from './components/VipProModal';
import { ReportInboxModal } from './components/ReportInboxModal';
import { SupportHubModal } from './components/SupportHubModal';
import { GithubFlowModal } from './components/GithubFlowModal';
import { DeveloperControllerModal } from './components/DeveloperControllerModal';
import {
  DeployChoiceModal,
  type DeployTargetPayload,
  type MultiCloudDeployResult,
} from './components/DeployChoiceModal';
import { CallSessionOverlay } from './components/CallSessionOverlay';
import { PinLockOverlay } from './components/PinLockOverlay';
import { ProcessingCoreOrb } from './components/ProcessingCoreOrb';
import { SupportHeadsetIcon } from './components/BrandIcons';

// [NEW PUBLISHED] Lazy-loaded heavy modules for sub-second initial app startup
const MediaStudioView = React.lazy(() =>
  import('./components/MediaStudioView').then((m) => ({ default: m.MediaStudioView }))
);
const AdminConsoleSheet = React.lazy(() =>
  import('./components/AdminConsoleSheet').then((m) => ({ default: m.AdminConsoleSheet }))
);
const HtmlPreviewModal = React.lazy(() =>
  import('./components/HtmlPreviewModal').then((m) => ({ default: m.HtmlPreviewModal }))
);
const LinuxAiView = React.lazy(() =>
  import('./components/LinuxAiView').then((m) => ({ default: m.LinuxAiView }))
);
const TopTermuxConsole = React.lazy(() =>
  import('./components/TopTermuxConsole').then((m) => ({ default: m.TopTermuxConsole }))
);
const ApkVaultModal = React.lazy(() =>
  import('./components/ApkVaultModal').then((m) => ({ default: m.ApkVaultModal }))
);

interface GeminiAuroraPalette {
  name: string;
  primary: string;
  secondary: string;
  glow: string;
  borderTint: string;
}

const GEMINI_AURORA_PALETTES: GeminiAuroraPalette[] = [
  {
    name: 'Cyan Blue',
    primary: 'rgba(56, 189, 248, 0.17)',
    secondary: 'rgba(99, 102, 241, 0.14)',
    glow: 'rgba(56, 189, 248, 0.34)',
    borderTint: 'rgba(56, 189, 248, 0.38)',
  },
  {
    name: 'Nebula Violet',
    primary: 'rgba(139, 92, 246, 0.18)',
    secondary: 'rgba(236, 72, 153, 0.13)',
    glow: 'rgba(168, 85, 247, 0.36)',
    borderTint: 'rgba(168, 85, 247, 0.4)',
  },
  {
    name: 'Aurora Magenta',
    primary: 'rgba(236, 72, 153, 0.16)',
    secondary: 'rgba(56, 189, 248, 0.14)',
    glow: 'rgba(236, 72, 153, 0.32)',
    borderTint: 'rgba(236, 72, 153, 0.38)',
  },
  {
    name: 'Teal Plasma',
    primary: 'rgba(45, 212, 191, 0.17)',
    secondary: 'rgba(56, 189, 248, 0.14)',
    glow: 'rgba(45, 212, 191, 0.34)',
    borderTint: 'rgba(45, 212, 191, 0.38)',
  },
  {
    name: 'Solar Horizon',
    primary: 'rgba(249, 115, 22, 0.14)',
    secondary: 'rgba(139, 92, 246, 0.16)',
    glow: 'rgba(249, 115, 22, 0.3)',
    borderTint: 'rgba(249, 115, 22, 0.35)',
  },
];

function isApkBuildPrompt(text: string): boolean {
  return /\b(apk|android\s*app)\b|এপিকে|অ্যান্ড্রয়েড\s*অ্যাপ|অ্যাপ\s*(তৈরি|বানা|বিল্ড)/i.test(
    text
  );
}

function isDirectImagePrompt(text: string): boolean {
  const clean = text.trim();
  if (
    !clean ||
    isVideoGenPrompt(clean) ||
    isApkBuildPrompt(clean) ||
    /\b(html|css|js|ts|tsx|code|website|web\s*app|react|script|python|java|kotlin|linux|termux|bash|docker|sql|api|game)\b|কোড|ওয়েবসাইট|ওয়েব|টার্মাক্স|লিনাক্স|গেম/i.test(
      clean
    )
  ) {
    return false;
  }
  return (
    /\b(generate|create|make|draw|paint|design|render|illustrate|sketch|imagine|show\s+me|flux)\s+(?:me\s+)?(?:an?\s+|some\s+|the\s+)?(?:ai\s+|hd\s+|4k\s+|8k\s+|ultra\s+|realistic\s+|cinematic\s+|anime\s+|cyberpunk\s+|neon\s+|cute\s+|modern\s+|minimal(?:ist)?\s+)?(?:image|photo|picture|pic|poster|logo|avatar|wallpaper|illustration|portrait|artwork|icon|banner|thumbnail|drawing|art)\b/i.test(
      clean
    ) ||
    /\b(?:image|photo|picture|pic|poster|logo|wallpaper|portrait|artwork|banner|illustration|drawing|ai\s+art)\s*(?::|of|for|about|showing|with|in)\b/i.test(
      clean
    ) ||
    /^(?:draw|paint|sketch|flux|imagine)\s+\S+/i.test(clean) ||
    /\b(wallpaper|portrait|cyberpunk\s+art|neon\s+logo|photorealistic\s+\w+)\b/i.test(clean) ||
    /(?:একটি|একটা)?\s*(?:সুন্দর\s*)?(?:ছবি|ফটো|পোস্টার|লোগো|আর্ট|ওয়ালপেপার|ওয়ালপেপার|ড্রয়িং|chobi|photo)\s*(?:তৈরি|আঁক|বানা|দাও|কর|দেখাও|banaw|dao)?$/i.test(
      clean
    ) ||
    /(?:ছবি|ফটো|পোস্টার|লোগো|আর্ট|ওয়ালপেপার|ওয়ালপেপার|ড্রয়িং|chobi|photo)\s*(?:তৈরি|আঁক|বানা|দাও|কর|দেখাও|banaw|dao)/i.test(
      clean
    )
  );
}

function isCodingPrompt(text: string): boolean {
  return /\b(html|css|js|ts|tsx|code|website|react|script|python|java|kotlin)\b|কোড|ওয়েবসাইট|ওয়েব/i.test(
    text
  );
}

function wantsHighSecurityHtml(text: string): boolean {
  return /(high[- ]?security|encrypt\s*html|protect\s*(?:the\s*)?(?:html|code|app)|obfuscate\s*html|হাই\s*লেভেল(?:ের)?\s*সিকিউরিটি|সিকিউরিটি\s*ক(?:ই|র)রা\s*দাও|কোড\s*সিকিউরিটি|কোড\s*লক|সিকিউর\s*html)/i.test(
    text
  );
}

function replaceOrAttachProtectedHtml(markdown: string, protectedHtml: string): string {
  const htmlBlockRegex = /```(?:html|htm)\r?\n[\s\S]*?```/i;
  const wrapped = `\`\`\`html\n<!-- BNX AI STUDIO — HIGH-LEVEL ENCRYPTED HTML -->\n${protectedHtml}\n\`\`\``;
  if (htmlBlockRegex.test(markdown)) {
    return markdown.replace(htmlBlockRegex, wrapped);
  }
  return `${markdown.trim()}\n\n${wrapped}`;
}

function inferTurnApkMeta(
  turn: ChatTurn,
  fallbackAppName: string
): { appName: string; packageId: string } {
  const headingMatch = /^#{1,3}\s+([A-Za-z0-9][A-Za-z0-9 _-]{1,36})/m.exec(turn.response || '');
  const asciiPromptWords = (turn.prompt || '')
    .replace(/https?:\/\/\S+/g, ' ')
    .match(/[A-Za-z][A-Za-z0-9]{1,18}/g);
  const stop = new Set([
    'make',
    'create',
    'build',
    'android',
    'apk',
    'app',
    'for',
    'me',
    'with',
    'please',
    'give',
    'want',
    'using',
  ]);
  const meaningfulWords = (asciiPromptWords || []).filter((w) => !stop.has(w.toLowerCase()));
  const rawName =
    (headingMatch?.[1] || meaningfulWords.slice(0, 3).join(' ') || fallbackAppName || 'BNX App')
      .replace(/[^a-zA-Z0-9 _-]/g, ' ')
      .trim()
      .slice(0, 32) || 'BNX App';

  const slug = rawName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 20);
  const safeSlug = slug && /^[a-z]/.test(slug) ? slug : `app${slug || 'bnx'}`;
  return {
    appName: rawName,
    packageId: `com.bnx.${safeSlug}`,
  };
}

function isMusicalText(text: string): boolean {
  return /\b(music|song|lyrics|beat|bpm|chord|melody|chorus|verse|rap|synth|track|lofi|guitar|piano)\b|গান|মিউজিক|সুর|লিরিক্স|তাল|গীত/i.test(
    text
  );
}

function inferMusicItem(turn: ChatTurn): MusicHistoryItem {
  const bpmMatch = /\b(\d{2,3})\s*bpm\b/i.exec(`${turn.prompt} ${turn.response}`);
  const tempoBpm = bpmMatch ? Math.min(180, Math.max(60, Number(bpmMatch[1]))) : 96;
  const combined = `${turn.prompt} ${turn.response}`.toLowerCase();
  const scale: MusicHistoryItem['scale'] = combined.includes('lofi')
    ? 'SYNTH_LOFI'
    : combined.includes('minor') || combined.includes('sad')
    ? 'A_MINOR'
    : combined.includes('folk') || combined.includes('deshi') || combined.includes('bangla')
    ? 'PENTATONIC'
    : 'C_MAJOR';

  return {
    id: `mus_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: turn.prompt.slice(0, 64) || 'AI Music Composition',
    prompt: turn.prompt,
    content: turn.response.slice(0, 8000),
    model: turn.model,
    tempoBpm,
    scale,
    createdAt: new Date().toLocaleString(),
  };
}

function getBnxNative(): BnxNativeBridge | undefined {
  return (window as unknown as { BnxNative?: BnxNativeBridge }).BnxNative;
}

export default function App() {
  const deviceId = useMemo(() => getOrCreateDeviceId(), []);
  const [state, setState] = useState<StudioState>(() => loadStudioState());
  const [splashDone, setSplashDone] = useState(true);
  const [permissionsOnboarded, setPermissionsOnboarded] = useState<boolean>(() => {
    try {
      return localStorage.getItem(PERMISSIONS_ONBOARDED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [prompt, setPrompt] = useState('');
  const [composerImages, setComposerImages] = useState<ImageAttachment[]>([]);
  const [composerDragOver, setComposerDragOver] = useState(false);
  const [otaDismissed, setOtaDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const [liveVoiceChat, setLiveVoiceChat] = useState(false);
  const [projectPickerOpen, setProjectPickerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [inboxInitialTab, setInboxInitialTab] = useState<'inbox' | 'bot' | 'report'>('inbox');
  const [supportHubOpen, setSupportHubOpen] = useState(false);
  const [developerModalOpen, setDeveloperModalOpen] = useState(false);
  const [githubModalMode, setGithubModalMode] = useState<'import' | 'publish' | null>(null);
  const [developerGithubToken, setDeveloperGithubToken] = useState('');
  const [developerNetlifyToken, setDeveloperNetlifyToken] = useState('');
  const [developerReplitToken, setDeveloperReplitToken] = useState('');
  const [vipModalPendingSpeed, setVipModalPendingSpeed] = useState<SpeedMode | null>(null);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [deployModalTarget, setDeployModalTarget] = useState<{
    target: DeployTargetPayload;
    projectId?: string;
  } | null>(null);
  const [stagedHtml, setStagedHtml] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [paletteIdx, setPaletteIdx] = useState(0);
  const [speakingTurnId, setSpeakingTurnId] = useState<string | null>(null);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [interimSpeech, setInterimSpeech] = useState('');
  const [callModeOpen, setCallModeOpen] = useState(false);
  const [orbMenuOpen, setOrbMenuOpen] = useState(false);
  const [pinLocked, setPinLocked] = useState(false);
  const [githubReady, setGithubReady] = useState(false);
  const [centralGithubRepo, setCentralGithubRepo] = useState('');
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false);
  const [firebaseUid, setFirebaseUid] = useState<string | null>(null);
  const [activeResumedProject, setActiveResumedProject] = useState<SavedProject | null>(null);
  const [deviceBanInfo, setDeviceBanInfo] = useState<{ banned: boolean; reason: string } | null>(null);
  const [integrityReport, setIntegrityReport] = useState<IntegrityStatus>(() => verifyAppIntegrity());
  const [activeModels, setActiveModels] = useState<DetectedAiModel[]>([]);
  const [routerCycleIdx, setRouterCycleIdx] = useState(0);

  useEffect(() => {
    if (!busy) {
      setRouterCycleIdx(0);
      return;
    }
    const id = window.setInterval(() => {
      setRouterCycleIdx((prev) => prev + 1);
    }, 650);
    return () => window.clearInterval(id);
  }, [busy]);
  const [activeProviders, setActiveProviders] = useState<ActiveProvidersSummary | null>(null);
  const [termuxBarOpen, setTermuxBarOpen] = useState(false);
  const [offlineChatMode, setOfflineChatMode] = useState(false);
  const [deviceTelemetry, setDeviceTelemetry] = useState<DeviceTelemetrySnapshot | null>(null);
  const [apkVaultOpen, setApkVaultOpen] = useState(false);
  const [chatHistoryOpen, setChatHistoryOpen] = useState(false);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [chatSessions, setChatSessions] = useState<SavedChatSession[]>(() => {
    try {
      const raw = localStorage.getItem('bnx_chat_sessions_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as SavedChatSession[]).slice(0, 40) : [];
    } catch {
      return [];
    }
  });
  const [vanishingTurnIds, setVanishingTurnIds] = useState<Set<string>>(() => new Set());
  const [pendingMediaPrompt, setPendingMediaPrompt] = useState<{
    kind: 'photo' | 'video';
    previousTurn: ChatTurn;
    nextPrompt: string;
    nextImages?: ImageAttachment[];
  } | null>(null);
  const [securityStatus, setSecurityStatus] = useState<SecurityStatusInfo>({
    hasPin: false,
    pinEncrypted: true,
    lockOnStart: true,
    securityCode: '',
  });

  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [micPerm, setMicPerm] = useState<string>('prompt');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const scrollAnchorRef = useRef<HTMLDivElement | null>(null);
  const userScrolledUpRef = useRef(false);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const toastTimerRef = useRef<number | null>(null);
  const apkPollTimersRef = useRef<Record<string, number>>({});
  const customVoiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const speechRecRef = useRef<{ abort: () => void; stop: () => void } | null>(null);
  const micWantedRef = useRef(false);
  const micRestartTimerRef = useRef<number | null>(null);
  const ttsKeepAliveRef = useRef<number | null>(null);
  const ttsSpeakDelayRef = useRef<number | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const latestStateRef = useRef(state);
  latestStateRef.current = state;
  const rafPendingRef = useRef(false);
  const liveVoiceChatRef = useRef(liveVoiceChat);
  liveVoiceChatRef.current = liveVoiceChat;
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const resumeLiveMicAfterSpeakRef = useRef(false);
  const handleSendRef = useRef<(overridePrompt?: string, overrideImages?: ImageAttachment[]) => Promise<void>>(
    async () => {}
  );
  const restartMicRef = useRef<() => Promise<void>>(async () => {});
  const activeAbortRef = useRef<AbortController | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3000);
  }, []);

  const handleCancelGeneration = useCallback(() => {
    if (activeAbortRef.current) {
      try {
        activeAbortRef.current.abort();
      } catch {
        // ignore abort error
      }
      activeAbortRef.current = null;
    }
    setBusy(false);
    showToast('জেনারেশন বন্ধ করা হয়েছে');
  }, [showToast]);

  const lastTurn = state.turns[state.turns.length - 1];
  const lastTurnResponseLen = lastTurn?.response?.length ?? 0;
  const lastTurnStreaming = Boolean(lastTurn?.streaming);

  useEffect(() => {
    if (state.view !== 'chat' || !lastTurnStreaming || userScrolledUpRef.current) return;
    // Pause auto-scroll once a long code block/answer passes readable threshold unless near bottom
    const el = mainScrollRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (lastTurnResponseLen < 1200 && distFromBottom < 260) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else if (distFromBottom > 140) {
      userScrolledUpRef.current = true;
      setShowScrollToBottom(true);
    }
  }, [state.view, lastTurnStreaming, lastTurnResponseLen]);

  const sendSystemNotification = useCallback(
    (title: string, body: string) => {
      if (!state.notificationsEnabled) return;
      const native = getBnxNative();
      if (native?.notify) {
        try {
          native.notify(title, body.slice(0, 160));
        } catch {
          // ignore
        }
      }
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(title, {
            body: body.slice(0, 160),
            icon: '/app-icon.jpg',
          });
        } catch {
          // ignore
        }
      }
    },
    [state.notificationsEnabled]
  );

  const handleStopSpeak = useCallback(() => {
    if (ttsSpeakDelayRef.current) {
      window.clearTimeout(ttsSpeakDelayRef.current);
      ttsSpeakDelayRef.current = null;
    }
    if (ttsKeepAliveRef.current) {
      window.clearInterval(ttsKeepAliveRef.current);
      ttsKeepAliveRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    if (customVoiceAudioRef.current) {
      customVoiceAudioRef.current.pause();
      customVoiceAudioRef.current = null;
    }
    if (!micWantedRef.current) {
      try {
        getBnxNative()?.configureVoiceAudioFocus?.(false);
      } catch {
        // ignore
      }
    }
    setSpeakingTurnId(null);
  }, []);

  const handleSpeakText = useCallback(
    (turnId: string, text: string, forceSpeak = false) => {
      handleStopSpeak();
      if (speakerMuted && !forceSpeak) {
        return;
      }
      if (state.voiceGender === 'custom' && state.customVoiceUrl) {
        try {
          const audio = new Audio(state.customVoiceUrl);
          customVoiceAudioRef.current = audio;
          audio.onended = () => setSpeakingTurnId(null);
          audio.onerror = () => setSpeakingTurnId(null);
          setSpeakingTurnId(turnId);
          void audio.play().catch(() => setSpeakingTurnId(null));
          return;
        } catch {
          // fallback to browser TTS
        }
      }
      const cleaned = text
        .replace(/```[\s\S]*?```/g, ' code block. ')
        .replace(/[#*`_>[\]()]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!cleaned) return;

      const targetLang = resolveEffectiveVoiceLang(state.voiceLanguage, cleaned);
      const baseGenderPitch = state.voiceGender === 'male' ? 0.88 : 1.06;
      const clampPitch = Math.min(2, Math.max(0.5, baseGenderPitch * (state.voicePitch || 1)));
      const clampRate = Math.min(2, Math.max(0.5, state.voiceRate || 1));
      const native = getBnxNative();

      if (liveVoiceChatRef.current && micWantedRef.current) {
        resumeLiveMicAfterSpeakRef.current = true;
        micWantedRef.current = false;
        if (micRestartTimerRef.current) {
          window.clearTimeout(micRestartTimerRef.current);
          micRestartTimerRef.current = null;
        }
        try {
          speechRecRef.current?.stop();
        } catch {
          // ignore
        }
        setIsListening(false);
      }

      const scheduleMicResumeIfNeeded = () => {
        if (resumeLiveMicAfterSpeakRef.current && liveVoiceChatRef.current) {
          resumeLiveMicAfterSpeakRef.current = false;
          window.setTimeout(() => {
            if (liveVoiceChatRef.current && !micWantedRef.current) {
              void restartMicRef.current();
            }
          }, 520);
        }
      };

      const speakWithNativeFallback = (): boolean => {
        if (!native?.speakNativeTts) return false;
        try {
          native.configureVoiceAudioFocus?.(true);
          const started = native.speakNativeTts(
            cleaned.slice(0, 2400),
            targetLang,
            clampRate,
            clampPitch
          );
          if (started) {
            setSpeakingTurnId(turnId);
            const approxMs = Math.min(28000, Math.max(1800, Math.round((cleaned.length * 68) / clampRate)));
            window.setTimeout(() => {
              setSpeakingTurnId((curr) => (curr === turnId ? null : curr));
              if (!micWantedRef.current) {
                native.configureVoiceAudioFocus?.(false);
              }
              scheduleMicResumeIfNeeded();
            }, approxMs);
            return true;
          }
        } catch {
          // ignore
        }
        return false;
      };

      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        if (!speakWithNativeFallback()) {
          showToast('এই ব্রাউজারে Text-to-Speech (TTS) সাপোর্ট নেই।');
          scheduleMicResumeIfNeeded();
        }
        return;
      }

      const utter = new SpeechSynthesisUtterance(cleaned.slice(0, 2400));
      utter.lang = targetLang;
      utter.volume = 1.0;
      utter.pitch = clampPitch;
      utter.rate = clampRate;

      try {
        const voices = window.speechSynthesis.getVoices();
        if (voices.length > 0) {
          const langPrefix = targetLang.slice(0, 2).toLowerCase();
          const matchingLangVoices = voices.filter((v) =>
            v.lang.toLowerCase().startsWith(langPrefix)
          );
          const pool = matchingLangVoices.length > 0 ? matchingLangVoices : voices;
          const genderHint =
            state.voiceGender === 'male'
              ? /male|david|mark|alex|daniel|rishi|pradeep|bashkar/i
              : /female|zira|samantha|victoria|karen|tanisha|heera|kalpana/i;
          const chosen = pool.find((v) => genderHint.test(v.name)) || pool[0];
          if (chosen) utter.voice = chosen;
        }
      } catch {
        // default browser voice
      }

      try {
        native?.configureVoiceAudioFocus?.(true);
      } catch {
        // ignore
      }

      const cleanupTts = () => {
        if (ttsKeepAliveRef.current) {
          window.clearInterval(ttsKeepAliveRef.current);
          ttsKeepAliveRef.current = null;
        }
        setSpeakingTurnId(null);
        if (!resumeLiveMicAfterSpeakRef.current && !micWantedRef.current) {
          try {
            native?.configureVoiceAudioFocus?.(false);
          } catch {
            // ignore
          }
        }
        scheduleMicResumeIfNeeded();
      };
      utter.onend = cleanupTts;
      utter.onerror = () => {
        if (ttsKeepAliveRef.current) {
          window.clearInterval(ttsKeepAliveRef.current);
          ttsKeepAliveRef.current = null;
        }
        if (speakWithNativeFallback()) return;
        cleanupTts();
      };
      setSpeakingTurnId(turnId);

      // Small delay prevents Chrome cancel()+speak() race from silently dropping utterances
      ttsSpeakDelayRef.current = window.setTimeout(() => {
        ttsSpeakDelayRef.current = null;
        try {
          window.speechSynthesis.speak(utter);
          ttsKeepAliveRef.current = window.setInterval(() => {
            if (window.speechSynthesis.speaking) {
              window.speechSynthesis.pause();
              window.speechSynthesis.resume();
            } else if (ttsKeepAliveRef.current) {
              window.clearInterval(ttsKeepAliveRef.current);
              ttsKeepAliveRef.current = null;
            }
          }, 10000);
        } catch {
          if (!speakWithNativeFallback()) {
            cleanupTts();
          }
        }
      }, 35);
    },
    [
      handleStopSpeak,
      showToast,
      speakerMuted,
      state.customVoiceUrl,
      state.voiceGender,
      state.voiceLanguage,
      state.voicePitch,
      state.voiceRate,
    ]
  );

  // Debounced persistence: never serialize full StudioState synchronously during active SSE token streaming
  useEffect(() => {
    if (busy) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveStudioState(latestStateRef.current);
    }, 650);
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [state, busy]);

  useEffect(() => {
    const flushState = () => saveStudioState(latestStateRef.current);
    window.addEventListener('beforeunload', flushState);
    const onVisChange = () => {
      if (document.visibilityState === 'hidden') flushState();
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      window.removeEventListener('beforeunload', flushState);
      document.removeEventListener('visibilitychange', onVisChange);
      flushState();
    };
  }, []);

  // Instant startup: UI renders immediately from local state/assets without splash delay.

  // Auto-save active chat conversation to lightweight Chat History (strip heavy data URLs)
  useEffect(() => {
    const completed = state.turns.filter((t) => !t.streaming);
    if (completed.length === 0) return;
    const timer = window.setTimeout(() => {
      const sanitizedTurns: ChatTurn[] = state.turns.slice(-40).map((t) => ({
        ...t,
        generatedImageUrl:
          t.generatedImageUrl && t.generatedImageUrl.length > 24000
            ? undefined
            : t.generatedImageUrl,
        generatedVideoUrl:
          t.generatedVideoUrl && t.generatedVideoUrl.startsWith('data:')
            ? undefined
            : t.generatedVideoUrl,
      }));
      const sessionId = activeSessionId || `sess_${state.turns[0]?.id || Date.now()}`;
      if (!activeSessionId) setActiveSessionId(sessionId);
      const firstPrompt = (state.turns[0]?.prompt || 'New Chat').trim();
      const title = firstPrompt.length > 48 ? `${firstPrompt.slice(0, 48)}…` : firstPrompt;
      const lastResp = (completed[completed.length - 1]?.response || '').trim();
      const preview = lastResp
        ? lastResp.replace(/```[\s\S]*?```/g, '[code]').replace(/\s+/g, ' ').slice(0, 80)
        : completed[completed.length - 1]?.generatedImageUrl
        ? 'Generated image'
        : `${state.turns.length} message(s)`;

      setChatSessions((prev) => {
        const existing = prev.find((s) => s.id === sessionId);
        const updated: SavedChatSession = {
          id: sessionId,
          title: existing?.title || title,
          pinned: existing?.pinned || false,
          updatedAt: Date.now(),
          turnCount: state.turns.length,
          preview,
          turns: sanitizedTurns,
        };
        const next = [updated, ...prev.filter((s) => s.id !== sessionId)].slice(0, 40);
        try {
          localStorage.setItem('bnx_chat_sessions_v1', JSON.stringify(next));
        } catch {
          // ignore storage quota overflow
        }
        return next;
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [activeSessionId, state.turns]);

  useEffect(() => {
    if (!state.ambientColorShift) return;
    const id = window.setInterval(() => {
      setPaletteIdx((prev) => (prev + 1) % GEMINI_AURORA_PALETTES.length);
    }, 4500);
    return () => window.clearInterval(id);
  }, [state.ambientColorShift]);

  useEffect(() => {
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((status) => {
          setMicPerm(status.state);
          status.onchange = () => setMicPerm(status.state);
        })
        .catch(() => {});
    }
  }, []);

  const refreshSecurityStatus = useCallback(async () => {
    try {
      const r = await fetch(`/api/security/status?deviceId=${encodeURIComponent(deviceId)}`);
      if (!r.ok) return;
      const d = await r.json();
      const hasPin = Boolean(d.hasPin);
      const lockOnStart = d.lockOnStart !== false;
      setSecurityStatus({
        hasPin,
        pinEncrypted: Boolean(d.pinEncrypted),
        lockOnStart,
        failedAttempts: typeof d.failedAttempts === 'number' ? d.failedAttempts : 0,
        lockoutRemainingSec: typeof d.lockoutRemainingSec === 'number' ? d.lockoutRemainingSec : 0,
        securityCode: String(d.securityCode || ''),
        updatedAt: d.updatedAt,
      });
      let alreadyUnlocked = false;
      try {
        alreadyUnlocked = sessionStorage.getItem('bnx_pin_unlocked') === '1';
      } catch {
        // ignore
      }
      if (hasPin && lockOnStart && !alreadyUnlocked) {
        setPinLocked(true);
      } else if (!hasPin) {
        setPinLocked(false);
      }
      if (d.isDeviceBanned) {
        setDeviceBanInfo({
          banned: true,
          reason: d.banReason || 'এই ডিভাইসটি অ্যাডমিন কর্তৃক নিষিদ্ধ করা হয়েছে।',
        });
      }
    } catch {
      // non-fatal
    }
  }, [deviceId]);

  const refreshActiveModels = useCallback(async () => {
    try {
      const cached = await getCachedValue<{
        models?: DetectedAiModel[];
        activeProviders?: AiProviderId[];
        activeProvider?: AiProviderId | null;
        activeModel?: string;
        updatedAt?: string;
      }>('active_models_v1');
      if (cached && Array.isArray(cached.models) && cached.models.length > 0) {
        setActiveModels(cached.models);
        if (Array.isArray(cached.activeProviders)) {
          setActiveProviders({
            activeProviders: cached.activeProviders,
            models: cached.models,
            activeProvider: cached.activeProvider ?? null,
            activeModel: cached.activeModel || '',
            updatedAt: cached.updatedAt || new Date().toISOString(),
          });
        }
      }

      const r = await fetch('/api/ai/active-models');
      if (!r.ok) return;
      const d = (await r.json()) as {
        models?: DetectedAiModel[];
        activeProviders?: AiProviderId[];
        activeProvider?: AiProviderId | null;
        activeModel?: string;
        updatedAt?: string;
      };
      const modelsList = Array.isArray(d.models) ? d.models : [];
      setActiveModels(modelsList);
      await setCachedValue('active_models_v1', d, 3 * 60 * 1000);
      if (Array.isArray(d.activeProviders)) {
        setActiveProviders({
          activeProviders: d.activeProviders,
          models: modelsList,
          activeProvider: d.activeProvider ?? null,
          activeModel: d.activeModel || '',
          updatedAt: d.updatedAt || new Date().toISOString(),
        });
      }
      if (modelsList.length > 0) {
        setState((prev) => {
          // STRICT MODEL LOCK: never reset or downgrade a user-locked or explicitly chosen model on refresh/tab switch
          if (prev.modelLocked && prev.selectedModel && prev.selectedModel.trim().length > 0) {
            return prev;
          }
          const curProvider = getProviderForModelId(prev.selectedModel, modelsList);
          const providerActive =
            !Array.isArray(d.activeProviders) || d.activeProviders.includes(curProvider);
          const modelExists = modelsList.some((m) => m.id === prev.selectedModel);
          if (providerActive && modelExists) return prev;
          return { ...prev, selectedModel: modelsList[0].id };
        });
      }
    } catch {
      // non-fatal
    }
  }, []);

  const handleDiscardMediaTurn = useCallback(
    (turn: ChatTurn) => {
      setVanishingTurnIds((prev) => {
        const next = new Set(prev);
        next.add(turn.id);
        return next;
      });
      purgeTempMediaEntry(turn.id);
      window.setTimeout(() => {
        setState((prev) => ({
          ...prev,
          turns: prev.turns.filter((t) => t.id !== turn.id),
        }));
        setVanishingTurnIds((prev) => {
          const next = new Set(prev);
          next.delete(turn.id);
          return next;
        });
        showToast('মিডিয়া ও চ্যাট বাবল পরিষ্কার করা হয়েছে');
      }, 520);
    },
    [showToast]
  );

  useEffect(() => {
    purgeExpiredTempMedia();
    const ttlCleanupTimer = window.setInterval(() => {
      purgeExpiredTempMedia();
    }, 30 * 60 * 1000);
    setIntegrityReport(verifyAppIntegrity());
    const unsubIntegrity = subscribeIntegrityStatus((rep) => {
      setIntegrityReport(rep);
    });
    void refreshSecurityStatus();
    void refreshActiveModels();
    fetch('/api/app-config/visibility')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.visibility && typeof data.visibility === 'object') {
          setState((prev) => ({
            ...prev,
            uiVisibility: {
              ...DEFAULT_VISIBILITY_CONFIG,
              ...prev.uiVisibility,
              ...data.visibility,
            },
          }));
        }
      })
      .catch(() => {});
    fetch('/api/github/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setGithubReady(Boolean(data.hasToken && data.ready));
          if (typeof data.centralRepo === 'string' && data.centralRepo.trim()) {
            setCentralGithubRepo(data.centralRepo.trim());
          }
        }
      })
      .catch(() => {});
    const stopOllamaMonitor = startOllamaAutoMonitor(() => {
      void refreshActiveModels();
    });
    const timersMap = apkPollTimersRef.current;
    return () => {
      stopOllamaMonitor();
      unsubIntegrity();
      window.clearInterval(ttlCleanupTimer);
      Object.values(timersMap).forEach((tid) => window.clearInterval(tid));
      micWantedRef.current = false;
      if (micRestartTimerRef.current) window.clearTimeout(micRestartTimerRef.current);
      if (speechRecRef.current) {
        try {
          speechRecRef.current.abort();
        } catch {
          // ignore
        }
      }
      if (ttsSpeakDelayRef.current) window.clearTimeout(ttsSpeakDelayRef.current);
      if (ttsKeepAliveRef.current) window.clearInterval(ttsKeepAliveRef.current);
    };
  }, [refreshActiveModels, refreshSecurityStatus]);

  useEffect(() => {
    const applySharePayload = (rawPayload: PendingSharePayload | string | null | undefined) => {
      if (!rawPayload) return;
      let parsed: PendingSharePayload | null = null;
      if (typeof rawPayload === 'string') {
        try {
          parsed = JSON.parse(rawPayload) as PendingSharePayload;
        } catch {
          return;
        }
      } else {
        parsed = rawPayload;
      }
      if (!parsed) return;
      const sharedText = [parsed.subject, parsed.text].filter(Boolean).join('\n').trim();
      const sharedImages: ImageAttachment[] = Array.isArray(parsed.images)
        ? parsed.images
            .filter((img) => typeof img?.dataUrl === 'string' && img.dataUrl.startsWith('data:image/'))
            .slice(0, 4)
            .map((img, idx) => {
              const url = img.dataUrl!;
              const comma = url.indexOf(',');
              return {
                id: `share_${Date.now()}_${idx}`,
                name: img.name || `shared_${idx + 1}.jpg`,
                mimeType: img.mimeType || 'image/jpeg',
                dataUrl: url,
                base64: comma >= 0 ? url.slice(comma + 1) : url,
              };
            })
        : [];
      if (!sharedText && sharedImages.length === 0) return;

      setState((prev) => ({ ...prev, view: 'chat' }));
      if (sharedText) {
        setPrompt((prev) => (prev ? `${prev}\n\n${sharedText}` : sharedText));
      }
      if (sharedImages.length > 0) {
        setComposerImages((prev) => [...prev, ...sharedImages].slice(0, 4));
      }
      showToast(
        sharedImages.length > 0
          ? `অন্য অ্যাপ থেকে ${sharedImages.length}টি ছবি চ্যাটে যুক্ত হয়েছে`
          : 'অন্য অ্যাপ থেকে শেয়ার করা টেক্সট চ্যাটে যুক্ত হয়েছে'
      );
    };

    const checkPendingNativeShare = () => {
      try {
        const raw = getBnxNative()?.consumePendingSharePayload?.();
        if (raw && raw !== '{}') applySharePayload(raw);
      } catch {
        // ignore
      }
    };

    const onNativeShare = (ev: Event) => {
      const detail = (ev as CustomEvent<PendingSharePayload | string>).detail;
      applySharePayload(detail);
    };

    const onNativeVoiceCmd = (ev: Event) => {
      let autoListen = true;
      try {
        const raw = (ev as CustomEvent<string | { autoListen?: boolean }>).detail;
        if (typeof raw === 'string' && raw.trim()) {
          const parsed = JSON.parse(raw) as { autoListen?: boolean };
          if (typeof parsed.autoListen === 'boolean') autoListen = parsed.autoListen;
        } else if (raw && typeof raw === 'object' && typeof raw.autoListen === 'boolean') {
          autoListen = raw.autoListen;
        }
      } catch {
        // default autoListen true
      }
      setState((prev) => ({ ...prev, view: 'chat', ttsEnabled: true }));
      setSpeakerMuted(false);
      setLiveVoiceChat(true);
      if (autoListen && !micWantedRef.current) {
        window.setTimeout(() => {
          void restartMicRef.current();
        }, 120);
      }
      showToast(
        autoListen
          ? 'Double-Tap Voice Command চালু হয়েছে — কথা বলুন…'
          : 'Floating Voice Command চালু হয়েছে'
      );
    };

    checkPendingNativeShare();
    window.addEventListener('focus', checkPendingNativeShare);
    window.addEventListener('bnx-native-share', onNativeShare);
    window.addEventListener('bnx-native-voice-command', onNativeVoiceCmd);
    return () => {
      window.removeEventListener('focus', checkPendingNativeShare);
      window.removeEventListener('bnx-native-share', onNativeShare);
      window.removeEventListener('bnx-native-voice-command', onNativeVoiceCmd);
    };
  }, [showToast]);

  // Live RAM / Thermal / Model telemetry ONLY when Offline Chat Mode is ON + instant cleanup on exit
  useEffect(() => {
    if (!offlineChatMode) {
      setDeviceTelemetry(null);
      unloadLocalModelMemory();
      return;
    }

    const syncTelemetry = () => {
      const snap = readDeviceTelemetry();
      setDeviceTelemetry(snap);
      if (snap.modelLoaded && (snap.thermalStatus === 'Hot' || snap.ramPercent >= 92 || snap.lowMemory)) {
        unloadLocalModelMemory();
        showToast(
          snap.thermalStatus === 'Hot'
            ? 'Device Hot detected — Offline model auto-paused & RAM freed for safety.'
            : 'Critical RAM detected — Offline model auto-unloaded to prevent crash.'
        );
      }
    };

    syncTelemetry();
    const pollId = window.setInterval(syncTelemetry, 2500);
    const onUnload = () => {
      unloadLocalModelMemory();
    };
    window.addEventListener('pagehide', onUnload);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.clearInterval(pollId);
      window.removeEventListener('pagehide', onUnload);
      window.removeEventListener('beforeunload', onUnload);
      unloadLocalModelMemory();
    };
  }, [offlineChatMode, showToast]);

  useEffect(() => {
    const applyTheme = () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const isDark = state.theme === 'dark' || (state.theme === 'system' && prefersDark);
      document.documentElement.classList.toggle('dark', isDark);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', isDark ? '#070B14' : '#F8FAFC');
    };
    applyTheme();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', applyTheme);
    return () => mq.removeEventListener('change', applyTheme);
  }, [state.theme]);

  const currentUserRecord: UserRecord | null = useMemo(() => {
    const sess = state.sessionUser;
    if (!sess) return null;
    const emailLower = (sess.email || '').toLowerCase();
    const found = state.users.find(
      (u) => u.uid === sess.uid || (emailLower && u.email.toLowerCase() === emailLower)
    );
    const shouldBeAdmin =
      ADMIN_UIDS.includes(sess.uid) || emailLower === OWNER_EMAIL.toLowerCase();
    if (found) {
      return {
        ...found,
        role: shouldBeAdmin ? 'ADMIN' : found.role === 'ADMIN' ? 'USER' : found.role,
        features: { ...DEFAULT_FEATURE_ACCESS, ...(found.features || {}) },
      };
    }
    return {
      uid: sess.uid,
      displayName: sess.displayName || emailLower.split('@')[0] || 'Creator',
      email: sess.email,
      role: shouldBeAdmin ? 'ADMIN' : 'USER',
      banned: false,
      dailyLimit: shouldBeAdmin ? 9999 : state.freeDailyLimit,
      dailyCount: 0,
      lastDate: todayStr(),
      balance: shouldBeAdmin ? 99999 : 500,
      features: { ...DEFAULT_FEATURE_ACCESS },
    };
  }, [state.sessionUser, state.users, state.freeDailyLimit]);

  const isAdmin =
    Boolean(currentUserRecord) &&
    (ADMIN_UIDS.includes(currentUserRecord!.uid) ||
      currentUserRecord!.email.toLowerCase() === OWNER_EMAIL.toLowerCase());
  const isAdminUidSession =
    isAdmin ||
    Boolean(firebaseUid && ADMIN_UIDS.includes(firebaseUid)) ||
    Boolean(state.sessionUser && ADMIN_UIDS.includes(state.sessionUser.uid));
  const isPro = isProActiveForUser(currentUserRecord) || isAdmin;
  const userFeatures: UserFeatureAccess = {
    ...DEFAULT_FEATURE_ACCESS,
    ...(currentUserRecord?.features || {}),
    ...(isAdmin
      ? { developer: true, aiCommand: true, aiApp: true, displayOver: true, linuxAi: true }
      : {}),
  };
  const currentUserBanned =
    Boolean(currentUserRecord?.banned) ||
    Boolean(deviceBanInfo?.banned) ||
    (!isAdmin && state.bannedDevices.some((b) => b.deviceId === deviceId));
  const canAccessLinuxAi =
    isAdmin || (Boolean(userFeatures.developer) && Boolean(userFeatures.linuxAi) && !currentUserBanned);

  // Immediately disable & bypass all integrity, DOM tampering, and external script checks for Admin UID
  useEffect(() => {
    const nextStatus = setIntegrityAdminBypass(isAdminUidSession);
    setIntegrityReport(nextStatus);
  }, [isAdminUidSession]);

  useEffect(() => {
    if (state.view === 'linux' && !canAccessLinuxAi) {
      setState((prev) => ({ ...prev, view: 'chat' }));
    }
  }, [state.view, canAccessLinuxAi]);

  const unreadInboxCount = useMemo(() => {
    if (!currentUserRecord) return 0;
    const uid = currentUserRecord.uid;
    const emailLower = currentUserRecord.email.toLowerCase();
    if (isAdmin) {
      const openReports = state.mails.filter((m) => m.type === 'report' && !m.resolved).length;
      const openAlerts = state.alerts.filter((a) => !a.resolved).length;
      return openReports + openAlerts;
    }
    return state.mails.filter(
      (m) =>
        (m.type === 'broadcast' ||
          (m.type === 'direct' &&
            (m.recipientUid === uid || m.recipientEmail.toLowerCase() === emailLower))) &&
        !m.readByUids.includes(uid)
    ).length;
  }, [currentUserRecord, isAdmin, state.alerts, state.mails]);

  const activeProfile: StudioProfile = useMemo(() => {
    const custom = state.customProfiles.find((p) => p.enabled && p.id === state.activeProfile);
    if (custom) return custom;
    return BUILTIN_PROFILES[0];
  }, [state.customProfiles, state.activeProfile]);

  const updateState = useCallback((updater: (prev: StudioState) => StudioState) => {
    setState((prev) => {
      const next = updater(prev);
      latestStateRef.current = next;
      return next;
    });
  }, []);

  const syncLoggedInUser = useCallback((userObj: SessionUser, remember: boolean) => {
    setState((prev) => {
      const emailLower = userObj.email.toLowerCase();
      const shouldBeAdmin =
        ADMIN_UIDS.includes(userObj.uid) || emailLower === OWNER_EMAIL.toLowerCase();
      if (shouldBeAdmin) {
        setIntegrityAdminBypass(true);
      }
      const existing = prev.users.find(
        (u) => u.uid === userObj.uid || u.email.toLowerCase() === emailLower
      );
      let nextUsers = prev.users;
      if (!existing) {
        nextUsers = [
          ...prev.users,
          {
            uid: userObj.uid,
            displayName: userObj.displayName,
            email: userObj.email,
            photoURL: userObj.photoURL || '',
            role: shouldBeAdmin ? 'ADMIN' : 'USER',
            banned: false,
            dailyLimit: shouldBeAdmin ? 9999 : prev.freeDailyLimit,
            dailyCount: 0,
            lastDate: todayStr(),
            balance: shouldBeAdmin ? 99999 : 500,
            features: { ...DEFAULT_FEATURE_ACCESS },
          },
        ];
      } else {
        nextUsers = prev.users.map((u) => {
          if (u.uid !== existing.uid) return u;
          const resetCount = u.lastDate !== todayStr() ? 0 : u.dailyCount;
          return {
            ...u,
            photoURL: userObj.photoURL || u.photoURL || '',
            role: shouldBeAdmin ? 'ADMIN' : u.role === 'ADMIN' ? 'USER' : u.role,
            dailyCount: resetCount,
            lastDate: todayStr(),
          };
        });
      }
      return {
        ...prev,
        remember,
        sessionUser: userObj,
        users: nextUsers,
      };
    });
  }, []);

  useEffect(() => {
    const unsub = subscribeFirebaseAuth((fbUser) => {
      setFirebaseAuthReady(true);
      if (fbUser) {
        setFirebaseUid(fbUser.uid);
        const emailLower = (fbUser.email || '').toLowerCase();
        const displayName = fbUser.displayName || emailLower.split('@')[0] || 'Creator';
        const photoURL = fbUser.photoURL || '';
        const isAdm =
          ADMIN_UIDS.includes(fbUser.uid) || emailLower === OWNER_EMAIL.toLowerCase();
        syncLoggedInUser({ uid: fbUser.uid, email: emailLower, displayName, photoURL }, state.remember);
        void (async () => {
          try {
            const prof = await ensureUserProfileDoc(fbUser, todayStr(), state.freeDailyLimit, deviceId);
            if (prof) {
              setState((prev) => ({
                ...prev,
                users: prev.users.some((u) => u.uid === prof.uid)
                  ? prev.users.map((u) => (u.uid === prof.uid ? { ...u, ...prof } : u))
                  : [...prev.users, prof],
              }));
            }
            const [cloudProjects, cloudMails, cloudTxs, cloudBannedDevs] = await Promise.all([
              listUserSavedProjects(fbUser.uid),
              listAccessibleMails(fbUser.uid, isAdm),
              listUserTransactions(fbUser.uid),
              isAdm ? adminListBannedDevices() : Promise.resolve([]),
            ]);
            setState((prev) => {
              const seenProj = new Set(prev.history.map((h) => h.id));
              const mergedHistory = [
                ...cloudProjects.filter((p) => !seenProj.has(p.id)),
                ...prev.history,
              ].slice(0, 60);

              const mailMap = new Map(prev.mails.map((m) => [m.id, m]));
              for (const cm of cloudMails) {
                mailMap.set(cm.id, cm);
              }
              const txMap = new Map(prev.transactions.map((t) => [t.id, t]));
              for (const ct of cloudTxs) txMap.set(ct.id, ct);

              return {
                ...prev,
                history: mergedHistory,
                mails: Array.from(mailMap.values()).slice(0, 80),
                transactions: Array.from(txMap.values()).slice(0, 120),
                bannedDevices: isAdm && cloudBannedDevs.length > 0 ? cloudBannedDevs : prev.bannedDevices,
              };
            });
          } catch {
            // non-fatal
          }
        })();
      } else {
        setFirebaseUid(null);
      }
    });
    return unsub;
  }, [deviceId, syncLoggedInUser]);

  useEffect(() => {
    if (!firebaseAuthReady || !firebaseUid) return;
    const unsub = subscribeBannedDevice(deviceId, (banned, reason) => {
      setDeviceBanInfo(banned ? { banned: true, reason: reason || 'Device banned' } : null);
    });
    return unsub;
  }, [deviceId, firebaseAuthReady, firebaseUid]);

  useEffect(() => {
    if (!firebaseAuthReady || !firebaseUid) return;
    const unsub = subscribeUserProfile(firebaseUid, todayStr(), state.freeDailyLimit, (prof) => {
      setState((prev) => ({
        ...prev,
        users: prev.users.some((u) => u.uid === prof.uid)
          ? prev.users.map((u) => (u.uid === prof.uid ? { ...u, ...prof } : u))
          : [...prev.users, prof],
      }));
    });
    return unsub;
  }, [firebaseAuthReady, firebaseUid, state.freeDailyLimit]);

  useEffect(() => {
    if (!firebaseAuthReady || !firebaseUid) return;
    const unsub = subscribeGlobalAppConfig(
      (cfg) => {
        setState((prev) => ({
          ...prev,
          selectedModel: cfg.selectedModel || prev.selectedModel,
          githubRepo: typeof cfg.githubRepo === 'string' ? cfg.githubRepo : prev.githubRepo,
          maintenanceMode:
            typeof cfg.maintenanceMode === 'boolean' ? cfg.maintenanceMode : prev.maintenanceMode,
          freeDailyLimit:
            typeof cfg.freeDailyLimit === 'number' ? cfg.freeDailyLimit : prev.freeDailyLimit,
          announcement: typeof cfg.announcement === 'string' ? cfg.announcement : prev.announcement,
          taskModels: {
            coding: cfg.taskCodingModel || prev.taskModels.coding,
            apk: cfg.taskApkModel || prev.taskModels.apk,
            image: cfg.taskImageModel || prev.taskModels.image,
            videoAudio: cfg.taskMediaModel || prev.taskModels.videoAudio,
            chat: cfg.taskChatModel || prev.taskModels.chat,
          },
          watermark: {
            enabled:
              typeof cfg.watermarkEnabled === 'boolean'
                ? cfg.watermarkEnabled
                : prev.watermark.enabled,
            text: cfg.watermarkText || prev.watermark.text,
            opacity:
              typeof cfg.watermarkOpacity === 'number'
                ? cfg.watermarkOpacity
                : prev.watermark.opacity,
            lockTamper:
              typeof cfg.watermarkLock === 'boolean'
                ? cfg.watermarkLock
                : prev.watermark.lockTamper,
          },
          uiVisibility:
            cfg.uiVisibility && typeof cfg.uiVisibility === 'object'
              ? {
                  ...DEFAULT_VISIBILITY_CONFIG,
                  ...prev.uiVisibility,
                  ...cfg.uiVisibility,
                }
              : prev.uiVisibility,
          packagePrices:
            cfg.packagePrices && typeof cfg.packagePrices === 'object'
              ? {
                  ...(prev.packagePrices || {}),
                  ...cfg.packagePrices,
                }
              : prev.packagePrices,
          paymentGateway:
            cfg.paymentGateway && typeof cfg.paymentGateway === 'object'
              ? {
                  ...DEFAULT_PAYMENT_GATEWAY,
                  ...(prev.paymentGateway || {}),
                  ...cfg.paymentGateway,
                }
              : prev.paymentGateway,
          socialLinks:
            cfg.socialLinks && typeof cfg.socialLinks === 'object'
              ? {
                  ...DEFAULT_SOCIAL_LINKS,
                  ...(prev.socialLinks || {}),
                  ...cfg.socialLinks,
                }
              : prev.socialLinks,
          otaUpdate:
            cfg.otaUpdate && typeof cfg.otaUpdate === 'object'
              ? {
                  ...DEFAULT_OTA_UPDATE,
                  ...(prev.otaUpdate || {}),
                  ...cfg.otaUpdate,
                }
              : prev.otaUpdate,
        }));
      },
      () => {
        // Non-fatal
      }
    );
    return unsub;
  }, [firebaseAuthReady, firebaseUid]);

  useEffect(() => {
    if (!firebaseAuthReady || !firebaseUid) return;
    const unsub = subscribeAccessibleMails(
      firebaseUid,
      isAdmin,
      (cloudMails) => {
        setState((prev) => {
          const mailMap = new Map(prev.mails.map((m) => [m.id, m]));
          for (const cm of cloudMails) {
            mailMap.set(cm.id, cm);
          }
          return {
            ...prev,
            mails: Array.from(mailMap.values()).slice(0, 80),
          };
        });
      },
      () => {
        // Non-fatal
      }
    );
    return unsub;
  }, [firebaseAuthReady, firebaseUid, isAdmin]);

  const handleGoogleLogin = async () => {
    const fbUser = await signInWithGooglePopup();
    const emailLower = (fbUser.email || '').toLowerCase();
    const displayName = fbUser.displayName || emailLower.split('@')[0] || 'Creator';
    const photoURL = fbUser.photoURL || '';
    if (ADMIN_UIDS.includes(fbUser.uid) || emailLower === OWNER_EMAIL.toLowerCase()) {
      setIntegrityReport(setIntegrityAdminBypass(true));
    }
    syncLoggedInUser({ uid: fbUser.uid, email: emailLower, displayName, photoURL }, state.remember);
    showToast(`স্বাগতম, ${displayName}`);
  };

  const handleSyncGlobalConfig = useCallback(
    async (override?: Partial<StudioState>): Promise<boolean> => {
      if (!auth.currentUser) {
        showToast('Firebase সিঙ্ক করতে Google দিয়ে লগইন করুন।');
        return false;
      }
      const cur = latestStateRef.current;
      const nextSelectedModel = override?.selectedModel ?? cur.selectedModel;
      const nextGithubRepo = override?.githubRepo ?? cur.githubRepo;
      const nextMaintenance = override?.maintenanceMode ?? cur.maintenanceMode;
      const nextFreeLim = override?.freeDailyLimit ?? cur.freeDailyLimit;
      const nextAnn = override?.announcement ?? cur.announcement;
      const nextTasks = override?.taskModels ?? cur.taskModels;
      const nextWm = override?.watermark ?? cur.watermark;
      const nextVis = override?.uiVisibility ?? cur.uiVisibility;
      const nextPrices = override?.packagePrices ?? cur.packagePrices;
      const nextGateway = override?.paymentGateway ?? cur.paymentGateway;
      const nextSocial = override?.socialLinks ?? cur.socialLinks;
      const nextOta = override?.otaUpdate ?? cur.otaUpdate;
      const nextSpeed = override?.speed ?? cur.speed;
      try {
        await saveGlobalAppConfig({
          selectedModel: nextSelectedModel,
          thinkingLevel: SPEED_CONFIG[nextSpeed].thinkingLevel,
          githubRepo: nextGithubRepo,
          maintenanceMode: nextMaintenance,
          freeDailyLimit: nextFreeLim,
          announcement: nextAnn,
          taskCodingModel: nextTasks.coding,
          taskApkModel: nextTasks.apk,
          taskImageModel: nextTasks.image,
          taskMediaModel: nextTasks.videoAudio,
          taskChatModel: nextTasks.chat,
          watermarkEnabled: nextWm.enabled,
          watermarkText: nextWm.text,
          watermarkOpacity: nextWm.opacity,
          watermarkLock: nextWm.lockTamper,
          uiVisibility: nextVis,
          packagePrices: nextPrices,
          paymentGateway: nextGateway,
          socialLinks: nextSocial,
          otaUpdate: nextOta,
        });
        showToast('অ্যাডমিন কনফিগ Firebase-এ সেভ হয়েছে');
        return true;
      } catch (err: unknown) {
        showToast(
          err instanceof Error && err.message.includes('PERMISSION_DENIED')
            ? 'Firebase Rules-এ অ্যাডমিন রাইট পারমিশন দিন।'
            : 'Firebase সিঙ্ক ব্যর্থ হয়েছে।'
        );
        return false;
      }
    },
    [showToast]
  );

  const handleSyncUsersFromFirebase = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const cloudUsers = await adminListAllUsers();
      if (cloudUsers.length > 0) {
        setState((prev) => {
          const map = new Map(prev.users.map((u) => [u.uid, u]));
          for (const cu of cloudUsers) {
            map.set(cu.uid, cu);
          }
          return { ...prev, users: Array.from(map.values()) };
        });
      }
      showToast(`${cloudUsers.length} জন ইউজার Firebase থেকে সিঙ্ক হয়েছে`);
    } catch {
      showToast('Firebase থেকে ইউজার লোড করা যায়নি।');
    }
  }, [showToast]);

  const handleAdminUpdateUserInFirebase = useCallback(
    async (
      targetUid: string,
      patch: {
        role?: 'USER' | 'PRO';
        isPro?: boolean;
        banned?: boolean;
        isBanned?: boolean;
        dailyLimit?: number;
        balance?: number;
        proExpiresAt?: string;
        proExpiryDate?: string;
        boundDeviceId?: string;
        deviceLockEnabled?: boolean;
        recoveryEmail?: string;
        recoveryPhone?: string;
        recoveryEmailVerified?: boolean;
        recoveryPhoneVerified?: boolean;
        features?: Partial<UserFeatureAccess>;
      }
    ) => {
      if (!auth.currentUser) return;
      try {
        await adminUpdateUserAccess(targetUid, {
          ...patch,
          ...(patch.role && !patch.dailyLimit
            ? { dailyLimit: patch.role === 'PRO' ? 500 : state.freeDailyLimit }
            : {}),
        });
      } catch {
        // non-fatal
      }
    },
    [state.freeDailyLimit]
  );

  const handleAddUserTransaction = useCallback(
    async (params: {
      uid: string;
      type: TransactionRecord['type'];
      amount: number;
      note: string;
      proExpiresAt?: string;
    }) => {
      if (!currentUserRecord) return;
      const targetUser = state.users.find((u) => u.uid === params.uid);
      const currBal = targetUser?.balance ?? 500;
      const res = await fetch('/api/admin/transaction-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminEmail: currentUserRecord.email,
          adminUid: currentUserRecord.uid,
          targetUid: params.uid,
          type: params.type,
          amount: params.amount,
          currentBalance: currBal,
          note: params.note,
          proExpiresAt: params.proExpiresAt || '',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'ট্রানজেকশন ব্যর্থ হয়েছে');
        return;
      }
      const tx: TransactionRecord = data.transaction;
      const expiryStr = String(data.nextProExpiryDate || data.nextProExpiresAt || '').trim();
      const grantsPro =
        Boolean(data.nextIsPro) ||
        data.nextRole === 'PRO' ||
        Boolean(expiryStr && expiryStr >= todayStr());
      const upgradedLimit = grantsPro ? Math.max(targetUser?.dailyLimit || 100, 500) : targetUser?.dailyLimit;
      setState((prev) => ({
        ...prev,
        transactions: [tx, ...prev.transactions].slice(0, 150),
        users: prev.users.map((u) =>
          u.uid === params.uid
            ? {
                ...u,
                balance: data.nextBalance,
                role: grantsPro && u.role !== 'ADMIN' ? 'PRO' : u.role,
                isPro: grantsPro ? true : u.isPro,
                dailyLimit: grantsPro ? Math.max(u.dailyLimit || 100, 500) : u.dailyLimit,
                proExpiresAt: expiryStr || u.proExpiresAt,
                proExpiryDate: expiryStr || u.proExpiryDate,
              }
            : u
        ),
      }));
      if (auth.currentUser) {
        void adminAddTransactionToFirestore(params.uid, tx).catch(() => {});
        void adminUpdateUserAccess(params.uid, {
          balance: data.nextBalance,
          ...(grantsPro ? { role: 'PRO', isPro: true, dailyLimit: upgradedLimit } : {}),
          ...(expiryStr ? { proExpiresAt: expiryStr, proExpiryDate: expiryStr } : {}),
        }).catch(() => {});
      }
      showToast(`ট্রানজেকশন রেকর্ড হয়েছে (নতুন ব্যালেন্স: ${data.nextBalance})`);
    },
    [currentUserRecord, showToast, state.users]
  );

  const handleBanDevice = useCallback(
    async (targetDeviceId: string, reason: string, targetUid?: string) => {
      if (!currentUserRecord) return;
      const res = await fetch('/api/security/ban-device', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminEmail: currentUserRecord.email,
          adminUid: currentUserRecord.uid,
          action: 'ban',
          deviceId: targetDeviceId,
          reason,
          targetUid: targetUid || '',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'ডিভাইস ব্যান ব্যর্থ হয়েছে');
        return;
      }
      const entry = data.entry;
      setState((prev) => ({
        ...prev,
        bannedDevices: data.devices || [entry, ...prev.bannedDevices],
      }));
      if (auth.currentUser && entry) {
        void adminBanDeviceInFirestore(entry).catch(() => {});
      }
      showToast(`Device ${targetDeviceId} নিষিদ্ধ করা হয়েছে`);
    },
    [currentUserRecord, showToast]
  );

  const handleUnbanDevice = useCallback(
    async (targetDeviceId: string) => {
      if (!currentUserRecord) return;
      const res = await fetch('/api/security/ban-device', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminEmail: currentUserRecord.email,
          adminUid: currentUserRecord.uid,
          action: 'unban',
          deviceId: targetDeviceId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'আনব্যান ব্যর্থ হয়েছে');
        return;
      }
      setState((prev) => ({
        ...prev,
        bannedDevices: data.devices || prev.bannedDevices.filter((d) => d.deviceId !== targetDeviceId),
      }));
      if (auth.currentUser) {
        void adminUnbanDeviceInFirestore(targetDeviceId).catch(() => {});
      }
      showToast(`Device ${targetDeviceId} আনব্যান হয়েছে`);
    },
    [currentUserRecord, showToast]
  );

  const handleSendUserReport = async (subject: string, body: string) => {
    if (!currentUserRecord) return;
    const mail: StudioMailItem = {
      id: `rep_${Date.now()}`,
      type: 'report',
      authorUid: currentUserRecord.uid,
      authorEmail: currentUserRecord.email,
      authorName: currentUserRecord.displayName,
      recipientUid: 'ADMIN',
      recipientEmail: OWNER_EMAIL,
      subject,
      body,
      readByUids: [currentUserRecord.uid],
      resolved: false,
      createdAt: new Date().toLocaleString(),
    };
    setState((prev) => ({
      ...prev,
      mails: [mail, ...prev.mails],
    }));
    if (auth.currentUser) {
      await submitMailToFirestore(mail).catch(() => {});
    }
    showToast('আপনার বার্তা Master Admin Mailbox-এ পাঠানো হয়েছে');
  };

  const handleSendAdminMail = async (params: {
    mode: 'broadcast' | 'direct';
    recipientUidOrEmail: string;
    subject: string;
    body: string;
  }) => {
    if (!currentUserRecord) return;
    let targetUid = 'ALL';
    let targetEmail = 'ALL';
    if (params.mode === 'direct') {
      const q = params.recipientUidOrEmail.trim().toLowerCase();
      const matched = state.users.find(
        (u) => u.uid.toLowerCase() === q || u.email.toLowerCase() === q
      );
      targetUid = matched ? matched.uid : params.recipientUidOrEmail.trim();
      targetEmail = matched ? matched.email : params.recipientUidOrEmail.trim();
    }
    const mail: StudioMailItem = {
      id: `msg_${Date.now()}`,
      type: params.mode === 'broadcast' ? 'broadcast' : 'direct',
      authorUid: currentUserRecord.uid,
      authorEmail: currentUserRecord.email,
      authorName: 'Master Admin',
      recipientUid: targetUid,
      recipientEmail: targetEmail,
      subject: params.subject,
      body: params.body,
      readByUids: [currentUserRecord.uid],
      createdAt: new Date().toLocaleString(),
    };
    setState((prev) => ({
      ...prev,
      mails: [mail, ...prev.mails],
    }));
    if (auth.currentUser) {
      await submitMailToFirestore(mail).catch(() => {});
    }
    showToast(
      params.mode === 'broadcast'
        ? 'সব ইউজারের ইনবক্সে বার্তা পাঠানো হয়েছে'
        : `${targetEmail} কে ডাইরেক্ট মেসেজ পাঠানো হয়েছে`
    );
  };

  const handleMarkMailRead = useCallback(
    (mailId: string) => {
      if (!currentUserRecord) return;
      const uid = currentUserRecord.uid;
      const target = state.mails.find((m) => m.id === mailId);
      if (!target || target.readByUids.includes(uid)) return;

      setState((prev) => ({
        ...prev,
        mails: prev.mails.map((m) =>
          m.id === mailId ? { ...m, readByUids: Array.from(new Set([...m.readByUids, uid])) } : m
        ),
      }));
      if (auth.currentUser) {
        void markMailReadInFirestore(mailId, uid, target.readByUids);
      }
    },
    [currentUserRecord, state.mails]
  );

  const handleResolveMail = async (mailId: string, resolved: boolean) => {
    setState((prev) => ({
      ...prev,
      mails: prev.mails.map((m) => (m.id === mailId ? { ...m, resolved } : m)),
    }));
    if (auth.currentUser) {
      await resolveMailInFirestore(mailId, resolved);
    }
  };

  const handleReplyMail = useCallback(
    async (mailId: string, text: string) => {
      if (!currentUserRecord || !text.trim()) return;
      const reply: MailReplyItem = {
        id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        mailId,
        authorUid: currentUserRecord.uid,
        authorName: isAdmin ? 'Master Admin' : currentUserRecord.displayName,
        authorRole: isAdmin ? 'ADMIN' : 'USER',
        text: text.trim(),
        createdAt: new Date().toLocaleString(),
      };
      setState((prev) => ({
        ...prev,
        mails: prev.mails.map((m) =>
          m.id === mailId
            ? {
                ...m,
                replies: [...(m.replies || []), reply],
              }
            : m
        ),
      }));
      if (auth.currentUser) {
        await addMailReplyToFirestore(mailId, reply).catch(() => {});
      }
      showToast('রিপ্লাই পাঠানো হয়েছে');
    },
    [currentUserRecord, isAdmin, showToast]
  );

  const handleRequestDeveloperAccess = useCallback(async () => {
    if (!currentUserRecord) return;
    const details = `${currentUserRecord.displayName} (${currentUserRecord.email} | UID: ${currentUserRecord.uid} | Device: ${deviceId}) requested Developer Option access.`;
    const mail: StudioMailItem = {
      id: `devreq_${Date.now()}`,
      type: 'report',
      authorUid: currentUserRecord.uid,
      authorEmail: currentUserRecord.email,
      authorName: currentUserRecord.displayName,
      recipientUid: 'ADMIN',
      recipientEmail: OWNER_EMAIL,
      subject: 'Developer Access Request',
      body: details,
      readByUids: [currentUserRecord.uid],
      resolved: false,
      createdAt: new Date().toLocaleString(),
    };
    setState((prev) => ({
      ...prev,
      mails: [mail, ...prev.mails],
      alerts: [
        {
          id: `al_dev_${Date.now()}`,
          action: 'Developer Option Request',
          details,
          time: new Date().toLocaleString(),
          resolved: false,
        },
        ...prev.alerts,
      ],
    }));
    if (auth.currentUser) {
      await Promise.all([
        submitMailToFirestore(mail).catch(() => {}),
        submitAlertToFirestore('Developer Option Request', details).catch(() => {}),
      ]);
    }
    showToast('Developer Access অনুরোধ মাস্টার অ্যাডমিনের কাছে পাঠানো হয়েছে');
  }, [currentUserRecord, deviceId, showToast]);

  const handleAuthSubmit = async (
    mode: 'login' | 'register',
    email: string,
    password: string
  ) => {
    const passHash = await sha256Hex(password);
    const existingAcc = state.localAccounts[email];
    const uid =
      email === OWNER_EMAIL.toLowerCase()
        ? ADMIN_UIDS[1]
        : existingAcc?.uid || `loc_${Date.now()}`;
    if (ADMIN_UIDS.includes(uid) || email === OWNER_EMAIL.toLowerCase()) {
      setIntegrityReport(setIntegrityAdminBypass(true));
    }
    const displayName = existingAcc?.displayName || email.split('@')[0] || 'Creator';

    if (mode === 'register') {
      if (existingAcc) throw new Error('Account already exists. Switch to Login.');
      setState((prev) => ({
        ...prev,
        localAccounts: {
          ...prev.localAccounts,
          [email]: { uid, email, passHash, displayName },
        },
      }));
    } else if (existingAcc) {
      if (existingAcc.passHash !== passHash) throw new Error('Incorrect password.');
    } else {
      setState((prev) => ({
        ...prev,
        localAccounts: {
          ...prev.localAccounts,
          [email]: { uid, email, passHash, displayName },
        },
      }));
    }

    syncLoggedInUser({ uid, email, displayName }, state.remember);
  };

  const handleRenameProfile = useCallback(
    async (newName: string) => {
      const clean = newName.trim().slice(0, 48);
      if (!clean || !currentUserRecord) return;
      setState((prev) => ({
        ...prev,
        sessionUser: prev.sessionUser
          ? { ...prev.sessionUser, displayName: clean }
          : prev.sessionUser,
        users: prev.users.map((u) =>
          u.uid === currentUserRecord.uid ? { ...u, displayName: clean } : u
        ),
      }));
      if (auth.currentUser && auth.currentUser.uid === currentUserRecord.uid) {
        await updateUserDisplayNameInFirestore(currentUserRecord.uid, clean).catch(() => {});
      }
      showToast(`প্রোফাইল নাম আপডেট হয়েছে: ${clean}`);
    },
    [currentUserRecord, showToast]
  );

  const handleForgotPassword = async (email: string) => {
    return sendFirebasePasswordReset(email);
  };

  const handleRequestNotifications = async () => {
    const native = getBnxNative();
    if (native?.requestNotifications) {
      native.requestNotifications();
      setNotifPerm('granted');
      showToast('Android নোটিফিকেশন পারমিশন চাওয়া হয়েছে');
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast('এই ব্রাউজারে সিস্টেম নোটিফিকেশন সাপোর্ট নেই।');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setNotifPerm(result);
      if (result === 'granted') {
        sendSystemNotification('BNX AI STUDIO', 'নোটিফিকেশন চালু হয়েছে।');
        showToast('সিস্টেম নোটিফিকেশন চালু হয়েছে');
      } else {
        showToast(`Notification permission: ${result}`);
      }
    } catch {
      showToast('নোটিফিকেশন পারমিশন দেওয়া যায়নি।');
    }
  };

  const handleRequestMicAccess = async () => {
    const native = getBnxNative();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (native?.startNativeSpeech) {
        setMicPerm('granted');
        return true;
      }
      showToast('মাইক্রোফোন API উপলব্ধ নয় — আপনি টাইপ করে লিখতে পারবেন।');
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      stream.getTracks().forEach((t) => t.stop());
      native?.configureVoiceAudioFocus?.(true);
      setMicPerm('granted');
      showToast('হাই-ক্লিয়ারিটি মাইক্রোফোন পারমিশন চালু হয়েছে');
      return true;
    } catch {
      setMicPerm('denied');
      showToast('মাইক্রোফোন অনুমোদিত হয়নি।');
      return false;
    }
  };

  const handleCopy = useCallback(
    (text: string) => {
      if (navigator.clipboard) {
        navigator.clipboard
          .writeText(text)
          .then(() => showToast('কপি করা হয়েছে'))
          .catch(() => showToast('কপি ব্যর্থ হয়েছে'));
      }
    },
    [showToast]
  );

  const growTextarea = (el: HTMLTextAreaElement) => {
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  };

  const saveProjectRecord = useCallback(
    (entry: SavedProject) => {
      setState((prev) => {
        const exists = prev.history.some((x) => x.id === entry.id);
        const nextHistory = exists
          ? prev.history.map((x) => (x.id === entry.id ? { ...x, ...entry } : x))
          : [entry, ...prev.history].slice(0, 60);
        return { ...prev, history: nextHistory };
      });
      if (auth.currentUser && currentUserRecord) {
        void saveUserProjectToFirestore(currentUserRecord.uid, entry).catch(() => {});
      }
    },
    [currentUserRecord]
  );

  const updateTurnApkBuild = useCallback(
    (turnId: string, updater: (prev?: TurnApkBuildState) => TurnApkBuildState) => {
      setState((prev) => ({
        ...prev,
        turns: prev.turns.map((t) =>
          t.id === turnId ? { ...t, apkBuild: updater(t.apkBuild) } : t
        ),
      }));
    },
    []
  );

  const stopTurnPolling = useCallback((turnId: string) => {
    const existing = apkPollTimersRef.current[turnId];
    if (existing) {
      window.clearInterval(existing);
      delete apkPollTimersRef.current[turnId];
    }
  }, []);

  const pollTurnApkRun = useCallback(
    (
      turnId: string,
      appName: string,
      triggeredAtIso: string,
      initialRepo?: string,
      snapshotMeta?: {
        appDir?: string;
        packageId: string;
        embeddedHtml?: string;
        prompt?: string;
        responseText?: string;
        initialFixAttempt?: number;
        autoFixHistory?: Array<{ attempt: number; diagnosis: string; at: string }>;
      }
    ) => {
      stopTurnPolling(turnId);
      let lockedRunId: number | undefined;
      let attempts = 0;
      let currentTriggeredMs = Date.parse(triggeredAtIso) || Date.now();
      let autoFixCount = snapshotMeta?.initialFixAttempt || 0;
      let isAutoHealingNow = false;
      const fixHistory: Array<{ attempt: number; diagnosis: string; at: string }> = [
        ...(snapshotMeta?.autoFixHistory || []),
      ];
      const adminParams =
        isAdmin && currentUserRecord
          ? `&adminEmail=${encodeURIComponent(currentUserRecord.email)}&adminUid=${encodeURIComponent(
              currentUserRecord.uid
            )}`
          : '';
      const repoParam = initialRepo ? `&repo=${encodeURIComponent(initialRepo)}` : '';

      const tick = async () => {
        if (isAutoHealingNow) return;
        attempts += 1;
        if (attempts > 90) {
          stopTurnPolling(turnId);
          updateTurnApkBuild(turnId, (prev) => ({
            ...(prev || { status: 'failed', appName, packageId: 'com.bnx.app' }),
            status: 'failed',
            error: 'বিল্ড সময়সীমা অতিক্রম করেছে — Live Log থেকে GitHub Actions দেখুন।',
          }));
          return;
        }

        try {
          if (!lockedRunId) {
            const runsRes = await fetch(`/api/github/runs?_=1${repoParam}${adminParams}`);
            if (!runsRes.ok) return;
            const runsData = (await runsRes.json()) as {
              runs?: Array<{
                id: number;
                htmlUrl: string;
                createdAt: string;
                commitMessage: string;
              }>;
            };
            const list = runsData.runs || [];
            const matched =
              list.find(
                (r) =>
                  r.commitMessage.toLowerCase().includes(appName.toLowerCase()) ||
                  Date.parse(r.createdAt) >= currentTriggeredMs - 30000
              ) || list[0];
            if (matched) {
              lockedRunId = matched.id;
              updateTurnApkBuild(turnId, (prev) => ({
                ...(prev || { status: 'building', appName, packageId: 'com.bnx.app' }),
                status: 'building',
                runId: matched.id,
                runHtmlUrl: matched.htmlUrl,
              }));
            } else {
              return;
            }
          }

          const detailsRes = await fetch(
            `/api/github/run-details?runId=${lockedRunId}&appName=${encodeURIComponent(
              appName
            )}${repoParam}${adminParams}`
          );
          if (!detailsRes.ok) return;
          const details = (await detailsRes.json()) as {
            runStatus: string;
            runConclusion: string | null;
            runHtmlUrl?: string;
            artifacts?: Array<{
              id: number;
              name: string;
              sizeBytes: number;
              expired: boolean;
              downloadUrl: string;
              installApkUrl?: string;
            }>;
            errorLogExcerpt?: string;
          };

          if (details.runStatus === 'completed') {
            if (details.runConclusion === 'success' && details.artifacts && details.artifacts.length > 0) {
              stopTurnPolling(turnId);
              const art = details.artifacts.find((a) => !a.expired) || details.artifacts[0];
              const installUrl = art.installApkUrl || art.downloadUrl;
              let finalElapsed = 0;

              updateTurnApkBuild(turnId, (prev) => {
                finalElapsed = prev?.startedAtMs
                  ? Math.max(1, Math.round((Date.now() - prev.startedAtMs) / 1000))
                  : 0;
                return {
                  ...(prev || { status: 'success', appName, packageId: 'com.bnx.app' }),
                  status: 'success',
                  elapsedSec: finalElapsed,
                  runHtmlUrl: details.runHtmlUrl || prev?.runHtmlUrl,
                  installUrl,
                  zipDownloadUrl: art.downloadUrl,
                  artifactSizeKb: Math.max(1, Math.round((art.sizeBytes || 0) / 1024)),
                  error: undefined,
                };
              });

              const extractedFiles = snapshotMeta?.responseText
                ? extractProjectFilesMap(snapshotMeta.responseText)
                : undefined;

              saveProjectRecord({
                id: activeResumedProject?.id || `app_${turnId}`,
                title: appName,
                category: 'apps',
                buildStatus: 'apk_built',
                prompt: snapshotMeta?.prompt || `${appName} (${snapshotMeta?.packageId || 'com.bnx.app'})`,
                res:
                  snapshotMeta?.responseText?.slice(0, 14000) ||
                  `Built APK: ${appName}\nPackage: ${snapshotMeta?.packageId || 'com.bnx.app'}\nGitHub Folder: ${snapshotMeta?.appDir || ''}`,
                model: state.taskModels.apk || state.selectedModel,
                profile: 'Cloud APK',
                ms: finalElapsed * 1000,
                at: new Date().toLocaleString(),
                appDir: snapshotMeta?.appDir,
                githubRepo: initialRepo,
                files: extractedFiles && Object.keys(extractedFiles).length > 0 ? extractedFiles : undefined,
                chatContext: snapshotMeta?.prompt
                  ? [
                      {
                        prompt: snapshotMeta.prompt,
                        response: (snapshotMeta.responseText || '').slice(0, 4000),
                      },
                    ]
                  : undefined,
                apkCfg: {
                  appName,
                  pkg: snapshotMeta?.packageId || 'com.bnx.app',
                  ver: state.apkCfg.ver,
                },
                embeddedHtml: snapshotMeta?.embeddedHtml,
                lastInstallUrl: installUrl,
                lastBuiltAt: new Date().toLocaleString(),
              });

              showToast(`${appName}.apk এখন ডাউনলোড ও সেভের জন্য প্রস্তুত!`);
              sendSystemNotification('APK Ready', `${appName}.apk সরাসরি চ্যাট থেকে সেভ করুন।`);
            } else if (autoFixCount < 3 && snapshotMeta?.appDir) {
              // Autonomous 3-Attempt Self-Healing CI/CD Loop
              isAutoHealingNow = true;
              const nextAttempt = autoFixCount + 1;
              autoFixCount = nextAttempt;
              updateTurnApkBuild(turnId, (prev) => ({
                ...(prev || { status: 'pushing', appName, packageId: snapshotMeta.packageId }),
                status: 'pushing',
                fixAttempt: nextAttempt,
                runHtmlUrl: details.runHtmlUrl || prev?.runHtmlUrl,
                errorLog: details.errorLogExcerpt || '',
                error: undefined,
              }));
              showToast(`Self-Healing: Attempt #${nextAttempt}/3 চলছে…`);

              try {
                const fixRes = await fetch('/api/github/auto-fix', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    ...(isAdmin && currentUserRecord
                      ? {
                          repo: initialRepo || state.githubRepo,
                          adminEmail: currentUserRecord.email,
                          adminUid: currentUserRecord.uid,
                        }
                      : {}),
                    appDir: snapshotMeta.appDir,
                    errorLog: details.errorLogExcerpt || '',
                    attempt: nextAttempt,
                  }),
                });
                const fixData = await fixRes.json();
                if (!fixRes.ok) throw new Error(fixData.error || `HTTP ${fixRes.status}`);

                fixHistory.push({
                  attempt: nextAttempt,
                  diagnosis: fixData.diagnosis || `Auto-Heal #${nextAttempt}`,
                  at: new Date().toLocaleTimeString(),
                });
                lockedRunId = undefined;
                attempts = 0;
                currentTriggeredMs = Date.now();
                updateTurnApkBuild(turnId, (prev) => ({
                  ...(prev || { status: 'building', appName, packageId: snapshotMeta.packageId }),
                  status: 'building',
                  fixAttempt: nextAttempt,
                  autoFixHistory: [...fixHistory],
                  error: undefined,
                }));
                showToast(`Auto-Heal #${nextAttempt}/3 পুশ হয়েছে — রিবিল্ড চলছে…`);
                isAutoHealingNow = false;
              } catch (fixErr: unknown) {
                isAutoHealingNow = false;
                stopTurnPolling(turnId);
                updateTurnApkBuild(turnId, (prev) => ({
                  ...(prev || { status: 'failed', appName, packageId: 'com.bnx.app' }),
                  status: 'failed',
                  fixAttempt: nextAttempt,
                  autoFixHistory: [...fixHistory],
                  runHtmlUrl: details.runHtmlUrl || prev?.runHtmlUrl,
                  error:
                    fixErr instanceof Error
                      ? fixErr.message
                      : 'অটো-হিলিং সম্পন্ন হয়নি — নিচে Retry চাপুন।',
                  errorLog: details.errorLogExcerpt || '',
                }));
              }
            } else {
              stopTurnPolling(turnId);
              updateTurnApkBuild(turnId, (prev) => ({
                ...(prev || { status: 'failed', appName, packageId: 'com.bnx.app' }),
                status: 'failed',
                runHtmlUrl: details.runHtmlUrl || prev?.runHtmlUrl,
                error:
                  details.runConclusion === 'success'
                    ? 'বিল্ড সম্পন্ন হয়েছে কিন্তু কোনো .apk ফাইল পাওয়া যায়নি।'
                    : '৩ বার অটো-ফিক্স চেষ্টার পরও বিল্ড ব্যর্থ হয়েছে — ম্যানুয়াল Retry বা Live Log দেখুন।',
                errorLog: details.errorLogExcerpt || '',
              }));
            }
          }
        } catch {
          // transient error
        }
      };

      void tick();
      apkPollTimersRef.current[turnId] = window.setInterval(() => {
        void tick();
      }, 4500);
    },
    [
      activeResumedProject?.id,
      currentUserRecord,
      isAdmin,
      saveProjectRecord,
      sendSystemNotification,
      showToast,
      state.apkCfg.ver,
      state.githubRepo,
      state.selectedModel,
      state.taskModels.apk,
      stopTurnPolling,
      updateTurnApkBuild,
    ]
  );

  const handleBuildTurnApk = useCallback(
    async (turn: ChatTurn) => {
      if (!userFeatures.apkBuild && !isAdmin) {
        showToast('অ্যাডমিন আপনার অ্যাকাউন্টের APK বিল্ড সুবিধা বন্ধ রেখেছেন।');
        return;
      }
      const meta = inferTurnApkMeta(turn, state.apkCfg.appName);
      const artifacts = extractArtifactsFromMarkdown(turn.response || '');
      const bundledHtml = bundleHtmlArtifacts(artifacts) || '';
      const existingFixAttempt = turn.apkBuild?.fixAttempt || 0;
      const startedAtMs = Date.now();
      const targetAppDir = turn.apkBuild?.appDir || activeResumedProject?.appDir || undefined;

      updateTurnApkBuild(turn.id, () => ({
        status: 'pushing',
        appName: meta.appName,
        packageId: meta.packageId,
        startedAtMs,
        elapsedSec: 0,
        fixAttempt: existingFixAttempt,
      }));

      try {
        const res = await fetch('/api/github/apk-build', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(isAdmin && currentUserRecord
              ? {
                  repo: state.githubRepo,
                  adminEmail: currentUserRecord.email,
                  adminUid: currentUserRecord.uid,
                }
              : {}),
            appName: meta.appName,
            packageId: meta.packageId,
            versionName: state.apkCfg.ver,
            versionCode: state.apkCfg.versionCode,
            targetSdk: Number(state.apkCfg.targetSdk) || 35,
            backendUrl: typeof window !== 'undefined' ? window.location.origin : '',
            defaultThinkingLevel: 'XHIGH',
            templateStyle: bundledHtml ? 'webview' : state.apkCfg.templateStyle,
            embeddedHtml: bundledHtml,
            projectNotes: `${state.projectNotes}\n\n[User Request]: ${turn.prompt}`,
            existingAppDir: targetAppDir,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

        setGithubReady(true);
        if (typeof data.repo === 'string' && data.repo.trim()) {
          setCentralGithubRepo(data.repo.trim());
        }
        updateTurnApkBuild(turn.id, (prev) => ({
          ...(prev || { appName: meta.appName, packageId: meta.packageId }),
          status: 'building',
          startedAtMs: prev?.startedAtMs || startedAtMs,
          repo: data.repo,
          appDir: data.appDir,
          workflowUrl: data.workflowUrl,
          error: undefined,
        }));
        showToast(`${meta.appName} GitHub Actions-এ বিল্ড শুরু হয়েছে…`);
        pollTurnApkRun(
          turn.id,
          data.appName || meta.appName,
          data.triggeredAt || new Date().toISOString(),
          data.repo,
          {
            appDir: data.appDir,
            packageId: meta.packageId,
            embeddedHtml: bundledHtml,
            prompt: turn.prompt,
            responseText: turn.response,
            initialFixAttempt: existingFixAttempt,
            autoFixHistory: turn.apkBuild?.autoFixHistory,
          }
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Cloud APK বিল্ড শুরু করা যায়নি।';
        updateTurnApkBuild(turn.id, (prev) => ({
          ...(prev || { appName: meta.appName, packageId: meta.packageId }),
          status: 'failed',
          error: msg,
        }));
        showToast(msg);
      }
    },
    [
      activeResumedProject?.appDir,
      currentUserRecord,
      isAdmin,
      pollTurnApkRun,
      showToast,
      state.apkCfg,
      state.githubRepo,
      state.projectNotes,
      updateTurnApkBuild,
      userFeatures.apkBuild,
    ]
  );

  const handleRetryTurnAutoFix = useCallback(
    async (turn: ChatTurn) => {
      if (!turn.apkBuild?.appDir) {
        void handleBuildTurnApk(turn);
        return;
      }
      const nextAttempt = (turn.apkBuild.fixAttempt || 0) + 1;
      const appName = turn.apkBuild.appName;
      updateTurnApkBuild(turn.id, (prev) => ({
        ...(prev || { appName, packageId: 'com.bnx.app' }),
        status: 'pushing',
        startedAtMs: Date.now(),
        fixAttempt: nextAttempt,
        error: undefined,
      }));
      try {
        const res = await fetch('/api/github/auto-fix', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(isAdmin && currentUserRecord
              ? {
                  repo: state.githubRepo,
                  adminEmail: currentUserRecord.email,
                  adminUid: currentUserRecord.uid,
                }
              : {}),
            appDir: turn.apkBuild.appDir,
            errorLog: turn.apkBuild.errorLog || '',
            attempt: nextAttempt,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

        updateTurnApkBuild(turn.id, (prev) => ({
          ...(prev || { appName, packageId: 'com.bnx.app' }),
          status: 'building',
          fixAttempt: nextAttempt,
        }));
        showToast(data.diagnosis || `Auto-Fix #${nextAttempt} পাঠানো হয়েছে…`);
        pollTurnApkRun(turn.id, appName, new Date().toISOString(), turn.apkBuild.repo, {
          appDir: turn.apkBuild.appDir,
          packageId: turn.apkBuild.packageId,
          prompt: turn.prompt,
          responseText: turn.response,
          initialFixAttempt: nextAttempt,
          autoFixHistory: turn.apkBuild.autoFixHistory,
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Auto-fix ব্যর্থ হয়েছে।';
        updateTurnApkBuild(turn.id, (prev) => ({
          ...(prev || { appName, packageId: 'com.bnx.app' }),
          status: 'failed',
          error: msg,
        }));
        showToast(msg);
      }
    },
    [
      currentUserRecord,
      handleBuildTurnApk,
      isAdmin,
      pollTurnApkRun,
      showToast,
      state.githubRepo,
      updateTurnApkBuild,
    ]
  );

  const handleSend = async (overridePrompt?: string, overrideImages?: ImageAttachment[]) => {
    if (busy || !currentUserRecord) return;
    if (!isAdmin && !integrityReport.ok) {
      showToast('অ্যাপ সিকিউরিটি ইন্টিগ্রিটি ট্যাম্পারিং শনাক্ত হয়েছে।');
      return;
    }
    if (currentUserBanned && !isAdmin) {
      showToast('আপনার অ্যাকাউন্ট বা ডিভাইসটি স্থগিত করা হয়েছে।');
      return;
    }
    if (state.maintenanceMode && !isAdmin) {
      showToast('অ্যাপটি সাময়িকভাবে বন্ধ/রক্ষণাবেক্ষণে রয়েছে।');
      return;
    }
    if (currentUserRecord.dailyCount >= currentUserRecord.dailyLimit) {
      showToast('দৈনিক ব্যবহারের সীমা শেষ হয়েছে।');
      return;
    }

    const effectiveImages =
      Array.isArray(overrideImages) && overrideImages.length > 0
        ? overrideImages
        : composerImages;
    const rawText = (overridePrompt ?? prompt).trim();
    const text =
      rawText ||
      (effectiveImages.length > 0
        ? 'এই ছবিটি বিশ্লেষণ করো এবং প্রয়োজনীয় সমাধান দাও।'
        : '');
    if (!text) return;

    // [NEW PUBLISHED] Dual-Mode Smart Display Lock: unlock pinned preview & smoothly scroll to active stream on new prompt
    if (previewHtml) {
      setPreviewHtml(null);
    }
    userScrolledUpRef.current = false;
    setShowScrollToBottom(false);
    window.setTimeout(() => {
      scrollAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 80);

    const isRefImageEditRequest =
      effectiveImages.length > 0 &&
      (isDirectImagePrompt(text) ||
        /\b(edit|swap|change\s*(?:face|outfit|background|dress|cloth)|preserve\s*face|face\s*preserve|retouch|restyle|portrait)\b|এডিট|বদল|মুখ|চেহারা|ড্রেস|ব্যাকগ্রাউন্ড/i.test(
          text
        ));
    // [NEW PUBLISHED] Smart Media Lifecycle Guard: pause if unsaved generated media exists before generating new media
    const wantsNewMedia = isVideoGenPrompt(text) || isRefImageEditRequest || (effectiveImages.length === 0 && isDirectImagePrompt(text));
    if (wantsNewMedia && !overridePrompt) {
      const existingMediaTurn = [...state.turns]
        .reverse()
        .find((t) => Boolean(t.generatedImageUrl || t.generatedVideoUrl));
      if (existingMediaTurn) {
        setPendingMediaPrompt({
          kind: isVideoGenPrompt(text) ? 'video' : 'photo',
          previousTurn: existingMediaTurn,
          nextPrompt: text,
          nextImages: effectiveImages.length > 0 ? effectiveImages : undefined,
        });
        return;
      }
    }

    // 1. Auto-route Owner / Creator / Admin Identity Q&A (zero API cost, zero exposed secrets)
    if (isOwnerIdentityPrompt(text)) {
      const turnId = `t_${Date.now()}`;
      if (!overridePrompt) {
        setPrompt('');
        if (textareaRef.current) textareaRef.current.style.height = 'auto';
      }
      setState((prev) => ({
        ...prev,
        view: 'chat',
        turns: [
          ...prev.turns,
          {
            id: turnId,
            prompt: text,
            response: OWNER_IDENTITY_PROFILE,
            model: 'bnx-identity-guard',
            profileName: 'BNX Official Identity',
            thinkingLevel: 'LOW',
            streaming: false,
            ms: 12,
            failed: false,
          },
        ],
      }));
      if (state.ttsEnabled) {
        handleSpeakText(turnId, OWNER_IDENTITY_PROFILE);
      }
      return;
    }

    // Enforce per-user feature permissions
    if (isDirectImagePrompt(text) && !userFeatures.photo && !isAdmin) {
      showToast('অ্যাডমিন আপনার অ্যাকাউন্টের ফটো জেনারেশন বন্ধ রেখেছেন।');
      return;
    }
    if (isVideoGenPrompt(text) && !userFeatures.video && !isAdmin) {
      showToast('অ্যাডমিন আপনার অ্যাকাউন্টের ভিডিও জেনারেশন বন্ধ রেখেছেন।');
      return;
    }
    if (isApkBuildPrompt(text) && !userFeatures.apkBuild && !isAdmin) {
      showToast('অ্যাডমিন আপনার অ্যাকাউন্টের APK বিল্ড সুবিধা বন্ধ রেখেছেন।');
      return;
    }
    if (isCodingPrompt(text) && !userFeatures.coding && !isAdmin) {
      showToast('অ্যাডমিন আপনার অ্যাকাউন্টের কোডিং সুবিধা বন্ধ রেখেছেন।');
      return;
    }

    const speedCfg = SPEED_CONFIG[state.speed];
    if (speedCfg.pro && !isPro) {
      setVipModalPendingSpeed(state.speed);
      return;
    }

    // 1.5 Dual-Mode A/B Detection & Admin Dual-Layer App/Command Automation
    const dualDetect = detectDualModeRequest(text);
    if (dualDetect.detected && dualDetect.mode === 'B') {
      const turnId = `t_auto_${Date.now()}`;
      if (!overridePrompt) {
        setPrompt('');
        if (textareaRef.current) textareaRef.current.style.height = 'auto';
      }

      const canAutomateApps =
        isAdmin || (userFeatures.developer && userFeatures.aiCommand && userFeatures.aiApp);
      const safety = validateSafeAutomationCommand(dualDetect.command);

      if (!canAutomateApps) {
        setState((prev) => ({
          ...prev,
          view: 'chat',
          turns: [
            ...prev.turns,
            {
              id: turnId,
              prompt: text,
              response:
                '⚠️ **Dual-Layer Permission Required:** **AI Command** এবং **AI App Control** চালু না থাকায় স্বয়ংক্রিয় অ্যাপ লঞ্চ ব্লক করা হয়েছে। মাস্টার অ্যাডমিনের কাছ থেকে Developer + AI Command + AI App পারমিশন নিন।',
              model: 'bnx-automation-guard',
              profileName: 'Automation Guard',
              thinkingLevel: 'LOW',
              streaming: false,
              ms: 10,
              failed: false,
              automationAction: {
                mode: 'B',
                targetApp: dualDetect.targetApp,
                command: dualDetect.command,
                status: 'blocked',
                reason: 'Master Admin-এর Dual-Layer Permission (AI Command + AI App) চালু নেই।',
              },
            },
          ],
        }));
        showToast('অটোমেশন চালাতে Admin AI Command & App পারমিশন প্রয়োজন।');
        return;
      }

      if (!safety.safe) {
        setState((prev) => ({
          ...prev,
          view: 'chat',
          turns: [
            ...prev.turns,
            {
              id: turnId,
              prompt: text,
              response: `🛡️ **Security Filter Blocked:** ${safety.reason || 'ক্ষতিকর কমান্ড অনুমোদিত নয়।'}`,
              model: 'bnx-safety-filter',
              profileName: 'Security Guard',
              thinkingLevel: 'LOW',
              streaming: false,
              ms: 8,
              failed: false,
              automationAction: {
                mode: 'B',
                targetApp: dualDetect.targetApp,
                command: dualDetect.command,
                status: 'blocked',
                reason: safety.reason || 'Destructive command blocked by safety filter.',
              },
            },
          ],
        }));
        showToast('সিকিউরিটি ফিল্টারে বিপজ্জনক কমান্ড ব্লক হয়েছে।');
        return;
      }

      const execRes = await executeAppAutomation(dualDetect.targetApp, dualDetect.command);
      setState((prev) => ({
        ...prev,
        view: 'chat',
        turns: [
          ...prev.turns,
          {
            id: turnId,
            prompt: text,
            response: `✅ **Mode B Automation (${dualDetect.targetApp}):**\n\n\`${dualDetect.command}\`\n\n${execRes.message}`,
            model: 'bnx-automation-bridge',
            profileName: 'Universal Automation',
            thinkingLevel: 'LOW',
            streaming: false,
            ms: 18,
            failed: false,
            automationAction: {
              mode: 'B',
              targetApp: dualDetect.targetApp,
              command: dualDetect.command,
              status: execRes.ok ? 'executed' : 'ready',
            },
          },
        ],
      }));
      showToast(execRes.message);
      return;
    }

    // 2. Auto-routed AI Video Generation / Storyboard & Motion-Sync
    if (isVideoGenPrompt(text)) {
      const turnId = `t_${Date.now()}`;
      const videoModel = state.taskModels.videoAudio || 'gemini-omni-1.2-flash';
      if (!overridePrompt) {
        setPrompt('');
        if (textareaRef.current) textareaRef.current.style.height = 'auto';
      }
      setBusy(true);
      setState((prev) => ({
        ...prev,
        view: 'chat',
        turns: [
          ...prev.turns,
          {
            id: turnId,
            prompt: text,
            response: '',
            model: videoModel,
            profileName: 'Video Director AI',
            thinkingLevel: 'LOW',
            streaming: true,
            ms: 0,
            failed: false,
          },
        ],
      }));
      const t0 = performance.now();
      try {
        const res = await fetch('/api/ai/video-route', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: text,
            model: videoModel,
            durationSec: 8,
            aspectRatio: '16:9',
            filterEnabled: state.contentFilterEnabled !== false,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        const ms = data.ms || Math.round(performance.now() - t0);
        setState((prev) => ({
          ...prev,
          turns: prev.turns.map((t) =>
            t.id === turnId
              ? {
                  ...t,
                  streaming: false,
                  ms,
                  model: data.model || videoModel,
                  generatedVideoUrl: data.videoDataUrl || undefined,
                  response:
                    data.videoDataUrl
                      ? data.text || 'AI ভিডিও সফলভাবে তৈরি হয়েছে।'
                      : data.plan ||
                        data.text ||
                        'ভিডিও স্টোরিবোর্ড ও FFmpeg পাইপলাইন তৈরি হয়েছে — Media স্টুডিও থেকে এক্সপোর্ট করতে পারেন।',
                }
              : t
          ),
          users: prev.users.map((u) =>
            u.uid === currentUserRecord.uid
              ? {
                  ...u,
                  dailyCount: u.dailyCount + 1,
                  balance: Math.max(0, (u.balance ?? 500) - 2),
                  lastDate: todayStr(),
                }
              : u
          ),
        }));
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'ভিডিও পাইপলাইন তৈরি করা যায়নি।';
        setState((prev) => ({
          ...prev,
          turns: prev.turns.map((t) =>
            t.id === turnId ? { ...t, streaming: false, failed: true, response: msg } : t
          ),
        }));
      } finally {
        setBusy(false);
      }
      return;
    }

    // 3. Direct Image Generation & Face-Preserving Reference Image Editing from Chat
    const hasCustomImages = effectiveImages.length > 0;
    if ((!hasCustomImages && isDirectImagePrompt(text)) || isRefImageEditRequest) {
      const turnId = `t_${Date.now()}`;
      const imageModel = state.taskModels.image || 'gemini-3.1-flash-lite-image';
      if (!overridePrompt) {
        setPrompt('');
        setComposerImages([]);
        if (textareaRef.current) textareaRef.current.style.height = 'auto';
      }
      setBusy(true);
      setState((prev) => ({
        ...prev,
        view: 'chat',
        turns: [
          ...prev.turns,
          {
            id: turnId,
            prompt: text,
            response: '',
            model: imageModel,
            profileName: isRefImageEditRequest ? 'Face-Preserving Studio AI' : 'Photo Studio AI',
            thinkingLevel: 'MEDIUM',
            streaming: true,
            isGeneratingImage: true,
            ms: 0,
            failed: false,
          },
        ],
      }));

      const t0 = performance.now();
      const imgAbort = new AbortController();
      activeAbortRef.current = imgAbort;
      try {
        const preferHf =
          !isRefImageEditRequest &&
          (getProviderForModelId(state.selectedModel || imageModel, activeModels) === 'hf' ||
            Boolean(
              activeProviders?.activeProviders?.includes('hf') &&
                !activeProviders?.activeProviders?.includes('gemini')
            ));
        const primaryRef = isRefImageEditRequest ? effectiveImages[0] : undefined;
        const res = await fetch('/api/ai/generate-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: imgAbort.signal,
          body: JSON.stringify({
            prompt: text,
            aspectRatio: '1:1',
            model: imageModel,
            preferHf,
            referenceImageBase64: primaryRef?.base64 || '',
            referenceMimeType: primaryRef?.mimeType || 'image/png',
            filterEnabled: state.contentFilterEnabled !== false,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        // Post-process every generated image (including Flux / external fallbacks) with cyberpunk BNX AI STUDIO corner watermark
        const brandedImageUrl = await bakeWatermarkOnImageDataUrl(
          data.imageUrl,
          { enabled: true, text: 'BNX AI STUDIO', opacity: 0.9, lockTamper: false },
          state.sessionUser?.uid
        );
        registerTempMedia({
          id: turnId,
          kind: 'photo',
          prompt: text.slice(0, 120),
          createdAtMs: Date.now(),
          saved: false,
        });
        const ms = Math.round(performance.now() - t0);
        setState((prev) => ({
          ...prev,
          turns: prev.turns.map((t) =>
            t.id === turnId
              ? {
                  ...t,
                  streaming: false,
                  ms,
                  response: data.caption || '',
                  generatedImageUrl: brandedImageUrl,
                  model: data.model || imageModel,
                  activeProvider: String(data.model || '').toLowerCase().includes('flux') || String(data.model || '').toLowerCase().includes('hf')
                    ? 'hf'
                    : 'gemini',
                  fallbackUsed: Boolean(data.fallbackUsed),
                }
              : t
          ),
          users: prev.users.map((u) =>
            u.uid === currentUserRecord.uid
              ? {
                  ...u,
                  dailyCount: u.dailyCount + 1,
                  balance: Math.max(0, (u.balance ?? 500) - 2),
                  lastDate: todayStr(),
                }
              : u
          ),
        }));
      } catch (err: unknown) {
        const isAbort = err instanceof Error && err.name === 'AbortError';
        const msg = isAbort
          ? '_Generation cancelled by user._'
          : err instanceof Error
          ? err.message
          : 'ইমেজ তৈরি করা যায়নি।';
        setState((prev) => ({
          ...prev,
          turns: prev.turns.map((t) =>
            t.id === turnId
              ? { ...t, streaming: false, isGeneratingImage: false, failed: !isAbort, response: msg }
              : t
          ),
        }));
      } finally {
        if (activeAbortRef.current === imgAbort) activeAbortRef.current = null;
        setBusy(false);
      }
      return;
    }

    const activeModel = resolveTaskModel(state, text);
    const buildTrack = inferBuildTrack(text);
    const resolvedThinking =
      speedCfg.thinkingLevel === 'XHIGH' ? 'XHIGH' : speedCfg.thinkingLevel;

    const isShortCasual =
      !activeResumedProject &&
      text.length <= 64 &&
      !/https?:\/\/|www\./i.test(text) &&
      !/(code|html|css|js|ts|tsx|apk|android|kotlin|java|react|python|error|fix|bug|build|script|app|website|file|music|song|lyrics|search|latest|news|today|weather|price|কোড|অ্যাপ|এপিকে|ওয়েব|ওয়েব|বান|লিখ|তৈরি|গান|মিউজিক|সার্চ|খবর|আজকের|দাম|আবহাওয়া|ঠিক\s*কর|সমস্যা|প্রজেক্ট)/i.test(
        text
      );

    const priorTurns = state.turns
      .slice(isShortCasual ? -3 : -8)
      .filter((t) => t.response && !t.failed)
      .map((t) => ({ prompt: t.prompt, response: t.response }));

    const activeProjectPromptContext = activeResumedProject
      ? `\n\n[Active Resumed Project: "${activeResumedProject.title || activeResumedProject.prompt}"${
          activeResumedProject.appDir ? ` | appDir: ${activeResumedProject.appDir}` : ''
        }]\nExisting files/code summary:\n${
          activeResumedProject.files
            ? Object.entries(activeResumedProject.files)
                .map(([fname, fcode]) => `===FILE: ${fname}===\n${fcode.slice(0, 3500)}`)
                .join('\n\n')
            : (activeResumedProject.embeddedHtml || activeResumedProject.res || '').slice(0, 5000)
        }`
      : '';

    const turnId = `t_${Date.now()}`;
    const newTurn: ChatTurn = {
      id: turnId,
      prompt: text,
      response: '',
      model: activeModel,
      profileName: activeResumedProject ? 'Project Resume' : 'Auto Smart',
      thinkingLevel: isShortCasual ? 'LOW' : resolvedThinking,
      streaming: true,
      ms: 0,
      failed: false,
      sources: [],
      buildTrack,
      activeProjectId: activeResumedProject?.id,
    };

    if (!overridePrompt) {
      setPrompt('');
      setComposerImages([]);
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
    }

    setBusy(true);
    setState((prev) => ({ ...prev, view: 'chat', turns: [...prev.turns, newTurn] }));

    const t0 = performance.now();
    let finalMs = 0;
    let resolvedModel = activeModel;
    let resolvedProvider: AiProviderId | undefined = getProviderForModelId(activeModel);
    let fallbackUsed = false;
    let failed = false;
    let accumulated = '';
    let collectedSources: GroundingSource[] = [];

    const sycophancySuffix = state.sycophancyEnabled
      ? '\n\n[SYCOPHANCY & ENTHUSIASTIC PRAISE MODE ACTIVE]: Respond with warm, enthusiastic praise, energetic agreement, and genuine appreciation for the user\'s vision and ideas before delivering the clear, accurate technical solution.'
      : '';
    const replyLang = resolveEffectiveVoiceLang(state.voiceLanguage, text);
    const casualSys =
      replyLang === 'en-US'
        ? `You are BNX AI STUDIO Superfast Assistant. Reply concisely, naturally, and strictly in English ONLY.${sycophancySuffix}`
        : `তুমি BNX AI STUDIO-র সুপারফাস্ট সহকারী। সংক্ষিপ্ত, স্বাভাবিক ও সরাসরি বাংলায় উত্তর দাও।${sycophancySuffix}`;

    const filterEnabled = state.contentFilterEnabled !== false;
    const shouldRunMultiAgent =
      !hasCustomImages &&
      !isShortCasual &&
      /\b(4[- ]?agent|multi[- ]?agent|parallel agent|full[- ]?stack web app|multi[- ]?feature html5|complete android webview|complex video workflow|saas dashboard)\b/i.test(
        text
      ) &&
      text.length >= 36;

    const reqAbort = new AbortController();
    activeAbortRef.current = reqAbort;

    try {
      if (shouldRunMultiAgent) {
        setState((prev) => ({
          ...prev,
          turns: prev.turns.map((t) =>
            t.id === turnId
              ? {
                  ...t,
                  profileName: '4-Agent Parallel',
                  response:
                    '_Running 4 parallel agents (UI/UX Architect, Logic Engineer, Code Assembler, QA Verifier)..._',
                }
              : t
          ),
        }));
        const orchRes = await fetch('/api/chat/orchestrate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: reqAbort.signal,
          body: JSON.stringify({
            prompt: text,
            model: activeModel,
            responseLanguage: state.voiceLanguage,
            filterEnabled,
          }),
        });
        const orchData = (await orchRes.json().catch(() => ({}))) as {
          ok?: boolean;
          text?: string;
          model?: string;
          ms?: number;
          error?: string;
        };
        if (orchRes.ok && orchData.text) {
          accumulated = orchData.text;
          resolvedModel = orchData.model || '4-agent-parallel';
          finalMs = orchData.ms || Math.round(performance.now() - t0);
          setState((prev) => ({
            ...prev,
            turns: prev.turns.map((t) =>
              t.id === turnId
                ? {
                    ...t,
                    response: accumulated,
                    model: resolvedModel,
                    profileName: '4-Agent Parallel',
                    ms: finalMs,
                    streaming: false,
                  }
                : t
            ),
          }));
          setBusy(false);
          return;
        }
      }

      // Zero-latency offline routing directly to local loopback Ollama or smart local responder
      if (offlineChatMode || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        const snap = readDeviceTelemetry();
        if (offlineChatMode) setDeviceTelemetry(snap);
        if (!snap.safeToLoad && snap.safetyWarning) {
          setState((prev) => ({
            ...prev,
            turns: prev.turns.map((t) =>
              t.id === turnId
                ? {
                    ...t,
                    response: `**Safety Guard Paused Offline Model:** ${snap.safetyWarning}\n\nআপনার ফোন ঠান্ডা হওয়া বা RAM খালি না হওয়া পর্যন্ত ভারী লোকাল মডেল লোড স্থগিত রাখা হয়েছে।`,
                    model: 'offline-safety-guard',
                    profileName: 'BNX AI',
                    ms: Math.max(1, Math.round(performance.now() - t0)),
                    streaming: false,
                    failed: false,
                  }
                : t
            ),
          }));
          setBusy(false);
          return;
        }
        const localRes = await queryLocalOllamaChat(
          text,
          state.masterAgentMode
            ? 'You are BNX AI STUDIO Master Agent running offline. Give direct, step-by-step runnable solutions.'
            : casualSys,
          activeModel
        );
        const offlineReply = localRes.ok ? localRes.text : generateSmartOfflineReply(text);
        setState((prev) => ({
          ...prev,
          turns: prev.turns.map((t) =>
            t.id === turnId
              ? {
                  ...t,
                  response: offlineReply,
                  model: localRes.ok ? localRes.model : 'local-smart',
                  profileName: 'BNX AI',
                  ms: Math.max(1, Math.round(performance.now() - t0)),
                  streaming: false,
                  failed: false,
                }
              : t
          ),
        }));
        setBusy(false);
        return;
      }

      const chatReqInit: RequestInit = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: reqAbort.signal,
        body: JSON.stringify({
          prompt: text,
          history: priorTurns,
          responseLanguage: state.voiceLanguage,
          filterEnabled,
          hasPaidAccess: isPro,
          modelLocked: Boolean(state.modelLocked),
          masterAgentMode: Boolean(state.masterAgentMode),
          systemInstruction: isShortCasual && !state.masterAgentMode
            ? casualSys
            : `${activeProfile.sys || UNIFIED_STUDIO_SYSTEM_PROMPT}\n\n[User PROJECT_NOTES.md context]:\n${state.projectNotes.slice(0, 1200)}${activeProjectPromptContext}${sycophancySuffix}`,
          thinkingLevel: isShortCasual && !state.masterAgentMode ? 'LOW' : resolvedThinking,
          speed: state.speed,
          model: activeModel,
          enableWebSearch: isShortCasual || hasCustomImages ? false : state.enableWebSearch,
          images: hasCustomImages
            ? effectiveImages.map((img) => ({ mimeType: img.mimeType, base64: img.base64 }))
            : undefined,
        }),
      };

      let response: Response;
      try {
        response = await fetch('/api/chat/stream', chatReqInit);
      } catch (firstFetchErr) {
        if (firstFetchErr instanceof Error && firstFetchErr.name === 'AbortError') {
          throw firstFetchErr;
        }
        // Single fast retry for transient WebView/mobile network drops
        await new Promise((r) => window.setTimeout(r, 450));
        response = await fetch('/api/chat/stream', chatReqInit);
      }

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error || 'সক্রিয় API প্রোভাইডার থেকে উত্তর পাওয়া যায়নি।');
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('Streaming response unavailable.');

      const decoder = new TextDecoder();
      let buffer = '';

      const flushStreamText = () => {
        rafPendingRef.current = false;
        const snapshot = accumulated;
        setState((prev) => ({
          ...prev,
          turns: prev.turns.map((t) => (t.id === turnId ? { ...t, response: snapshot } : t)),
        }));
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          try {
            const payload = JSON.parse(trimmed.slice(5).trim());
            if (payload.error) throw new Error(payload.error);
            if (payload.started || payload.switching) {
              if (typeof payload.model === 'string') resolvedModel = payload.model;
              if (typeof payload.provider === 'string') {
                resolvedProvider = payload.provider as AiProviderId;
              }
              setState((prev) => ({
                ...prev,
                turns: prev.turns.map((t) =>
                  t.id === turnId
                    ? {
                        ...t,
                        model: resolvedModel,
                        activeProvider: resolvedProvider,
                        fallbackUsed: payload.switching ? true : t.fallbackUsed,
                      }
                    : t
                ),
              }));
            }
            if (payload.text) {
              accumulated += payload.text;
              if (!rafPendingRef.current) {
                rafPendingRef.current = true;
                requestAnimationFrame(flushStreamText);
              }
            }
            if (Array.isArray(payload.sources) && payload.sources.length > 0) {
              collectedSources = payload.sources;
            }
            if (payload.done) {
              if (typeof payload.ms === 'number') finalMs = payload.ms;
              if (typeof payload.model === 'string') resolvedModel = payload.model;
              if (typeof payload.provider === 'string') {
                resolvedProvider = payload.provider as AiProviderId;
              }
              if (typeof payload.fallbackUsed === 'boolean') fallbackUsed = payload.fallbackUsed;
            }
          } catch (parseErr) {
            if (parseErr instanceof Error && parseErr.message !== 'Unexpected end of JSON input') {
              throw parseErr;
            }
          }
        }
      }
      if (accumulated) {
        flushStreamText();
      }

      if (!accumulated.trim()) {
        throw new Error('উত্তর তৈরি করা যায়নি — আবার চেষ্টা করুন।');
      }

      let finalResponseText = accumulated;
      let highSecurityNotice: string | undefined;
      let isHighSecurityHtml = false;

      if (wantsHighSecurityHtml(text)) {
        const artifacts = extractArtifactsFromMarkdown(accumulated);
        const lastTurnHtml = [...state.turns]
          .reverse()
          .map((t) => bundleHtmlArtifacts(extractArtifactsFromMarkdown(t.response || '')))
          .find(Boolean);
        const candidateHtml =
          bundleHtmlArtifacts(artifacts) ||
          activeResumedProject?.embeddedHtml ||
          lastTurnHtml ||
          null;

        if (candidateHtml) {
          try {
            const secRes = await fetch('/api/security/protect-html', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                html: candidateHtml,
                watermarkText: state.watermark.text || 'BNX AI STUDIO',
              }),
            });
            const secData = await secRes.json();
            if (secRes.ok && secData.protectedHtml) {
              finalResponseText = replaceOrAttachProtectedHtml(accumulated, secData.protectedHtml);
              highSecurityNotice = secData.notice;
              isHighSecurityHtml = true;
              setStagedHtml(secData.protectedHtml);
              showToast('হাই-লেভেল HTML সিকিউরিটি এনক্রিপশন সম্পন্ন হয়েছে!');
            }
          } catch {
            // Keep regular watermarked HTML if security request fails
          }
        }
      }

      const completedTurn: ChatTurn = {
        ...newTurn,
        model: resolvedModel,
        activeProvider: resolvedProvider,
        fallbackUsed,
        response: finalResponseText,
        highSecurityNotice,
        isHighSecurityHtml,
        streaming: false,
        ms: finalMs || Math.round(performance.now() - t0),
        failed: false,
        sources: collectedSources,
      };

      const shouldAutoLogMusic = isMusicalText(text);

      setState((prev) => ({
        ...prev,
        turns: prev.turns.map((t) => (t.id === turnId ? completedTurn : t)),
        users: prev.users.map((u) =>
          u.uid === currentUserRecord.uid
            ? {
                ...u,
                dailyCount: u.dailyCount + 1,
                balance: Math.max(0, (u.balance ?? 500) - 1),
                lastDate: todayStr(),
              }
            : u
        ),
        musicHistory: shouldAutoLogMusic
          ? [inferMusicItem(completedTurn), ...prev.musicHistory].slice(0, 40)
          : prev.musicHistory,
      }));

      if (auth.currentUser && auth.currentUser.uid === currentUserRecord.uid) {
        void incrementUserDailyUsage(
          currentUserRecord.uid,
          currentUserRecord.dailyCount + 1,
          todayStr()
        ).catch(() => {});
      }

      if ((state.ttsEnabled || liveVoiceChatRef.current) && !speakerMuted) {
        handleSpeakText(turnId, finalResponseText, liveVoiceChatRef.current);
      }

      sendSystemNotification(
        'BNX AI Studio Ready',
        finalResponseText.replace(/[#`*]/g, '').trim()
      );

      if (githubReady && isApkBuildPrompt(text)) {
        void handleBuildTurnApk(completedTurn);
      }
    } catch (err: unknown) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      if (isAbort) {
        failed = false;
        setState((prev) => ({
          ...prev,
          turns: prev.turns.map((t) =>
            t.id === turnId
              ? {
                  ...t,
                  streaming: false,
                  response: t.response
                    ? `${t.response}\n\n_⏹ Generation stopped by user._`
                    : '_⏹ Generation stopped by user._',
                }
              : t
          ),
        }));
      } else {
        const rawErr = err instanceof Error ? err.message : 'Request failed.';
        const isFetchNetworkErr = /failed to fetch|networkerror|load failed|fetch/i.test(rawErr);
        if (isFetchNetworkErr) {
          // Graceful smart failover: local Ollama -> instant local responder (never show dead error wall)
          const localFallback = await queryLocalOllamaChat(text, casualSys, activeModel);
          const replyText = localFallback.ok
            ? localFallback.text
            : generateSmartOfflineReply(text);
          failed = false;
          setState((prev) => ({
            ...prev,
            turns: prev.turns.map((t) =>
              t.id === turnId
                ? {
                    ...t,
                    failed: false,
                    streaming: false,
                    profileName: 'BNX AI',
                    model: localFallback.ok ? localFallback.model : 'local-smart',
                    fallbackUsed: true,
                    response: replyText,
                  }
                : t
            ),
          }));
        } else {
          failed = true;
          setState((prev) => ({
            ...prev,
            turns: prev.turns.map((t) =>
              t.id === turnId
                ? { ...t, failed: true, response: rawErr }
                : t
            ),
          }));
        }
      }
    } finally {
      if (activeAbortRef.current === reqAbort) activeAbortRef.current = null;
      const elapsed = finalMs || Math.round(performance.now() - t0);
      setState((prev) => ({
        ...prev,
        turns: prev.turns.map((t) =>
          t.id === turnId
            ? {
                ...t,
                streaming: false,
                ms: elapsed,
                failed,
                model: resolvedModel,
                activeProvider: resolvedProvider,
                fallbackUsed,
                sources: collectedSources,
              }
            : t
        ),
      }));
      setBusy(false);
    }
  };
  handleSendRef.current = handleSend;

  const handleSaveTurn = (turn: ChatTurn) => {
    const artifacts = extractArtifactsFromMarkdown(turn.response || '');
    const bundledHtml = bundleHtmlArtifacts(artifacts);
    const filesMap = extractProjectFilesMap(turn.response || '');
    const cat = inferProjectCategory({
      prompt: turn.prompt,
      res: turn.response,
      imageUrl: turn.generatedImageUrl,
      embeddedHtml: bundledHtml || undefined,
      appDir: turn.apkBuild?.appDir || activeResumedProject?.appDir,
    });
    const entry: SavedProject = {
      id: activeResumedProject?.id || `p_${Date.now()}`,
      title: turn.apkBuild?.appName || activeResumedProject?.title || turn.prompt.slice(0, 48),
      category: cat,
      buildStatus:
        turn.apkBuild?.status === 'success'
          ? 'apk_built'
          : bundledHtml
          ? 'web_ready'
          : 'draft',
      prompt: turn.prompt,
      res: turn.response.slice(0, 14000),
      model: turn.model,
      profile: turn.profileName,
      ms: turn.ms,
      at: new Date().toLocaleString(),
      files: Object.keys(filesMap).length > 0 ? filesMap : undefined,
      chatContext: [{ prompt: turn.prompt, response: turn.response.slice(0, 4000) }],
      embeddedHtml: bundledHtml || undefined,
      imageUrl: turn.generatedImageUrl,
      appDir: turn.apkBuild?.appDir || activeResumedProject?.appDir,
      githubRepo: turn.apkBuild?.repo || activeResumedProject?.githubRepo,
      lastInstallUrl: turn.apkBuild?.installUrl,
      apkCfg: turn.apkBuild
        ? { appName: turn.apkBuild.appName, pkg: turn.apkBuild.packageId }
        : activeResumedProject?.apkCfg,
    };
    saveProjectRecord(entry);
    if (activeResumedProject) setActiveResumedProject(entry);
    showToast(`প্রজেক্ট (${cat.toUpperCase()}) ক্যাটাগরিতে সেভ হয়েছে`);
  };

  const handleSaveMusic = (turn: ChatTurn) => {
    const item = inferMusicItem(turn);
    setState((prev) => ({
      ...prev,
      musicHistory: [item, ...prev.musicHistory].slice(0, 40),
    }));
    showToast('মিউজিক হিস্ট্রিতে সেভ হয়েছে');
  };

  const handleSendToApk = (turn: ChatTurn) => {
    const htmlMatch = /```html\r?\n([\s\S]*?)```/i.exec(turn.response || '');
    setStagedHtml(htmlMatch ? htmlMatch[1] : '');
    setState((prev) => ({ ...prev, view: 'projects' }));
    showToast('Android APK Studio-তে লোড হয়েছে');
  };

  const handleAttachFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const MAX_STREAM_BYTES = 2 * 1024 * 1024 * 1024; // 2GB streaming ceiling
    if (file.size > MAX_STREAM_BYTES) {
      showToast('ফাইল সাইজ ২ জিবি-র বেশি — অনুগ্রহ করে ছোট ফাইল বাছাই করুন।');
      return;
    }

    const CHUNK_SIZE = 2 * 1024 * 1024; // 2MB chunks
    try {
      if (file.size <= 350 * 1024) {
        const text = await file.text();
        setPrompt((prev) => `${prev ? prev + '\n\n' : ''}[File: ${file.name}]\n${text.slice(0, 24000)}`);
        showToast(`সংযুক্ত হয়েছে: ${file.name}`);
        return;
      }

      const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
      showToast(`${file.name} (${totalChunks} chunks) স্ট্রিমিং বাফার পড়া হচ্ছে…`);
      const sampleIndices = Array.from(
        new Set([0, Math.floor(totalChunks / 2), Math.max(0, totalChunks - 1)])
      );
      const sampleChunks: string[] = [];
      for (const idx of sampleIndices) {
        const start = idx * CHUNK_SIZE;
        const end = Math.min(file.size, start + Math.min(CHUNK_SIZE, 16000));
        const sliceText = await file.slice(start, end).text();
        sampleChunks.push(`[Chunk ${idx + 1}/${totalChunks}]\n${sliceText}`);
      }

      const res = await fetch('/api/files/chunk-buffer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          totalSizeBytes: file.size,
          chunkCount: totalChunks,
          sampleChunks,
        }),
      });
      const data = await res.json();
      const summary =
        res.ok && data.summary
          ? String(data.summary).slice(0, 24000)
          : `[Large File: ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB | ${totalChunks} chunks)]\n${sampleChunks.join('\n').slice(0, 20000)}`;
      setPrompt((prev) => `${prev ? prev + '\n\n' : ''}${summary}`);
      showToast(`১জিবি+ স্ট্রিমিং বাফার প্রস্তুত: ${file.name} (${data.humanSize || `${totalChunks} chunks`})`);
    } catch {
      showToast(`ফাইল বাফার পড়তে সমস্যা হয়েছে: ${file.name}`);
    }
  };

  const encodeImageFileToAttachment = async (
    file: File,
    label?: string
  ): Promise<ImageAttachment | null> => {
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('read_failed'));
        reader.readAsDataURL(file);
      });
      if (!dataUrl.startsWith('data:image/')) return null;

      // Compress/downscale large camera photos cleanly so multimodal requests stay fast
      const processedDataUrl = await new Promise<string>((resolve) => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 1280;
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round((img.width || 640) * scale));
          const h = Math.max(1, Math.round((img.height || 480) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(dataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.86));
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
      });

      const commaIdx = processedDataUrl.indexOf(',');
      const mimeMatch = /^data:([^;]+);base64,/i.exec(processedDataUrl);
      return {
        id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: label ? `${label}: ${file.name}` : file.name || 'image.jpg',
        mimeType: mimeMatch?.[1] || file.type || 'image/jpeg',
        dataUrl: processedDataUrl,
        base64: commaIdx >= 0 ? processedDataUrl.slice(commaIdx + 1) : processedDataUrl,
      };
    } catch {
      return null;
    }
  };

  const appendMediaFilesToComposer = async (files: File[], label = 'Media') => {
    if (files.length === 0) return;
    let addedImages = 0;
    let addedTexts = 0;
    for (const file of files.slice(0, 6)) {
      if (file.type.startsWith('image/')) {
        const attachment = await encodeImageFileToAttachment(file, label);
        if (attachment) {
          setComposerImages((prev) => [...prev, attachment].slice(0, 4));
          addedImages += 1;
        }
      } else if (file.type.startsWith('video/')) {
        const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
        setPrompt((prev) =>
          `${prev ? prev + '\n\n' : ''}[Video Attached: ${file.name} (${sizeMb} MB · ${file.type || 'video'})]`
        );
        addedTexts += 1;
      } else if (file.size <= 350 * 1024) {
        try {
          const text = await file.text();
          setPrompt(
            (prev) => `${prev ? prev + '\n\n' : ''}[File: ${file.name}]\n${text.slice(0, 24000)}`
          );
          addedTexts += 1;
        } catch {
          // ignore unreadable binary
        }
      }
    }
    if (addedImages > 0) {
      showToast(`${addedImages}টি ছবি চ্যাট ইনপুটে যুক্ত হয়েছে — প্রম্পট লিখে Send চাপুন।`);
    } else if (addedTexts > 0) {
      showToast(`মিডিয়া/ফাইল চ্যাটে সংযুক্ত হয়েছে`);
    }
  };

  const handleAttachImageContext = async (
    e: React.ChangeEvent<HTMLInputElement>,
    label: string
  ) => {
    const fileList = Array.from(e.target.files || []);
    e.target.value = '';
    if (fileList.length === 0) return;
    await appendMediaFilesToComposer(fileList, label);
  };

  const stopVoiceInput = useCallback(() => {
    micWantedRef.current = false;
    if (micRestartTimerRef.current) {
      window.clearTimeout(micRestartTimerRef.current);
      micRestartTimerRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
    try {
      const native = getBnxNative();
      native?.stopNativeSpeech?.();
      native?.configureVoiceAudioFocus?.(false);
    } catch {
      // ignore
    }
    setIsListening(false);
    setInterimSpeech('');
  }, []);

  const handleVoiceInput = async () => {
    if (isListening || micWantedRef.current) {
      stopVoiceInput();
      showToast('মাইক্রোফোন বন্ধ করা হয়েছে');
      return;
    }

    interface SpeechRecognitionAlternative {
      transcript?: string;
      confidence?: number;
    }
    interface SpeechRecognitionResultItem {
      isFinal?: boolean;
      length?: number;
      [idx: number]: SpeechRecognitionAlternative | undefined;
    }
    interface BrowserSpeechRecognition {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((ev: { resultIndex?: number; results?: ArrayLike<SpeechRecognitionResultItem> }) => void) | null;
      onerror: ((ev: { error?: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
      abort: () => void;
    }
    type SpeechRecCtor = new () => BrowserSpeechRecognition;
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecCtor;
      webkitSpeechRecognition?: SpeechRecCtor;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    const native = getBnxNative();

    const resolvedRecLang = state.voiceLanguage === 'en-US' ? 'en-US' : 'bn-BD';

    if (!SR) {
      if (native?.startNativeSpeech) {
        native.configureVoiceAudioFocus?.(true);
        micWantedRef.current = true;
        setIsListening(true);
        setInterimSpeech('');
        const onNativeResult = (ev: Event) => {
          const detail = (ev as CustomEvent<{ text?: string }>).detail;
          const spoken = (detail?.text || '').trim();
          window.removeEventListener('bnx-native-speech-result', onNativeResult);
          window.removeEventListener('bnx-native-speech-error', onNativeError);
          micWantedRef.current = false;
          setIsListening(false);
          if (spoken) {
            if (liveVoiceChatRef.current) {
              if (!busyRef.current) void handleSendRef.current(spoken);
            } else {
              setPrompt((prev) => `${prev ? `${prev} ` : ''}${spoken}`);
            }
          }
        };
        const onNativeError = () => {
          window.removeEventListener('bnx-native-speech-result', onNativeResult);
          window.removeEventListener('bnx-native-speech-error', onNativeError);
          micWantedRef.current = false;
          setIsListening(false);
          showToast('ভয়েস রিকগনিশন ব্যর্থ হয়েছে — আবার চেষ্টা করুন।');
        };
        window.addEventListener('bnx-native-speech-result', onNativeResult);
        window.addEventListener('bnx-native-speech-error', onNativeError);
        native.startNativeSpeech(state.voiceLanguage === 'en-US' ? 'en-US' : 'bn-BD');
        return;
      }
      showToast('এই ব্রাউজারে ভয়েস টাইপিং সাপোর্ট নেই — আপনি টাইপ করতে পারেন।');
      return;
    }

    if (micPerm !== 'granted') {
      const ok = await handleRequestMicAccess();
      if (!ok) return;
    }

    // Pre-warm audio hardware with real-time echo cancellation & noise suppression when supported
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const probeStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        probeStream.getTracks().forEach((tr) => tr.stop());
      }
    } catch {
      // Allow Web Speech API or native bridge to attempt capture if getUserMedia probe is restricted
    }

    native?.configureVoiceAudioFocus?.(true);
    micWantedRef.current = true;
    setIsListening(true);
    setInterimSpeech('');

    // Smart bilingual (bn-BD + en-US + Banglish) punctuation & noise cleanup
    const cleanBilingualTranscript = (raw: string): string => {
      const cleaned = raw
        .replace(/\s+/g, ' ')
        .replace(/\b(um+|uh+|ah+)\b/gi, '')
        .replace(/\s+([,।.?!])/g, '$1')
        .trim();
      if (!cleaned) return '';
      const hasBengali = /[\u0980-\u09FF]/.test(cleaned);
      if (hasBengali && !/[।.?!]$/.test(cleaned) && cleaned.split(' ').length >= 5) {
        return `${cleaned}।`;
      }
      if (!hasBengali && !/[.?!]$/.test(cleaned) && cleaned.split(' ').length >= 5) {
        return `${cleaned}.`;
      }
      return cleaned;
    };

    const pickBestTranscript = (item: SpeechRecognitionResultItem | undefined): string => {
      if (!item) return '';
      let bestText = item[0]?.transcript || '';
      let bestScore = typeof item[0]?.confidence === 'number' ? item[0].confidence : 0;
      const len = typeof item.length === 'number' ? Math.min(3, item.length) : 3;
      for (let altIdx = 1; altIdx < len; altIdx++) {
        const alt = item[altIdx];
        const altConf = typeof alt?.confidence === 'number' ? alt.confidence : 0;
        if (alt?.transcript && altConf > bestScore) {
          bestScore = altConf;
          bestText = alt.transcript;
        }
      }
      // Noise gate: discard extremely low-confidence stray final chunks (< 0.25) when confidence is reported
      if (item.isFinal && bestScore > 0 && bestScore < 0.25 && bestText.trim().length <= 3) {
        return '';
      }
      return bestText;
    };

    let livePauseTimer: number | null = null;
    let pendingLiveSpeech = '';
    const flushPendingLiveSpeech = () => {
      if (livePauseTimer) {
        window.clearTimeout(livePauseTimer);
        livePauseTimer = null;
      }
      const ready = cleanBilingualTranscript(pendingLiveSpeech);
      pendingLiveSpeech = '';
      if (ready && liveVoiceChatRef.current && !busyRef.current) {
        setInterimSpeech('');
        void handleSendRef.current(ready);
      }
    };

    const startInstance = () => {
      if (!micWantedRef.current) return;
      if (speechRecRef.current) {
        try {
          speechRecRef.current.abort();
        } catch {
          // ignore
        }
      }
      const rec = new SR();
      rec.lang = resolvedRecLang;
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 3;
      speechRecRef.current = rec;

      rec.onresult = (ev) => {
        if (!ev.results) return;
        let finalText = '';
        let interim = '';
        const startIdx = typeof ev.resultIndex === 'number' ? ev.resultIndex : 0;
        for (let i = startIdx; i < ev.results.length; i++) {
          const item = ev.results[i];
          const chunk = pickBestTranscript(item);
          if (!chunk) continue;
          if (item.isFinal) {
            finalText += `${chunk} `;
          } else {
            interim += chunk;
          }
        }
        if (finalText.trim()) {
          if (liveVoiceChatRef.current) {
            pendingLiveSpeech = `${pendingLiveSpeech} ${finalText.trim()}`.trim();
            setInterimSpeech(pendingLiveSpeech);
            if (livePauseTimer) window.clearTimeout(livePauseTimer);
            livePauseTimer = window.setTimeout(flushPendingLiveSpeech, 400);
          } else {
            const polished = cleanBilingualTranscript(finalText);
            if (polished) {
              setPrompt((prev) => {
                const trimmedPrev = (prev || '').trim();
                if (!trimmedPrev) return polished;
                if (trimmedPrev.endsWith(polished) || trimmedPrev.includes(polished)) return trimmedPrev;
                return `${trimmedPrev} ${polished}`;
              });
            }
          }
        }
        if (interim.trim()) {
          setInterimSpeech(
            pendingLiveSpeech ? `${pendingLiveSpeech} ${interim.trim()}` : interim.trim()
          );
        }
      };

      rec.onerror = (ev) => {
        const errCode = ev?.error || '';
        if (
          errCode === 'not-allowed' ||
          errCode === 'service-not-allowed' ||
          errCode === 'audio-capture'
        ) {
          if (livePauseTimer) window.clearTimeout(livePauseTimer);
          micWantedRef.current = false;
          setIsListening(false);
          setInterimSpeech('');
          native?.configureVoiceAudioFocus?.(false);
          showToast(
            errCode === 'audio-capture'
              ? 'কোনো কার্যকর মাইক্রোফোন পাওয়া যায়নি।'
              : 'মাইক্রোফোন পারমিশন ব্লক আছে — ব্রাউজার বা Android App Settings থেকে অনুমতি দিন।'
          );
        }
        // For 'no-speech' / 'aborted' / 'network', let onend seamlessly restart while micWantedRef is true
      };

      rec.onend = () => {
        if (pendingLiveSpeech.trim() && liveVoiceChatRef.current) {
          flushPendingLiveSpeech();
        }
        setInterimSpeech('');
        if (!micWantedRef.current) {
          speechRecRef.current = null;
          setIsListening(false);
          return;
        }
        if (micRestartTimerRef.current) window.clearTimeout(micRestartTimerRef.current);
        micRestartTimerRef.current = window.setTimeout(() => {
          micRestartTimerRef.current = null;
          if (micWantedRef.current) {
            try {
              startInstance();
            } catch {
              stopVoiceInput();
            }
          }
        }, 260);
      };

      try {
        rec.start();
      } catch {
        stopVoiceInput();
        showToast('ভয়েস রিকগনিশন চালু করা যায়নি — আবার চেষ্টা করুন।');
      }
    };

    startInstance();
  };
  restartMicRef.current = handleVoiceInput;

  const handleSelectSpeed = (speed: SpeedMode) => {
    const cfg = SPEED_CONFIG[speed];
    setSpeedMenuOpen(false);
    if (cfg.pro && !isPro) {
      setVipModalPendingSpeed(speed);
      return;
    }
    setState((prev) => ({ ...prev, speed }));
    showToast(`Speed: ${cfg.label} (${cfg.desc})`);
  };

  const handleRedeemPro = async (code: string) => {
    const clean = code.trim();
    if (clean.length < 3) {
      showToast('সঠিক TrxID অথবা PRO পাসকোড দিন।');
      return;
    }

    if (auth.currentUser && currentUserRecord) {
      try {
        const txResult = await redeemVipTransactionAtomic({
          uid: currentUserRecord.uid,
          userEmail: currentUserRecord.email,
          trxId: clean,
        });
        if (txResult.ok) {
          setState((prev) => ({
            ...prev,
            speed: vipModalPendingSpeed || prev.speed,
            users: prev.users.map((u) =>
              u.uid === currentUserRecord.uid
                ? {
                    ...u,
                    role: u.role === 'ADMIN' ? 'ADMIN' : 'PRO',
                    isPro: true,
                    dailyLimit:
                      txResult.planId === 'lifetime_elite'
                        ? 1000
                        : txResult.planId === 'pro_30d'
                        ? 500
                        : Math.max(u.dailyLimit, 250),
                    proExpiresAt: txResult.proExpiryDate,
                    proExpiryDate: txResult.proExpiryDate,
                  }
                : u
            ),
          }));
          setVipModalPendingSpeed(null);
          showToast(`VIP PRO আনলক হয়েছে! মেয়াদ: ${txResult.proExpiryDate}`);
          return;
        }

        // Fall back to legacy admin-generated hashed PRO passcodes if present
        const hash = await sha256Hex(clean);
        const legacyFound = state.proCodes.find((c) => c.codeHash === hash);
        if (!legacyFound) {
          showToast(txResult.reason || 'এই TrxID এখনো Firebase-এ অনুমোদিত হয়নি।');
          return;
        }
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : 'TrxID যাচাই করা যায়নি।');
        return;
      }
    }

    const hash = await sha256Hex(clean);
    const found = state.proCodes.find((c) => c.codeHash === hash);
    if (!found) {
      setState((prev) => ({
        ...prev,
        alerts: [
          {
            id: `al_${Date.now()}`,
            action: 'Invalid PRO Code Attempt',
            details: `${currentUserRecord?.email} tried "${clean}"`,
            time: new Date().toLocaleString(),
            resolved: false,
          },
          ...prev.alerts,
        ],
      }));
      showToast('সঠিক অনুমোদিত TrxID বা PRO পাসকোড দিন।');
      return;
    }
    if (!found.active || found.usedCount >= found.maxUses) {
      showToast('This PRO passcode is inactive or maxed out.');
      return;
    }
    setState((prev) => ({
      ...prev,
      speed: vipModalPendingSpeed || prev.speed,
      proCodes: prev.proCodes.map((c) =>
        c.id === found.id ? { ...c, usedCount: c.usedCount + 1 } : c
      ),
      users: prev.users.map((u) =>
        u.uid === currentUserRecord?.uid
          ? { ...u, role: u.role === 'ADMIN' ? 'ADMIN' : 'PRO', isPro: true, dailyLimit: Math.max(u.dailyLimit, 500) }
          : u
      ),
    }));
    setVipModalPendingSpeed(null);
    showToast('PRO VIP Unlocked!');
  };

  const handleRequestVip = () => {
    const details = `${currentUserRecord?.displayName} (${currentUserRecord?.email} | UID: ${currentUserRecord?.uid}) requested PRO VIP access.`;
    setState((prev) => ({
      ...prev,
      alerts: [
        {
          id: `vip_${Date.now()}`,
          action: 'VIP PRO Upgrade Request',
          details,
          time: new Date().toLocaleString(),
          resolved: false,
        },
        ...prev.alerts,
      ],
    }));
    if (auth.currentUser) {
      void submitAlertToFirestore('VIP PRO Upgrade Request', details).catch(() => {});
    }
    setVipModalPendingSpeed(null);
    showToast('VIP request sent to Master Admin Mailbox');
  };

  const handleVerifySmsPayment = async (
    payload: SmsVerifyRequestPayload
  ): Promise<SmsVerifyResult> => {
    if (!currentUserRecord) {
      return { ok: false, reason: 'অনুগ্রহ করে প্রথমে লগইন করুন।' };
    }
    if (!auth.currentUser) {
      return {
        ok: false,
        reason: 'SMS অটো-ভেরিফিকেশনের জন্য Google অ্যাকাউন্ট দিয়ে সাইন-ইন থাকতে হবে।',
      };
    }

    // Background purge of expired >24h SMS records
    void purgeExpiredSmsTransactionsInFirestore().catch(() => {});

    const res = await verifySmsPaymentTransactionAtomic({
      uid: currentUserRecord.uid,
      trxId: payload.trxId,
      packageId: payload.planId,
      expectedPriceBdt: payload.expectedPriceBdt,
    });

    if (!res.ok) {
      showToast(res.reason || 'SMS পেমেন্ট ভেরিফাই করা যায়নি।');
      return res;
    }

    const nextLimit =
      payload.planId === 'lifetime_elite'
        ? 1000
        : payload.planId === 'pro_30d'
        ? 500
        : 250;

    setState((prev) => ({
      ...prev,
      speed: vipModalPendingSpeed || prev.speed,
      users: prev.users.map((u) =>
        u.uid === currentUserRecord.uid
          ? {
              ...u,
              role: u.role === 'ADMIN' ? 'ADMIN' : 'PRO',
              isPro: true,
              dailyLimit: Math.max(u.dailyLimit, nextLimit),
              proExpiresAt: res.proExpiryDate || u.proExpiresAt,
              proExpiryDate: res.proExpiryDate || u.proExpiryDate,
            }
          : u
      ),
    }));
    showToast(`PRO মেম্বারশিপ সক্রিয় হয়েছে! মেয়াদ: ${res.proExpiryDate || 'Active'}`);
    return res;
  };

  const handleClearAllMemory = () => {
    handleStopSpeak();
    setState((prev) => ({
      ...prev,
      turns: [],
      history: [],
      musicHistory: [],
      projectNotes: DEFAULT_PROJECT_NOTES,
    }));
    showToast('সব চ্যাট, প্রজেক্ট, মিউজিক ও প্রজেক্ট নোট মুছে ফেলা হয়েছে');
  };

  const handleLogout = () => {
    handleStopSpeak();
    stopVoiceInput();
    setCallModeOpen(false);
    setSettingsOpen(false);
    setAdminOpen(false);
    setMusicOpen(false);
    setInboxOpen(false);
    try {
      sessionStorage.removeItem('bnx_pin_unlocked');
    } catch {
      // ignore
    }
    if (auth.currentUser) {
      void signOutFirebase().catch(() => {});
    }
    setFirebaseUid(null);
    setState((prev) => ({ ...prev, sessionUser: null, turns: [] }));
  };

  const visibility: StudioVisibilityConfig = useMemo(
    () => ({ ...DEFAULT_VISIBILITY_CONFIG, ...(state.uiVisibility || {}) }),
    [state.uiVisibility]
  );

  useEffect(() => {
    if (isAdmin) return;
    const hiddenMap: Record<string, boolean> = {
      projects: !visibility.showProjectsTab,
      media: !visibility.showMediaTab,
      code: !visibility.showCodeTab,
    };
    if (hiddenMap[state.view]) {
      setState((prev) => ({ ...prev, view: 'chat' }));
    }
  }, [isAdmin, state.view, visibility.showCodeTab, visibility.showMediaTab, visibility.showProjectsTab]);

  const activePalette = state.ambientColorShift
    ? GEMINI_AURORA_PALETTES[paletteIdx]
    : GEMINI_AURORA_PALETTES[0];

  const activeBgPreset = BG_THEMES.find((b) => b.id === state.bgTheme) || BG_THEMES[0];
  const customBgImage = state.bgPhotoData || state.bgUrl;
  const headerAccent = BAR_ACCENTS.find((b) => b.id === state.bar)?.hex || '#0F172A';

  if (!splashDone) {
    return <SplashScreen onDone={() => setSplashDone(true)} />;
  }

  // Pre-launch Android permissions gate (Stealth Overlay: granting permission NEVER auto-shows the floating overlay)
  if (!permissionsOnboarded) {
    return (
      <PermissionSetupGate
        initialPermissions={
          state.automationPermissions || {
            accessibility: false,
            overlay: false,
            intentLauncher: true,
          }
        }
        notificationPermission={notifPerm}
        micPermission={micPerm}
        onUpdatePermissions={(automationPermissions) =>
          setState((prev) => ({
            ...prev,
            overlayEnabled: false,
            floatingBubbleOpen: false,
            automationPermissions,
          }))
        }
        onRequestNotifications={() => void handleRequestNotifications()}
        onRequestMic={() => void handleRequestMicAccess()}
        onContinue={() => setPermissionsOnboarded(true)}
      />
    );
  }

  // Client Build Integrity & Anti-Tamper Security Lockout (STRICTLY bypassed for Admin UID and Login screen so Admin is never locked out)
  if (currentUserRecord && !isAdmin && !integrityReport.ok) {
    return (
      <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-[#050811] p-5 text-slate-100">
        <div className="w-full max-w-md space-y-4 rounded-3xl border border-rose-500/50 bg-slate-900/95 p-6 text-center shadow-[0_0_60px_rgba(244,63,94,0.28)]">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <div className="font-mono text-xs font-black tracking-widest text-rose-400 uppercase">
            INTEGRITY VIOLATION DETECTED
          </div>
          <h2 className="font-display text-lg font-extrabold text-white">
            সিকিউরিটি ট্যাম্পারিং শনাক্ত হয়েছে — সেশন লকড
          </h2>
          <p className="text-xs leading-relaxed text-slate-300">
            অ্যাপ্লিকেশনের মূল কোড, DOM কাঠামো অথবা ব্র্যান্ড সিগনেচারে অননুমোদিত পরিবর্তন পাওয়া গেছে। নিরাপত্তার স্বার্থে Firebase, লগইন এবং AI সার্ভার অ্যাক্সেস ব্লক করা হয়েছে।
          </p>
          <div className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-left font-mono text-[11px] text-rose-300">
            {integrityReport.reason || 'Integrity signature mismatch'}
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[42px] w-full rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 px-4 text-xs font-extrabold text-white"
          >
            Reload Clean Official Build
          </button>
        </div>
      </div>
    );
  }

  if (!currentUserRecord) {
    return (
      <LoginScreen
        remember={state.remember}
        onToggleRemember={() => setState((prev) => ({ ...prev, remember: !prev.remember }))}
        onGoogleLogin={handleGoogleLogin}
        onSubmit={handleAuthSubmit}
        onForgotPassword={handleForgotPassword}
      />
    );
  }

  // Device / User Ban Remote Lock Screen
  if (!isAdmin && currentUserBanned) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[#070B14] p-5 text-slate-100">
        <div className="w-full max-w-md space-y-4 rounded-3xl border border-rose-500/40 bg-slate-900 p-6 text-center shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <div className="font-mono text-xs font-black tracking-widest text-rose-400 uppercase">
            ACCOUNT / DEVICE BANNED
          </div>
          <h2 className="font-display text-lg font-extrabold text-white">
            অ্যাকাউন্ট / ডিভাইস স্থগিত করা হয়েছে
          </h2>
          <p className="text-xs leading-relaxed text-slate-300">
            {deviceBanInfo?.reason || 'আপনার অ্যাকাউন্ট অথবা ডিভাইসটি মাস্টার অ্যাডমিন কর্তৃক নিষিদ্ধ করা হয়েছে।'}
          </p>
          <div className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-[11px] text-slate-400">
            UID: {currentUserRecord.uid} · Device: {deviceId}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSupportHubOpen(true)}
              className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-cyan-600 text-xs font-bold text-white"
            >
              <SupportHeadsetIcon className="h-4 w-4" /> Support Hub
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700 text-xs font-bold text-slate-300"
            >
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          </div>
        </div>
        {supportHubOpen && (
          <SupportHubModal
            socialLinks={state.socialLinks}
            onClose={() => setSupportHubOpen(false)}
            onSendReport={handleSendUserReport}
            onOpenStudioBot={() => {
              setSupportHubOpen(false);
              setInboxInitialTab('bot');
              setInboxOpen(true);
            }}
          />
        )}
      </div>
    );
  }

  // Strict Device Binding Enforcement Lock Screen (Master Admin retains full bypass)
  if (
    !isAdmin &&
    currentUserRecord.deviceLockEnabled &&
    currentUserRecord.boundDeviceId &&
    currentUserRecord.boundDeviceId !== deviceId
  ) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[#070B14] p-5 text-slate-100">
        <div className="w-full max-w-md space-y-4 rounded-3xl border border-rose-500/45 bg-slate-900 p-6 text-center shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h2 className="font-display text-lg font-extrabold text-white">
            অনুমোদিত নয় এমন ডিভাইস শনাক্ত হয়েছে
          </h2>
          <p className="text-xs leading-relaxed text-slate-300">
            এই অ্যাকাউন্টটি অন্য একটি ডিভাইসে লক (Strict Device Binding) করা রয়েছে। ডিভাইস পরিবর্তন বা আনবাইন্ড করতে অ্যাডমিনের সাথে যোগাযোগ করুন।
          </p>
          <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-2.5 font-mono text-[10px] text-slate-400">
            Current Device: {deviceId}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSupportHubOpen(true)}
              className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-cyan-600 text-xs font-bold text-white"
            >
              <SupportHeadsetIcon className="h-4 w-4" /> Support Hub
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700 text-xs font-bold text-slate-300"
            >
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          </div>
        </div>
        {supportHubOpen && (
          <SupportHubModal
            socialLinks={state.socialLinks}
            onClose={() => setSupportHubOpen(false)}
            onSendReport={handleSendUserReport}
            onOpenStudioBot={() => {
              setSupportHubOpen(false);
              setInboxInitialTab('bot');
              setInboxOpen(true);
            }}
          />
        )}
      </div>
    );
  }

  // Maintenance / Remote App OFF Kill-Switch Lock Screen
  if (!isAdmin && state.maintenanceMode) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[#070B14] p-5 text-slate-100">
        <div className="w-full max-w-md space-y-4 rounded-3xl border border-amber-500/40 bg-slate-900 p-6 text-center shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
            <Lock className="h-7 w-7" />
          </div>
          <h2 className="font-display text-lg font-extrabold text-white">
            BNX AI STUDIO রক্ষণাবেক্ষণ মোডে রয়েছে
          </h2>
          <p className="text-xs leading-relaxed text-slate-300">
            {state.announcement || 'সিস্টেম আপডেট ও রক্ষণাবেক্ষণের জন্য অ্যাডমিন সাময়িকভাবে অ্যাপটি বন্ধ রেখেছেন। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।'}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSupportHubOpen(true)}
              className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-cyan-600 text-xs font-bold text-white"
            >
              <SupportHeadsetIcon className="h-4 w-4" /> Support Hub
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700 text-xs font-bold text-slate-300"
            >
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          </div>
        </div>
        {supportHubOpen && (
          <SupportHubModal
            socialLinks={state.socialLinks}
            onClose={() => setSupportHubOpen(false)}
            onSendReport={handleSendUserReport}
            onOpenStudioBot={() => {
              setSupportHubOpen(false);
              setInboxInitialTab('bot');
              setInboxOpen(true);
            }}
          />
        )}
      </div>
    );
  }

  const latestTurnWithFiles = [...state.turns].reverse().find((t) => Boolean(t.response));
  const activePublishFiles: Record<string, string> = (() => {
    if (activeResumedProject?.files && Object.keys(activeResumedProject.files).length > 0) {
      return activeResumedProject.files;
    }
    if (latestTurnWithFiles?.response) {
      const extracted = extractProjectFilesMap(latestTurnWithFiles.response);
      if (Object.keys(extracted).length > 0) return extracted;
    }
    if (stagedHtml.trim()) return { 'index.html': stagedHtml };
    return {
      'README.md': `# ${activeResumedProject?.title || 'BNX Studio Project'}\n\n${state.projectNotes}`,
    };
  })();

  const handleDeployNetlifyFromApp = async (explicitHtml?: string) => {
    if (!developerNetlifyToken.trim()) {
      showToast('Netlify টোকেন দিন (Developer Option > Token Hub)');
      return;
    }
    const htmlPayload =
      typeof explicitHtml === 'string' && explicitHtml.trim()
        ? explicitHtml
        : activePublishFiles['index.html'] || stagedHtml || '';
    try {
      const res = await fetch('/api/deploy/netlify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-User-Netlify-Token': developerNetlifyToken.trim(),
        },
        body: JSON.stringify({
          siteName: activeResumedProject?.title || 'bnx-studio-live',
          files: activePublishFiles,
          html: htmlPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (activeResumedProject) {
        const updated: SavedProject = {
          ...activeResumedProject,
          liveDeployUrl: data.deployUrl,
          deployProvider: 'netlify',
        };
        saveProjectRecord(updated);
        setActiveResumedProject(updated);
      }
      setState((prev) => ({
        ...prev,
        turns: [
          ...prev.turns,
          {
            id: `netlify_${Date.now()}`,
            prompt: 'Deploy to Netlify Live',
            response: `🚀 **Netlify Live Deployment Complete!**\n\n- **Live URL:** [${data.deployUrl}](${data.deployUrl})\n- **Site:** \`${data.siteName}\` (${data.filesDeployed} files)`,
            model: 'netlify-deploy',
            profileName: 'Cloud Deploy',
            thinkingLevel: 'LOW',
            streaming: false,
            ms: 0,
            failed: false,
          },
        ],
      }));
      showToast(`Netlify লাইভ হয়েছে: ${data.deployUrl}`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Netlify deployment failed');
    }
  };

  const handleDeployReplitFromApp = async () => {
    if (!developerReplitToken.trim()) {
      showToast('Replit টোকেন দিন (Developer Option > Token Hub)');
      return;
    }
    try {
      const res = await fetch('/api/deploy/replit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-User-Replit-Token': developerReplitToken.trim(),
        },
        body: JSON.stringify({
          title: activeResumedProject?.title || 'BNX Studio Workspace',
          files: activePublishFiles,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (activeResumedProject) {
        const updated: SavedProject = {
          ...activeResumedProject,
          liveDeployUrl: data.replUrl,
          deployProvider: 'replit',
        };
        saveProjectRecord(updated);
        setActiveResumedProject(updated);
      }
      setState((prev) => ({
        ...prev,
        turns: [
          ...prev.turns,
          {
            id: `replit_${Date.now()}`,
            prompt: 'Sync & Run on Replit',
            response: `⚡ **Replit Workspace Synced!**\n\n- **Workspace URL:** [${data.replUrl}](${data.replUrl})\n- **Runner Command:** \`${data.runnerCommand}\` (${data.filesPrepared} files ready)`,
            model: 'replit-sync',
            profileName: 'Replit Runner',
            thinkingLevel: 'LOW',
            streaming: false,
            ms: 0,
            failed: false,
          },
        ],
      }));
      showToast(`Replit রানার প্রস্তুত: ${data.runnerCommand}`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Replit sync failed');
    }
  };

  const handleVerifyRepoBuildFromModal = async (repoFullName: string, command: string) => {
    try {
      const res = await fetch('/api/github/repo-build-verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(developerGithubToken.trim()
            ? { 'X-User-Github-Token': developerGithubToken.trim() }
            : {}),
        },
        body: JSON.stringify({ repo: repoFullName, buildCommand: command }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setDeveloperModalOpen(false);
      setState((prev) => ({
        ...prev,
        view: 'chat',
        turns: [
          ...prev.turns,
          {
            id: `repoverify_${Date.now()}`,
            prompt: `Verify & Auto-Fix Repo: ${data.repo} (${command})`,
            response: `### Repo Build Diagnosis: ${data.repo}\n\n- **Branch:** \`${data.defaultBranch}\`\n- **Latest Run:** ${
              data.latestRun
                ? `[${data.latestRun.name} (${data.latestRun.conclusion || data.latestRun.status})](${data.latestRun.htmlUrl})`
                : 'No workflow runs yet'
            }\n\n${data.diagnosis}`,
            model: 'github-auto-fix',
            profileName: 'Repo Build Verifier',
            thinkingLevel: 'LOW',
            streaming: false,
            ms: 0,
            failed: false,
          },
        ],
      }));
      showToast(`রিপো বিল্ড যাচাই সম্পন্ন: ${data.repo}`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Repo verify failed');
    }
  };

  const handleRunAutomationTurn = async (turn: ChatTurn) => {
    const act = turn.automationAction;
    if (!act) return;
    const canAutomate =
      isAdmin || (userFeatures.developer && userFeatures.aiCommand && userFeatures.aiApp);
    if (!canAutomate) {
      showToast('Admin-এর AI Command & AI App পারমিশন চালু থাকা প্রয়োজন।');
      return;
    }
    const exec = await executeAppAutomation(act.targetApp, act.command);
    showToast(exec.message);
  };

  const handleSaveMacroTurn = (turn: ChatTurn) => {
    const act = turn.automationAction;
    if (!act) return;
    const newMacro: SavedMacro = {
      id: `mac_${Date.now()}`,
      name: `${act.targetApp}: ${act.command.slice(0, 28)}`,
      targetApp: act.targetApp,
      command: act.command,
      autoRun: false,
      createdAt: new Date().toLocaleDateString(),
    };
    setState((prev) => ({
      ...prev,
      macros: [newMacro, ...(prev.macros || [])].slice(0, 30),
    }));
    showToast(`Macro সেভ হয়েছে: ${newMacro.name}`);
  };

  return (
    <div className="fixed inset-0 flex h-[100dvh] flex-col overflow-hidden bg-slate-50 text-slate-900 transition-colors dark:bg-[#070B14] dark:text-slate-100">
      {customBgImage && (
        <div
          className="pointer-events-none fixed inset-0 z-0 bg-cover bg-center transition-opacity duration-700"
          style={{ backgroundImage: `url("${customBgImage.replace(/"/g, '%22')}")` }}
        />
      )}
      {customBgImage && (
        <div
          className="pointer-events-none fixed inset-0 z-0 bg-slate-950 transition-opacity duration-500"
          style={{ opacity: state.bgOpacity }}
        />
      )}

      {activeBgPreset.gradient !== 'none' && (
        <div
          className={`pointer-events-none fixed inset-0 z-0 transition-all duration-1000 ${
            activeBgPreset.grid ? 'bg-circuit-grid' : ''
          }`}
          style={{ backgroundImage: activeBgPreset.gradient }}
        />
      )}

      {state.ambientColorShift && (
        <div
          className="pointer-events-none fixed inset-0 z-0 transition-all duration-[2400ms] ease-in-out"
          style={{
            background: `radial-gradient(circle at 18% 10%, ${activePalette.primary}, transparent 48%), radial-gradient(circle at 84% 26%, ${activePalette.secondary}, transparent 48%), radial-gradient(circle at 50% 92%, ${activePalette.primary}, transparent 52%)`,
          }}
        />
      )}

      {/* Top App Bar — Hidden completely in Linux AI mode so terminal sits unobstructed */}
      {state.view !== 'linux' && (
      <header
        className="relative z-20 shrink-0 bnx-safe-top flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-200/80 bg-white/85 px-2.5 pb-2 backdrop-blur-xl transition-colors duration-[1800ms] dark:border-slate-800/80 dark:text-white sm:flex-nowrap sm:gap-2 sm:px-4"
        style={
          document.documentElement.classList.contains('dark')
            ? { backgroundColor: headerAccent }
            : undefined
        }
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setChatHistoryOpen(true)}
            title="Chat History"
            aria-label="Open Chat History"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100/80 text-slate-700 transition hover:border-cyan-500 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 sm:h-9 sm:w-9"
          >
            <History className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (busy) return showToast('বর্তমান উত্তর শেষ হওয়া পর্যন্ত অপেক্ষা করুন।');
              setActiveResumedProject(null);
              setActiveSessionId(null);
              setState((prev) => ({ ...prev, turns: [], view: 'chat' }));
            }}
            title="নতুন চ্যাট"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100/80 text-slate-700 transition hover:border-cyan-500 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 sm:h-9 sm:w-9"
          >
            <Plus className="h-4 w-4" />
          </button>

          <div className="flex min-w-0 items-center gap-1.5">
            <img
              src={currentUserRecord?.photoURL || state.sessionUser?.photoURL || '/app-icon.jpg'}
              alt={currentUserRecord?.displayName || 'BNX'}
              referrerPolicy="no-referrer"
              onError={(e) => {
                const img = e.currentTarget;
                if (!img.src.endsWith('/app-icon.jpg')) {
                  img.src = '/app-icon.jpg';
                }
              }}
              className="h-6 w-6 shrink-0 aspect-square rounded-lg border border-cyan-400/40 object-cover"
            />
            <span className="font-display truncate text-xs font-black tracking-wider bg-gradient-to-r from-cyan-500 via-indigo-500 to-pink-500 bg-clip-text text-transparent sm:text-sm">
              BNX AI STUDIO
            </span>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {speakingTurnId && (
            <button
              type="button"
              onClick={handleStopSpeak}
              title="স্পিকার থামান"
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border border-sky-500/60 bg-sky-500/15 px-2.5 text-[11px] font-bold text-sky-400 animate-pulse sm:h-9"
            >
              <Square className="h-3 w-3 shrink-0 fill-current" />
              Stop
            </button>
          )}

          {/* Global Voice Speaker Toggle */}
          {(isAdmin || visibility.showVoiceCallControls) && (
            <button
              type="button"
              onClick={() => {
                const nextMuted = !(state.ttsEnabled && !speakerMuted) ? false : true;
                setSpeakerMuted(nextMuted);
                if (nextMuted) handleStopSpeak();
                setState((prev) => ({ ...prev, ttsEnabled: !nextMuted }));
                showToast(nextMuted ? 'গ্লোবাল ভয়েস স্পিকার মিউট হয়েছে' : 'গ্লোবাল ভয়েস স্পিকার চালু হয়েছে');
              }}
              title={state.ttsEnabled && !speakerMuted ? 'ভয়েস স্পিকার চালু (ট্যাপ করে মিউট করুন)' : 'ভয়েস স্পিকার মিউট (ট্যাপ করে চালু করুন)'}
              aria-label="Toggle Global Voice Speaker"
              className={`flex h-8 w-8 shrink-0 aspect-square items-center justify-center rounded-xl border transition sm:h-9 sm:w-9 ${
                state.ttsEnabled && !speakerMuted
                  ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                  : 'border-slate-200 bg-slate-100/80 text-slate-500 hover:border-cyan-500 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-400'
              }`}
            >
              {state.ttsEnabled && !speakerMuted ? (
                <Volume2 className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              )}
            </button>
          )}

          {/* Inbox & Admin Support with Unread Dot Indicator */}
          {(isAdmin || visibility.showMailbox) && (
            <button
              type="button"
              onClick={() => {
                setInboxInitialTab('inbox');
                setInboxOpen(true);
              }}
              title="Two-Way Mailbox & Studio AI Bot"
              className="relative flex h-8 w-8 shrink-0 aspect-square items-center justify-center rounded-xl border border-slate-200 bg-slate-100/80 text-slate-700 transition hover:border-cyan-500 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 sm:h-9 sm:w-9"
            >
              <Mail className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              {unreadInboxCount > 0 && (
                <span
                  aria-label="Unread admin messages"
                  className="absolute top-1 right-1 h-2.5 w-2.5 rounded-full bg-[#FF3B30] shadow-[0_0_8px_#FF3B30] ring-2 ring-white dark:ring-slate-900"
                />
              )}
            </button>
          )}

          {securityStatus.hasPin && (
            <button
              type="button"
              onClick={() => {
                try {
                  sessionStorage.removeItem('bnx_pin_unlocked');
                } catch {
                  // ignore
                }
                setPinLocked(true);
              }}
              title="Lock App (PIN)"
              className="flex h-8 w-8 shrink-0 aspect-square items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-500 transition hover:bg-amber-500/20 sm:h-9 sm:w-9"
            >
              <Lock className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
            </button>
          )}

          {/* [NEW PUBLISHED] Dynamic GitHub-Hosted APK Vault Icon */}
          <button
            type="button"
            onClick={() => setApkVaultOpen(true)}
            title="GitHub APK Vault (Latest Builds)"
            className="flex h-8 shrink-0 items-center gap-1 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-2 text-[11px] font-bold text-cyan-600 transition hover:bg-cyan-500/20 dark:text-cyan-300 sm:h-9"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Vault</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setAdminOpen(true)}
              title="Master Admin Console"
              className="flex h-8 w-8 shrink-0 aspect-square items-center justify-center rounded-xl border border-slate-200 bg-slate-100/80 text-cyan-600 transition hover:border-cyan-500 dark:border-slate-700 dark:bg-slate-800/80 dark:text-cyan-400 sm:h-9 sm:w-9"
            >
              <Shield className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            title="Profile, Channels, Voice & Settings"
            className="flex h-8 w-8 shrink-0 aspect-square items-center justify-center rounded-xl border border-slate-200 bg-slate-100/80 text-cyan-600 transition hover:border-cyan-500 dark:border-slate-700 dark:bg-slate-800/80 dark:text-cyan-400 sm:h-9 sm:w-9"
          >
            <Settings className="h-4 w-4 shrink-0" />
          </button>
        </div>
      </header>
      )}

      {/* Thin Active Provider & Model Strip Directly Beneath Brand Header (Hidden in Linux AI Mode) */}
      {state.view !== 'linux' && (() => {
        const effectiveModelId = state.selectedModel || activeModels[0]?.id || 'gemini-4-hydrogen';
        const effectiveProvId = getProviderForModelId(effectiveModelId, activeModels);
        const baseProvLabel =
          effectiveProvId === 'ollama'
            ? 'Ollama Local'
            : effectiveProvId === 'agentrouter'
            ? 'Agent Router'
            : effectiveProvId === 'groq'
            ? 'Groq LPU'
            : effectiveProvId === 'grok'
            ? 'Grok (xAI)'
            : effectiveProvId === 'openrouter'
            ? 'OpenRouter'
            : effectiveProvId === 'hf'
            ? 'Hugging Face'
            : 'Gemini';
        const isGeneratingActiveImage = state.turns.some(
          (t) => t.streaming && t.isGeneratingImage
        );
        const availableCycleLabels = Array.from(
          new Set(
            isGeneratingActiveImage
              ? ['Gemini', 'Claude', 'Hugging Face', 'OpenRouter', 'Grok (xAI)']
              : [
                  baseProvLabel,
                  'Claude',
                  ...activeModels.map((m) => {
                    const p = getProviderForModelId(m.id, activeModels);
                    return p === 'ollama'
                      ? 'Ollama Local'
                      : p === 'agentrouter'
                      ? 'Agent Router'
                      : p === 'groq'
                      ? 'Groq LPU'
                      : p === 'grok'
                      ? 'Grok (xAI)'
                      : p === 'openrouter'
                      ? 'OpenRouter'
                      : p === 'hf'
                      ? 'Hugging Face'
                      : 'Gemini';
                  }),
                ]
          )
        );
        const provLabel = busy
          ? availableCycleLabels[routerCycleIdx % availableCycleLabels.length] || baseProvLabel
          : baseProvLabel;
        const glowColorClass =
          provLabel === 'Claude'
            ? 'text-purple-400'
            : provLabel === 'Hugging Face'
            ? 'text-amber-400'
            : provLabel === 'OpenRouter'
            ? 'text-emerald-400'
            : provLabel === 'Grok (xAI)'
            ? 'text-fuchsia-400'
            : provLabel === 'Ollama Local'
            ? 'text-teal-400'
            : 'text-cyan-400';
        return (
          <div className="relative z-10 flex items-center justify-between gap-2 border-b border-slate-200/70 bg-white/65 px-3 py-1 text-[11px] backdrop-blur-md dark:border-slate-800/70 dark:bg-[#050811]/75 sm:px-4">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className={`flex min-w-0 items-center gap-1.5 truncate rounded-full border px-2.5 py-0.5 transition ${
                busy
                  ? 'bnx-provider-glow border-cyan-400/80 bg-cyan-500/12 text-white'
                  : 'border-transparent text-slate-600 hover:text-cyan-600 dark:text-slate-300 dark:hover:text-cyan-300'
              }`}
              title="Change Active Model or Profile"
            >
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  busy
                    ? 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.95)] animate-pulse'
                    : 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]'
                }`}
              />
              <span
                className={`shrink-0 font-bold transition-colors ${
                  busy ? glowColorClass : 'text-cyan-600 dark:text-cyan-400'
                }`}
              >
                {provLabel}
              </span>
              <span className="text-slate-400">·</span>
              <span className="truncate font-mono text-[10px] text-slate-700 dark:text-slate-200">
                {busy
                  ? isGeneratingActiveImage
                    ? 'Fast Image Engine'
                    : state.masterAgentMode
                    ? 'Master Agent Running'
                    : 'Smart Routing'
                  : effectiveModelId}
              </span>
            </button>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setState((prev) => {
                    const next = !prev.modelLocked;
                    showToast(
                      next
                        ? `Model Locked: ${effectiveModelId} (Chat, Code & Editor)`
                        : 'Model Lock released (Smart Auto-Routing)'
                    );
                    return { ...prev, modelLocked: next };
                  })
                }
                title={
                  state.modelLocked
                    ? `Model Locked to ${effectiveModelId} across all tabs`
                    : 'Lock active model across Chat, Code & Editor'
                }
                className={`inline-flex items-center gap-1 rounded-lg border px-1.5 py-0.5 font-mono text-[10px] font-bold transition ${
                  state.modelLocked
                    ? 'border-amber-400/70 bg-amber-500/20 text-amber-600 dark:text-amber-300'
                    : 'border-slate-300/70 text-slate-500 hover:border-amber-400/60 dark:border-slate-700 dark:text-slate-400'
                }`}
              >
                {state.modelLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                <span className="hidden sm:inline">{state.modelLocked ? 'Locked' : 'Lock'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setState((prev) => {
                    const next = !prev.masterAgentMode;
                    showToast(
                      next
                        ? 'Master Agent Mode ON — Autonomous Plan → Code → Debug → Test active'
                        : 'Master Agent Mode OFF'
                    );
                    return { ...prev, masterAgentMode: next };
                  })
                }
                title="Toggle Autonomous Master Agent Mode"
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-mono text-[10px] font-bold transition ${
                  state.masterAgentMode
                    ? 'bnx-agent-glow border-cyan-400/80 bg-cyan-500/20 text-cyan-600 dark:text-cyan-300'
                    : 'border-slate-300/70 text-slate-600 hover:border-cyan-400/60 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                <Bot className="h-3 w-3" />
                <span className="hidden sm:inline">Agent</span>
              </button>
              {canAccessLinuxAi && (
                <button
                  type="button"
                  onClick={() => setTermuxBarOpen((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-mono text-[10px] font-bold transition ${
                    termuxBarOpen
                      ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300'
                      : 'border-slate-300/70 text-slate-600 hover:border-emerald-400/60 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Terminal className="h-3 w-3" />
                  Termux
                </button>
              )}
              <span className="hidden font-mono text-[10px] text-slate-500 dark:text-slate-400 sm:inline">
                {activeModels.length > 0 ? `${activeModels.length} live` : 'Auto Failover'}
              </span>
            </div>
          </div>
        );
      })()}

      {/* Real-Time Top Telemetry Bar — Visible ONLY when Offline Chat Mode is ON */}
      {state.view !== 'linux' && offlineChatMode && (
        <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-emerald-500/35 bg-emerald-950/75 px-3 py-1.5 font-mono text-[10px] text-emerald-100 backdrop-blur-md sm:px-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              OFFLINE
            </span>
            <span
              className={
                deviceTelemetry?.thermalStatus === 'Hot'
                  ? 'font-bold text-rose-300'
                  : deviceTelemetry?.thermalStatus === 'Warm'
                  ? 'font-bold text-amber-300'
                  : 'text-emerald-200'
              }
            >
              Thermal: {deviceTelemetry?.thermalStatus || 'Normal'}
              {deviceTelemetry?.thermalTempC ? ` (${deviceTelemetry.thermalTempC}°C)` : ''}
            </span>
            <span
              className={
                (deviceTelemetry?.ramPercent || 0) >= 85
                  ? 'font-bold text-rose-300'
                  : 'text-cyan-200'
              }
            >
              RAM:{' '}
              {deviceTelemetry?.ramTotalMb
                ? `${deviceTelemetry.ramUsedMb}/${deviceTelemetry.ramTotalMb} MB (${deviceTelemetry.ramPercent}%)`
                : 'Monitoring…'}
            </span>
            <span className="text-slate-200">
              Model:{' '}
              {deviceTelemetry?.modelFound
                ? `${deviceTelemetry.modelSizeMb} MB`
                : 'External / Ollama'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {deviceTelemetry?.safetyWarning && (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                <ShieldAlert className="h-3 w-3" />
                {deviceTelemetry.safeToLoad ? 'Caution' : 'Paused'}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setOfflineChatMode(false);
                unloadLocalModelMemory();
                showToast('Offline Mode বন্ধ — RAM ক্লিন করা হয়েছে');
              }}
              className="rounded-md border border-emerald-400/40 bg-emerald-500/20 px-2 py-0.5 text-[9px] font-bold text-emerald-100 hover:bg-emerald-500/35"
            >
              Exit Offline
            </button>
          </div>
        </div>
      )}

      {/* [NEW PUBLISHED] Collapsible Interactive Termux Console Positioned Above Chat Box */}
      {state.view === 'chat' && termuxBarOpen && (
        <React.Suspense fallback={null}>
          <TopTermuxConsole
            open={termuxBarOpen}
            isAdmin={isAdmin}
            adminEmail={currentUserRecord.email}
            adminUid={currentUserRecord.uid}
            onClose={() => setTermuxBarOpen(false)}
            onOpenFullLinux={
              canAccessLinuxAi
                ? () => {
                    setTermuxBarOpen(false);
                    setState((prev) => ({ ...prev, view: 'linux' }));
                  }
                : undefined
            }
            onToast={showToast}
          />
        </React.Suspense>
      )}

      <CallSessionOverlay
        open={callModeOpen}
        isListening={isListening}
        isSpeaking={Boolean(speakingTurnId)}
        speakerMuted={speakerMuted}
        interimSpeech={interimSpeech}
        canScreenShare={isAdmin || visibility.showScreenShare}
        canVoiceControls={isAdmin || visibility.showVoiceCallControls}
        busy={busy}
        onClose={() => setCallModeOpen(false)}
        onToggleMic={() => void handleVoiceInput()}
        onToggleSpeakerMute={() => {
          const next = !speakerMuted;
          setSpeakerMuted(next);
          if (next) handleStopSpeak();
          showToast(next ? 'স্পিকার মিউট হয়েছে' : 'স্পিকার আনমিউট হয়েছে');
        }}
        onStopSpeaking={handleStopSpeak}
        onCaptureFrameToChat={(attachment, promptText) => {
          setState((prev) => ({ ...prev, view: 'chat' }));
          void handleSend(promptText, [attachment]);
        }}
        onNotify={showToast}
      />

      {state.view !== 'linux' && state.announcement.trim() && (
        <div className="relative z-10 border-b border-cyan-500/20 bg-gradient-to-r from-cyan-500/10 via-indigo-500/10 to-pink-500/10 px-4 py-1.5 text-center text-xs font-medium text-slate-700 dark:text-slate-200">
          {state.announcement}
        </div>
      )}

      {/* Main Viewport — Smart Auto-Scroll with User Scroll Override */}
      <main
        ref={mainScrollRef}
        onScroll={() => {
          const el = mainScrollRef.current;
          if (!el) return;
          const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
          const isUp = distFromBottom > 140;
          userScrolledUpRef.current = isUp;
          setShowScrollToBottom(isUp);
        }}
        onWheel={() => {
          const el = mainScrollRef.current;
          if (!el) return;
          const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
          if (distFromBottom > 80) {
            userScrolledUpRef.current = true;
            setShowScrollToBottom(true);
          }
        }}
        onTouchMove={() => {
          const el = mainScrollRef.current;
          if (!el) return;
          const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
          if (distFromBottom > 80) {
            userScrolledUpRef.current = true;
            setShowScrollToBottom(true);
          }
        }}
        className={`relative z-10 min-h-0 flex-1 overflow-y-auto px-3 pt-3 sm:px-4 ${
          state.view === 'chat' ? 'pb-48' : 'pb-32'
        }`}
      >
        {state.view === 'chat' && (
          <ChatView
            turns={state.turns}
            thinkStyle={state.think}
            speakingTurnId={speakingTurnId}
            githubReady={githubReady}
            activeGithubRepo={centralGithubRepo || state.githubRepo}
            activeLiveDeployUrl={activeResumedProject?.liveDeployUrl}
            userUid={currentUserRecord.uid}
            watermark={state.watermark}
            onSpeakTurn={(turn) => handleSpeakText(turn.id, turn.response, true)}
            onStopSpeak={handleStopSpeak}
            onCopy={handleCopy}
            onSaveTurn={handleSaveTurn}
            onSaveMusic={handleSaveMusic}
            onPreviewHtml={(html) => setPreviewHtml(html)}
            onSendToApk={handleSendToApk}
            onBuildTurnApk={handleBuildTurnApk}
            onRetryTurnAutoFix={handleRetryTurnAutoFix}
            onRunAutomationTurn={(t) => void handleRunAutomationTurn(t)}
            onSaveMacroTurn={handleSaveMacroTurn}
            onDiscardMediaTurn={handleDiscardMediaTurn}
            vanishingTurnIds={vanishingTurnIds}
            onToast={showToast}
            scrollAnchorRef={scrollAnchorRef}
          />
        )}

        {state.view === 'projects' && (isAdmin || visibility.showProjectsTab) && (
          <ProjectsView
            isAdmin={isAdmin}
            adminEmail={currentUserRecord.email}
            adminUid={currentUserRecord.uid}
            userUid={currentUserRecord.uid}
            canApkBuild={userFeatures.apkBuild}
            netlifyToken={developerNetlifyToken}
            replitToken={developerReplitToken}
            watermark={state.watermark}
            apkCfg={state.apkCfg}
            githubRepo={state.githubRepo}
            projectNotes={state.projectNotes}
            history={state.history}
            stagedHtml={stagedHtml}
            onChangeApkCfg={(apkCfg) => setState((prev) => ({ ...prev, apkCfg }))}
            onChangeGithubRepo={(githubRepo) => setState((prev) => ({ ...prev, githubRepo }))}
            onChangeProjectNotes={(projectNotes) => setState((prev) => ({ ...prev, projectNotes }))}
            onLoadProjectToBuilder={(proj) => {
              const artifacts = extractArtifactsFromMarkdown(proj.res || '');
              const bundled = bundleHtmlArtifacts(artifacts, proj.embeddedHtml);
              setStagedHtml(bundled || proj.embeddedHtml || '');
              setActiveResumedProject(proj);
              const restoredTurns: ChatTurn[] =
                proj.chatContext && proj.chatContext.length > 0
                  ? proj.chatContext.map((c, idx) => ({
                      id: `resumed_${proj.id}_${idx}`,
                      prompt: c.prompt,
                      response: c.response,
                      model: proj.model || 'gemini-4-hydrogen',
                      profileName: proj.profile || 'Project Resume',
                      thinkingLevel: 'HIGH',
                      streaming: false,
                      ms: proj.ms || 0,
                      failed: false,
                      activeProjectId: proj.id,
                      ...(idx === proj.chatContext!.length - 1 && (proj.appDir || proj.lastInstallUrl)
                        ? {
                            apkBuild: {
                              status: proj.lastInstallUrl ? ('success' as const) : ('idle' as const),
                              appName: proj.apkCfg?.appName || proj.title || 'BNX App',
                              packageId: proj.apkCfg?.pkg || 'com.bnx.app',
                              appDir: proj.appDir,
                              repo: proj.githubRepo,
                              installUrl: proj.lastInstallUrl,
                            },
                          }
                        : {}),
                    }))
                  : [
                      {
                        id: `resumed_${proj.id}`,
                        prompt: proj.prompt,
                        response:
                          proj.res ||
                          (bundled ? `\`\`\`html\n${bundled}\n\`\`\`` : 'প্রজেক্ট লোড হয়েছে — এখান থেকে এডিট বা রিবিল্ড করুন।'),
                        model: proj.model || 'gemini-4-hydrogen',
                        profileName: proj.profile || 'Project Resume',
                        thinkingLevel: 'HIGH',
                        streaming: false,
                        ms: proj.ms || 0,
                        failed: false,
                        generatedImageUrl: proj.imageUrl,
                        activeProjectId: proj.id,
                        ...(proj.appDir || proj.lastInstallUrl
                          ? {
                              apkBuild: {
                                status: proj.lastInstallUrl ? ('success' as const) : ('idle' as const),
                                appName: proj.apkCfg?.appName || proj.title || 'BNX App',
                                packageId: proj.apkCfg?.pkg || 'com.bnx.app',
                                appDir: proj.appDir,
                                repo: proj.githubRepo,
                                installUrl: proj.lastInstallUrl,
                              },
                            }
                          : {}),
                      },
                    ];

              setState((prev) => ({
                ...prev,
                view: 'chat',
                turns: restoredTurns,
                apkCfg: proj.apkCfg ? { ...prev.apkCfg, ...proj.apkCfg } : prev.apkCfg,
                projectNotes: proj.projectNotes || prev.projectNotes,
              }));
              showToast(`"${proj.title || 'Project'}" চ্যাট ও বিল্ডারে পুনরায় লোড হয়েছে!`);
            }}
            onRenameProject={(id, nextTitle) => {
              setState((prev) => ({
                ...prev,
                history: prev.history.map((h) => (h.id === id ? { ...h, title: nextTitle } : h)),
              }));
              showToast('প্রজেক্ট রিনেম হয়েছে');
            }}
            onSaveBuiltApkProject={saveProjectRecord}
            onStartPipelinePrompt={(pipelinePrompt) => {
              setState((prev) => ({ ...prev, view: 'chat' }));
              void handleSend(pipelinePrompt);
            }}
            onUpdateProjectDeploy={(id, liveDeployUrl, provider) => {
              const target = state.history.find((h) => h.id === id);
              if (target) {
                saveProjectRecord({
                  ...target,
                  liveDeployUrl,
                  deployProvider: provider,
                });
              }
            }}
            onRequestDeploy={(target, projectId) => setDeployModalTarget({ target, projectId })}
            onDeleteProject={(id) => {
              setState((prev) => ({ ...prev, history: prev.history.filter((x) => x.id !== id) }));
              if (auth.currentUser) {
                void deleteUserProjectFromFirestore(currentUserRecord.uid, id).catch(() => {});
              }
            }}
            onClearProjects={() => setState((prev) => ({ ...prev, history: [] }))}
            onToast={(m) => {
              showToast(m);
              if (m.includes('Cached Android')) sendSystemNotification('Android Bundle Ready', m);
            }}
            onCopy={handleCopy}
            onPreviewHtml={(html) => setPreviewHtml(html)}
          />
        )}

        {state.view === 'media' && (isAdmin || visibility.showMediaTab) && (
          <React.Suspense
            fallback={
              <div className="flex min-h-[40vh] items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-cyan-400" />
              </div>
            }
          >
            <MediaStudioView
              isAdmin={isAdmin}
              adminEmail={currentUserRecord.email}
              adminUid={currentUserRecord.uid}
              userUid={currentUserRecord.uid}
              githubRepo={state.githubRepo}
              watermark={state.watermark}
              canPhoto={userFeatures.photo}
              canVideo={userFeatures.video}
              filterEnabled={state.contentFilterEnabled !== false}
              voiceGender={state.voiceGender}
              imageModel={state.taskModels.image}
              ttsModel={state.taskModels.videoAudio}
              onSaveMediaProject={(proj) => {
                saveProjectRecord(proj);
                showToast('ফটো Projects ট্যাবে সেভ হয়েছে');
              }}
              onToast={showToast}
            />
          </React.Suspense>
        )}

        {state.view === 'code' && (isAdmin || visibility.showCodeTab) && (
          <CodeView
            turns={state.turns}
            onPreviewHtml={(html) => setPreviewHtml(html)}
            onCopy={handleCopy}
          />
        )}

        {state.view === 'linux' && canAccessLinuxAi && (
          <React.Suspense
            fallback={
              <div className="flex min-h-[40vh] items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
              </div>
            }
          >
            <LinuxAiView
              canAccess={canAccessLinuxAi}
              isAdmin={isAdmin}
              userEmail={currentUserRecord.email}
              userName={currentUserRecord.displayName}
              filterEnabled={state.contentFilterEnabled !== false}
              onBack={() => setState((prev) => ({ ...prev, view: 'chat' }))}
            />
          </React.Suspense>
        )}
      </main>

      {/* Clean Elevated Floating Composer + Active Project Banner + Plus Menu + Microphone Wave */}
      {state.view === 'chat' && busy && !isListening && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[102px] z-20 mx-auto flex w-full max-w-4xl justify-center px-3">
          <div className="pointer-events-auto flex shrink-0 items-center gap-2.5 rounded-full border border-cyan-500/45 bg-[#080E1E] px-4 py-2 text-xs font-semibold text-white shadow-[0_0_24px_rgba(34,211,238,0.22)]">
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-cyan-400" />
            <span className="truncate">
              {state.turns.some((t) => t.streaming && t.isGeneratingImage)
                ? 'Rendering image across 4 APIs…'
                : 'Generating live response…'}
            </span>
            <button
              type="button"
              onClick={handleCancelGeneration}
              title="Stop / Cancel Generation"
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-rose-500 active:scale-95"
            >
              <Square className="h-2.5 w-2.5 shrink-0 fill-current" />
              Stop
            </button>
          </div>
        </div>
      )}
      {state.view === 'chat' && (
        <div
          aria-hidden={busy && !isListening}
          className={`pointer-events-none fixed inset-x-0 bottom-[96px] z-20 mx-auto w-full max-w-4xl px-3 bnx-safe-bottom transition-all duration-300 ease-out sm:px-4 ${
            busy && !isListening
              ? 'invisible translate-y-24 opacity-0'
              : 'visible translate-y-0 opacity-100'
          }`}
        >
          {activeResumedProject && (
            <div className="pointer-events-auto mb-2 flex items-center justify-between gap-2 rounded-2xl border border-cyan-500/40 bg-slate-950/90 px-3 py-1.5 text-[11px] text-cyan-200 shadow-lg backdrop-blur-md">
              <div className="min-w-0 truncate">
                <span className="font-bold text-cyan-400">Active Project:</span>{' '}
                {activeResumedProject.title || activeResumedProject.prompt}
                {activeResumedProject.appDir ? ` · ${activeResumedProject.appDir}` : ''}
              </div>
              <button
                type="button"
                onClick={() => setActiveResumedProject(null)}
                className="shrink-0 rounded-lg px-1.5 py-0.5 text-[10px] font-bold text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                Detach
              </button>
            </div>
          )}
          {/* [NEW PUBLISHED] Live Animated Voice Input Soundwave / Visualizer Overlay */}
          {isListening && (
            <div className="pointer-events-auto mb-2 flex items-center justify-between gap-3 rounded-2xl border border-cyan-400/50 bg-[#050a18]/95 px-4 py-2.5 text-xs font-bold text-white shadow-[0_0_24px_rgba(34,211,238,0.28)] backdrop-blur-xl">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-6 shrink-0 items-end gap-1">
                  {[0, 0.12, 0.24, 0.08, 0.3, 0.18, 0.36].map((delay, idx) => (
                    <span
                      key={idx}
                      style={{ animationDelay: `${delay}s` }}
                      className="bnx-soundwave-bar h-full w-1 rounded-full bg-gradient-to-t from-cyan-400 via-indigo-400 to-pink-500"
                    />
                  ))}
                </div>
                <div className="min-w-0">
                  <div className="font-mono text-[9px] tracking-wider text-cyan-300 uppercase">
                    Voice Visualizer Active
                  </div>
                  <div className="truncate text-xs text-white">
                    {interimSpeech
                      ? interimSpeech
                      : `শুনছি (${
                          state.voiceLanguage === 'auto'
                            ? 'Auto'
                            : state.voiceLanguage === 'bn-BD'
                            ? 'বাংলা'
                            : 'EN'
                        }) — কথা বলুন…`}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={stopVoiceInput}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-rose-600 px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-rose-500"
              >
                <MicOff className="h-3 w-3" /> Stop
              </button>
            </div>
          )}

          {/* Composer Plus (+) Menu Popover */}
          {plusMenuOpen && (
            <div className="pointer-events-auto mb-2 w-60 rounded-2xl border border-slate-200 bg-white/95 p-1.5 shadow-2xl backdrop-blur-xl dark:border-slate-700 dark:bg-slate-900/95">
              <button
                type="button"
                onClick={() => {
                  setPlusMenuOpen(false);
                  fileInputRef.current?.click();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <FileUp className="h-4 w-4 text-cyan-500" />
                Upload Code / File
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlusMenuOpen(false);
                  cameraInputRef.current?.click();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Camera className="h-4 w-4 text-emerald-500" />
                Take Photo (Camera)
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlusMenuOpen(false);
                  galleryInputRef.current?.click();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ImageIcon className="h-4 w-4 text-pink-500" />
                Pick Photo / Video
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlusMenuOpen(false);
                  setProjectPickerOpen(true);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <FolderKanban className="h-4 w-4 text-indigo-500" />
                Attach Saved Project ({state.history.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlusMenuOpen(false);
                  setGithubModalMode('import');
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Github className="h-4 w-4 text-cyan-500" />
                Import from GitHub
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlusMenuOpen(false);
                  setGithubModalMode('publish');
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <UploadCloud className="h-4 w-4 text-emerald-500" />
                Publish to GitHub Repo
              </button>
            </div>
          )}

          {/* Arrow Action Menu Popover (Live Voice Chat, Display Over Apps & Quick Tools) */}
          {actionMenuOpen && (
            <div className="pointer-events-auto ml-auto mb-2 w-72 rounded-2xl border border-cyan-500/35 bg-white/95 p-2 shadow-2xl backdrop-blur-xl dark:border-slate-700 dark:bg-slate-900/95">
              <div className="mb-1.5 flex items-center justify-between px-2 py-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                <span>Quick Actions &amp; Voice Controls</span>
                <button
                  type="button"
                  onClick={() => setActionMenuOpen(false)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {(isAdmin || visibility.showVoiceCallControls) && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !liveVoiceChat;
                    setLiveVoiceChat(next);
                    setActionMenuOpen(false);
                    if (next) {
                      setSpeakerMuted(false);
                      setState((prev) => ({ ...prev, ttsEnabled: true }));
                      if (!isListening && !micWantedRef.current) {
                        void handleVoiceInput();
                      }
                      showToast('Live Voice Chat চালু হয়েছে — কথা বলুন, AI ভয়েস ও টেক্সটে উত্তর দেবে');
                    } else {
                      stopVoiceInput();
                      handleStopSpeak();
                      showToast('Live Voice Chat বন্ধ হয়েছে');
                    }
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold transition ${
                    liveVoiceChat
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-emerald-500" />
                    Live Voice Chat (AI Conversation)
                  </span>
                  <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] dark:bg-slate-800">
                    {liveVoiceChat ? 'ON' : 'OFF'}
                  </span>
                </button>
              )}

              {/* Offline Local LLM Chat Toggle */}
              <button
                type="button"
                onClick={() => {
                  const next = !offlineChatMode;
                  setActionMenuOpen(false);
                  if (next) {
                    const snap = readDeviceTelemetry();
                    setDeviceTelemetry(snap);
                    if (!snap.safeToLoad && snap.safetyWarning) {
                      showToast(snap.safetyWarning);
                    } else {
                      showToast('Offline Chat Mode ON — Local Ollama / .gguf (RAM Guard active)');
                    }
                    setOfflineChatMode(true);
                  } else {
                    setOfflineChatMode(false);
                    unloadLocalModelMemory();
                    showToast('Offline Chat Mode OFF — RAM cleared');
                  }
                }}
                className={`mt-1 flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold transition ${
                  offlineChatMode
                    ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Terminal className="h-4 w-4 text-emerald-500" />
                  Offline Chat (Local LLM)
                </span>
                <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] dark:bg-slate-800">
                  {offlineChatMode ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const native = getBnxNative();
                  const nextOverlay = !state.overlayEnabled;
                  if (nextOverlay) {
                    native?.requestOverlayBubble?.();
                    native?.startFloatingVoiceOverlay?.();
                  } else {
                    native?.hideOverlayBubble?.();
                  }
                  setState((prev) => ({
                    ...prev,
                    overlayEnabled: nextOverlay,
                    floatingBubbleOpen: nextOverlay,
                    automationPermissions: {
                      ...(prev.automationPermissions || {
                        accessibility: false,
                        overlay: false,
                        intentLauncher: true,
                      }),
                      overlay: nextOverlay || Boolean(prev.automationPermissions?.overlay),
                    },
                  }));
                  setActionMenuOpen(false);
                  showToast(
                    nextOverlay
                      ? 'Display Over Other Apps ও Floating Voice Orb চালু হয়েছে'
                      : 'Floating Overlay ব্যাকগ্রাউন্ডে হাইড করা হয়েছে'
                  );
                }}
                className={`mt-1 flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold transition ${
                  state.overlayEnabled
                    ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-cyan-500" />
                  Display Over Other Apps
                </span>
                <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] dark:bg-slate-800">
                  {state.overlayEnabled ? 'ON' : 'OFF'}
                </span>
              </button>

              {(isAdmin || visibility.showVoiceCallControls) && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const nextLang =
                        state.voiceLanguage === 'auto'
                          ? 'bn-BD'
                          : state.voiceLanguage === 'bn-BD'
                          ? 'en-US'
                          : 'auto';
                      setState((prev) => ({
                        ...prev,
                        voiceLanguage: nextLang,
                      }));
                      showToast(
                        nextLang === 'auto'
                          ? 'Language: Auto-Detect (BN / EN)'
                          : nextLang === 'bn-BD'
                          ? 'ভয়েস ও উত্তর ভাষা: বাংলা (bn-BD)'
                          : 'Voice & Reply Language: English (en-US)'
                      );
                    }}
                    className="mt-1 flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <span className="flex items-center gap-2">
                      <Globe className="h-4 w-4 text-indigo-500" />
                      Voice Language
                    </span>
                    <span className="font-mono text-[11px] font-bold text-indigo-500">
                      {state.voiceLanguage === 'auto'
                        ? 'AUTO'
                        : state.voiceLanguage === 'bn-BD'
                        ? 'BN'
                        : 'EN'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActionMenuOpen(false);
                      setCallModeOpen(true);
                    }}
                    className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Phone className="h-4 w-4 text-emerald-500" />
                    Call &amp; Screen Share Mode
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const nextMuted = !speakerMuted;
                      setSpeakerMuted(nextMuted);
                      if (nextMuted) handleStopSpeak();
                      setState((prev) => ({ ...prev, ttsEnabled: !nextMuted }));
                      showToast(nextMuted ? 'অটো স্পিকার মিউট হয়েছে' : 'অটো স্পিকার চালু হয়েছে');
                    }}
                    className="mt-1 flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <span className="flex items-center gap-2">
                      {state.ttsEnabled && !speakerMuted ? (
                        <Volume2 className="h-4 w-4 text-cyan-500" />
                      ) : (
                        <VolumeX className="h-4 w-4 text-slate-400" />
                      )}
                      Auto AI Voice Speaker
                    </span>
                    <span className="text-[10px] font-bold">
                      {state.ttsEnabled && !speakerMuted ? 'ON' : 'MUTED'}
                    </span>
                  </button>
                </>
              )}

              <div className="my-1 border-t border-slate-200 dark:border-slate-800" />

              {(isAdmin || visibility.showSupportHub) && (
                <button
                  type="button"
                  onClick={() => {
                    setActionMenuOpen(false);
                    setSupportHubOpen(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <SupportHeadsetIcon className="h-4 w-4" />
                  Support Hub &amp; Ticket
                </button>
              )}

              {(isAdmin || visibility.showDeveloperOption) && (
                <button
                  type="button"
                  onClick={() => {
                    setActionMenuOpen(false);
                    setDeveloperModalOpen(true);
                  }}
                  className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Terminal className="h-4 w-4 text-indigo-500" />
                  Developer Option &amp; Tokens
                </button>
              )}

              <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
              <div className="px-2 pt-1 pb-0.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                History &amp; Workspace
              </div>

              {(isAdmin || visibility.showMusicHistory) && (
                <button
                  type="button"
                  onClick={() => {
                    setActionMenuOpen(false);
                    setMusicOpen(true);
                  }}
                  className="mt-0.5 flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <span className="flex items-center gap-2">
                    <Music className="h-4 w-4 text-pink-500" />
                    Music History
                  </span>
                  {state.musicHistory.length > 0 && (
                    <span className="font-mono text-[10px] font-bold text-pink-500">
                      {state.musicHistory.length}
                    </span>
                  )}
                </button>
              )}

              {canAccessLinuxAi && (
                <button
                  type="button"
                  onClick={() => {
                    setActionMenuOpen(false);
                    setState((prev) => ({ ...prev, view: 'linux' }));
                  }}
                  className="mt-1 flex w-full items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-left text-xs font-bold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
                >
                  <span className="flex items-center gap-2">
                    <Terminal className="h-4 w-4 text-emerald-500" />
                    <span>
                      Linux AI <span className="text-[10px] font-semibold opacity-75">· History</span>
                    </span>
                  </span>
                  <span className="rounded-md bg-emerald-600 px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                    PRO/DEV
                  </span>
                </button>
              )}

              {/* Global Uncensored / Content Filter Toggle directly below Linux AI */}
              <button
                type="button"
                onClick={() => {
                  const nextFilter = !(state.contentFilterEnabled !== false);
                  setState((prev) => ({ ...prev, contentFilterEnabled: nextFilter }));
                  showToast(
                    nextFilter
                      ? 'Content Filter ON — সাধারণ নিরাপদ ফিল্টার সক্রিয়'
                      : 'Uncensored Mode Active — ক্লায়েন্ট প্রম্পট ফিল্টার বন্ধ (রিসার্চ ও ক্রিয়েটিভ মোড)'
                  );
                }}
                className={`mt-1 flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                  state.contentFilterEnabled === false
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Shield className={`h-4 w-4 ${state.contentFilterEnabled === false ? 'text-amber-500' : 'text-cyan-500'}`} />
                  <span>Uncensored / Filter</span>
                </span>
                <span
                  className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-extrabold ${
                    state.contentFilterEnabled === false
                      ? 'bg-amber-500 text-white'
                      : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                  }`}
                >
                  {state.contentFilterEnabled === false ? 'OFF · RAW' : 'ON'}
                </span>
              </button>
            </div>
          )}

          {composerImages.length > 0 && (
            <div className="pointer-events-auto mb-2 flex flex-wrap gap-2 rounded-2xl border border-slate-200/80 bg-white/92 p-2 shadow-lg backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/92">
              {composerImages.map((img) => (
                <div
                  key={img.id}
                  className="group relative flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50 pr-2 dark:border-slate-700 dark:bg-slate-950"
                >
                  <img
                    src={img.dataUrl}
                    alt={img.name}
                    className="h-10 w-10 rounded-l-xl object-cover"
                  />
                  <span className="max-w-[110px] truncate text-[10px] font-semibold text-slate-700 dark:text-slate-200">
                    {img.name}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setComposerImages((prev) => prev.filter((item) => item.id !== img.id))
                    }
                    className="flex h-5 w-5 items-center justify-center rounded-full bg-rose-500/15 text-rose-500 hover:bg-rose-500 hover:text-white"
                    title="Remove image"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!composerDragOver) setComposerDragOver(true);
            }}
            onDragLeave={() => setComposerDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setComposerDragOver(false);
              const dropped = Array.from(e.dataTransfer?.files || []);
              if (dropped.length > 0) {
                void appendMediaFilesToComposer(dropped, 'Dropped');
              }
            }}
            style={{
              borderColor: composerDragOver ? '#22d3ee' : activePalette.borderTint,
              boxShadow: `0 14px 36px -10px ${activePalette.glow}, 0 6px 20px rgba(0,0,0,0.16)`,
            }}
            className="pointer-events-auto flex items-center gap-1.5 rounded-[28px] border bg-white/92 p-1.5 backdrop-blur-2xl transition-all duration-[2000ms] dark:bg-slate-900/92"
          >
            <button
              type="button"
              onClick={() => setPlusMenuOpen((v) => !v)}
              title="সংযুক্ত করুন (+)"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {plusMenuOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() =>
                setState((prev) => ({ ...prev, enableWebSearch: !prev.enableWebSearch }))
              }
              title={state.enableWebSearch ? 'ওয়েব সার্চ চালু' : 'ওয়েব সার্চ বন্ধ'}
              className={`flex h-9 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11px] font-bold transition ${
                state.enableWebSearch
                  ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                  : 'bg-slate-100 text-slate-400 dark:bg-slate-800'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              value={prompt}
              onChange={(e) => {
                setPrompt(e.target.value);
                growTextarea(e.target);
              }}
              onPaste={(e) => {
                const items = Array.from(e.clipboardData?.items || []);
                const pastedImages: File[] = [];
                for (const item of items) {
                  if (item.kind === 'file' && item.type.startsWith('image/')) {
                    const f = item.getAsFile();
                    if (f) pastedImages.push(f);
                  }
                }
                if (pastedImages.length > 0) {
                  e.preventDefault();
                  void appendMediaFilesToComposer(pastedImages, 'Clipboard');
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={
                composerDragOver
                  ? 'এখানে ছবি, ভিডিও বা কোড ফাইল ছাড়ুন…'
                  : 'আপনি কী তৈরি বা জানতে চান লিখুন (অথবা ছবি পেস্ট/ড্রপ করুন)…'
              }
              className="max-h-[120px] min-w-0 flex-1 resize-none bg-transparent px-1.5 py-2 text-sm text-slate-900 placeholder-slate-400 outline-none dark:text-white"
            />

            <button
              type="button"
              onClick={() => setActionMenuOpen((v) => !v)}
              title="Quick Actions, Live Voice Chat & Overlay Menu"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition ${
                actionMenuOpen || liveVoiceChat
                  ? 'border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                  : 'border-slate-200 bg-slate-100 text-slate-700 hover:border-cyan-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <ChevronUp
                className={`h-4 w-4 transition-transform duration-200 ${
                  actionMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {busy ? (
              <button
                type="button"
                onClick={handleCancelGeneration}
                title="Stop / Cancel Generation"
                className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-rose-600 px-3.5 text-xs font-bold text-white shadow-md shadow-rose-500/35 transition hover:bg-rose-500 active:scale-95"
              >
                <Square className="h-3 w-3 fill-current" />
                <span className="hidden sm:inline">Stop</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!prompt.trim() && composerImages.length === 0}
                onClick={() => void handleSend()}
                title="পাঠান"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-cyan-400 via-purple-500 to-pink-500 text-white shadow-md transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-65"
              >
                <Send className="h-4 w-4" />
              </button>
            )}
          </div>

          {showScrollToBottom && state.view === 'chat' && (
            <button
              type="button"
              aria-label="Scroll to bottom"
              onClick={() => {
                userScrolledUpRef.current = false;
                setShowScrollToBottom(false);
                scrollAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
              }}
              className="pointer-events-auto absolute -top-14 left-1/2 z-40 flex h-9 w-9 -translate-x-1/2 items-center justify-center rounded-full border border-cyan-400/50 bg-slate-900/90 text-cyan-200 shadow-[0_6px_18px_rgba(34,211,238,0.35)] backdrop-blur-md transition hover:bg-cyan-600 hover:text-white active:scale-95"
            >
              <ArrowDown className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {/* Floating Overlay AI Orb + Quick Action Bubble Menu (High Priority System Overlay) */}
      {state.overlayEnabled && (isAdmin || visibility.showOverlayOrb) && (
        <div className="fixed right-5 bottom-28 z-[99999] flex flex-col items-end gap-2">
          {orbMenuOpen && (
            <div className="w-48 rounded-2xl border border-cyan-500/35 bg-slate-950/95 p-1.5 text-xs font-semibold text-white shadow-2xl backdrop-blur-xl">
              <button
                type="button"
                onClick={() => {
                  setOrbMenuOpen(false);
                  setState((prev) => ({ ...prev, view: 'chat' }));
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left hover:bg-white/10"
              >
                <Send className="h-3.5 w-3.5 text-cyan-400" /> Quick AI Chat
              </button>
              {(isAdmin || visibility.showVoiceCallControls) && (
                <button
                  type="button"
                  onClick={() => {
                    setOrbMenuOpen(false);
                    setCallModeOpen(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left hover:bg-white/10"
                >
                  <Phone className="h-3.5 w-3.5 text-emerald-400" /> Call / Screen Share
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setOrbMenuOpen(false);
                  setSettingsOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left hover:bg-white/10"
              >
                <Settings className="h-3.5 w-3.5 text-indigo-400" /> Overlay & Settings
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => setOrbMenuOpen((v) => !v)}
            title="BNX Display Over Apps Quick Orb"
            className="flex h-14 w-14 items-center justify-center rounded-full border border-cyan-400/50 bg-slate-950/85 shadow-[0_0_25px_rgba(34,211,238,0.45)] backdrop-blur-md transition hover:scale-105"
          >
            <ProcessingCoreOrb size={42} variant="orb" />
          </button>
        </div>
      )}

      {/* Floating Pill Bottom Navigation — Hidden in Linux AI Mode */}
      {state.view !== 'linux' && (
      <PillNavbar
        activeView={state.view}
        speed={state.speed}
        isPro={isPro}
        speedOpen={speedMenuOpen}
        accentGlow={activePalette.glow}
        visibility={visibility}
        isAdmin={isAdmin}
        canLinuxAi={canAccessLinuxAi}
        showVoiceOrb={isAdmin || visibility.showVoiceCallControls}
        isListening={isListening}
        liveVoiceActive={liveVoiceChat}
        onToggleVoiceMode={() => {
          if (isListening || liveVoiceChat) {
            setLiveVoiceChat(false);
            stopVoiceInput();
            handleStopSpeak();
            showToast('লাইভ ভয়েস মোড বন্ধ হয়েছে');
            return;
          }
          setLiveVoiceChat(true);
          setSpeakerMuted(false);
          setState((prev) => ({ ...prev, ttsEnabled: true }));
          void handleVoiceInput();
          showToast('লাইভ ভয়েস মোড চালু (বাংলা + English Auto-Detect)');
        }}
        onSelectView={(view) => {
          if (view === 'linux' && !canAccessLinuxAi) {
            showToast('Linux AI অ্যাক্সেস লক করা — অ্যাডমিনের অনুমতি প্রয়োজন।');
            return;
          }
          setSpeedMenuOpen(false);
          setPlusMenuOpen(false);
          setState((prev) => ({ ...prev, view }));
        }}
        onToggleSpeedMenu={() => setSpeedMenuOpen((v) => !v)}
        onSelectSpeed={handleSelectSpeed}
      />
      )}

      {/* Saved Project Attachment Picker Modal (from Composer +) */}
      {projectPickerOpen && (
        <div
          onClick={() => setProjectPickerOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[75vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <span className="font-display text-sm font-bold">Attach Saved Project</span>
              <button
                type="button"
                onClick={() => setProjectPickerOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {state.history.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  এখনো কোনো প্রজেক্ট সেভ করা নেই।
                </p>
              ) : (
                state.history.map((proj) => (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => {
                      setPrompt(
                        (prev) =>
                          `${prev ? prev + '\n\n' : ''}[Project: ${proj.title || proj.prompt}]\n${(proj.embeddedHtml || proj.res).slice(0, 4000)}`
                      );
                      setProjectPickerOpen(false);
                      showToast('প্রজেক্ট কনটেক্সট চ্যাটে সংযুক্ত হয়েছে');
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-cyan-500 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="text-[10px] font-bold text-cyan-600 uppercase dark:text-cyan-400">
                      {inferProjectCategory(proj)}
                    </div>
                    <div className="line-clamp-1 text-xs font-bold text-slate-900 dark:text-white">
                      {proj.title || proj.prompt}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {inboxOpen && (
        <ReportInboxModal
          mails={state.mails}
          currentUser={currentUserRecord}
          isAdmin={isAdmin}
          isProActive={isPro}
          speakingTurnId={speakingTurnId}
          initialTab={inboxInitialTab}
          onSpeakText={handleSpeakText}
          onStopSpeak={handleStopSpeak}
          onClose={() => setInboxOpen(false)}
          onMarkMailRead={handleMarkMailRead}
          onSendReport={handleSendUserReport}
          onReplyMail={handleReplyMail}
        />
      )}

      {supportHubOpen && (
        <SupportHubModal
          socialLinks={state.socialLinks}
          onClose={() => setSupportHubOpen(false)}
          onSendReport={handleSendUserReport}
          onOpenStudioBot={() => {
            setSupportHubOpen(false);
            setInboxInitialTab('bot');
            setInboxOpen(true);
          }}
        />
      )}

      {developerModalOpen && (
        <DeveloperControllerModal
          isAdmin={isAdmin}
          hasDeveloperAccess={userFeatures.developer}
          features={userFeatures}
          developerToken={developerGithubToken}
          netlifyToken={developerNetlifyToken}
          replitToken={developerReplitToken}
          githubRepo={centralGithubRepo || state.githubRepo}
          deviceId={deviceId}
          onSetDeveloperToken={setDeveloperGithubToken}
          onSetNetlifyToken={setDeveloperNetlifyToken}
          onSetReplitToken={setDeveloperReplitToken}
          onRequestDeveloperAccess={handleRequestDeveloperAccess}
          onOpenGithubImport={() => setGithubModalMode('import')}
          onOpenGithubPublish={() => setGithubModalMode('publish')}
          onDeployNetlify={() => handleDeployNetlifyFromApp()}
          onRequestMultiCloudDeploy={() =>
            setDeployModalTarget({
              target: {
                title: activeResumedProject?.title || 'BNX Studio App',
                siteName: activeResumedProject?.title || 'bnx-studio-live',
                html: activePublishFiles['index.html'] || stagedHtml || '',
                files: activePublishFiles,
                repoUrl: state.githubRepo ? `https://github.com/${state.githubRepo}` : undefined,
              },
              projectId: activeResumedProject?.id,
            })
          }
          onDeployReplit={handleDeployReplitFromApp}
          onVerifyRepoBuild={handleVerifyRepoBuildFromModal}
          onClose={() => setDeveloperModalOpen(false)}
          onToast={showToast}
        />
      )}

      {githubModalMode && (
        <GithubFlowModal
          initialMode={githubModalMode}
          isAdmin={isAdmin}
          userUid={currentUserRecord.uid}
          userEmail={currentUserRecord.email}
          userName={currentUserRecord.displayName}
          developerToken={developerGithubToken}
          hasDeveloperAccess={userFeatures.developer || isAdmin}
          defaultRepoSlug={isAdmin ? state.githubRepo : ''}
          publishFiles={activePublishFiles}
          publishTitle={activeResumedProject?.title || 'bnx-studio-project'}
          onClose={() => setGithubModalMode(null)}
          onImportedRepo={(imp) => {
            if (auth.currentUser) {
              void upsertConnectedRepoInFirestore({
                ownerUid: currentUserRecord.uid,
                ownerName: currentUserRecord.displayName,
                ownerEmail: currentUserRecord.email,
                repoFullName: imp.repo,
                defaultBranch: imp.branch,
                privateRepo: false,
              }).catch(() => {});
            }
            const summaryMarkdown = Object.entries(imp.files)
              .map(([fPath, content]) => `### File: \`${fPath}\`\n\`\`\`\n${content}\n\`\`\``)
              .join('\n\n');
            const newProj: SavedProject = {
              id: `gh_${Date.now()}`,
              title: imp.repo,
              category: imp.previewHtml ? 'html' : 'apps',
              buildStatus: imp.previewHtml ? 'web_ready' : 'draft',
              prompt: `Imported GitHub Repo: ${imp.repo} (${imp.branch})`,
              res: summaryMarkdown.slice(0, 14000),
              model: state.taskModels.coding || 'gemini-4-hydrogen',
              profile: 'GitHub Import',
              ms: 0,
              at: new Date().toLocaleString(),
              githubRepo: imp.repo,
              files: imp.files,
              embeddedHtml: imp.previewHtml || undefined,
            };
            saveProjectRecord(newProj);
            setActiveResumedProject(newProj);
            if (imp.previewHtml) setStagedHtml(imp.previewHtml);
            setState((prev) => ({
              ...prev,
              view: 'chat',
              turns: [
                ...prev.turns,
                {
                  id: `gh_imp_${Date.now()}`,
                  prompt: `Import GitHub Repo: ${imp.repo} (${imp.branch})`,
                  response: `**${imp.repo}** (${imp.branch}) থেকে ${Object.keys(imp.files).length}টি ফাইল সফলভাবে ইমপোর্ট ও প্রজেক্ট হিসেবে যুক্ত হয়েছে!\n\n${summaryMarkdown.slice(0, 8000)}`,
                  model: 'github-sync',
                  profileName: 'GitHub Importer',
                  thinkingLevel: 'LOW',
                  streaming: false,
                  ms: 0,
                  failed: false,
                  activeProjectId: newProj.id,
                },
              ],
            }));
          }}
          onPublishedRepo={(fullName, repoUrl) => {
            if (auth.currentUser) {
              void upsertConnectedRepoInFirestore({
                ownerUid: currentUserRecord.uid,
                ownerName: currentUserRecord.displayName,
                ownerEmail: currentUserRecord.email,
                repoFullName: fullName,
                defaultBranch: 'main',
                privateRepo: false,
              }).catch(() => {});
            }
            setState((prev) => ({
              ...prev,
              turns: [
                ...prev.turns,
                {
                  id: `gh_pub_${Date.now()}`,
                  prompt: `Publish to GitHub: ${fullName}`,
                  response: `প্রজেক্ট সফলভাবে GitHub-এ পাবলিশ হয়েছে!\n\n- **Repository:** [${fullName}](${repoUrl})`,
                  model: 'github-sync',
                  profileName: 'GitHub Publisher',
                  thinkingLevel: 'LOW',
                  streaming: false,
                  ms: 0,
                  failed: false,
                },
              ],
            }));
          }}
          onOpenDeveloperModal={() => {
            setGithubModalMode(null);
            setDeveloperModalOpen(true);
          }}
          onToast={showToast}
        />
      )}

      {musicOpen && (
        <MusicHistoryModal
          items={state.musicHistory}
          canLinuxAi={canAccessLinuxAi}
          onOpenLinuxAi={() => setState((prev) => ({ ...prev, view: 'linux' }))}
          onClose={() => setMusicOpen(false)}
          onCopy={handleCopy}
          onDelete={(id) =>
            setState((prev) => ({
              ...prev,
              musicHistory: prev.musicHistory.filter((m) => m.id !== id),
            }))
          }
          onClearAll={() => setState((prev) => ({ ...prev, musicHistory: [] }))}
          onLoadPrompt={(nextPrompt) => {
            setState((prev) => ({ ...prev, view: 'chat' }));
            setPrompt(nextPrompt);
            textareaRef.current?.focus();
          }}
        />
      )}

      {settingsOpen && (
        <SettingsSheet
          user={currentUserRecord}
          isAdmin={isAdmin}
          isPro={isPro}
          isProActive={isPro}
          developerToken={developerGithubToken}
          hasSecurityPin={securityStatus.hasPin}
          lockOnStart={securityStatus.lockOnStart !== false}
          visibility={visibility}
          deviceId={deviceId}
          theme={state.theme}
          bgTheme={state.bgTheme}
          bgUrl={state.bgUrl}
          bgPhotoData={state.bgPhotoData}
          bgOpacity={state.bgOpacity}
          selectedModel={state.selectedModel}
          think={state.think}
          bar={state.bar}
          ambientColorShift={state.ambientColorShift}
          overlayEnabled={state.overlayEnabled}
          voiceLanguage={state.voiceLanguage}
          voiceGender={state.voiceGender}
          customVoiceUrl={state.customVoiceUrl}
          voicePitch={state.voicePitch}
          voiceRate={state.voiceRate}
          ttsEnabled={state.ttsEnabled}
          notificationsEnabled={state.notificationsEnabled}
          enableWebSearch={state.enableWebSearch}
          masterAgentMode={Boolean(state.masterAgentMode)}
          sycophancyEnabled={Boolean(state.sycophancyEnabled)}
          canLinuxAi={canAccessLinuxAi}
          socialLinks={state.socialLinks}
          activeModels={activeModels}
          activeProviders={activeProviders?.activeProviders}
          onSetDeveloperToken={setDeveloperGithubToken}
          onRenameProfile={handleRenameProfile}
          notificationPermission={notifPerm}
          micPermission={micPerm}
          automationPermissions={readNativePermissionStatus(
            state.automationPermissions || {
              accessibility: false,
              overlay: state.overlayEnabled,
              intentLauncher: true,
            }
          )}
          macros={state.macros || []}
          onClose={() => setSettingsOpen(false)}
          onSetTheme={(theme) => setState((prev) => ({ ...prev, theme }))}
          onSetBgTheme={(bgTheme) => setState((prev) => ({ ...prev, bgTheme }))}
          onSetBgUrl={(bgUrl) => setState((prev) => ({ ...prev, bgUrl }))}
          onSetBgPhotoData={(bgPhotoData) => setState((prev) => ({ ...prev, bgPhotoData }))}
          onSetBgOpacity={(bgOpacity) => setState((prev) => ({ ...prev, bgOpacity }))}
          onSetSelectedModel={(selectedModel) =>
            setState((prev) => ({
              ...prev,
              selectedModel,
              modelLocked: true,
              taskModels: {
                ...prev.taskModels,
                chat: selectedModel,
                coding: selectedModel,
                apk: selectedModel,
              },
            }))
          }
          onSetThink={(think) => setState((prev) => ({ ...prev, think }))}
          onSetBar={(bar) => setState((prev) => ({ ...prev, bar }))}
          onSetVoiceLanguage={(voiceLanguage) => setState((prev) => ({ ...prev, voiceLanguage }))}
          onSetVoiceGender={(voiceGender) => setState((prev) => ({ ...prev, voiceGender }))}
          onSetCustomVoiceUrl={(customVoiceUrl) => setState((prev) => ({ ...prev, customVoiceUrl }))}
          onSetVoicePitch={(voicePitch) => setState((prev) => ({ ...prev, voicePitch }))}
          onSetVoiceRate={(voiceRate) => setState((prev) => ({ ...prev, voiceRate }))}
          onTestVoice={() =>
            handleSpeakText(
              'voice_test',
              state.voiceLanguage === 'bn-BD'
                ? 'নমস্কার, আমি BNX AI STUDIO ভয়েস স্পিকার।'
                : state.voiceLanguage === 'en-US'
                ? 'Hello, this is the BNX AI Studio voice speaker preview.'
                : 'Hello! This is BNX AI Studio automatic bilingual voice preview.',
              true
            )
          }
          onToggleTts={() => setState((prev) => ({ ...prev, ttsEnabled: !prev.ttsEnabled }))}
          onToggleNotificationsEnabled={() =>
            setState((prev) => ({
              ...prev,
              notificationsEnabled: !prev.notificationsEnabled,
            }))
          }
          onToggleWebSearch={() =>
            setState((prev) => ({ ...prev, enableWebSearch: !prev.enableWebSearch }))
          }
          onToggleMasterAgentMode={() =>
            setState((prev) => {
              const next = !prev.masterAgentMode;
              showToast(
                next
                  ? 'Agent Mode ON — Autonomous Plan → Code → Debug → Build active!'
                  : 'Agent Mode OFF'
              );
              return { ...prev, masterAgentMode: next };
            })
          }
          onToggleSycophancy={() =>
            setState((prev) => ({
              ...prev,
              sycophancyEnabled: !prev.sycophancyEnabled,
            }))
          }
          onToggleAmbientShift={() =>
            setState((prev) => ({ ...prev, ambientColorShift: !prev.ambientColorShift }))
          }
          onToggleOverlay={() => {
            const native = getBnxNative();
            const nextOverlay = !state.overlayEnabled;
            if (nextOverlay) {
              native?.requestOverlayBubble?.();
              native?.startFloatingVoiceOverlay?.();
            } else {
              native?.hideOverlayBubble?.();
            }
            setState((prev) => ({
              ...prev,
              overlayEnabled: nextOverlay,
              floatingBubbleOpen: nextOverlay,
            }));
            showToast(
              nextOverlay
                ? 'Display Over Apps (Quick Floating Orb) চালু হয়েছে'
                : 'Floating Overlay ব্যাকগ্রাউন্ডে হাইড করা হয়েছে'
            );
          }}
          onUpdateAutomationPermissions={(automationPermissions: AutomationPermissionsState) =>
            setState((prev) => ({ ...prev, automationPermissions }))
          }
          onAddMacro={(macro) =>
            setState((prev) => ({
              ...prev,
              macros: [
                {
                  ...macro,
                  id: `mac_${Date.now()}`,
                  createdAt: new Date().toLocaleDateString(),
                },
                ...(prev.macros || []),
              ].slice(0, 30),
            }))
          }
          onDeleteMacro={(macroId) =>
            setState((prev) => ({
              ...prev,
              macros: (prev.macros || []).filter((m) => m.id !== macroId),
            }))
          }
          onRequestNotifications={handleRequestNotifications}
          onRequestMic={handleRequestMicAccess}
          onRefreshSecurityStatus={refreshSecurityStatus}
          onLockApp={() => {
            setSettingsOpen(false);
            try {
              sessionStorage.removeItem('bnx_pin_unlocked');
            } catch {
              // ignore
            }
            setPinLocked(true);
          }}
          onClearAllMemory={handleClearAllMemory}
          onOpenPro={() => setVipModalPendingSpeed('TURBO')}
          onOpenAdmin={() => {
            setSettingsOpen(false);
            setAdminOpen(true);
          }}
          onOpenSupportHub={() => {
            setSettingsOpen(false);
            setSupportHubOpen(true);
          }}
          onOpenDeveloperOption={() => {
            setSettingsOpen(false);
            setDeveloperModalOpen(true);
          }}
          onOpenLinuxAi={() => {
            setSettingsOpen(false);
            setState((prev) => ({ ...prev, view: 'linux' }));
          }}
          onOpenGithubImport={() => {
            setSettingsOpen(false);
            setGithubModalMode('import');
          }}
          onOpenGithubPublish={() => {
            setSettingsOpen(false);
            setGithubModalMode('publish');
          }}
          onOpenMailbox={() => {
            setSettingsOpen(false);
            setInboxInitialTab('inbox');
            setInboxOpen(true);
          }}
          onLogout={handleLogout}
          onToast={showToast}
        />
      )}

      {adminOpen && isAdmin && (
        <React.Suspense
          fallback={
            <div className="fixed inset-0 z-[99990] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm">
              <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
            </div>
          }
        >
          <AdminConsoleSheet
            state={state}
            firebaseUserActive={Boolean(firebaseUid)}
            deviceId={deviceId}
            securityStatus={securityStatus}
            speakingTurnId={speakingTurnId}
            onRefreshSecurityStatus={refreshSecurityStatus}
            onLockApp={() => {
              setAdminOpen(false);
              try {
                sessionStorage.removeItem('bnx_pin_unlocked');
              } catch {
                // ignore
              }
              setPinLocked(true);
            }}
            onBanDevice={handleBanDevice}
            onUnbanDevice={handleUnbanDevice}
            onAddUserTransaction={handleAddUserTransaction}
            onSyncGlobalConfig={handleSyncGlobalConfig}
            onSyncUsersFromFirebase={handleSyncUsersFromFirebase}
            onAdminUpdateUser={handleAdminUpdateUserInFirebase}
            onSendAdminMail={handleSendAdminMail}
            onReplyMail={handleReplyMail}
            onResolveMail={handleResolveMail}
            activeModels={activeModels}
            activeProviders={activeProviders}
            onRefreshActiveModels={refreshActiveModels}
            onSpeakText={(id, t) => handleSpeakText(id, t, true)}
            onStopSpeak={handleStopSpeak}
            onUpdateState={updateState}
            onClose={() => setAdminOpen(false)}
            onToast={showToast}
          />
        </React.Suspense>
      )}

      <PinLockOverlay
        open={pinLocked && securityStatus.hasPin}
        userEmail={currentUserRecord.email}
        onUnlocked={() => {
          try {
            sessionStorage.setItem('bnx_pin_unlocked', '1');
          } catch {
            // ignore
          }
          setPinLocked(false);
          void refreshSecurityStatus();
          showToast('অ্যাপ আনলক হয়েছে!');
        }}
        onSignOut={handleLogout}
      />

      {vipModalPendingSpeed && (
        <VipProModal
          onClose={() => setVipModalPendingSpeed(null)}
          onRedeem={handleRedeemPro}
          onRequestVip={handleRequestVip}
          onVerifySmsPayment={handleVerifySmsPayment}
          onToast={showToast}
          userEmail={currentUserRecord.email}
          packagePrices={state.packagePrices}
          paymentGateway={state.paymentGateway}
          socialLinks={state.socialLinks}
        />
      )}

      {previewHtml && (
        <React.Suspense
          fallback={
            <div className="fixed inset-0 z-[99990] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm">
              <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
            </div>
          }
        >
          <HtmlPreviewModal
            html={previewHtml}
            onClose={() => setPreviewHtml(null)}
            onToast={showToast}
            onDeployNetlify={(updatedHtml) => void handleDeployNetlifyFromApp(updatedHtml)}
            onRequestDeploy={(target) =>
              setDeployModalTarget({ target, projectId: activeResumedProject?.id })
            }
            onSaveProject={(updatedHtml) => {
              saveProjectRecord({
                id: activeResumedProject?.id || `web_${Date.now()}`,
                title: activeResumedProject?.title || 'Live Sandbox Web App',
                category: 'html',
                buildStatus: 'web_ready',
                prompt: activeResumedProject?.prompt || 'Interactive Sandbox Web App',
                res: `\`\`\`html\n${updatedHtml}\n\`\`\``,
                model: state.taskModels.coding || state.selectedModel,
                profile: 'Sandbox Editor',
                ms: 0,
                at: new Date().toLocaleString(),
                files: { 'index.html': updatedHtml.slice(0, 16000) },
                embeddedHtml: updatedHtml,
              });
              showToast('স্যান্ডবক্স কোড Projects ট্যাবে সেভ হয়েছে');
            }}
            onSendToApk={(editedHtml) => {
              const finalHtml = (editedHtml ?? previewHtml).trim();
              setStagedHtml(finalHtml);
              setPreviewHtml(null);
              if (githubReady) {
                const syntheticTurn: ChatTurn = {
                  id: `sandbox_${Date.now()}`,
                  prompt: activeResumedProject?.title || 'Sandbox Android APK Build',
                  response: `\`\`\`html\n${finalHtml}\n\`\`\``,
                  model: state.taskModels.apk || state.selectedModel,
                  profileName: 'Sandbox APK Builder',
                  thinkingLevel: 'HIGH',
                  streaming: false,
                  ms: 0,
                  failed: false,
                };
                setState((prev) => ({
                  ...prev,
                  view: 'chat',
                  turns: [...prev.turns, syntheticTurn],
                }));
                void handleBuildTurnApk(syntheticTurn);
              } else {
                setState((prev) => ({ ...prev, view: 'projects' }));
                showToast('HTML প্রিভিউ Android Studio-তে লোড হয়েছে');
              }
            }}
          />
        </React.Suspense>
      )}

      {/* [NEW PUBLISHED] GitHub-Hosted APK Vault Modal */}
      {apkVaultOpen && (
        <React.Suspense fallback={null}>
          <ApkVaultModal
            open={apkVaultOpen}
            configuredRepo={centralGithubRepo || state.githubRepo}
            fallbackOtaUrl={state.otaUpdate?.apkUrl}
            fallbackOtaVersion={state.otaUpdate?.versionName}
            onClose={() => setApkVaultOpen(false)}
            onToast={showToast}
          />
        </React.Suspense>
      )}

      {/* Searchable Chat History Drawer */}
      <ChatHistoryDrawer
        open={chatHistoryOpen}
        sessions={chatSessions}
        activeSessionId={activeSessionId}
        onClose={() => setChatHistoryOpen(false)}
        onNewChat={() => {
          if (busy) return showToast('বর্তমান উত্তর শেষ হওয়া পর্যন্ত অপেক্ষা করুন।');
          setActiveResumedProject(null);
          setActiveSessionId(null);
          setState((prev) => ({ ...prev, turns: [], view: 'chat' }));
        }}
        onSelectSession={(session) => {
          if (busy) return showToast('বর্তমান উত্তর শেষ হওয়া পর্যন্ত অপেক্ষা করুন।');
          setActiveSessionId(session.id);
          setActiveResumedProject(null);
          setState((prev) => ({ ...prev, turns: session.turns, view: 'chat' }));
        }}
        onTogglePin={(sessionId) => {
          setChatSessions((prev) => {
            const next = prev.map((s) =>
              s.id === sessionId ? { ...s, pinned: !s.pinned } : s
            );
            try {
              localStorage.setItem('bnx_chat_sessions_v1', JSON.stringify(next));
            } catch {
              // ignore
            }
            return next;
          });
        }}
        onDeleteSession={(sessionId) => {
          setChatSessions((prev) => {
            const next = prev.filter((s) => s.id !== sessionId);
            try {
              localStorage.setItem('bnx_chat_sessions_v1', JSON.stringify(next));
            } catch {
              // ignore
            }
            return next;
          });
          if (activeSessionId === sessionId) setActiveSessionId(null);
        }}
        onClearAll={() => {
          setChatSessions([]);
          setActiveSessionId(null);
          try {
            localStorage.removeItem('bnx_chat_sessions_v1');
          } catch {
            // ignore
          }
          showToast('Chat history cleared');
        }}
      />

      {/* [NEW PUBLISHED] Smart Media Keep/Download vs Discard (Invisible Vanish) Modal */}
      {pendingMediaPrompt && (
        <div className="fixed inset-0 z-[99992] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md">
          <div className="w-full max-w-md space-y-4 rounded-3xl border border-cyan-500/40 bg-[#070d1c] p-5 text-slate-100 shadow-2xl">
            <div>
              <div className="font-mono text-[10px] font-bold tracking-wider text-cyan-400 uppercase">
                Smart Media Lifecycle · [NEW PUBLISHED]
              </div>
              <h3 className="font-display mt-1 text-base font-extrabold text-white">
                Keep/Download previous media or Discard?
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                নতুন {pendingMediaPrompt.kind === 'video' ? 'ভিডিও' : 'ছবি'} তৈরি করার আগে আগের অসংরক্ষিত মিডিয়াটি রেখে দিতে চান নাকি চ্যাট বাবলসহ মুছে (Invisible Vanish) ফেলতে চান?
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={
                  pendingMediaPrompt.previousTurn.generatedVideoUrl ||
                  pendingMediaPrompt.previousTurn.generatedImageUrl ||
                  '#'
                }
                download={`bnx_saved_${pendingMediaPrompt.previousTurn.id}.${
                  pendingMediaPrompt.previousTurn.generatedVideoUrl ? 'mp4' : 'png'
                }`}
                onClick={() => {
                  const p = pendingMediaPrompt;
                  setPendingMediaPrompt(null);
                  void handleSend(p.nextPrompt, p.nextImages);
                }}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500"
              >
                <Download className="h-3.5 w-3.5" />
                Keep &amp; Generate
              </a>
              <button
                type="button"
                onClick={() => {
                  const p = pendingMediaPrompt;
                  setPendingMediaPrompt(null);
                  handleDiscardMediaTurn(p.previousTurn);
                  void handleSend(p.nextPrompt, p.nextImages);
                }}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-xl border border-rose-500/45 bg-rose-500/15 px-3 text-xs font-bold text-rose-300 hover:bg-rose-500/25"
              >
                Discard &amp; Vanish
              </button>
              <button
                type="button"
                onClick={() => setPendingMediaPrompt(null)}
                className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-700 px-3 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <DeployChoiceModal
        open={Boolean(deployModalTarget)}
        target={deployModalTarget?.target || null}
        netlifyToken={developerNetlifyToken}
        githubToken={developerGithubToken}
        onClose={() => setDeployModalTarget(null)}
        onDeployed={(result: MultiCloudDeployResult) => {
          const projectId = deployModalTarget?.projectId;
          const targetProject = projectId
            ? state.history.find((h) => h.id === projectId)
            : activeResumedProject;
          if (targetProject) {
            const updated: SavedProject = {
              ...targetProject,
              liveDeployUrl: result.deployUrl,
              deployProvider: result.provider,
            };
            saveProjectRecord(updated);
            if (activeResumedProject?.id === targetProject.id) {
              setActiveResumedProject(updated);
            }
          }
          showToast(
            `${result.provider === 'render' ? 'Render' : 'Netlify'} লাইভ হয়েছে${result.failoverUsed ? ' (Auto-Failover)' : ''}: ${result.deployUrl}`
          );
        }}
      />

      {/* Automatic App OTA Update Prompt */}
      {(() => {
        const ota = state.otaUpdate;
        const safeApkUrl = sanitizeExternalHttpUrl(ota?.apkUrl || '', '');
        const shouldShowOta =
          Boolean(ota) &&
          ota?.enabled !== false &&
          Boolean(safeApkUrl) &&
          (ota?.versionCode || 0) > APP_VERSION_CODE &&
          (!otaDismissed || Boolean(ota?.forceUpdate));
        if (!shouldShowOta || !ota) return null;
        return (
          <div className="fixed inset-0 z-[99995] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md">
            <div className="w-full max-w-md space-y-4 rounded-3xl border border-cyan-500/35 bg-white p-6 shadow-2xl dark:border-cyan-500/30 dark:bg-slate-900">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500 to-indigo-600 text-white shadow-lg shadow-cyan-500/25">
                    <Download className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-[10px] font-black tracking-widest text-cyan-600 uppercase dark:text-cyan-400">
                      {ota.forceUpdate ? 'Mandatory OTA Update' : 'New Version Available'}
                    </div>
                    <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                      BNX AI STUDIO Update
                    </h3>
                  </div>
                </div>
                {!ota.forceUpdate && (
                  <button
                    type="button"
                    onClick={() => setOtaDismissed(true)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    title="পরে আপডেট করুন"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs tabular-nums dark:border-slate-800 dark:bg-slate-950">
                <div>
                  <span className="text-slate-500">Current:</span>{' '}
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {APP_VERSION_NAME} ({APP_VERSION_CODE})
                  </span>
                </div>
                <span className="text-cyan-500">→</span>
                <div>
                  <span className="text-slate-500">Latest:</span>{' '}
                  <span className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                    {ota.versionName} ({ota.versionCode})
                  </span>
                </div>
              </div>

              {ota.releaseNotes && (
                <div className="max-h-36 overflow-y-auto rounded-2xl border border-slate-200/80 bg-slate-50 p-3 text-xs leading-relaxed whitespace-pre-wrap text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                  {ota.releaseNotes}
                </div>
              )}

              <div className="flex items-center gap-2">
                <a
                  href={safeApkUrl}
                  download
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 px-4 text-xs font-extrabold text-white shadow-lg transition hover:brightness-110"
                >
                  <Download className="h-4 w-4" /> Update Now (Download APK)
                </a>
                {!ota.forceUpdate && (
                  <button
                    type="button"
                    onClick={() => setOtaDismissed(true)}
                    className="min-h-[42px] rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Later
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {toastMsg && (
        <div className="fixed bottom-48 left-1/2 z-50 -translate-x-1/2 rounded-2xl border border-cyan-500/40 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-xl">
          {toastMsg}
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md,.html,.css,.js,.ts,.tsx,.kt,.java,.json,.xml,.csv,.py,.log,.zip,.sql"
        className="hidden"
        onChange={handleAttachFile}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          void handleAttachImageContext(e, 'Camera');
        }}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleAttachImageContext(e, 'Gallery');
        }}
      />
    </div>
  );
}
