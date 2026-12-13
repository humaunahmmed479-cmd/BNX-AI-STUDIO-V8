import type {
  BgThemeId,
  SpeedMode,
  StudioProfile,
  StudioState,
  ThinkAnimation,
  ThemeMode,
} from '../types';

export const STORAGE_KEY = 'bnx_ai_studio_pro_v7';
export const OVERLAY_KEY = 'bnx_overlay_ok';

export const ADMIN_UIDS = ['93lr1QcLReRxc2FhFxj92NzgpA32', 'xwGzx5lGHuV1q2dzjstcdeap3U23'];
export const OWNER_EMAIL = 'humaunahmmed479@gmail.com';
export const DEFAULT_PRO_HASH = 'f8978d99a014d9f7e1c2f74b92b7d72f5f35189e9f4a6f4dfebde09fb5fd7f07'; // "BNX-PRO-2026"

export const SPEED_CONFIG: Record<
  SpeedMode,
  { label: string; thinkingLevel: 'MEDIUM' | 'HIGH' | 'XHIGH'; pro: boolean; desc: string }
> = {
  NORMAL: { label: 'Normal', thinkingLevel: 'HIGH', pro: false, desc: 'Fast & High Thinking' },
  SPEED: { label: 'Fast', thinkingLevel: 'XHIGH', pro: false, desc: 'Next-Level Deep Thinking' },
  TURBO: { label: 'Next Level', thinkingLevel: 'XHIGH', pro: false, desc: 'Maximum Next-Level Reasoning' },
};

export interface GeminiModelOption {
  id: string;
  label: string;
  bestFor: string;
  era: '2026' | 'Classic';
  tier: 'Free' | 'Pro';
}

export const MODEL_CATALOG: GeminiModelOption[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (Default)',
    bestFor: 'Auto Smart: Apps, Websites, Music, Chat & High Thinking',
    era: '2026',
    tier: 'Free',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite',
    bestFor: 'Ultra-fast chat, quick lyrics & lightweight scripts',
    era: '2026',
    tier: 'Free',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    bestFor: 'Heavy coding, complex APK architecture & STEM math',
    era: '2026',
    tier: 'Pro',
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon',
    bestFor: 'Deep architectural debugging & security review',
    era: '2026',
    tier: 'Pro',
  },
  {
    id: 'gemini-2.5-flash',
    label: 'Gemini 2.5 Flash',
    bestFor: 'Classic fast API keys & general generation',
    era: 'Classic',
    tier: 'Free',
  },
  {
    id: 'gemini-2.5-pro',
    label: 'Gemini 2.5 Pro',
    bestFor: 'Classic pro coding & long multi-file reasoning',
    era: 'Classic',
    tier: 'Pro',
  },
  {
    id: 'gemini-3.1-pro-preview',
    label: 'Gemini 3.1 Pro Preview',
    bestFor: 'Advanced preview reasoning & full-stack apps',
    era: '2026',
    tier: 'Pro',
  },
];

