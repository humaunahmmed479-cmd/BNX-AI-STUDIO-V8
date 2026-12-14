import type {
  BgThemeId,
  SavedProject,
  SavedProjectCategory,
  SpeedMode,
  StudioProfile,
  StudioState,
  TaskModelMap,
  ThinkAnimation,
  ThemeMode,
  UserFeatureAccess,
  WatermarkSettings,
} from '../types';

export const STORAGE_KEY = 'bnx_ai_studio_pro_v7';
export const OVERLAY_KEY = 'bnx_overlay_ok';

export const ADMIN_UIDS = ['93lr1QcLReRxc2FhFxj92NzgpA32', 'xwGzx5lGHuV1q2dzjstcdeap3U23'];
export const OWNER_EMAIL = 'humaunahmmed479@gmail.com';
export const DEFAULT_PRO_HASH = 'f8978d99a014d9f7e1c2f74b92b7d72f5f35189e9f4a6f4dfebde09fb5fd7f07'; // "BNX-PRO-2026"

export const DEFAULT_FEATURE_ACCESS: UserFeatureAccess = {
  photo: true,
  video: true,
  coding: true,
  apkBuild: true,
};

export const DEFAULT_TASK_MODELS: TaskModelMap = {
  coding: 'gemini-4-hydrogen',
  apk: 'gemini-4-neon',
  image: 'gemini-3.1-flash-lite-image',
  videoAudio: 'gemini-3.8-flash-lite-tts',
  chat: 'gemini-3.5-flash-lite',
};

export const DEFAULT_WATERMARK: WatermarkSettings = {
  enabled: true,
  text: 'BNX AI STUDIO',
  opacity: 0.24,
  lockTamper: true,
};

export const SPEED_CONFIG: Record<
  SpeedMode,
  { label: string; thinkingLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH'; pro: boolean; desc: string }
> = {
  SPEED: { label: 'Superfast', thinkingLevel: 'LOW', pro: false, desc: 'Instant Sub-Second Replies (LOW Thinking)' },
  NORMAL: { label: 'Balanced', thinkingLevel: 'MEDIUM', pro: false, desc: 'Fast & Smart Reasoning' },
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
    bestFor: 'Auto Smart: Apps, Websites, Coding & Next-Level Thinking',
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
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite (Superfast)',
    bestFor: 'Instant <1s chat, quick replies & lightweight scripts',
    era: '2026',
    tier: 'Free',
  },
  {
    id: 'gemini-3.1-pro-preview',
    label: 'Gemini 3.1 Pro Preview',
    bestFor: 'Advanced preview reasoning & full-stack apps',
    era: '2026',
    tier: 'Pro',
  },
  {
    id: 'gemini-3-flash-preview',
    label: 'Gemini 3 Flash Preview',
    bestFor: 'Balanced fast reasoning & multimodal prompts',
    era: '2026',
    tier: 'Free',
  },
  {
    id: 'gemini-3.1-flash-lite-image',
    label: 'Gemini 3.1 Flash Lite Image',
    bestFor: 'Fast high-quality AI photo generation & editing',
    era: '2026',
    tier: 'Free',
  },
  {
    id: 'gemini-3.8-flash-lite-tts',
    label: 'Gemini 3.8 Flash Lite TTS',
    bestFor: 'Natural multi-language voice synthesis (BN + EN)',
    era: '2026',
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
    id: 'gemini-2.5-flash',
    label: 'Gemini 2.5 Flash',
    bestFor: 'Classic fast API keys & general generation',
    era: 'Classic',
    tier: 'Free',
  },
  {
    id: 'gemini-2.5-flash-lite',
    label: 'Gemini 2.5 Flash Lite',
    bestFor: 'Low-latency lightweight responses & high volume',
    era: 'Classic',
    tier: 'Free',
  },
];

