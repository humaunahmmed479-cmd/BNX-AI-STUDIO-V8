import type { AutomationPermissionsState } from '../types';

export interface DualModeDetection {
  detected: boolean;
  mode: 'A' | 'B';
  targetApp: string;
  command: string;
  deepLink?: string;
}

export interface TermuxBridgeStatus {
  nativeBridgeAvailable: boolean;
  installed: boolean;
  hasRunCommandPermission: boolean;
  accessibility: boolean;
  overlay: boolean;
}

export interface TermuxRunResult {
  ok: boolean;
  method: 'termux-service' | 'termux-launch' | 'clipboard-sandbox';
  message: string;
}

export interface PendingSharePayload {
  text?: string;
  subject?: string;
  images?: Array<{ name?: string; mimeType?: string; dataUrl?: string }>;
}

export interface DeviceTelemetrySnapshot {
  safeToLoad: boolean;
  safetyWarning: string;
  ramTotalMb: number;
  ramAvailMb: number;
  ramUsedMb: number;
  ramPercent: number;
  lowMemory: boolean;
  cpuCores: number;
  thermalStatus: 'Normal' | 'Warm' | 'Hot';
  thermalTempC: number;
  modelFound: boolean;
  modelFileName: string;
  modelPath: string;
  modelSizeMb: number;
  modelLoaded: boolean;
  isNative: boolean;
}

export interface BnxNativeBridge {
  requestNotifications?: () => void;
  notify?: (title: string, message: string) => void;
  openFolderPicker?: () => void;
  stageCacheArtifact?: (filename: string, text: string) => string;
  getPermissionStatus?: () => string;
  openAccessibilitySettings?: () => void;
  requestOverlaySettings?: () => void;
  requestOverlayBubble?: () => string;
  hideOverlayBubble?: () => void;
  startFloatingVoiceOverlay?: () => string;
  consumePendingSharePayload?: () => string;
  checkTermuxBridgeStatus?: () => string;
  runTermuxCommand?: (command: string, workdir?: string) => string;
  configureVoiceAudioFocus?: (enable: boolean) => boolean;
  speakNativeTts?: (text: string, lang: string, rate: number, pitch: number) => boolean;
  startNativeSpeech?: (lang: string) => boolean;
  stopNativeSpeech?: () => boolean;
  executeAppAction?: (payloadJson: string) => string;
  getLocalGgufStatus?: () => string;
  getDeviceTelemetry?: () => string;
  checkGgufSafety?: (sizeBytes: number) => string;
  markLocalModelLoaded?: (loaded: boolean) => string;
  unloadLocalModel?: () => string;
  performAccessibilityClick?: (targetText: string) => boolean;
  performAccessibilityScroll?: (forward: boolean) => boolean;
  openGgufFilePicker?: () => boolean;
  requestAllFilesAccess?: () => boolean;
}

declare global {
  interface Window {
    BnxNative?: BnxNativeBridge;
  }
}

const DESTRUCTIVE_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  { re: /\brm\s+-[a-z]*r[a-z]*f\b|\brm\s+-[a-z]*f[a-z]*r\b/i, reason: 'ধ্বংসাত্মক ফাইল ডিলিট (rm -rf) ব্লক করা হয়েছে।' },
  { re: /\bmkfs\b|\bformat\s+[a-z]:/i, reason: 'ডিস্ক ফরম্যাট (mkfs/format) কমান্ড নিষিদ্ধ।' },
  { re: /:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;:/i, reason: 'Fork bomb (:(){}) সিকিউরিটি ফিল্টারে ব্লক হয়েছে।' },
  { re: /\bdd\s+if=/i, reason: 'র-ডিস্ক ওভাররাইট (dd if=) কমান্ড ব্লক করা হয়েছে।' },
  { re: />\s*\/dev\/(sd|nvme|mmcblk|block)/i, reason: 'ডিভাইস ব্লক ওভাররাইট নিষিদ্ধ।' },
  { re: /\b(curl|wget)\b[^|;\n]*\|\s*(ba)?sh\b/i, reason: 'অবিশ্বস্ত রিমোট পাইপ (curl/wget | sh) নিষিদ্ধ।' },
  { re: /\bchmod\s+(-R\s+)?777\s+\/(\s|$)/i, reason: 'রুট ফাইলসিস্টেম পারমিশন পরিবর্তন নিষিদ্ধ।' },
  { re: /\b(shutdown|reboot|poweroff)\b/i, reason: 'সিস্টেম শাটডাউন/রিবুট কমান্ড ব্লক করা হয়েছে।' },
];