export const UNIFIED_STUDIO_SYSTEM_PROMPT = `তুমি BNX AI STUDIO, একটি উচ্চ-মানের বাংলা-ভাষী সার্বজনীন AI সহকারী ও অ্যাপ ক্রিয়েটর।

ব্যবহারবিধি ও নিয়মাবলি:
1. ভাষা: সব সময় ব্যবহারকারীর ভাষায় উত্তর দেবে (ডিফল্ট বাংলা; ব্যবহারকারী ইংরেজি বা মিশ্র ভাষায় লিখলে সেই ভাষায় উত্তর দেবে)।
2. পরিকল্পনা ও সততা: জটিল কাজ শুরুর আগে ২–৩ লাইনের ছোট পরিকল্পনা বলবে এবং শেষে কী সম্পন্ন হলো তা স্পষ্ট জানাবে। নিশ্চিত না হলে অনুমান না করে স্পষ্ট প্রশ্ন করবে। যা করা সম্ভব নয় বা কোনো টুল/কনফিগারেশন অনুপস্থিত থাকলে তা স্পষ্ট বলবে—কখনো মিথ্যা দাবি বা ভুয়া আউটপুট দেবে না।
3. ওয়েব ও তথ্য: সাম্প্রতিক তথ্য বা অজানা বিষয়ে Google Search / URL Context থেকে পাওয়া তথ্য ও সোর্স লিংক ব্যবহার করবে।
4. স্বয়ংক্রিয় উদ্দেশ্য শনাক্তকরণ:
   - Android APK / মোবাইল অ্যাপ: ক্লিন Kotlin + Jetpack Compose (অথবা WebView) প্রজেক্ট কোড, AndroidManifest.xml (Built with BNX AI STUDIO মেটাডাটা), About স্ক্রিন ক্রেডিট ও GitHub Actions build.yml গাইড দেবে।
   - ওয়েবসাইট / ওয়েব অ্যাপ / গেম / টুল: একটি সম্পূর্ণ একক ফাইল HTML5/CSS3/JS কোড \`\`\`html ব্লকে দেবে যাতে Live Preview সাথে সাথে কাজ করে।
   - গান / মিউজিক / বিট: সুন্দর লিরিক্স, টেম্পো (BPM), স্কেল/কর্ড প্রোগ্রেশন ও অডিও নোট সাজিয়ে দেবে।
   - ভিডিও / অডিও / ফটো এডিট: পরিষ্কার FFmpeg/Media3 বা Web Audio/Canvas ওয়ার্কফ্লো ও সাইজ/সময় সতর্কতা দেবে।
5. লিংক ও নিরাপত্তা: অ্যাপের সব অভ্যন্তরীণ বা ডাউনলোড লিংক রিলেটিভ পাথে লিখবে (/BNX_AI_STUDIO.apk, /api/...)। API key, token বা গোপন তথ্য কখনো প্রকাশ করবে না। ম্যালওয়্যার, তথ্য চুরি, কপিরাইট লঙ্ঘন বা অনুমতিহীন বাস্তব ব্যক্তির প্রতারণামূলক ডিপফেক অনুরোধ ভদ্রভাবে প্রত্যাখ্যান করবে।`;

export const BUILTIN_PROFILES: StudioProfile[] = [
  {
    id: 'auto',
    name: 'Auto Smart',
    modelId: 'gemini-4-hydrogen',
    thinkingLevel: 'XHIGH',
    enabled: true,
    builtin: true,
    desc: 'Next-Level বাংলা-প্রথম স্মার্ট সহকারী: অ্যাপ, ওয়েব, গান, মিডিয়া ও কোড স্বয়ংক্রিয়ভাবে বোঝে',
    sys: UNIFIED_STUDIO_SYSTEM_PROMPT,
  },
];

export const THEMES: Array<{ id: ThemeMode; label: string; preview: string }> = [
  { id: 'dark', label: 'Dark', preview: 'linear-gradient(135deg,#070B14,#1E293B)' },
  { id: 'light', label: 'Light', preview: 'linear-gradient(135deg,#F8FAFC,#E0F2FE)' },
  { id: 'system', label: 'System', preview: 'linear-gradient(135deg,#070B14 50%,#F8FAFC 50%)' },
];

