import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  FileUp,
  FolderKanban,
  Globe,
  Image as ImageIcon,
  Mail,
  Mic,
  Music,
  Plus,
  Send,
  Shield,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  ChatTurn,
  GroundingSource,
  MusicHistoryItem,
  SavedProject,
  SessionUser,
  SpeedMode,
  StudioMailItem,
  StudioProfile,
  StudioState,
  TurnApkBuildState,
  UserFeatureAccess,
  UserRecord,
} from './types';
import {
  ADMIN_UIDS,
  BAR_ACCENTS,
  BG_THEMES,
  BUILTIN_PROFILES,
  DEFAULT_FEATURE_ACCESS,
  DEFAULT_PROJECT_NOTES,
  OWNER_EMAIL,
  SPEED_CONFIG,
  UNIFIED_STUDIO_SYSTEM_PROMPT,
  inferBuildTrack,
  inferProjectCategory,
  loadStudioState,
  resolveTaskModel,
  saveStudioState,
  todayStr,
} from './lib/storage';
import {
  bundleHtmlArtifacts,
  extractArtifactsFromMarkdown,
  extractProjectFilesMap,
} from './lib/artifacts';
import { sha256Hex } from './lib/crypto';
import {
  adminListAllUsers,
  adminUpdateUserAccess,
  auth,
  deleteUserProjectFromFirestore,
  ensureUserProfileDoc,
  incrementUserDailyUsage,
  listAccessibleMails,
  listUserSavedProjects,
  markMailReadInFirestore,
  resolveMailInFirestore,
  saveGlobalAppConfig,
  saveUserProjectToFirestore,
  signInWithGooglePopup,
  signOutFirebase,
  submitAlertToFirestore,
  submitMailToFirestore,
  subscribeAccessibleMails,
  subscribeFirebaseAuth,
  subscribeGlobalAppConfig,
} from './lib/firebase';
import { SplashScreen } from './components/SplashScreen';
import { LoginScreen } from './components/LoginScreen';
import { ChatView } from './components/ChatView';
import { ProjectsView } from './components/ProjectsView';
import { MediaStudioView } from './components/MediaStudioView';
import { CodeView } from './components/CodeView';
import { PillNavbar } from './components/PillNavbar';
import { SettingsSheet } from './components/SettingsSheet';
import { AdminConsoleSheet } from './components/AdminConsoleSheet';
import { MusicHistoryModal } from './components/MusicHistoryModal';
import { VipProModal } from './components/VipProModal';
import { HtmlPreviewModal } from './components/HtmlPreviewModal';
import { ReportInboxModal } from './components/ReportInboxModal';
import { ProcessingCoreOrb } from './components/ProcessingCoreOrb';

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
  return /^(?:generate|create|make|draw|paint|design)\s+(?:an?\s+)?(?:image|photo|picture|poster|logo|artwork)\b|^(?:একটি\s+)?(?:ছবি|ফটো|পোস্টার|লোগো)\s*(?:তৈরি|আঁক|বানা)/i.test(
    text.trim()
  );
}