export function validateSafeAutomationCommand(cmd: string): {
  safe: boolean;
  reason?: string;
} {
  const clean = (cmd || '').trim();
  if (!clean) {
    return { safe: false, reason: 'খালি কমান্ড চালানো যাবে না।' };
  }
  for (const item of DESTRUCTIVE_PATTERNS) {
    if (item.re.test(clean)) {
      return { safe: false, reason: item.reason };
    }
  }
  return { safe: true };
}

export function getNativeAutomationBridge(): BnxNativeBridge | null {
  if (typeof window !== 'undefined' && window.BnxNative) {
    return window.BnxNative;
  }
  return null;
}

export function readNativePermissionStatus(
  fallback: AutomationPermissionsState
): AutomationPermissionsState {
  try {
    const bridge = getNativeAutomationBridge();
    if (bridge?.getPermissionStatus) {
      const raw = bridge.getPermissionStatus();
      const parsed = JSON.parse(raw) as Partial<AutomationPermissionsState>;
      return {
        accessibility: Boolean(parsed.accessibility),
        overlay: Boolean(parsed.overlay),
        intentLauncher: parsed.intentLauncher !== false,
      };
    }
  } catch {
    // ignore parse error
  }
  return fallback;
}

export function readDeviceTelemetry(): DeviceTelemetrySnapshot {
  const bridge = getNativeAutomationBridge();
  if (bridge?.getDeviceTelemetry) {
    try {
      const parsed = JSON.parse(bridge.getDeviceTelemetry()) as Partial<DeviceTelemetrySnapshot>;
      const status =
        parsed.thermalStatus === 'Hot' || parsed.thermalStatus === 'Warm'
          ? parsed.thermalStatus
          : 'Normal';
      return {
        safeToLoad: parsed.safeToLoad !== false,
        safetyWarning: typeof parsed.safetyWarning === 'string' ? parsed.safetyWarning : '',
        ramTotalMb: Number(parsed.ramTotalMb) || 0,
        ramAvailMb: Number(parsed.ramAvailMb) || 0,
        ramUsedMb: Number(parsed.ramUsedMb) || 0,
        ramPercent: Math.min(100, Math.max(0, Number(parsed.ramPercent) || 0)),
        lowMemory: Boolean(parsed.lowMemory),
        cpuCores: Number(parsed.cpuCores) || 1,
        thermalStatus: status,
        thermalTempC: Number(parsed.thermalTempC) || 0,
        modelFound: Boolean(parsed.modelFound),
        modelFileName:
          typeof parsed.modelFileName === 'string'
            ? parsed.modelFileName
            : 'tinyllama-1.1b-Q4_K_M.gguf',
        modelPath: typeof parsed.modelPath === 'string' ? parsed.modelPath : '',
        modelSizeMb: Number(parsed.modelSizeMb) || 0,
        modelLoaded: Boolean(parsed.modelLoaded),
        isNative: true,
      };
    } catch {
      // fall through to browser fallback
    }
  }

  // Honest browser-only telemetry fallback when running outside Android APK
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : undefined;
  const approxTotalMb = nav?.deviceMemory ? Math.round(nav.deviceMemory * 1024) : 0;
  const perfMem =
    typeof performance !== 'undefined'
      ? (performance as Performance & {
          memory?: { usedJSHeapSize?: number; totalJSHeapSize?: number };
        }).memory
      : undefined;
  const usedMb = perfMem?.usedJSHeapSize
    ? Math.round(perfMem.usedJSHeapSize / (1024 * 1024))
    : 0;
  const ramPercent =
    approxTotalMb > 0 ? Math.min(100, Math.max(0, Math.round((usedMb / approxTotalMb) * 100))) : 0;

  return {
    safeToLoad: approxTotalMb === 0 || approxTotalMb >= 2200,
    safetyWarning:
      approxTotalMb > 0 && approxTotalMb < 2200
        ? `Low device RAM detected (~${approxTotalMb} MB). Avoid loading large .gguf models.`
        : '',
    ramTotalMb: approxTotalMb,
    ramAvailMb: approxTotalMb > 0 ? Math.max(0, approxTotalMb - usedMb) : 0,
    ramUsedMb: usedMb,
    ramPercent,
    lowMemory: false,
    cpuCores: nav?.hardwareConcurrency || 4,
    thermalStatus: 'Normal',
    thermalTempC: 0,
    modelFound: false,
    modelFileName: 'tinyllama-1.1b-Q4_K_M.gguf',
    modelPath: '',
    modelSizeMb: 0,
    modelLoaded: false,
    isNative: false,
  };
}

