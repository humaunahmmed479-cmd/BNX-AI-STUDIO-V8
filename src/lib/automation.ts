import type { AutomationPermissionsState } from '../types';

export interface DualModeDetection {
  detected: boolean;
  mode: 'A' | 'B';
  targetApp: string;
  command: string;
  deepLink?: string;
}

export interface BnxNativeBridge {
  getPermissionStatus?: () => string;
  openAccessibilitySettings?: () => void;
  requestOverlaySettings?: () => void;
  executeAppAction?: (payloadJson: string) => string;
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

export function detectDualModeRequest(rawPrompt: string): DualModeDetection {
  const text = (rawPrompt || '').trim();
  if (!text) {
    return { detected: false, mode: 'A', targetApp: 'None', command: '' };
  }

  const mentionsTarget =
    /\b(youtube|yt|termux|code\s*editor|acode|spck|browser|chrome|telegram)\b|ইউটিউব|টারমাক্স|কোড\s*এডিটর|ব্রাউজার/i.test(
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

  // Mode A: Question / asking for commands or explanation (no launch)
  const isQuestionOnly =
    /(?:কমান্ড\s*দাও|কমান্ড\s*বলো|কমান্ড\s*লেখো|দেখাও|কিভাবে|কীভাবে|command\s*(?:list|suggest|for|give|show)|how\s*to|teach\s*me)/i.test(
      text
    ) &&
    !/(?:ওপেন\s*করে|খুলে|চালু\s*করে|সার্চ\s*করো|চালাও|বসাও|পাস্ট|পেস্ট|open\s+.*(?:and|to)\s+|launch\s+.*(?:and|to)\s+)/i.test(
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

  // Mode B: Explicit open + execute / search / paste action
  const isActionRequest =
    /(?:ওপেন\s*করে|খুলে|সার্চ\s*করো|চালাও|রান\s*করো|বসাও|পেস্ট\s*করো|open\s+|launch\s+|run\s+in\s+|search\s+on\s+)/i.test(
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
        /^(?:youtube|yt|termux|code\s*editor|acode|browser|chrome|ইউটিউব|টারমাক্স|কোড\s*এডিটর|ব্রাউজার)\s*(?:ওপেন\s*করে|খুলে|open\s*koro|open\s*and)\s*/i,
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
  switch (targetApp) {
    case 'YouTube':
      return `https://www.youtube.com/results?search_query=${encoded}`;
    case 'Telegram':
      return `https://t.me/bnxknirob`;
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
