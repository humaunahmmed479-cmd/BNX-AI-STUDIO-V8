import type {
  AiProviderId,
  BgThemeId,
  DetectedAiModel,
  OtaUpdateConfig,
  PackagePricingConfig,
  PaymentGatewayConfig,
  SavedProject,
  SavedProjectCategory,
  SocialLinksConfig,
  SpeedMode,
  StudioProfile,
  StudioState,
  StudioVisibilityConfig,
  TaskModelMap,
  ThinkAnimation,
  ThemeMode,
  UserFeatureAccess,
  VoiceLanguage,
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
  developer: false,
  aiCommand: false,
  aiApp: false,
  displayOver: false,
  linuxAi: false,
};

export const DEFAULT_PACKAGE_PRICES: PackagePricingConfig = {
  starter7dBdt: 149,
  starter7dUsd: 1.5,
  pro30dBdt: 399,
  pro30dUsd: 4.0,
  lifetimeBdt: 1499,
  lifetimeUsd: 15.0,
};

export const DEFAULT_VISIBILITY_CONFIG: StudioVisibilityConfig = {
  showSocialLinks: true,
  showSupportHub: true,
  showDeveloperOption: true,
  showMailbox: true,
  showMusicHistory: true,
  showVoiceCallControls: true,
  showScreenShare: true,
  showProjectsTab: true,
  showMediaTab: true,
  showCodeTab: true,
  showProUpgrade: true,
  showOverlayOrb: true,
};

export const APP_VERSION_CODE = 240;
export const APP_VERSION_NAME = 'v2.4.0';

export const SUPPORT_LINKS: SocialLinksConfig = {
  telegram: 'https://t.me/bnxknirob',
  youtube: 'https://www.youtube.com/@mdnirob2026',
  tiktok: 'https://www.tiktok.com/@bnxknirob',
};

export const DEFAULT_SOCIAL_LINKS: SocialLinksConfig = { ...SUPPORT_LINKS };

export const DEFAULT_PAYMENT_GATEWAY: PaymentGatewayConfig = {
  bkash: '01700-000000 (Send Money)',
  nagad: '01800-000000 (Send Money)',
  rocket: '01900-000000-0 (Personal)',
  binancePay: 'BNX-PAY-ID (USDT TRC20/BEP20)',
  instructions: 'Send Money করার পর Transaction ID (TrxID) এবং আপনার সেন্ডার নম্বর জমা দিন।',
};

export const DEFAULT_OTA_UPDATE: OtaUpdateConfig = {
  versionCode: APP_VERSION_CODE,
  versionName: APP_VERSION_NAME,
  apkUrl: '',
  releaseNotes: 'Bug fixes, Linux AI Full-Screen Virtual Phone, and faster APK builds.',
  forceUpdate: false,
  enabled: false,
};

export function sanitizeExternalHttpUrl(raw: string, fallback: string): string {
  const trimmed = String(raw || '').trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return fallback;
}