export function unloadLocalModelMemory(): { ok: boolean; clearedTempFiles?: number } {
  const bridge = getNativeAutomationBridge();
  if (bridge?.unloadLocalModel) {
    try {
      const parsed = JSON.parse(bridge.unloadLocalModel()) as {
        ok?: boolean;
        clearedTempFiles?: number;
      };
      return { ok: parsed.ok !== false, clearedTempFiles: parsed.clearedTempFiles };
    } catch {
      return { ok: false };
    }
  }
  return { ok: true, clearedTempFiles: 0 };
}

export function detectDualModeRequest(rawPrompt: string): DualModeDetection {
  const text = (rawPrompt || '').trim();
  if (!text) {
    return { detected: false, mode: 'A', targetApp: 'None', command: '' };
  }

  const mentionsTarget =
    /\b(youtube|yt|termux|code\s*editor|acode|spck|browser|chrome|telegram|tiktok|free\s*fire|ff)\b|ইউটিউব|টারমাক্স|কোড\s*এডিটর|ব্রাউজার|টেলিগ্রাম|টিকটক|ফ্রি\s*ফায়ার|ফ্রি\s*ফায়ার/i.test(
      text
    );

  if (!mentionsTarget) {
    return { detected: false, mode: 'A', targetApp: 'None', command: '' };
  }

  let targetApp = 'Browser';
  if (/\b(youtube|yt)\b|ইউটিউব/i.test(text)) targetApp = 'YouTube';
  else if (/\btermux\b|টারমাক্স/i.test(text)) targetApp = 'Termux';
  else if (/\b(code\s*editor|acode|spck)\b|কোড\s*এডিটর/i.test(text)) targetApp = 'Code Editor';
  else if (/\btelegram\b|টেলিগ্রাম/i.test(text)) targetApp = 'Telegram';
  else if (/\btiktok\b|টিকটক/i.test(text)) targetApp = 'TikTok';
  else if (/\b(free\s*fire|ff)\b|ফ্রি\s*ফায়ার|ফ্রি\s*ফায়ার/i.test(text)) targetApp = 'Free Fire';

  // Mode A: Question / asking for commands or explanation (no launch)
  const isQuestionOnly =
    /(?:কমান্ড\s*দাও|কমান্ড\s*বলো|কমান্ড\s*লেখো|দেখাও|কিভাবে|কীভাবে|command\s*(?:list|suggest|for|give|show)|how\s*to|teach\s*me)/i.test(
      text
    ) &&
    !/(?:ওপেন\s*করে|খুলে|চালু\s*করে|সার্চ\s*করো|চালাও|বসাও|সেট\s*আপ|পাস্ট|পেস্ট|open\s+.*(?:and|to)\s+|launch\s+.*(?:and|to)\s+)/i.test(
      text
    );

  if (isQuestionOnly) {
    return {
      detected: true,
      mode: 'A',
      targetApp,
      command: text,
    };
  }

  // Mode B: Explicit open + execute / search / HUD setup / paste action
  const isActionRequest =
    /(?:ওপেন\s*করে|খুলে|চালু\s*করে|সার্চ\s*করো|চালাও|রান\s*করো|বসাও|সেট\s*আপ|পেস্ট\s*করো|open\s+|launch\s+|run\s+in\s+|search\s+on\s+)/i.test(
      text
    );

  if (!isActionRequest) {
    return { detected: false, mode: 'A', targetApp, command: '' };
  }

  // Extract payload / search query cleanly
  let extractedCommand = text;
  const quotedMatch = text.match(/["'`]([^"'`]{2,300})["'`]/);
  if (quotedMatch?.[1]) {
    extractedCommand = quotedMatch[1].trim();
  } else {
    extractedCommand = text
      .replace(
        /^(?:youtube|yt|termux|code\s*editor|acode|browser|chrome|telegram|tiktok|free\s*fire|ইউটিউব|টারমাক্স|কোড\s*এডিটর|ব্রাউজার|টেলিগ্রাম|টিকটক|ফ্রি\s*ফায়ার|ফ্রি\s*ফায়ার)\s*(?:ওপেন\s*করে|খুলে|open\s*koro|open\s*and)\s*/i,
        ''
      )
      .replace(/\s*(?:সার্চ\s*করো|চালাও|রান\s*করো|বসাও|পেস্ট\s*করো|search\s*koro|run\s*koro)$/i, '')
      .trim();
  }

  if (!extractedCommand) extractedCommand = text;

  const deepLink = buildTargetAppDeepLink(targetApp, extractedCommand);
  return {
    detected: true,
    mode: 'B',
    targetApp,
    command: extractedCommand,
    deepLink,
  };
}

export function buildTargetAppDeepLink(targetApp: string, command: string): string {
  const encoded = encodeURIComponent(command.trim());
  const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent || '');
  switch (targetApp) {
    case 'YouTube':
      return isAndroid
        ? `vnd.youtube://results?search_query=${encoded}`
        : `https://www.youtube.com/results?search_query=${encoded}`;
    case 'Telegram':
      return isAndroid ? 'tg://resolve?domain=bnxknirob' : 'https://t.me/bnxknirob';
    case 'TikTok':
      return isAndroid
        ? 'snssdk1233://user/profile/bnxknirob'
        : 'https://www.tiktok.com/@bnxknirob';
    case 'Free Fire':
      return 'intent://#Intent;package=com.dts.freefireth;end';
    case 'Browser':
      if (/^https?:\/\//i.test(command.trim())) return command.trim();
      return `https://www.google.com/search?q=${encoded}`;
    default:
      return '';
  }
}

export async function executeAppAutomation(
  targetApp: string,
  command: string
): Promise<{
  ok: boolean;
  via: 'native-accessibility' | 'clipboard-deeplink' | 'clipboard-only';
  message: string;
  deepLink?: string;
}> {
  const safety = validateSafeAutomationCommand(command);
  if (!safety.safe) {
    return {
      ok: false,
      via: 'clipboard-only',
      message: safety.reason || 'নিরাপত্তা নীতিমালার কারণে কমান্ড ব্লক হয়েছে।',
    };
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(command).catch(() => {});
    }
  } catch {
    // ignore clipboard fallback failure
  }

  const bridge = getNativeAutomationBridge();
  if (bridge?.executeAppAction) {
    try {
      const resRaw = bridge.executeAppAction(
        JSON.stringify({ targetApp, command })
      );
      const parsed = JSON.parse(resRaw) as { ok?: boolean; message?: string };
      if (parsed.ok) {
        return {
          ok: true,
          via: 'native-accessibility',
          message: parsed.message || `${targetApp}-এ অটোমেশন চালু হয়েছে।`,
        };
      }
    } catch {
      // fall through to browser deep link
    }
  }

  const deepLink = buildTargetAppDeepLink(targetApp, command);
  if (deepLink && typeof window !== 'undefined') {
    const a = document.createElement('a');
    a.href = deepLink;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return {
      ok: true,
      via: 'clipboard-deeplink',
      deepLink,
      message: `${targetApp} লিংক ওপেন ও কমান্ড ক্লিপবোর্ডে কপি হয়েছে।`,
    };
  }

  return {
    ok: true,
    via: 'clipboard-only',
    message: `${targetApp}-এর জন্য কমান্ড ক্লিপবোর্ডে কপি হয়েছে। অ্যাপ ওপেন করে পেস্ট করুন (অ্যান্ড্রয়েড APK বিল্ডে সরাসরি Intent + Accessibility কাজ করবে)।`,
  };
}

export function getTermuxBridgeStatus(): TermuxBridgeStatus {
  const bridge = getNativeAutomationBridge();
  if (!bridge) {
    return {
      nativeBridgeAvailable: false,
      installed: false,
      hasRunCommandPermission: false,
      accessibility: false,
      overlay: false,
    };
  }
  try {
    if (bridge.checkTermuxBridgeStatus) {
      const parsed = JSON.parse(bridge.checkTermuxBridgeStatus()) as Partial<TermuxBridgeStatus>;
      return {
        nativeBridgeAvailable: true,
        installed: Boolean(parsed.installed),
        hasRunCommandPermission: Boolean(parsed.hasRunCommandPermission),
        accessibility: Boolean(parsed.accessibility),
        overlay: Boolean(parsed.overlay),
      };
    }
    const perm = readNativePermissionStatus({
      accessibility: false,
      overlay: false,
      intentLauncher: true,
    });
    return {
      nativeBridgeAvailable: true,
      installed: false,
      hasRunCommandPermission: false,
      accessibility: perm.accessibility,
      overlay: perm.overlay,
    };
  } catch {
    return {
      nativeBridgeAvailable: true,
      installed: false,
      hasRunCommandPermission: false,
      accessibility: false,
      overlay: false,
    };
  }
}

export async function executeTermuxBridgeCommand(
  command: string,
  workdir = '/data/data/com.termux/files/home'
): Promise<TermuxRunResult> {
  const clean = (command || '').trim();
  const safety = validateSafeAutomationCommand(clean);
  if (!safety.safe) {
    return {
      ok: false,
      method: 'clipboard-sandbox',
      message: safety.reason || 'নিরাপত্তা নীতিমালায় কমান্ডটি ব্লক করা হয়েছে।',
    };
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(clean).catch(() => {});
    }
  } catch {
    // ignore clipboard fallback error
  }

  const bridge = getNativeAutomationBridge();
  if (bridge?.runTermuxCommand) {
    try {
      const raw = bridge.runTermuxCommand(clean, workdir);
      const parsed = JSON.parse(raw) as {
        ok?: boolean;
        method?: TermuxRunResult['method'];
        message?: string;
      };
      return {
        ok: Boolean(parsed.ok),
        method: parsed.method || 'termux-launch',
        message:
          parsed.message ||
          (parsed.ok
            ? 'Termux-এ কমান্ড পাঠানো হয়েছে।'
            : 'Termux অ্যাপ পাওয়া যায়নি; কমান্ড ক্লিপবোর্ডে কপি করা হয়েছে।'),
      };
    } catch {
      // fall through
    }
  }

  if (bridge?.executeAppAction) {
    try {
      const res = await executeAppAutomation('Termux', clean);
      return {
        ok: res.ok,
        method: res.via === 'native-accessibility' ? 'termux-launch' : 'clipboard-sandbox',
        message: res.message,
      };
    } catch {
      // fall through
    }
  }

  return {
    ok: true,
    method: 'clipboard-sandbox',
    message:
      'ওয়েব স্যান্ডবক্স মোড: কমান্ড ক্লিপবোর্ডে কপি হয়েছে। অ্যান্ড্রয়েড APK বিল্ডে সরাসরি Termux RUN_COMMAND ব্রিজ দিয়ে এক্সিকিউট হবে।',
  };
}