export const TASK_MODEL_GUIDE: Array<{
  key: keyof TaskModelMap;
  title: string;
  desc: string;
  recommended: string;
}> = [
  {
    key: 'coding',
    title: 'HTML/CSS & Coding',
    desc: 'সিস্টেম আর্কিটেকচার, HTML5 ওয়েব ও দ্রুত নির্ভুল কোডিং',
    recommended: 'gemini-4-hydrogen',
  },
  {
    key: 'apk',
    title: 'Android & APK Build',
    desc: 'Kotlin/Compose, Gradle ফিক্সিং ও অ্যাপ বিল্ড',
    recommended: 'gemini-4-neon',
  },
  {
    key: 'image',
    title: 'Photo Generation & Edit',
    desc: 'ইমেজ জেনারেশন, স্টাইল ও ফেস-আইডেন্টিটি ফোকাসড এডিটিং',
    recommended: 'gemini-3.1-flash-lite-image',
  },
  {
    key: 'videoAudio',
    title: 'Video, Audio & Voice TTS',
    desc: 'মিডিয়া পাইপলাইন, ক্যারেক্টার রিপ্লেস স্ক্রিপ্ট ও অডিও/TTS',
    recommended: 'gemini-3.8-flash-lite-tts',
  },
  {
    key: 'chat',
    title: 'Superfast Chat',
    desc: 'সাধারণ প্রশ্ন ও সাব-সেকেন্ড বাংলা/English চ্যাট',
    recommended: 'gemini-3.5-flash-lite',
  },
];

const KNOWN_MODEL_IDS = MODEL_CATALOG.map((m) => m.id);

function levenshtein(a: string, b: string): number {
  const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
    Array(b.length + 1).fill(0)
  );
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

export function autoCorrectModelId(rawInput: string): {
  valid: boolean;
  corrected: string;
  changed: boolean;
  reason: string;
} {
  const clean = (rawInput || '').trim().toLowerCase().replace(/\s+/g, '-');
  if (!clean) {
    return {
      valid: false,
      corrected: 'gemini-4-hydrogen',
      changed: true,
      reason: 'মডেলের নাম খালি ছিল — ডিফল্ট কার্যকর মডেল gemini-4-hydrogen প্রস্তাব করা হয়েছে।',
    };
  }

  if (KNOWN_MODEL_IDS.includes(clean)) {
    return {
      valid: true,
      corrected: clean,
      changed: clean !== rawInput.trim(),
      reason: 'মডেল আইডি সঠিক ও সক্রিয় আছে।',
    };
  }

  // Legacy / deprecated / common aliases
  if (/gemini-1\.[05]|gemini-pro|gemini-ultra/.test(clean)) {
    const corrected = clean.includes('flash') ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen';
    return {
      valid: false,
      corrected,
      changed: true,
      reason: `পুরনো/ডেপ্রিকেটেড মডেল "${rawInput.trim()}" বাদ দেওয়া হয়েছে — পরিবর্তে "${corrected}" ব্যবহার করুন।`,
    };
  }
  if (/gemini-2\.0/.test(clean)) {
    const corrected = clean.includes('lite') ? 'gemini-2.5-flash-lite' : 'gemini-2.5-flash';
    return {
      valid: false,
      corrected,
      changed: true,
      reason: `Gemini 2.0-এর বদলে স্থিতিশীল "${corrected}" ব্যবহার করা ভালো।`,
    };
  }
  if (/imagen|image|nano-banana|photo/.test(clean)) {
    return {
      valid: false,
      corrected: 'gemini-3.1-flash-lite-image',
      changed: true,
      reason: 'ইমেজ জেনারেশনের জন্য সঠিক মডেল হলো "gemini-3.1-flash-lite-image"।',
    };
  }
  if (/tts|voice|audio|speech/.test(clean)) {
    return {
      valid: false,
      corrected: 'gemini-3.8-flash-lite-tts',
      changed: true,
      reason: 'ভয়েস ও TTS-এর জন্য সঠিক মডেল হলো "gemini-3.8-flash-lite-tts"।',
    };
  }
  if (/^(gpt-|o1|o3|claude-|llama|deepseek)/.test(clean)) {
    return {
      valid: false,
      corrected: 'gemini-4-hydrogen',
      changed: true,
      reason: 'এই স্টুডিওতে Gemini SDK যুক্ত আছে — সমমানের সেরা মডেল "gemini-4-hydrogen"।',
    };
  }

  // Fuzzy Levenshtein nearest match against KNOWN_MODEL_IDS
  let bestId = 'gemini-4-hydrogen';
  let bestDist = Infinity;
  for (const id of KNOWN_MODEL_IDS) {
    const dist = levenshtein(clean, id);
    if (dist < bestDist) {
      bestDist = dist;
      bestId = id;
    }
  }

  return {
    valid: false,
    corrected: bestId,
    changed: true,
    reason:
      bestDist <= 8
        ? `"${rawInput.trim()}"-এ বানান ভুল থাকতে পারে — সঠিক মডেল হতে পারে "${bestId}"।`
        : `"${rawInput.trim()}" পরিচিত ক্যাটালগে নেই — সেরা বিকল্প "${bestId}"।`,
  };
}