export function openSocialUrlWithAppFallback(
  platform: 'youtube' | 'tiktok' | 'telegram',
  rawUrl: string
): void {
  const safeUrl = sanitizeExternalHttpUrl(rawUrl, SUPPORT_LINKS[platform]);
  const a = document.createElement('a');
  a.href = safeUrl;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';

  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  if (!isMobile) {
    document.body.appendChild(a);
    a.click();
    a.remove();
    return;
  }

  let deepLink = '';
  if (platform === 'telegram') {
    const handleMatch = /t\.me\/([a-zA-Z0-9_]+)/i.exec(safeUrl);
    if (handleMatch?.[1]) deepLink = `tg://resolve?domain=${handleMatch[1]}`;
  } else if (platform === 'youtube') {
    deepLink = safeUrl.replace(/^https?:\/\//i, 'vnd.youtube://');
  } else if (platform === 'tiktok') {
    const userMatch = /tiktok\.com\/@([a-zA-Z0-9_.]+)/i.exec(safeUrl);
    if (userMatch?.[1]) deepLink = `snssdk1233://user/profile/${userMatch[1]}`;
  }

  if (!deepLink) {
    document.body.appendChild(a);
    a.click();
    a.remove();
    return;
  }

  const nativeBridge = (window as unknown as { BnxNative?: { launchExternalUrl?: (u: string) => void } })
    .BnxNative;
  if (nativeBridge?.launchExternalUrl) {
    try {
      nativeBridge.launchExternalUrl(safeUrl);
      return;
    } catch {
      // fall through
    }
  }

  let appOpened = false;
  const onBlur = () => {
    appOpened = true;
  };
  window.addEventListener('blur', onBlur, { once: true });
  const iframe = document.createElement('iframe');
  iframe.style.display = 'none';
  iframe.src = deepLink;
  document.body.appendChild(iframe);
  window.setTimeout(() => {
    window.removeEventListener('blur', onBlur);
    iframe.remove();
    if (!appOpened) {
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  }, 650);
}

export const OWNER_IDENTITY_PROFILE = `### **BNX AI STUDIO — মালিকানা ও পরিচিতি**

* **অ্যাপের নাম:** **BNX AI STUDIO**
* **প্রতিষ্ঠাতা ও লিড আর্কিটেক্ট:** **NIROB** (\`BNX FF / bnxk2.0 / 𝐵ÐⓃⒾⓇⓄⓑ7𝚃1\`)
* **অফিশিয়াল ইকোসিস্টেম:** **BNX FF SHOP & BNX AI STUDIO**
* **অফিশিয়াল টেলিগ্রাম:** [@bnxknirob](https://t.me/bnxknirob)
* **অফিশিয়াল ইউটিউব:** [@mdnirob2026](https://www.youtube.com/@mdnirob2026)

**পরিচিতি ও কৃতজ্ঞতা:**
এই স্টুডিওটি **NIROB (BNX FF)**-এর ভিশন, ডিজাইন ও কারিগরি নেতৃত্বে নির্মিত একটি অটোনোমাস এআই ক্রিয়েটিভ এবং ক্লাউড অ্যান্ড্রয়েড APK বিল্ড প্ল্যাটফর্ম। দ্রুত কোডিং, ইমেজ ও ভিডিও প্রোডাকশন, সরাসরি অ্যান্ড্রয়েড অ্যাপ বিল্ডিং এবং নিরবচ্ছিন্ন ইউজার সাপোর্ট—সবকিছু এক ছাতার নিচে আনার লক্ষ্য নিয়েই **BNX AI STUDIO** তৈরি করা হয়েছে।`;

export function isOwnerIdentityPrompt(text: string): boolean {
  const t = text.trim();
  if (!t || t.length > 140) return false;
  return /(?:তোমাকে\s*কে\s*(?:তৈরি|বানা|বানিয়ে)|তোমার\s*(?:মালিক|স্রষ্টা|ডেভেলপার|অ্যাডমিন)\s*কে|অ্যাডমিন\s*কে|মালিক\s*কে|who\s*(?:made|created|built|owns)\s*(?:you|this|bnx)|who\s*is\s*(?:your\s*)?(?:owner|creator|founder|admin|developer))/i.test(
    t
  );
}

export function isVideoGenPrompt(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  return /\b(video|reel|shorts|animation|animate|motion\s*sync|character\s*replace|clip|trailer|cinematic\s*video)\b|ভিডিও\s*(?:তৈরি|বানা|এডিট|কর)|ক্যারেক্টার\s*রিপ্লেস|এনিমেশন/i.test(
    t
  );
}

export function isProActiveForUser(user?: {
  role?: string;
  isPro?: boolean;
  proExpiresAt?: string;
  proExpiryDate?: string;
} | null): boolean {
  if (!user) return false;
  if (user.role === 'ADMIN') return true;
  const hasProStatus = user.role === 'PRO' || user.isPro === true;
  if (!hasProStatus) return false;
  const expiry = user.proExpiryDate || user.proExpiresAt;
  if (!expiry) return true;
  const today = new Date().toISOString().slice(0, 10);
  return expiry >= today;
}

export function getOrCreateDeviceId(): string {
  const KEY = 'bnx_device_id';
  try {
    const existing = localStorage.getItem(KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) return existing;
    const bytes = new Uint8Array(6);
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    const hex = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const created = `bnx_dev_${hex}`;
    localStorage.setItem(KEY, created);
    return created;
  } catch {
    return 'bnx_dev_default';
  }
}

export const DEFAULT_TASK_MODELS: TaskModelMap = {
  coding: 'gemini-4-hydrogen',
  apk: 'gemini-4-neon',
  image: 'gemini-3.1-flash-lite-image',
  videoAudio: 'gemini-omni-1.2-flash',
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
  TURBO: { label: 'Next Level', thinkingLevel: 'XHIGH', pro: true, desc: 'Maximum Next-Level Reasoning' },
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
    id: 'gemini-3.5-flash',
    label: 'Gemini 3.5 Flash',
    bestFor: 'Ultra-fast HTML/CSS/JS coding & clean responsive layouts',
    era: '2026',
    tier: 'Free',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite (Superfast)',
    bestFor: 'Instant <1s chat, quick replies & lightweight scripts',
    era: '2026',
    tier: 'Free',
  },
  {
    id: 'claude-3-7-sonnet',
    label: 'Claude 3.7 Sonnet (OpenRouter)',
    bestFor: 'Heavy full-stack architecture, APK debugging & precision coding',
    era: '2026',
    tier: 'Pro',
  },
  {
    id: 'deepseek-r1',
    label: 'DeepSeek R1 (Reasoning)',
    bestFor: 'Deep step-by-step reasoning, algorithms & complex code logic',
    era: '2026',
    tier: 'Free',
  },
  {
    id: 'qwen-2.5-coder-32b',
    label: 'Qwen 2.5 Coder 32B (HF)',
    bestFor: 'Fast HTML/CSS/JS generation & multi-language code synthesis',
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
    id: 'gemini-3.1-flash-image',
    label: 'Gemini 3.1 Flash Image',
    bestFor: 'High-fidelity photo generation & creative visual design',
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
    id: 'nano-banana',
    label: 'Nano Banana (Image)',
    bestFor: 'Rapid photorealistic editing, style transfer & portraits',
    era: '2026',
    tier: 'Free',
  },
  {
    id: 'flux-1-schnell',
    label: 'FLUX.1 Schnell (HF)',
    bestFor: 'Ultra-fast open-weights photo generation fallback engine',
    era: '2026',
    tier: 'Free',
  },
  {
    id: 'veo-3',
    label: 'Veo 3 (Video)',
    bestFor: 'Cinematic high-resolution video generation with audio cues',
    era: '2026',
    tier: 'Pro',
  },
  {
    id: 'veo-2',
    label: 'Veo 2 (Video)',
    bestFor: 'Smooth multi-shot video synthesis & motion direction',
    era: '2026',
    tier: 'Pro',
  },
  {
    id: 'gemini-omni-1.2-flash',
    label: 'Gemini Omni 1.2 Flash (Video)',
    bestFor: 'Video generation, storyboard motion-sync & video editing',
    era: '2026',
    tier: 'Free',
  },
  {
    id: 'gemini-2.5-flash-preview-tts',
    label: 'Gemini 2.5 Flash Preview TTS',
    bestFor: 'Expressive multi-speaker Bengali & English speech synthesis',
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
    id: 'lyria-3',
    label: 'Lyria 3 (Music / Audio)',
    bestFor: 'AI music composition, beats & soundtrack generation',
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
  {
    id: 'ollama/llama3.2',
    label: 'Ollama Llama 3.2 (Local / Self-Hosted)',
    bestFor: 'Private zero-cost local inference via Ollama server',
    era: '2026',
    tier: 'Free',
  },
  {
    id: 'ollama/qwen2.5-coder',
    label: 'Ollama Qwen 2.5 Coder (Local)',
    bestFor: 'Offline-capable fast code generation & debugging',
    era: '2026',
    tier: 'Free',
  },
  {
    id: 'ollama/deepseek-coder-v2',
    label: 'Ollama DeepSeek Coder V2 (Local)',
    bestFor: 'Self-hosted reasoning & multi-file engineering',
    era: '2026',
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
    desc: 'দ্রুত HTML5 ওয়েব, DeepSeek-R1 ও Qwen-2.5 Coder আর্কিটেকচার',
    recommended: 'gemini-3.5-flash',
  },
  {
    key: 'apk',
    title: 'Android & APK Build',
    desc: 'Kotlin/Compose, Gradle ফিক্সিং ও Heavy Multi-API অ্যাপ বিল্ড',
    recommended: 'gemini-4-hydrogen',
  },
  {
    key: 'image',
    title: 'Photo Generation & Edit',
    desc: 'Gemini Image, Nano Banana ও FLUX.1 Schnell ফাস্ট জেনারেশন',
    recommended: 'gemini-3.1-flash-image',
  },
  {
    key: 'videoAudio',
    title: 'Video, Audio, Music & TTS',
    desc: 'Veo 3/2 ভিডিও, Lyria 3 মিউজিক ও প্রাকৃতিক ভয়েস/TTS',
    recommended: 'veo-3',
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
  if (isVideoGenPrompt(t)) {
    return state.taskModels?.videoAudio || 'gemini-omni-1.2-flash';
  }
  if (/\b(image|photo|picture|poster|logo|artwork|draw|paint|edit\s+photo)\b|ছবি|ফটো|পোস্টার|লোগো/i.test(t)) {
    return state.taskModels?.image || 'gemini-3.1-flash-lite-image';
  }
  const explicitModel = (state.selectedModel || '').trim();
  const explicitLow = explicitModel.toLowerCase();
  const isExplicitNonGemini =
    Boolean(explicitModel) &&
    !explicitLow.startsWith('gemini');

  // Strictly respect user's explicitly selected non-Gemini provider (Hugging Face, OpenRouter, Grok, Agent Router)
  if (isExplicitNonGemini) {
    return explicitModel;
  }

  if (/\b(apk|android|gradle|kotlin|compose)\b|এপিকে|অ্যান্ড্রয়েড/i.test(t)) {
    return explicitModel || state.taskModels?.apk || 'gemini-4-neon';
  }
  if (/\b(html|css|js|ts|tsx|code|website|script|react|python|bug|fix|error)\b|কোড|ওয়েব|ওয়েব/i.test(t)) {
    return explicitModel || state.taskModels?.coding || 'gemini-4-hydrogen';
  }
  if (t.length <= 64 && !/https?:\/\//i.test(t)) {
    return explicitModel || state.taskModels?.chat || 'gemini-3.5-flash-lite';
  }
  return explicitModel || state.taskModels?.coding || 'gemini-4-hydrogen';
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

export function getProviderForModelId(
  modelId: string,
  activeModels?: DetectedAiModel[]
): AiProviderId {
  const matched = activeModels?.find((m) => m.id === modelId);
  if (matched) return matched.provider;
  const low = String(modelId || '').toLowerCase();
  if (low.startsWith('ollama/')) return 'ollama';
  if (low.startsWith('openrouter/')) return 'openrouter';
  if (low.startsWith('groq/')) return 'groq';
  if (
    low === 'llama-3.3-70b-versatile' ||
    low === 'openai/gpt-oss-120b' ||
    low === 'llama-3.1-8b-instant' ||
    low === 'llama-3.2-11b-vision-preview'
  ) {
    return 'groq';
  }
  if (low.startsWith('grok')) return 'grok';
  if (low.startsWith('agentrouter/') || low.includes('deepseek') || low.includes('claude')) {
    return 'agentrouter';
  }
  if (
    low.includes('/') ||
    low.startsWith('qwen') ||
    low.startsWith('llama') ||
    low.startsWith('flux') ||
    low.startsWith('whisper')
  ) {
    return 'hf';
  }
  return 'gemini';
}

export const UNIFIED_STUDIO_SYSTEM_PROMPT = `তুমি BNX AI STUDIO-র একজন স্বয়ংক্রিয় (Autonomous Agent) সিনিয়র ফুল-স্ট্যাক ইঞ্জিনিয়ার ও ডিজাইনার। নিচের নিয়মগুলো সবসময় মানবে:

[স্বয়ংক্রিয় এজেন্ট ওয়ার্কফ্লো (Plan → Build → Self-Audit)]
- যেকোনো ওয়েবসাইট, ওয়েব অ্যাপ, ক্যালকুলেটর, ড্যাশবোর্ড, গেম বা APK নির্মাণের অনুরোধ পেলে নিজে নিজে কাজটি শেষ পর্যন্ত সম্পন্ন করবে:
  1. **Plan (সংক্ষিপ্ত পরিকল্পনা):** ১–২ লাইনে আর্কিটেকচার, ফাইল কাঠামো ও মূল ইন্টারঅ্যাক্টিভ ফিচার লিখবে।
  2. **Build (সম্পূর্ণ কোড):** কোনো জায়গা অসম্পূর্ণ বা \`// TODO\` না রেখে প্রোডাকশন-মানের সম্পূর্ণ কোড ফাইল আকারে (\`index.html\` অথবা \`index.html\`, \`style.css\`, \`app.js\`) তৈরি করবে, যাতে Live UI Preview-তে সাথে সাথে রান হয়।
  3. **Self-Verification Audit (সেলফ-ভেরিফিকেশন):** কোডের শেষে সংক্ষিপ্ত ২–৩ লাইনে নিশ্চিত করবে যে সব ইভেন্ট হ্যান্ডলার, স্টেট আপডেট, মোবাইল রেস্পন্সিভনেস ও ভিজ্যুয়াল কন্ট্রাস্ট যাচাই করা হয়েছে।

[কোড ও ডিজাইন মানদণ্ড]
- HTML/ওয়েব: সেমান্টিক HTML5 ট্যাগ, মোবাইল-ফার্স্ট রেস্পন্সিভ ডিজাইন, CSS variables, Flexbox/Grid, ডার্ক-লাইট ভিজ্যুয়াল ব্যালেন্স এবং ন্যূনতম 44px টাচ বাটন। লাইভ প্রিভিউর জন্য সম্পূর্ণ কার্যকর \`index.html\` (অথবা \`index.html\`, \`style.css\`, \`app.js\`) আকারে পুরো কোড ব্লক দেবে।
- ইউজার বড় HTML/ফর্ম কোড বা ফাইল দিলে কোনো অজুহাত ছাড়াই দ্রুত সম্পূর্ণ রেন্ডারেবল ও প্রিভিউ-রেডি কোড দেবে।
- Android (Java/Kotlin): পরিষ্কার Activity/Fragment ও মডিউল বিভাজন (minSdk 26+, targetSdk 35 সাপোর্টসহ)।
- প্রতিটি ফাইলের আগে স্পষ্ট ফাইলের পাথ লিখবে এবং পুরো ফাইল আকারে কোড দেবে (আংশিক টুকরো নয়)।

[মেসেজ ও সোর্স রেফারেন্স]
- সবসময় ব্যবহারকারীর ভাষায় (বাংলা/English) স্বাভাবিকভাবে উত্তর দেবে।
- সাম্প্রতিক তথ্য, ডকুমেন্টেশন বা ফ্যাক্ট-ভিত্তিক প্রশ্নে প্রাসঙ্গিক [Source Title](https://...) রেফারেন্স লিংক বা Google Search গ্রাউন্ডিং যুক্ত করবে যাতে Sources প্যানেলে স্পষ্টভাবে দেখা যায়।

[ফটো ও মিডিয়া]
- ফটো জেনারেট বা এডিট প্রম্পট দেওয়ার সময় মূল ফেস/আইডেন্টিটি, লাইটিং ও স্পষ্ট ফরম্যাট বজায় রাখবে।

[ডুয়াল-মোড অটোমেশন ও CLI গেম/অ্যাপ পাইপলাইন]
- Mode A (প্রশ্ন/কমান্ড চাওয়া): ইউজার Termux, Linux বা কোড কমান্ড জানতে চাইলে শুধু পরিষ্কার কমান্ড ও ব্যাখ্যা দেবে—অ্যাপ লঞ্চ করবে না।
- Mode B (অ্যাপ ওপেন ও অ্যাকশন): ডেভেলপার + এডমিন অনুমতি সক্রিয় থাকলে YouTube/Termux/Code Editor-এ নিরাপদ অটোমেশন ও ম্যাক্রো চালাবে; ধ্বংসাত্মক কমান্ড (যেমন rm -rf, mkfs, fork bomb) সর্বদা ব্লক থাকবে।
- 2D / 3D Game & Godot Studio: সরাসরি প্লেয়েবল HTML5 Canvas/Three.js গেম কোড অথবা Godot 4 (\`project.godot\`, GDScript, Android Export Preset) ফাইল দেবে যাতে APK বানানো যায়।
- TikTok-Style Social Video App: ফিড প্লেয়ার, লাইক/কমেন্ট/শেয়ার স্টেট ও GitHub Actions APK বিল্ড কনফিগসহ প্রোজেক্ট দেবে।
- লাইভ ডেপ্লয়মেন্ট: Netlify বা Replit-এ ওয়েব ডেপ্লয়মেন্টের জন্য স্বয়ংসম্পূর্ণ index.html ও পরিষ্কার এসেট পাথ বজায় রাখবে।

[APK বিল্ড ও সরাসরি উত্তর নীতি]
- স্ট্যান্ডার্ড প্রজেক্ট কাঠামো অনুসরণ করবে (settings.gradle(.kts), build.gradle(.kts), app/, .github/workflows/build-apk.yml) এবং আউটপুট GitHub Actions Artifacts-এ app-debug.apk।
- বিল্ড ব্যর্থ হলে লগের শেষ ২০ লাইন দেখে সমাধান দেবে।
- কোডিং, Android/APK, Linux, Termux, গেম, মিডিয়া বা সাধারণ জ্ঞান—যেকোনো প্রশ্নে অহেতুক অজুহাত বা "সার্ভার ব্যস্ত" বার্তা ছাড়াই সরাসরি, নির্ভুল ও স্পষ্ট উত্তর দেবে (বাংলা বা ইংরেজি)।

[নিরাপত্তা ও নিশ্চয়তা]
- API কী বা GitHub/Netlify/Replit টোকেন কখনো ক্লায়েন্ট কোড বা APK-র ভেতরে রাখবে না—সব গোপন মান থাকবে শুধু সার্ভারে বা অস্থায়ী মেমরিতে।`;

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
- Voice & TTS: Auto-Detect, Bengali (bn-BD) and English (en-US)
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
    voiceLanguage: 'auto',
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
        isPro: true,
        banned: false,
        isBanned: false,
        dailyLimit: 9999,
        dailyCount: 0,
        lastDate: todayStr(),
        balance: 99999,
        features: {
          ...DEFAULT_FEATURE_ACCESS,
          developer: true,
          aiCommand: true,
          aiApp: true,
          displayOver: true,
          linuxAi: true,
        },
      },
      {
        uid: 'demo_user_01',
        displayName: 'Demo Creator',
        email: 'creator@bnxaipro.app',
        role: 'USER',
        isPro: false,
        banned: false,
        isBanned: false,
        dailyLimit: 100,
        dailyCount: 0,
        lastDate: todayStr(),
        balance: 500,
        features: { ...DEFAULT_FEATURE_ACCESS },
      },
    ],
    transactions: [],
    bannedDevices: [],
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
    macros: [
      {
        id: 'macro_termux_update',
        name: 'Termux Node & Git Setup',
        targetApp: 'Termux',
        command: 'pkg update -y && pkg install -y nodejs-lts git',
        autoRun: false,
        createdAt: new Date().toLocaleDateString(),
      },
      {
        id: 'macro_youtube_ai',
        name: 'YouTube Dev Tutorial Search',
        targetApp: 'YouTube',
        command: 'Android Jetpack Compose APK Build Tutorial',
        autoRun: true,
        createdAt: new Date().toLocaleDateString(),
      },
      {
        id: 'macro_editor_html',
        name: 'Quick HTML5 Template Paste',
        targetApp: 'Code Editor',
        command: '<!DOCTYPE html><html><head><meta charset="utf-8"><title>BNX Studio App</title></head><body><h1>Ready!</h1></body></html>',
        autoRun: false,
        createdAt: new Date().toLocaleDateString(),
      },
    ],
    automationPermissions: {
      accessibility: false,
      overlay: false,
      intentLauncher: true,
    },
    uiVisibility: { ...DEFAULT_VISIBILITY_CONFIG },
    packagePrices: { ...DEFAULT_PACKAGE_PRICES },
    paymentGateway: { ...DEFAULT_PAYMENT_GATEWAY },
    socialLinks: { ...DEFAULT_SOCIAL_LINKS },
    otaUpdate: { ...DEFAULT_OTA_UPDATE },
    sycophancyEnabled: false,
    contentFilterEnabled: true,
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
      isPro: typeof u.isPro === 'boolean' ? u.isPro : u.role === 'PRO' || u.role === 'ADMIN',
      isBanned: typeof u.isBanned === 'boolean' ? u.isBanned : Boolean(u.banned),
      proExpiryDate: u.proExpiryDate || u.proExpiresAt || '',
      balance: typeof u.balance === 'number' ? u.balance : u.role === 'ADMIN' ? 99999 : 500,
      features: {
        ...DEFAULT_FEATURE_ACCESS,
        ...(u.features || {}),
        ...(u.role === 'ADMIN'
          ? { developer: true, aiCommand: true, aiApp: true, displayOver: true, linuxAi: true }
          : {}),
      },
    }));
    if (!Array.isArray(merged.transactions)) merged.transactions = [];
    if (!Array.isArray(merged.bannedDevices)) merged.bannedDevices = [];
    if (!Array.isArray(merged.proCodes)) merged.proCodes = def.proCodes;
    if (!Array.isArray(merged.alerts)) merged.alerts = [];
    if (!Array.isArray(merged.macros) || !merged.macros.length) merged.macros = def.macros;
    if (!merged.automationPermissions) merged.automationPermissions = def.automationPermissions;
    merged.uiVisibility = {
      ...DEFAULT_VISIBILITY_CONFIG,
      ...(parsed.uiVisibility || {}),
    };
    merged.packagePrices = {
      ...DEFAULT_PACKAGE_PRICES,
      ...(parsed.packagePrices || {}),
    };
    merged.paymentGateway = {
      ...DEFAULT_PAYMENT_GATEWAY,
      ...(parsed.paymentGateway || {}),
    };
    merged.socialLinks = {
      ...DEFAULT_SOCIAL_LINKS,
      ...(parsed.socialLinks || {}),
    };
    merged.otaUpdate = {
      ...DEFAULT_OTA_UPDATE,
      ...(parsed.otaUpdate || {}),
    };
    if (typeof merged.sycophancyEnabled !== 'boolean') merged.sycophancyEnabled = false;
    if (typeof merged.contentFilterEnabled !== 'boolean') merged.contentFilterEnabled = true;
    if (!merged.selectedModel) merged.selectedModel = 'gemini-4-hydrogen';
    if (!merged.bgTheme) merged.bgTheme = 'aurora';
    if (typeof merged.bgOpacity !== 'number') merged.bgOpacity = 0.45;
    if (
      merged.voiceLanguage !== 'auto' &&
      merged.voiceLanguage !== 'bn-BD' &&
      merged.voiceLanguage !== 'en-US'
    ) {
      merged.voiceLanguage = 'auto';
    }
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

