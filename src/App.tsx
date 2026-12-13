import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Globe,
  Mic,
  Music,
  Paperclip,
  Plus,
  Send,
  Shield,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  ChatTurn,
  GroundingSource,
  MusicHistoryItem,
  SavedProject,
  SessionUser,
  SpeedMode,
  StudioProfile,
  StudioState,
  TurnApkBuildState,
  UserRecord,
} from './types';
import {
  ADMIN_UIDS,
  BAR_ACCENTS,
  BG_THEMES,
  BUILTIN_PROFILES,
  DEFAULT_PROJECT_NOTES,
  OWNER_EMAIL,
  SPEED_CONFIG,
  UNIFIED_STUDIO_SYSTEM_PROMPT,
  loadStudioState,
  saveStudioState,
  todayStr,
} from './lib/storage';
import { sha256Hex } from './lib/crypto';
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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const [vipModalPendingSpeed, setVipModalPendingSpeed] = useState<SpeedMode | null>(null);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [stagedHtml, setStagedHtml] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [paletteIdx, setPaletteIdx] = useState(0);
  const [speakingTurnId, setSpeakingTurnId] = useState<string | null>(null);
  const [githubReady, setGithubReady] = useState(false);

  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [micPerm, setMicPerm] = useState<string>('prompt');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollAnchorRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const apkPollTimersRef = useRef<Record<string, number>>({});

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
    setSpeakingTurnId(null);
  }, []);

  const handleSpeakText = useCallback(
    (turnId: string, text: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        showToast('এই ব্রাউজারে Text-to-Speech (TTS) সাপোর্ট নেই।');
        return;
      }
      window.speechSynthesis.cancel();
      const cleaned = text.replace(/```[\s\S]*?```/g, ' কোড ব্লক। ').replace(/[#*`]/g, '').trim();
      if (!cleaned) return;
      const utter = new SpeechSynthesisUtterance(cleaned.slice(0, 1800));
      const isBengali = /[\u0980-\u09FF]/.test(cleaned);
      utter.lang = isBengali ? 'bn-BD' : state.voiceLanguage || 'en-US';
      utter.onend = () => setSpeakingTurnId(null);
      utter.onerror = () => setSpeakingTurnId(null);
      setSpeakingTurnId(turnId);
      window.speechSynthesis.speak(utter);
    },
    [showToast, state.voiceLanguage]
  );

  useEffect(() => {
    saveStudioState(state);
  }, [state]);

  useEffect(() => {
    const id = window.setTimeout(() => setSplashDone(true), 1100);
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
    };
  }, [state.sessionUser, state.users, state.freeDailyLimit]);

  const isAdmin =
    Boolean(currentUserRecord) &&
    (ADMIN_UIDS.includes(currentUserRecord!.uid) ||
      currentUserRecord!.email.toLowerCase() === OWNER_EMAIL.toLowerCase());
  const isPro = currentUserRecord?.role === 'PRO' || isAdmin;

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
      if (existingAcc) {
        throw new Error('Account already exists. Switch to Login.');
      }
      setState((prev) => ({
        ...prev,
        localAccounts: {
          ...prev.localAccounts,
          [email]: { uid, email, passHash, displayName },
        },
      }));
    } else if (existingAcc) {
      if (existingAcc.passHash !== passHash) {
        throw new Error('Incorrect password.');
      }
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

  const handleForgotPassword = async (_email: string) => {
    return 'Local credentials active: register or sign in with your updated password.';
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
    showToast('ভয়েস টাইপিংয়ের জন্য মাইক্রোফোন পারমিশন প্রয়োজন।');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicPerm('granted');
      showToast('মাইক্রোফোন পারমিশন চালু হয়েছে');
      return true;
    } catch {
      setMicPerm('denied');
      showToast('মাইক্রোফোন অনুমোদিত হয়নি — টেক্সট টাইপ করে ব্যবহার করতে পারেন।');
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

    const speedCfg = SPEED_CONFIG[state.speed];
    if (speedCfg.pro && !isPro) {
      setVipModalPendingSpeed(state.speed);
      return;
    }

    const activeModel = (state.selectedModel || activeProfile.modelId || 'gemini-4-hydrogen').trim();
    const resolvedThinking =
      speedCfg.thinkingLevel === 'XHIGH' ? 'XHIGH' : speedCfg.thinkingLevel;

    const priorTurns = state.turns
      .slice(-8)
      .filter((t) => t.response && !t.failed)
      .map((t) => ({ prompt: t.prompt, response: t.response }));

    const turnId = `t_${Date.now()}`;
    const newTurn: ChatTurn = {
      id: turnId,
      prompt: text,
      response: '',
      model: activeModel,
      profileName: 'Auto Smart',
      thinkingLevel: resolvedThinking,
      streaming: true,
      ms: 0,
      failed: false,
      sources: [],
    };

    if (!overridePrompt) {
      setPrompt('');
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
    }

    setBusy(true);
    setState((prev) => ({ ...prev, view: 'chat', turns: [...prev.turns, newTurn] }));

    const t0 = performance.now();
    let finalMs = 0;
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
          systemInstruction: `${activeProfile.sys || UNIFIED_STUDIO_SYSTEM_PROMPT}\n\n[User PROJECT_NOTES.md context]:\n${state.projectNotes.slice(0, 1200)}`,
          thinkingLevel: resolvedThinking,
          model: activeModel,
          enableWebSearch: state.enableWebSearch,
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
            if (payload.error) {
              throw new Error(payload.error);
            }
            if (payload.text) {
              accumulated += payload.text;
              setState((prev) => ({
                ...prev,
                turns: prev.turns.map((t) =>
                  t.id === turnId ? { ...t, response: accumulated } : t
                ),
              }));
              scrollAnchorRef.current?.scrollIntoView({ behavior: 'smooth' });
            }
            if (Array.isArray(payload.sources) && payload.sources.length > 0) {
              collectedSources = payload.sources;
            }
            if (payload.done && typeof payload.ms === 'number') {
              finalMs = payload.ms;
            }
          } catch (parseErr) {
            if (parseErr instanceof Error && parseErr.message !== 'Unexpected end of JSON input') {
              throw parseErr;
            }
          }
        }
      }

      if (!accumulated.trim()) {
        throw new Error('Empty response received from Gemini.');
      }

      const completedTurn: ChatTurn = {
        ...newTurn,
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
            ? { ...u, dailyCount: u.dailyCount + 1, lastDate: todayStr() }
            : u
        ),
        musicHistory: shouldAutoLogMusic
          ? [inferMusicItem(completedTurn), ...prev.musicHistory].slice(0, 40)
          : prev.musicHistory,
      }));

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
            ? { ...t, failed: true, response: `অনুরোধ ব্যর্থ হয়েছে: ${errMsg}` }
            : t
        ),
      }));
    } finally {
      const elapsed = finalMs || Math.round(performance.now() - t0);
      setState((prev) => ({
        ...prev,
        turns: prev.turns.map((t) =>
          t.id === turnId
            ? { ...t, streaming: false, ms: elapsed, failed, sources: collectedSources }
            : t
        ),
      }));
      setBusy(false);
    }
  };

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
    (turnId: string, appName: string, triggeredAtIso: string, initialRepo?: string) => {
      stopTurnPolling(turnId);
      let lockedRunId: number | undefined;
      let attempts = 0;
      const triggeredAtMs = Date.parse(triggeredAtIso) || Date.now();
      const adminParams =
        isAdmin && currentUserRecord
          ? `&adminEmail=${encodeURIComponent(currentUserRecord.email)}&adminUid=${encodeURIComponent(
              currentUserRecord.uid
            )}`
          : '';
      const repoParam = initialRepo ? `&repo=${encodeURIComponent(initialRepo)}` : '';

      const tick = async () => {
        attempts += 1;
        if (attempts > 90) {
          stopTurnPolling(turnId);
          updateTurnApkBuild(turnId, (prev) => ({
            ...(prev || { status: 'failed', appName, packageId: 'com.bnx.app' }),
            status: 'failed',
            error: 'বিল্ড সময়সীমা অতিক্রম করেছে — Live Log থেকে GitHub Actions স্ট্যাটাস দেখুন।',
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
                  Date.parse(r.createdAt) >= triggeredAtMs - 30000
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
            stopTurnPolling(turnId);
            if (details.runConclusion === 'success' && details.artifacts && details.artifacts.length > 0) {
              const art = details.artifacts.find((a) => !a.expired) || details.artifacts[0];
              updateTurnApkBuild(turnId, (prev) => ({
                ...(prev || { status: 'success', appName, packageId: 'com.bnx.app' }),
                status: 'success',
                runHtmlUrl: details.runHtmlUrl || prev?.runHtmlUrl,
                installUrl: art.installApkUrl || art.downloadUrl,
                zipDownloadUrl: art.downloadUrl,
                artifactSizeKb: Math.max(1, Math.round((art.sizeBytes || 0) / 1024)),
                error: undefined,
              }));
              showToast(`${appName}.apk এখন ইন্সটলের জন্য প্রস্তুত!`);
              sendSystemNotification('APK Ready', `${appName}.apk সরাসরি চ্যাট থেকে ইন্সটল করুন।`);
            } else {
              updateTurnApkBuild(turnId, (prev) => ({
                ...(prev || { status: 'failed', appName, packageId: 'com.bnx.app' }),
                status: 'failed',
                runHtmlUrl: details.runHtmlUrl || prev?.runHtmlUrl,
                error:
                  details.runConclusion === 'success'
                    ? 'বিল্ড সম্পন্ন হয়েছে কিন্তু কোনো .apk ফাইল পাওয়া যায়নি।'
                    : 'APK বিল্ড ব্যর্থ হয়েছে — নিচে AI Auto-Fix চাপুন।',
                errorLog: details.errorLogExcerpt || '',
              }));
            }
          }
        } catch {
          // transient network error; continue polling
        }
      };

      void tick();
      apkPollTimersRef.current[turnId] = window.setInterval(() => {
        void tick();
      }, 4500);
    },
    [currentUserRecord, isAdmin, sendSystemNotification, showToast, stopTurnPolling, updateTurnApkBuild]
  );

  const handleBuildTurnApk = useCallback(
    async (turn: ChatTurn) => {
      const meta = inferTurnApkMeta(turn, state.apkCfg.appName);
      const htmlMatch = /```html\r?\n([\s\S]*?)```/i.exec(turn.response || '');
      const existingFixAttempt = turn.apkBuild?.fixAttempt || 0;

      updateTurnApkBuild(turn.id, () => ({
        status: 'pushing',
        appName: meta.appName,
        packageId: meta.packageId,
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
            defaultThinkingLevel: 'XHIGH',
            templateStyle: htmlMatch ? 'webview' : state.apkCfg.templateStyle,
            embeddedHtml: htmlMatch ? htmlMatch[1] : '',
            projectNotes: `${state.projectNotes}\n\n[User Request]: ${turn.prompt}`,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

        setGithubReady(true);
        updateTurnApkBuild(turn.id, (prev) => ({
          ...(prev || { appName: meta.appName, packageId: meta.packageId }),
          status: 'building',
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
          data.repo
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
      currentUserRecord,
      isAdmin,
      pollTurnApkRun,
      showToast,
      state.apkCfg,
      state.githubRepo,
      state.projectNotes,
      updateTurnApkBuild,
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
        pollTurnApkRun(turn.id, appName, new Date().toISOString(), turn.apkBuild.repo);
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

  const handleSaveTurn = async (turn: ChatTurn) => {
    const entry: SavedProject = {
      id: `p_${Date.now()}`,
      prompt: turn.prompt,
      res: turn.response.slice(0, 12000),
      model: turn.model,
      profile: turn.profileName,
      ms: turn.ms,
      at: new Date().toLocaleString(),
    };
    setState((prev) => ({
      ...prev,
      history: [entry, ...prev.history].slice(0, 50),
    }));
    showToast('প্রজেক্টে সেভ হয়েছে');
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

  const handleVoiceInput = async () => {
    interface BrowserSpeechRecognition {
      lang: string;
      onresult: ((ev: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
      onerror: (() => void) | null;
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
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setPrompt((prev) => `${prev} ${transcript}`.trim());
      }
    };
    rec.onerror = () => showToast('ভয়েস শনাক্ত করা যায়নি — আবার চেষ্টা করুন।');
    rec.start();
    showToast(
      rec.lang === 'bn-BD' ? 'বাংলায় কথা বলুন…' : 'Speak in English…'
    );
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
    setState((prev) => ({
      ...prev,
      alerts: [
        {
          id: `vip_${Date.now()}`,
          action: 'VIP PRO Upgrade Request',
          details: `${currentUserRecord?.displayName} (${currentUserRecord?.email}) requested PRO VIP access.`,
          time: new Date().toLocaleString(),
          resolved: false,
        },
        ...prev.alerts,
      ],
    }));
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
        onSubmit={handleAuthSubmit}
        onForgotPassword={handleForgotPassword}
      />
    );
  }

  return (
    <div className="fixed inset-0 flex flex-col bg-slate-50 text-slate-900 transition-colors dark:bg-[#070B14] dark:text-slate-100">
      {/* Uploaded Photo or Custom Background URL */}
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

      {/* Selected Background Theme Layer */}
      {activeBgPreset.gradient !== 'none' && (
        <div
          className={`pointer-events-none fixed inset-0 z-0 transition-all duration-1000 ${
            activeBgPreset.grid ? 'bg-circuit-grid' : ''
          }`}
          style={{ backgroundImage: activeBgPreset.gradient }}
        />
      )}

      {/* Gemini-Style Living Color-Shifting Display Aurora */}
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
        className="relative z-20 flex items-center justify-between gap-2 border-b border-slate-200/80 bg-white/80 px-3.5 py-2.5 backdrop-blur-xl transition-colors duration-[1800ms] dark:border-slate-800/80 dark:text-white sm:px-4"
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

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() =>
              setState((prev) => ({
                ...prev,
                ttsEnabled: !prev.ttsEnabled,
              }))
            }
            title={state.ttsEnabled ? 'TTS চালু আছে (বন্ধ করতে ট্যাপ করুন)' : 'TTS চালু করুন'}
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
              <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-pink-500 px-1 text-[9px] font-bold text-white">
                {state.musicHistory.length}
              </span>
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
            title="Settings, Voice, Themes & Models"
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

      {/* Global Announcement Banner */}
      {state.announcement.trim() && (
        <div className="relative z-10 border-b border-cyan-500/20 bg-gradient-to-r from-cyan-500/10 via-indigo-500/10 to-pink-500/10 px-4 py-1.5 text-center text-xs font-medium text-slate-700 dark:text-slate-200">
          {state.announcement}
        </div>
      )}

      {/* Main Scrollable Viewport */}
      <main
        className={`relative z-10 flex-1 overflow-y-auto px-4 pt-4 ${
          state.view === 'chat' ? 'pb-48' : 'pb-32'
        }`}
      >
        {state.view === 'chat' && (
          <ChatView
            turns={state.turns}
            thinkStyle={state.think}
            speakingTurnId={speakingTurnId}
            githubReady={githubReady}
            onSpeakTurn={(turn) => handleSpeakText(turn.id, turn.response)}
            onStopSpeak={handleStopSpeak}
            onCopy={handleCopy}
            onSaveTurn={handleSaveTurn}
            onSaveMusic={handleSaveMusic}
            onPreviewHtml={(html) => setPreviewHtml(html)}
            onSendToApk={handleSendToApk}
            onBuildTurnApk={handleBuildTurnApk}
            onRetryTurnAutoFix={handleRetryTurnAutoFix}
            scrollAnchorRef={scrollAnchorRef}
          />
        )}

        {state.view === 'projects' && (
          <ProjectsView
            isAdmin={isAdmin}
            adminEmail={currentUserRecord.email}
            adminUid={currentUserRecord.uid}
            apkCfg={state.apkCfg}
            githubRepo={state.githubRepo}
            projectNotes={state.projectNotes}
            history={state.history}
            stagedHtml={stagedHtml}
            onChangeApkCfg={(apkCfg) => setState((prev) => ({ ...prev, apkCfg }))}
            onChangeGithubRepo={(githubRepo) => setState((prev) => ({ ...prev, githubRepo }))}
            onChangeProjectNotes={(projectNotes) => setState((prev) => ({ ...prev, projectNotes }))}
            onLoadProjectToBuilder={(proj) => {
              const htmlMatch = /```html\r?\n([\s\S]*?)```/i.exec(proj.res || '');
              setStagedHtml(htmlMatch ? htmlMatch[1] : proj.res);
              showToast('প্রজেক্ট Android Build Studio-তে লোড হয়েছে');
            }}
            onDeleteProject={(id) =>
              setState((prev) => ({ ...prev, history: prev.history.filter((x) => x.id !== id) }))
            }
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
            githubRepo={state.githubRepo}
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

      {/* Clean Elevated Floating Composer */}
      {state.view === 'chat' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[96px] z-20 mx-auto w-full max-w-4xl px-4 pb-[env(safe-area-inset-bottom)]">
          <div
            style={{
              borderColor: activePalette.borderTint,
              boxShadow: `0 14px 36px -10px ${activePalette.glow}, 0 6px 20px rgba(0,0,0,0.16)`,
            }}
            className="pointer-events-auto flex items-center gap-1.5 rounded-[28px] border bg-white/92 p-1.5 backdrop-blur-2xl transition-all duration-[2000ms] dark:bg-slate-900/92"
          >
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="ফাইল সংযুক্ত করুন"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <Paperclip className="h-4 w-4" />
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
              title="ভয়েস ভাষা বদলান (বাংলা / English)"
              className="flex h-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 px-2 text-[10px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {state.voiceLanguage === 'bn-BD' ? 'BN' : 'EN'}
            </button>

            <button
              type="button"
              onClick={handleVoiceInput}
              title={`ভয়েস ইনপুট (${state.voiceLanguage})`}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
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
          setState((prev) => ({ ...prev, view }));
        }}
        onToggleSpeedMenu={() => setSpeedMenuOpen((v) => !v)}
        onSelectSpeed={handleSelectSpeed}
      />

      {/* Sheets & Modals */}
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
    </div>
  );
}