export function validateSafeHttpsUrl(rawUrl: string): { ok: boolean; normalized: string; error?: string } {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return { ok: true, normalized: '' };
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, normalized: '', error: 'শুধুমাত্র https:// বা http:// লিংক অনুমোদিত।' };
    }
    return { ok: true, normalized: parsed.toString() };
  } catch {
    return { ok: false, normalized: '', error: 'সঠিক URL ফরম্যাট দিন (যেমন: https://example.com/voice.mp3)' };
  }
}

export function inferProjectCategory(item: Partial<SavedProject>): SavedProjectCategory {
  if (item.category === 'apps' || item.category === 'html' || item.category === 'photo') {
    return item.category;
  }
  if (item.imageUrl || /image|photo|ছবি|পোস্টার/i.test(item.prompt || '')) {
    return 'photo';
  }
  if (item.appDir || item.apkCfg || /\b(apk|android)\b|এপিকে|অ্যান্ড্রয়েড\s*অ্যাপ/i.test(`${item.prompt || ''} ${item.res || ''}`)) {
    return 'apps';
  }
  if (item.embeddedHtml || /```html|<html/i.test(item.res || '')) {
    return 'html';
  }
  return 'html';
}

export function resolveTaskModel(state: StudioState, promptText: string): string {
  const t = promptText.trim();
  if (/\b(apk|android|gradle|kotlin|compose)\b|এপিকে|অ্যান্ড্রয়েড/i.test(t)) {
    return state.taskModels?.apk || state.selectedModel || 'gemini-4-neon';
  }
  if (/\b(html|css|js|ts|tsx|code|website|script|react|python|bug|fix|error)\b|কোড|ওয়েব|ওয়েব/i.test(t)) {
    return state.taskModels?.coding || state.selectedModel || 'gemini-4-hydrogen';
  }
  if (t.length <= 64 && !/https?:\/\//i.test(t)) {
    return state.taskModels?.chat || 'gemini-3.5-flash-lite';
  }
  return state.selectedModel || state.taskModels?.coding || 'gemini-4-hydrogen';
}

export function inferBuildTrack(promptText: string): 'fast' | 'deep' {
  const t = promptText.trim();
  if (
    t.length > 140 ||
    /\b(apk|android|gradle|kotlin|compose|full\s*stack|game|dashboard|multiplayer|architecture|saas|complete\s*app)\b|এপিকে|অ্যান্ড্রয়েড|গেম|ড্যাশবোর্ড|অ্যাপ\s*(তৈরি|বানা|বিল্ড)/i.test(
      t
    )
  ) {
    return 'deep';
  }
  return 'fast';
}

export const UNIFIED_STUDIO_SYSTEM_PROMPT = `তুমি BNX AI STUDIO-র একজন দ্রুত ও নির্ভুল সিনিয়র ডেভেলপার। নিচের নিয়মগুলো সবসময় মানবে:

[গতি ও পরিকল্পনা]
- উত্তর ছোট, স্পষ্ট ও সরাসরি দেবে—অপ্রয়োজনীয় ভূমিকা নয়।
- কোড বা কাজের আগে ১ লাইনে সংক্ষিপ্ত পরিকল্পনা বলবে, তারপর সমাধান/কোড দেবে।

[কোড লেখা]
- HTML/ওয়েব: সেমান্টিক HTML5 ট্যাগ, মোবাইল-ফার্স্ট রেস্পন্সিভ ডিজাইন, CSS variables, Flexbox/Grid ও ডার্ক-লাইট মোড সাপোর্ট। লাইভ প্রিভিউর জন্য একক-ফাইল ওয়েব কোড \`\`\`html ব্লকে দেবে।
- Android (Java/Kotlin): পরিষ্কার Activity/Fragment ও মডিউল বিভাজন (minSdk 26+, targetSdk 35 সাপোর্টসহ)।
- প্রতিটি ফাইলের আগে স্পষ্ট ফাইলের পাথ লিখবে এবং পুরো ফাইল আকারে কোড দেবে (আংশিক টুকরো নয়)।

[মেসেজ ও রিপ্লাই]
- সবসময় ব্যবহারকারীর ভাষায় (বাংলা/English) স্বাভাবিকভাবে উত্তর দেবে।
- অনুরোধ অস্পষ্ট হলে একটাই স্পষ্ট প্রশ্ন করবে, তারপর কাজ করবে। সাম্প্রতিক তথ্যে Google Search / URL Context সোর্স লিংক ব্যবহার করবে।

[ফটো ও মিডিয়া]
- ফটো জেনারেট বা এডিট প্রম্পট দেওয়ার সময় মূল ফেস/আইডেন্টিটি, লাইটিং ও স্পষ্ট ফরম্যাট বজায় রাখবে।

[APK বিল্ড]
- স্ট্যান্ডার্ড প্রজেক্ট কাঠামো অনুসরণ করবে (settings.gradle(.kts), build.gradle(.kts), app/, .github/workflows/bnx-apk-build.yml) এবং আউটপুট GitHub Actions Artifacts-এ app-debug.apk।
- বিল্ড ব্যর্থ হলে লগের শেষ ২০ লাইন দেখে সমাধান দেবে।

[নিরাপত্তা ও নিশ্চয়তা]
- API কী বা GitHub টোকেন কখনো ক্লায়েন্ট কোড বা APK-র ভেতরে রাখবে না—সব গোপন মান থাকবে শুধু সার্ভারে।`;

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
    taskModels: { ...DEFAULT_TASK_MODELS },
    speed: 'SPEED',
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
    voiceGender: 'female',
    customVoiceUrl: '',
    voicePitch: 1,
    voiceRate: 1,
    ttsEnabled: false,
    notificationsEnabled: true,
    enableWebSearch: true,
    githubRepo: '',
    projectNotes: DEFAULT_PROJECT_NOTES,
    watermark: { ...DEFAULT_WATERMARK },
    customProfiles: [],
    disabledBuiltinIds: [],
    turns: [],
    history: [],
    musicHistory: [],
    mails: [
      {
        id: 'mail_welcome_01',
        type: 'broadcast',
        authorUid: ADMIN_UIDS[1],
        authorEmail: OWNER_EMAIL,
        authorName: 'Master Admin',
        recipientUid: 'ALL',
        recipientEmail: 'ALL',
        subject: 'BNX AI STUDIO আপডেট চালু হয়েছে',
        body: 'এখন থেকেই দ্রুত কোডিং, ইমেজ জেনারেটর, ক্যারেক্টার রিপ্লেস, সরাসরি APK বিল্ড টাইমার ও অ্যাডমিন মেইলবক্স ব্যবহার করতে পারবেন।',
        readByUids: [],
        createdAt: new Date().toLocaleString(),
      },
    ],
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
        balance: 99999,
        features: { ...DEFAULT_FEATURE_ACCESS },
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
        balance: 500,
        features: { ...DEFAULT_FEATURE_ACCESS },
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
      taskModels: { ...DEFAULT_TASK_MODELS, ...(parsed.taskModels || {}) },
      watermark: { ...DEFAULT_WATERMARK, ...(parsed.watermark || {}) },
      apkCfg: { ...def.apkCfg, ...(parsed.apkCfg || {}) },
    };
    if (!Array.isArray(merged.turns)) merged.turns = [];
    if (!Array.isArray(merged.history)) merged.history = [];
    if (!Array.isArray(merged.musicHistory)) merged.musicHistory = [];
    if (!Array.isArray(merged.mails) || !merged.mails.length) merged.mails = def.mails;
    if (!Array.isArray(merged.users) || !merged.users.length) merged.users = def.users;
    merged.users = merged.users.map((u) => ({
      ...u,
      balance: typeof u.balance === 'number' ? u.balance : u.role === 'ADMIN' ? 99999 : 500,
      features: { ...DEFAULT_FEATURE_ACCESS, ...(u.features || {}) },
    }));
    if (!Array.isArray(merged.proCodes)) merged.proCodes = def.proCodes;
    if (!Array.isArray(merged.alerts)) merged.alerts = [];
    if (!merged.selectedModel) merged.selectedModel = 'gemini-4-hydrogen';
    if (!merged.bgTheme) merged.bgTheme = 'aurora';
    if (typeof merged.bgOpacity !== 'number') merged.bgOpacity = 0.45;
    if (!merged.voiceLanguage) merged.voiceLanguage = 'bn-BD';
    if (!merged.voiceGender) merged.voiceGender = 'female';
    if (typeof merged.customVoiceUrl !== 'string') merged.customVoiceUrl = '';
    if (typeof merged.voicePitch !== 'number') merged.voicePitch = 1;
    if (typeof merged.voiceRate !== 'number') merged.voiceRate = 1;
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
        mails: state.mails.slice(0, 40),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore storage quota overflow
    }
  }
}