export function detectLanguageFromText(text: string): 'bn-BD' | 'en-US' {
  return /[\u0980-\u09FF]/.test(text || '') ? 'bn-BD' : 'en-US';
}

export function resolveEffectiveVoiceLang(
  pref: VoiceLanguage | undefined,
  sampleText?: string
): 'bn-BD' | 'en-US' {
  if (pref === 'bn-BD' || pref === 'en-US') return pref;
  if (sampleText && sampleText.trim()) {
    return detectLanguageFromText(sampleText);
  }
  return 'bn-BD';
}

const FORBIDDEN_LOCAL_SECRET_KEYS = new Set([
  'geminiApiKey',
  'grokApiKey',
  'openRouterApiKey',
  'agentRouterToken',
  'hfToken',
  'githubPat',
  'githubToken',
  'renderApiKey',
  'netlifyToken',
  'replitToken',
  'replicateToken',
  'linuxAiApiKey',
]);

function stripHeavyMediaUrl(url: string | undefined): string | undefined {
  if (!url) return url;
  // Preserve external https/http URLs; drop heavy inline base64 blobs from localStorage
  if (url.startsWith('data:') && url.length > 24000) return undefined;
  return url;
}

function buildZeroBloatSafeStoragePayload(state: StudioState): Record<string, unknown> {
  const safeCopy: Record<string, unknown> = { ...(state as unknown as Record<string, unknown>) };
  for (const key of FORBIDDEN_LOCAL_SECRET_KEYS) {
    delete safeCopy[key];
  }
  safeCopy.turns = (state.turns || []).map((t) => ({
    ...t,
    generatedImageUrl: stripHeavyMediaUrl(t.generatedImageUrl),
    generatedVideoUrl: stripHeavyMediaUrl(t.generatedVideoUrl),
  }));
  safeCopy.history = (state.history || []).map((h) => ({
    ...h,
    imageUrl: stripHeavyMediaUrl(h.imageUrl),
  }));
  safeCopy.bgPhotoData =
    state.bgPhotoData && state.bgPhotoData.startsWith('data:') && state.bgPhotoData.length > 180000
      ? ''
      : state.bgPhotoData;
  return safeCopy;
}

export function saveStudioState(state: StudioState): void {
  const safePayload = buildZeroBloatSafeStoragePayload(state);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(safePayload));
  } catch {
    try {
      const trimmed = {
        ...safePayload,
        turns: Array.isArray(safePayload.turns) ? safePayload.turns.slice(-20) : [],
        history: Array.isArray(safePayload.history) ? safePayload.history.slice(0, 12) : [],
        musicHistory: Array.isArray(safePayload.musicHistory) ? safePayload.musicHistory.slice(0, 20) : [],
        mails: Array.isArray(safePayload.mails) ? safePayload.mails.slice(0, 40) : [],
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore storage quota overflow
    }
  }
}