function isCodingPrompt(text: string): boolean {
  return /\b(html|css|js|ts|tsx|code|website|react|script|python|java|kotlin)\b|কোড|ওয়েবসাইট|ওয়েব/i.test(
    text
  );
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

interface BnxNativeBridge {
  requestNotifications?: () => void;
  notify?: (title: string, message: string) => void;
  openFolderPicker?: () => void;
  requestOverlayBubble?: () => void;
  stageCacheArtifact?: (filename: string, text: string) => string;
}

function getBnxNative(): BnxNativeBridge | undefined {
  return (window as unknown as { BnxNative?: BnxNativeBridge }).BnxNative;
}

export default function App() {
  const [state, setState] = useState<StudioState>(() => loadStudioState());
  const [splashDone, setSplashDone] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [projectPickerOpen, setProjectPickerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [vipModalPendingSpeed, setVipModalPendingSpeed] = useState<SpeedMode | null>(null);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [stagedHtml, setStagedHtml] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [paletteIdx, setPaletteIdx] = useState(0);
  const [speakingTurnId, setSpeakingTurnId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [githubReady, setGithubReady] = useState(false);
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false);
  const [firebaseUid, setFirebaseUid] = useState<string | null>(null);
  const [activeResumedProject, setActiveResumedProject] = useState<SavedProject | null>(null);

  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [micPerm, setMicPerm] = useState<string>('prompt');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollAnchorRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const apkPollTimersRef = useRef<Record<string, number>>({});
  const customVoiceAudioRef = useRef<HTMLAudioElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3000);
  }, []);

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
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (customVoiceAudioRef.current) {
      customVoiceAudioRef.current.pause();
      customVoiceAudioRef.current = null;
    }
    setSpeakingTurnId(null);
  }, []);

  const handleSpeakText = useCallback(
    (turnId: string, text: string) => {
      handleStopSpeak();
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
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        showToast('এই ব্রাউজারে Text-to-Speech (TTS) সাপোর্ট নেই।');
        return;
      }
      const cleaned = text.replace(/```[\s\S]*?```/g, ' কোড ব্লক। ').replace(/[#*`]/g, '').trim();
      if (!cleaned) return;
      const utter = new SpeechSynthesisUtterance(cleaned.slice(0, 1800));
      const isBengali = /[\u0980-\u09FF]/.test(cleaned);
      utter.lang = isBengali ? 'bn-BD' : state.voiceLanguage || 'en-US';
      const baseGenderPitch = state.voiceGender === 'male' ? 0.86 : 1.06;
      utter.pitch = Math.min(2, Math.max(0.5, baseGenderPitch * (state.voicePitch || 1)));
      utter.rate = Math.min(2, Math.max(0.5, state.voiceRate || 1));
      utter.onend = () => setSpeakingTurnId(null);
      utter.onerror = () => setSpeakingTurnId(null);
      setSpeakingTurnId(turnId);
      window.speechSynthesis.speak(utter);
    },
    [
      handleStopSpeak,
      showToast,
      state.customVoiceUrl,
      state.voiceGender,
      state.voiceLanguage,
      state.voicePitch,
      state.voiceRate,
    ]
  );

  useEffect(() => {
    saveStudioState(state);
  }, [state]);

  useEffect(() => {
    const id = window.setTimeout(() => setSplashDone(true), 1000);
    return () => window.clearTimeout(id);
  }, []);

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

  useEffect(() => {
    fetch('/api/github/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setGithubReady(Boolean(data.hasToken && data.ready));
      })
      .catch(() => {});
    const timersMap = apkPollTimersRef.current;
    return () => {
      Object.values(timersMap).forEach((tid) => window.clearInterval(tid));
    };
  }, []);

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
  const isPro = currentUserRecord?.role === 'PRO' || isAdmin;
  const userFeatures = currentUserRecord?.features || DEFAULT_FEATURE_ACCESS;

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
    setState((prev) => updater(prev));
  }, []);

  const syncLoggedInUser = useCallback((userObj: SessionUser, remember: boolean) => {
    setState((prev) => {
      const emailLower = userObj.email.toLowerCase();
      const shouldBeAdmin =
        ADMIN_UIDS.includes(userObj.uid) || emailLower === OWNER_EMAIL.toLowerCase();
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
        const isAdm =
          ADMIN_UIDS.includes(fbUser.uid) || emailLower === OWNER_EMAIL.toLowerCase();
        syncLoggedInUser({ uid: fbUser.uid, email: emailLower, displayName }, state.remember);
        void (async () => {
          try {
            const prof = await ensureUserProfileDoc(fbUser, todayStr(), state.freeDailyLimit);
            if (prof) {
              setState((prev) => ({
                ...prev,
                users: prev.users.some((u) => u.uid === prof.uid)
                  ? prev.users.map((u) => (u.uid === prof.uid ? { ...u, ...prof } : u))
                  : [...prev.users, prof],
              }));
            }
            const [cloudProjects, cloudMails] = await Promise.all([
              listUserSavedProjects(fbUser.uid),
              listAccessibleMails(fbUser.uid, isAdm),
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
              return {
                ...prev,
                history: mergedHistory,
                mails: Array.from(mailMap.values()).slice(0, 80),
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
  }, [syncLoggedInUser]);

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
    syncLoggedInUser({ uid: fbUser.uid, email: emailLower, displayName }, state.remember);
    showToast(`স্বাগতম, ${displayName}`);
  };

  const handleSyncGlobalConfig = useCallback(
    async (override?: Partial<StudioState>) => {
      if (!auth.currentUser) {
        showToast('Firebase সিঙ্ক করতে Google দিয়ে লগইন করুন।');
        return;
      }
      const nextSelectedModel = override?.selectedModel ?? state.selectedModel;
      const nextGithubRepo = override?.githubRepo ?? state.githubRepo;
      const nextMaintenance = override?.maintenanceMode ?? state.maintenanceMode;
      const nextFreeLim = override?.freeDailyLimit ?? state.freeDailyLimit;
      const nextAnn = override?.announcement ?? state.announcement;
      const nextTasks = override?.taskModels ?? state.taskModels;
      const nextWm = override?.watermark ?? state.watermark;
      try {
        await saveGlobalAppConfig({
          selectedModel: nextSelectedModel,
          thinkingLevel: SPEED_CONFIG[state.speed].thinkingLevel,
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
        });
        showToast('অ্যাডমিন কনফিগ Firebase-এ সেভ হয়েছে');
      } catch (err: unknown) {
        showToast(
          err instanceof Error && err.message.includes('PERMISSION_DENIED')
            ? 'Firebase Rules-এ অ্যাডমিন রাইট পারমিশন দিন।'
            : 'Firebase সিঙ্ক ব্যর্থ হয়েছে।'
        );
      }
    },
    [
      showToast,
      state.announcement,
      state.freeDailyLimit,
      state.githubRepo,
      state.maintenanceMode,
      state.selectedModel,
      state.speed,
      state.taskModels,
      state.watermark,
    ]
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
        banned?: boolean;
        dailyLimit?: number;
        balance?: number;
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

  const handleForgotPassword = async () => {
    return 'Google Sign-In বা লোকাল পাসওয়ার্ড ব্যবহার করে লগইন করুন।';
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
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('মাইক্রোফোন API উপলব্ধ নয় — আপনি টাইপ করে লিখতে পারবেন।');
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicPerm('granted');
      showToast('মাইক্রোফোন পারমিশন চালু হয়েছে');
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

  const handleSend = async (overridePrompt?: string) => {
    if (busy || !currentUserRecord) return;
    if (currentUserRecord.banned) {
      showToast('আপনার অ্যাকাউন্টটি স্থগিত করা হয়েছে।');
      return;
    }
    if (state.maintenanceMode && !isAdmin) {
      showToast('রক্ষণাবেক্ষণ চলছে। কিছুক্ষণ পরে চেষ্টা করুন।');
      return;
    }
    if (currentUserRecord.dailyCount >= currentUserRecord.dailyLimit) {
      showToast('দৈনিক ব্যবহারের সীমা শেষ হয়েছে।');
      return;
    }

    const text = (overridePrompt ?? prompt).trim();
    if (!text) return;

    // Enforce per-user feature permissions
    if (isDirectImagePrompt(text) && !userFeatures.photo && !isAdmin) {
      showToast('অ্যাডমিন আপনার অ্যাকাউন্টের ফটো জেনারেশন বন্ধ রেখেছেন।');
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

    // Direct Image Generation from Chat
    if (isDirectImagePrompt(text)) {
      const turnId = `t_${Date.now()}`;
      const imageModel = state.taskModels.image || 'gemini-3.1-flash-lite-image';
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
            model: imageModel,
            profileName: 'Photo Studio AI',
            thinkingLevel: 'MEDIUM',
            streaming: true,
            ms: 0,
            failed: false,
          },
        ],
      }));

      const t0 = performance.now();
      try {
        const res = await fetch('/api/ai/generate-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: text, aspectRatio: '1:1', model: imageModel }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        const ms = Math.round(performance.now() - t0);
        setState((prev) => ({
          ...prev,
          turns: prev.turns.map((t) =>
            t.id === turnId
              ? {
                  ...t,
                  streaming: false,
                  ms,
                  response: data.caption || 'আপনার অনুরোধ অনুযায়ী ইমেজ তৈরি করা হয়েছে।',
                  generatedImageUrl: data.imageUrl,
                  model: data.model || imageModel,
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
        const msg = err instanceof Error ? err.message : 'ইমেজ তৈরি করা যায়নি।';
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
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
    }

    setBusy(true);
    setState((prev) => ({ ...prev, view: 'chat', turns: [...prev.turns, newTurn] }));

    const t0 = performance.now();
    let finalMs = 0;
    let resolvedModel = activeModel;
    let fallbackUsed = false;
    let failed = false;
    let accumulated = '';
    let collectedSources: GroundingSource[] = [];

    try {
      const response = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: text,
          history: priorTurns,
          systemInstruction: isShortCasual
            ? 'তুমি BNX AI STUDIO-র সুপারফাস্ট সহকারী। সংক্ষিপ্ত ও সরাসরি উত্তর দাও।'
            : `${activeProfile.sys || UNIFIED_STUDIO_SYSTEM_PROMPT}\n\n[User PROJECT_NOTES.md context]:\n${state.projectNotes.slice(0, 1200)}${activeProjectPromptContext}`,
          thinkingLevel: isShortCasual ? 'LOW' : resolvedThinking,
          speed: state.speed,
          model: activeModel,
          enableWebSearch: isShortCasual ? false : state.enableWebSearch,
        }),
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error || `HTTP ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('Streaming response unavailable.');

      const decoder = new TextDecoder();
      let buffer = '';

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
            if (payload.text) {
              accumulated += payload.text;
              setState((prev) => ({
                ...prev,
                turns: prev.turns.map((t) =>
                  t.id === turnId ? { ...t, response: accumulated } : t
                ),
              }));
            }
            if (Array.isArray(payload.sources) && payload.sources.length > 0) {
              collectedSources = payload.sources;
            }
            if (payload.done) {
              if (typeof payload.ms === 'number') finalMs = payload.ms;
              if (typeof payload.model === 'string') resolvedModel = payload.model;
              if (typeof payload.fallbackUsed === 'boolean') fallbackUsed = payload.fallbackUsed;
            }
          } catch (parseErr) {
            if (parseErr instanceof Error && parseErr.message !== 'Unexpected end of JSON input') {
              throw parseErr;
            }
          }
        }
      }

      if (!accumulated.trim()) {
        throw new Error('উত্তর তৈরি করা যায়নি — আবার চেষ্টা করুন।');
      }

      const completedTurn: ChatTurn = {
        ...newTurn,
        model: resolvedModel,
        fallbackUsed,
        response: accumulated,
        streaming: false,
        ms: finalMs || Math.round(performance.now() - t0),
        failed: false,
        sources: collectedSources,
      };

      const shouldAutoLogMusic = isMusicalText(text);

      setState((prev) => ({
        ...prev,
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

      if (state.ttsEnabled) {
        handleSpeakText(turnId, accumulated);
      }

      sendSystemNotification(
        'BNX AI Studio Ready',
        accumulated.replace(/[#`*]/g, '').trim()
      );

      if (githubReady && isApkBuildPrompt(text)) {
        void handleBuildTurnApk(completedTurn);
      }
    } catch (err: unknown) {
      failed = true;
      const errMsg = err instanceof Error ? err.message : 'Request failed.';
      setState((prev) => ({
        ...prev,
        turns: prev.turns.map((t) =>
          t.id === turnId
            ? { ...t, failed: true, response: `অনুরোধ সম্পন্ন করা যায়নি: ${errMsg}` }
            : t
        ),
      }));
    } finally {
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
                fallbackUsed,
                sources: collectedSources,
              }
            : t
        ),
      }));
      setBusy(false);
    }
  };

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

  const handleAttachFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '').slice(0, 20000);
      setPrompt((prev) => `${prev ? prev + '\n\n' : ''}[File: ${file.name}]\n${content}`);
      showToast(`সংযুক্ত হয়েছে: ${file.name}`);
    };
    reader.readAsText(file);
  };

  const handleAttachImageContext = (e: React.ChangeEvent<HTMLInputElement>, label: string) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPrompt((prev) => `${prev ? prev + '\n\n' : ''}[${label}: ${file.name} (${Math.round(file.size / 1024)} KB)] `);
    showToast(`${label} যুক্ত হয়েছে: ${file.name}`);
  };

  const handleVoiceInput = async () => {
    interface BrowserSpeechRecognition {
      lang: string;
      onresult: ((ev: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
    }
    type SpeechRecCtor = new () => BrowserSpeechRecognition;
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecCtor;
      webkitSpeechRecognition?: SpeechRecCtor;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      showToast('এই ব্রাউজারে ভয়েস টাইপিং সাপোর্ট নেই — আপনি টাইপ করতে পারেন।');
      return;
    }
    if (micPerm !== 'granted') {
      const ok = await handleRequestMicAccess();
      if (!ok) return;
    }
    const rec = new SR();
    rec.lang = state.voiceLanguage || 'bn-BD';
    setIsListening(true);
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setPrompt((prev) => `${prev} ${transcript}`.trim());
      }
    };
    rec.onerror = () => {
      setIsListening(false);
      showToast('ভয়েস শনাক্ত করা যায়নি — আবার চেষ্টা করুন।');
    };
    rec.onend = () => {
      setIsListening(false);
    };
    rec.start();
  };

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
    if (clean.length < 4) {
      showToast('Enter a valid passcode (min 4 chars).');
      return;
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
      showToast('Invalid PRO passcode.');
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
          ? { ...u, role: u.role === 'ADMIN' ? 'ADMIN' : 'PRO', dailyLimit: Math.max(u.dailyLimit, 500) }
          : u
      ),
    }));
    setVipModalPendingSpeed(null);
    showToast('PRO VIP Unlocked!');
  };

  const handleRequestVip = () => {
    const details = `${currentUserRecord?.displayName} (${currentUserRecord?.email}) requested PRO VIP access.`;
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
    setSettingsOpen(false);
    setAdminOpen(false);
    setMusicOpen(false);
    setInboxOpen(false);
    if (auth.currentUser) {
      void signOutFirebase().catch(() => {});
    }
    setFirebaseUid(null);
    setState((prev) => ({ ...prev, sessionUser: null, turns: [] }));
  };

  const activePalette = state.ambientColorShift
    ? GEMINI_AURORA_PALETTES[paletteIdx]
    : GEMINI_AURORA_PALETTES[0];

  const activeBgPreset = BG_THEMES.find((b) => b.id === state.bgTheme) || BG_THEMES[0];
  const customBgImage = state.bgPhotoData || state.bgUrl;
  const headerAccent = BAR_ACCENTS.find((b) => b.id === state.bar)?.hex || '#0F172A';

  if (!splashDone) {
    return <SplashScreen onDone={() => setSplashDone(true)} />;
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

  return (
    <div className="fixed inset-0 flex flex-col bg-slate-50 text-slate-900 transition-colors dark:bg-[#070B14] dark:text-slate-100">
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

      {/* Top App Bar */}
      <header
        className="relative z-20 flex items-center justify-between gap-2 border-b border-slate-200/80 bg-white/85 px-3 py-2 backdrop-blur-xl transition-colors duration-[1800ms] dark:border-slate-800/80 dark:text-white sm:px-4"
        style={
          document.documentElement.classList.contains('dark')
            ? { backgroundColor: headerAccent }
            : undefined
        }
      >
        <button
          type="button"
          onClick={() => {
            if (busy) return showToast('বর্তমান উত্তর শেষ হওয়া পর্যন্ত অপেক্ষা করুন।');
            setActiveResumedProject(null);
            setState((prev) => ({ ...prev, turns: [], view: 'chat' }));
          }}
          title="নতুন চ্যাট"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100/80 text-slate-700 transition hover:border-cyan-500 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200"
        >
          <Plus className="h-4 w-4" />
        </button>

        <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
          <img
            src="/app-icon.jpg"
            alt="BNX"
            className="h-6 w-6 rounded-lg border border-cyan-400/40 object-cover"
          />
          <span className="font-display truncate text-sm font-black tracking-wider bg-gradient-to-r from-cyan-500 via-indigo-500 to-pink-500 bg-clip-text text-transparent">
            BNX AI STUDIO
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Inbox & Admin Support with Unread Dot Indicator */}
          <button
            type="button"
            onClick={() => setInboxOpen(true)}
            title="Inbox & Report Admin"
            className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-100/80 text-slate-700 transition hover:border-cyan-500 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200"
          >
            <Mail className="h-4 w-4" />
            {unreadInboxCount > 0 && (
              <span
                aria-label="Unread admin messages"
                className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-[#FF3B30] shadow-[0_0_8px_#FF3B30] ring-2 ring-white dark:ring-slate-900"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              setState((prev) => ({
                ...prev,
                ttsEnabled: !prev.ttsEnabled,
              }))
            }
            title={state.ttsEnabled ? 'TTS চালু আছে' : 'TTS চালু করুন'}
            className={`flex h-10 w-10 items-center justify-center rounded-xl border transition ${
              state.ttsEnabled
                ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-500'
                : 'border-slate-200 bg-slate-100/80 text-slate-500 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300'
            }`}
          >
            {state.ttsEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setMusicOpen(true)}
            title="Music History"
            className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-100/80 text-pink-500 transition hover:border-pink-400 dark:border-slate-700 dark:bg-slate-800/80"
          >
            <Music className="h-4 w-4" />
            {state.musicHistory.length > 0 && (
              <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-pink-500" />
            )}
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setAdminOpen(true)}
              title="Master Admin Console"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-100/80 text-cyan-600 transition hover:border-cyan-500 dark:border-slate-700 dark:bg-slate-800/80 dark:text-cyan-400"
            >
              <Shield className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            title="Profile, Voice & Settings"
            className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border-2 border-cyan-400/70 p-0.5"
          >
            <img
              src="/app-icon.jpg"
              alt="Account"
              className="h-full w-full rounded-full object-cover"
            />
          </button>
        </div>
      </header>

      {state.announcement.trim() && (
        <div className="relative z-10 border-b border-cyan-500/20 bg-gradient-to-r from-cyan-500/10 via-indigo-500/10 to-pink-500/10 px-4 py-1.5 text-center text-xs font-medium text-slate-700 dark:text-slate-200">
          {state.announcement}
        </div>
      )}

      {/* Main Viewport */}
      <main
        className={`relative z-10 flex-1 overflow-y-auto px-3 pt-3 sm:px-4 ${
          state.view === 'chat' ? 'pb-48' : 'pb-32'
        }`}
      >
        {state.view === 'chat' && (
          <ChatView
            turns={state.turns}
            thinkStyle={state.think}
            speakingTurnId={speakingTurnId}
            githubReady={githubReady}
            userUid={currentUserRecord.uid}
            watermark={state.watermark}
            onSpeakTurn={(turn) => handleSpeakText(turn.id, turn.response)}
            onStopSpeak={handleStopSpeak}
            onCopy={handleCopy}
            onSaveTurn={handleSaveTurn}
            onSaveMusic={handleSaveMusic}
            onPreviewHtml={(html) => setPreviewHtml(html)}
            onSendToApk={handleSendToApk}
            onBuildTurnApk={handleBuildTurnApk}
            onRetryTurnAutoFix={handleRetryTurnAutoFix}
            onToast={showToast}
            scrollAnchorRef={scrollAnchorRef}
          />
        )}

        {state.view === 'projects' && (
          <ProjectsView
            isAdmin={isAdmin}
            adminEmail={currentUserRecord.email}
            adminUid={currentUserRecord.uid}
            userUid={currentUserRecord.uid}
            canApkBuild={userFeatures.apkBuild}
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

        {state.view === 'media' && (
          <MediaStudioView
            isAdmin={isAdmin}
            adminEmail={currentUserRecord.email}
            adminUid={currentUserRecord.uid}
            userUid={currentUserRecord.uid}
            githubRepo={state.githubRepo}
            watermark={state.watermark}
            canPhoto={userFeatures.photo}
            canVideo={userFeatures.video}
            voiceGender={state.voiceGender}
            imageModel={state.taskModels.image}
            ttsModel={state.taskModels.videoAudio}
            onSaveMediaProject={(proj) => {
              saveProjectRecord(proj);
              showToast('ফটো Projects ট্যাবে সেভ হয়েছে');
            }}
            onToast={showToast}
          />
        )}

        {state.view === 'code' && (
          <CodeView
            turns={state.turns}
            onPreviewHtml={(html) => setPreviewHtml(html)}
            onCopy={handleCopy}
          />
        )}
      </main>

      {/* Clean Elevated Floating Composer + Active Project Banner + Plus Menu + Microphone Wave */}
      {state.view === 'chat' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[96px] z-20 mx-auto w-full max-w-4xl px-3 pb-[env(safe-area-inset-bottom)] sm:px-4">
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
          {/* Live Animated Microphone Wave */}
          {isListening && (
            <div className="pointer-events-auto mb-2 inline-flex items-center gap-2 rounded-2xl border border-pink-500/40 bg-slate-950/90 px-3.5 py-2 text-xs font-bold text-white shadow-lg">
              <div className="flex h-4 items-center gap-0.5">
                <span className="h-full w-1 rounded-full bg-cyan-400 animate-wave-1" />
                <span className="h-full w-1 rounded-full bg-indigo-400 animate-wave-2" />
                <span className="h-full w-1 rounded-full bg-pink-500 animate-wave-3" />
                <span className="h-full w-1 rounded-full bg-cyan-400 animate-wave-4" />
                <span className="h-full w-1 rounded-full bg-violet-400 animate-wave-5" />
              </div>
              <span>শুনছি ({state.voiceLanguage === 'bn-BD' ? 'বাংলা' : 'EN'})…</span>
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
                Pick Image (Gallery)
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
            </div>
          )}

          <div
            style={{
              borderColor: activePalette.borderTint,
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
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="আপনি কী তৈরি বা জানতে চান লিখুন…"
              className="max-h-[120px] min-w-0 flex-1 resize-none bg-transparent px-1.5 py-2 text-sm text-slate-900 placeholder-slate-400 outline-none dark:text-white"
            />

            <button
              type="button"
              onClick={() =>
                setState((prev) => ({
                  ...prev,
                  voiceLanguage: prev.voiceLanguage === 'bn-BD' ? 'en-US' : 'bn-BD',
                }))
              }
              title="ভয়েস ভাষা বদলান"
              className="flex h-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 px-2 text-[10px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {state.voiceLanguage === 'bn-BD' ? 'BN' : 'EN'}
            </button>

            <button
              type="button"
              onClick={handleVoiceInput}
              title={`ভয়েস ইনপুট (${state.voiceLanguage})`}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition ${
                isListening
                  ? 'bg-pink-600 text-white shadow-md shadow-pink-500/40'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              <Mic className="h-4 w-4" />
            </button>

            <button
              type="button"
              disabled={busy || !prompt.trim()}
              onClick={() => handleSend()}
              title="পাঠান"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-cyan-400 via-purple-500 to-pink-500 text-white shadow-md transition hover:brightness-110 disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Floating Overlay AI Orb */}
      {state.overlayEnabled && state.view !== 'chat' && (
        <button
          type="button"
          onClick={() => setState((prev) => ({ ...prev, view: 'chat' }))}
          title="Quick Return to AI Chat"
          className="fixed right-5 bottom-28 z-30 flex h-14 w-14 items-center justify-center rounded-full border border-cyan-400/50 bg-slate-950/85 shadow-[0_0_25px_rgba(34,211,238,0.45)] backdrop-blur-md transition hover:scale-105"
        >
          <ProcessingCoreOrb size={42} variant="orb" />
        </button>
      )}

      {/* Floating Pill Bottom Navigation */}
      <PillNavbar
        activeView={state.view}
        speed={state.speed}
        isPro={isPro}
        speedOpen={speedMenuOpen}
        accentGlow={activePalette.glow}
        onSelectView={(view) => {
          setSpeedMenuOpen(false);
          setPlusMenuOpen(false);
          setState((prev) => ({ ...prev, view }));
        }}
        onToggleSpeedMenu={() => setSpeedMenuOpen((v) => !v)}
        onSelectSpeed={handleSelectSpeed}
      />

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
          currentUid={currentUserRecord.uid}
          currentEmail={currentUserRecord.email}
          onClose={() => setInboxOpen(false)}
          onMarkMailRead={handleMarkMailRead}
          onSendReport={handleSendUserReport}
        />
      )}

      {musicOpen && (
        <MusicHistoryModal
          items={state.musicHistory}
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
          notificationPermission={notifPerm}
          micPermission={micPerm}
          onClose={() => setSettingsOpen(false)}
          onSetTheme={(theme) => setState((prev) => ({ ...prev, theme }))}
          onSetBgTheme={(bgTheme) => setState((prev) => ({ ...prev, bgTheme }))}
          onSetBgUrl={(bgUrl) => setState((prev) => ({ ...prev, bgUrl }))}
          onSetBgPhotoData={(bgPhotoData) => setState((prev) => ({ ...prev, bgPhotoData }))}
          onSetBgOpacity={(bgOpacity) => setState((prev) => ({ ...prev, bgOpacity }))}
          onSetSelectedModel={(selectedModel) => setState((prev) => ({ ...prev, selectedModel }))}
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
                : 'Hello, this is the BNX AI Studio voice speaker preview.'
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
          onToggleAmbientShift={() =>
            setState((prev) => ({ ...prev, ambientColorShift: !prev.ambientColorShift }))
          }
          onToggleOverlay={() => {
            const native = getBnxNative();
            if (native?.requestOverlayBubble) {
              native.requestOverlayBubble();
            }
            setState((prev) => ({ ...prev, overlayEnabled: !prev.overlayEnabled }));
            showToast(
              state.overlayEnabled
                ? 'Display Over Apps বাবল বন্ধ হয়েছে'
                : 'Display Over Apps (Quick Floating Orb) চালু হয়েছে'
            );
          }}
          onRequestNotifications={handleRequestNotifications}
          onRequestMic={handleRequestMicAccess}
          onClearAllMemory={handleClearAllMemory}
          onOpenPro={() => setVipModalPendingSpeed('TURBO')}
          onOpenAdmin={() => {
            setSettingsOpen(false);
            setAdminOpen(true);
          }}
          onLogout={handleLogout}
          onToast={showToast}
        />
      )}

      {adminOpen && isAdmin && (
        <AdminConsoleSheet
          state={state}
          firebaseUserActive={Boolean(firebaseUid)}
          onSyncGlobalConfig={handleSyncGlobalConfig}
          onSyncUsersFromFirebase={handleSyncUsersFromFirebase}
          onAdminUpdateUser={handleAdminUpdateUserInFirebase}
          onSendAdminMail={handleSendAdminMail}
          onResolveMail={handleResolveMail}
          onUpdateState={updateState}
          onClose={() => setAdminOpen(false)}
          onToast={showToast}
        />
      )}

      {vipModalPendingSpeed && (
        <VipProModal
          onClose={() => setVipModalPendingSpeed(null)}
          onRedeem={handleRedeemPro}
          onRequestVip={handleRequestVip}
        />
      )}

      {previewHtml && (
        <HtmlPreviewModal
          html={previewHtml}
          onClose={() => setPreviewHtml(null)}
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
          onSendToApk={() => {
            setStagedHtml(previewHtml);
            setPreviewHtml(null);
            setState((prev) => ({ ...prev, view: 'projects' }));
            showToast('HTML প্রিভিউ Android Studio-তে লোড হয়েছে');
          }}
        />
      )}

      {toastMsg && (
        <div className="fixed bottom-48 left-1/2 z-50 -translate-x-1/2 rounded-2xl border border-cyan-500/40 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-xl">
          {toastMsg}
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md,.html,.css,.js,.ts,.tsx,.kt,.java,.json,.xml,.csv,.py"
        className="hidden"
        onChange={handleAttachFile}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => handleAttachImageContext(e, 'Camera Photo')}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleAttachImageContext(e, 'Gallery Image')}
      />
    </div>
  );
}