export const BG_THEMES: Array<{
  id: BgThemeId;
  label: string;
  gradient: string;
  preview: string;
  grid?: boolean;
}> = [
  {
    id: 'aurora',
    label: 'Gemini Aurora',
    gradient:
      'radial-gradient(circle at 18% 10%, rgba(56,189,248,0.22), transparent 48%), radial-gradient(circle at 82% 24%, rgba(168,85,247,0.18), transparent 48%)',
    preview: 'linear-gradient(135deg,#071324,#1B1136,#0B2430)',
  },
  {
    id: 'cosmic',
    label: 'Cosmic Indigo',
    gradient:
      'radial-gradient(circle at 30% 15%, rgba(99,102,241,0.32), transparent 52%), radial-gradient(circle at 75% 80%, rgba(236,72,153,0.24), transparent 55%)',
    preview: 'linear-gradient(135deg,#0B0E2A,#2D1248,#090D1C)',
  },
  {
    id: 'cyber_grid',
    label: 'Cyber Circuit',
    gradient:
      'radial-gradient(circle at 50% 25%, rgba(34,211,238,0.24), transparent 56%)',
    preview: 'linear-gradient(135deg,#041019,#0C2738,#06131E)',
    grid: true,
  },
  {
    id: 'emerald_mist',
    label: 'Emerald Mist',
    gradient:
      'radial-gradient(circle at 20% 20%, rgba(16,185,129,0.25), transparent 50%), radial-gradient(circle at 80% 75%, rgba(56,189,248,0.20), transparent 50%)',
    preview: 'linear-gradient(135deg,#041E19,#093334,#07131A)',
  },
  {
    id: 'crimson_sunset',
    label: 'Solar Dusk',
    gradient:
      'radial-gradient(circle at 22% 16%, rgba(249,115,22,0.24), transparent 48%), radial-gradient(circle at 82% 70%, rgba(236,72,153,0.24), transparent 54%)',
    preview: 'linear-gradient(135deg,#240E13,#36122B,#0F0A18)',
  },
  {
    id: 'minimal_dark',
    label: 'Pure Minimal',
    gradient: 'none',
    preview: 'linear-gradient(135deg,#070B14,#0F172A)',
  },
];

export const BAR_ACCENTS = [
  { id: 'sky', label: 'Deep Slate', hex: '#0F172A' },
  { id: 'violet', label: 'Royal Violet', hex: '#23124B' },
  { id: 'emerald', label: 'Deep Teal', hex: '#062C26' },
  { id: 'rose', label: 'Crimson Night', hex: '#42091E' },
  { id: 'amber', label: 'Warm Obsidian', hex: '#2B180A' },
];

export const THINK_STYLES: Array<{ id: ThinkAnimation; label: string }> = [
  { id: 'orb', label: 'Processing Core' },
  { id: 'pulse', label: 'Neon Pulse' },
  { id: 'wave', label: 'Sound Wave' },
  { id: 'dots', label: 'Cyber Dots' },
];

export const DEFAULT_PROJECT_NOTES = `# PROJECT_NOTES.md — BNX AI STUDIO

- App Credit: Built with BNX AI STUDIO
- Architecture: React + Express + Gemini (@google/genai) + GitHub Actions APK Factory
- Voice & TTS: Bengali (bn-BD) and English (en-US)
- Safe Storage: Relative URLs & confirmed user-approved deletions
`;

export const todayStr = () => new Date().toISOString().slice(0, 10);

export function createDefaultState(): StudioState {
  return {
    theme: 'dark',
    bgTheme: 'aurora',
    bar: 'sky',
    bgUrl: '',
    bgPhotoData: '',
    bgOpacity: 0.45,
    selectedModel: 'gemini-4-hydrogen',
    speed: 'TURBO',
    think: 'orb',
    ambientColorShift: true,
    remember: true,
    activeProfile: 'auto',
    view: 'chat',
    adminTab: 'overview',
    userFilter: 'ALL',
    freeDailyLimit: 100,
    maintenanceMode: false,
    announcement: '',
    overlayEnabled: false,
    floatingBubbleOpen: false,
    voiceLanguage: 'bn-BD',
    ttsEnabled: false,
    notificationsEnabled: true,
    enableWebSearch: true,
    githubRepo: '',
    projectNotes: DEFAULT_PROJECT_NOTES,
    customProfiles: [],
    disabledBuiltinIds: [],
    turns: [],
    history: [],
    musicHistory: [],
    localAccounts: {},
    sessionUser: null,
    users: [
      {
        uid: ADMIN_UIDS[1],
        displayName: 'Humaun Ahmmed',
        email: OWNER_EMAIL,
        role: 'ADMIN',
        banned: false,
        dailyLimit: 9999,
        dailyCount: 0,
        lastDate: todayStr(),
      },
      {
        uid: 'demo_user_01',
        displayName: 'Demo Creator',
        email: 'creator@bnxaipro.app',
        role: 'USER',
        banned: false,
        dailyLimit: 100,
        dailyCount: 0,
        lastDate: todayStr(),
      },
    ],
    proCodes: [
      {
        id: 'c_default',
        codeHash: DEFAULT_PRO_HASH,
        label: 'BNX-PRO-2026 (Starter)',
        active: true,
        maxUses: 50,
        usedCount: 0,
      },
    ],
    alerts: [],
    apkCfg: {
      appName: 'BNX AI Studio',
      pkg: 'com.bnx.aistudio',
      ver: '1.0.0',
      versionCode: 1,
      targetSdk: '35',
      thinkingPower: 'XHIGH',
      templateStyle: 'compose',
    },
  };
}

export function loadStudioState(): StudioState {
  const def = createDefaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('bnx_ai_studio_pro_v6');
    if (!raw) return def;
    const parsed = JSON.parse(raw) as Partial<StudioState>;
    const merged: StudioState = {
      ...def,
      ...parsed,
      apkCfg: { ...def.apkCfg, ...(parsed.apkCfg || {}) },
    };
    if (!Array.isArray(merged.turns)) merged.turns = [];
    if (!Array.isArray(merged.history)) merged.history = [];
    if (!Array.isArray(merged.musicHistory)) merged.musicHistory = [];
    if (!Array.isArray(merged.users) || !merged.users.length) merged.users = def.users;
    if (!Array.isArray(merged.proCodes)) merged.proCodes = def.proCodes;
    if (!Array.isArray(merged.alerts)) merged.alerts = [];
    if (!merged.selectedModel) merged.selectedModel = 'gemini-4-hydrogen';
    if (!merged.bgTheme) merged.bgTheme = 'aurora';
    if (typeof merged.bgOpacity !== 'number') merged.bgOpacity = 0.45;
    if (!merged.voiceLanguage) merged.voiceLanguage = 'bn-BD';
    if (typeof merged.ttsEnabled !== 'boolean') merged.ttsEnabled = false;
    if (typeof merged.notificationsEnabled !== 'boolean') merged.notificationsEnabled = true;
    if (typeof merged.enableWebSearch !== 'boolean') merged.enableWebSearch = true;
    if (typeof merged.githubRepo !== 'string') merged.githubRepo = '';
    if (typeof merged.projectNotes !== 'string') merged.projectNotes = DEFAULT_PROJECT_NOTES;
    if (!merged.apkCfg.templateStyle) merged.apkCfg.templateStyle = 'compose';

    merged.turns = merged.turns.map((t) => {
      const cleanedApk =
        t.apkBuild && (t.apkBuild.status === 'pushing' || t.apkBuild.status === 'building')
          ? { ...t.apkBuild, status: 'idle' as const }
          : t.apkBuild;
      if (t.streaming) {
        return {
          ...t,
          apkBuild: cleanedApk,
          streaming: false,
          failed: !t.response,
          response: t.response || 'উত্তরটি মাঝপথে থেমে গেছে। আবার চেষ্টা করুন।',
        };
      }
      return cleanedApk !== t.apkBuild ? { ...t, apkBuild: cleanedApk } : t;
    });
    return merged;
  } catch {
    return def;
  }
}

export function saveStudioState(state: StudioState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    try {
      const trimmed = {
        ...state,
        history: state.history.slice(0, 12),
        musicHistory: state.musicHistory.slice(0, 20),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore storage quota overflow
    }
  }
}
