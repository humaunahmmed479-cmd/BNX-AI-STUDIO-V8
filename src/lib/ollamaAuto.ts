export interface LocalOllamaStatus {
  connected: boolean;
  baseUrl: string;
  models: string[];
  defaultModel: string;
  checkedAt: number;
}

const OLLAMA_STORAGE_KEY = 'bnx_ollama_auto_status_v1';
const OLLAMA_CANDIDATES = ['http://127.0.0.1:11434', 'http://localhost:11434'];
const OLLAMA_PROBE_TIMEOUT_MS = 1200;
const OLLAMA_HEALTH_INTERVAL_MS = 45_000;

let cachedStatus: LocalOllamaStatus = {
  connected: false,
  baseUrl: '',
  models: [],
  defaultModel: 'llama3.2',
  checkedAt: 0,
};

function readStoredOllamaStatus(): LocalOllamaStatus {
  try {
    const raw = localStorage.getItem(OLLAMA_STORAGE_KEY);
    if (!raw) return cachedStatus;
    const parsed = JSON.parse(raw) as Partial<LocalOllamaStatus>;
    if (typeof parsed.connected === 'boolean') {
      cachedStatus = {
        connected: parsed.connected,
        baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : '',
        models: Array.isArray(parsed.models) ? parsed.models.filter((m): m is string => typeof m === 'string') : [],
        defaultModel: typeof parsed.defaultModel === 'string' && parsed.defaultModel ? parsed.defaultModel : 'llama3.2',
        checkedAt: typeof parsed.checkedAt === 'number' ? parsed.checkedAt : 0,
      };
    }
  } catch {
    // ignore storage errors
  }
  return cachedStatus;
}

function saveOllamaStatus(next: LocalOllamaStatus): void {
  cachedStatus = next;
  try {
    localStorage.setItem(OLLAMA_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota/private mode errors
  }
}

export function getCachedOllamaStatus(): LocalOllamaStatus {
  return cachedStatus.checkedAt > 0 ? cachedStatus : readStoredOllamaStatus();
}

async function probeSingleOllama(baseUrl: string): Promise<LocalOllamaStatus | null> {
  const ctl = new AbortController();
  const timer = window.setTimeout(() => ctl.abort(), OLLAMA_PROBE_TIMEOUT_MS);
  try {
    const resp = await fetch(`${baseUrl}/api/tags`, {
      method: 'GET',
      signal: ctl.signal,
      mode: 'cors',
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { models?: Array<{ name?: string }> };
    const models = Array.isArray(data.models)
      ? data.models.map((m) => String(m.name || '').trim()).filter(Boolean)
      : [];
    const defaultModel =
      models.find((m) => /llama3\.2|qwen2\.5-coder|deepseek-coder/i.test(m)) ||
      models[0] ||
      'llama3.2';
    return {
      connected: true,
      baseUrl,
      models,
      defaultModel,
      checkedAt: Date.now(),
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function probeLocalOllama(): Promise<LocalOllamaStatus> {
  const results = await Promise.all(OLLAMA_CANDIDATES.map((url) => probeSingleOllama(url)));
  const found = results.find((r): r is LocalOllamaStatus => Boolean(r));
  if (found) {
    saveOllamaStatus(found);
    return found;
  }
  const offline: LocalOllamaStatus = {
    connected: false,
    baseUrl: '',
    models: [],
    defaultModel: cachedStatus.defaultModel || 'llama3.2',
    checkedAt: Date.now(),
  };
  saveOllamaStatus(offline);
  return offline;
}

/**
 * Starts a non-blocking background health-check loop that detects local Ollama
 * (127.0.0.1:11434 or localhost:11434) automatically on startup and reconnects
 * if the local service starts later. Never throws or blocks rendering.
 */
export function startOllamaAutoMonitor(
  onStatusChange?: (status: LocalOllamaStatus) => void
): () => void {
  if (typeof window === 'undefined') return () => undefined;
  let cancelled = false;
  let inFlight = false;
  let prevKey = (() => {
    const s = getCachedOllamaStatus();
    return `${s.connected}|${s.baseUrl}|${s.models.join(',')}`;
  })();

  const runCheck = async () => {
    if (cancelled || inFlight) return;
    inFlight = true;
    try {
      const next = await probeLocalOllama();
      if (cancelled) return;
      const nextKey = `${next.connected}|${next.baseUrl}|${next.models.join(',')}`;
      if (nextKey !== prevKey) {
        prevKey = nextKey;
        onStatusChange?.(next);
      }
    } finally {
      inFlight = false;
    }
  };

  // Defer slightly so first frame paints instantaneously with zero contention
  const initialTimer = window.setTimeout(() => {
    void runCheck();
  }, 80);

  const intervalId = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void runCheck();
    }
  }, OLLAMA_HEALTH_INTERVAL_MS);

  const onFocus = () => {
    void runCheck();
  };
  window.addEventListener('focus', onFocus);

  return () => {
    cancelled = true;
    window.clearTimeout(initialTimer);
    window.clearInterval(intervalId);
    window.removeEventListener('focus', onFocus);
  };
}

/**
 * Zero-latency local loopback inference via Ollama (127.0.0.1 / localhost).
 * Used automatically when the device is offline or when local fallback is needed.
 */
export async function queryLocalOllamaChat(
  prompt: string,
  systemPrompt?: string,
  preferredModel?: string
): Promise<{ ok: boolean; text: string; model: string; error?: string }> {
  const status = getCachedOllamaStatus().connected
    ? getCachedOllamaStatus()
    : await probeLocalOllama();
  if (!status.connected || !status.baseUrl) {
    return { ok: false, text: '', model: '', error: 'Local Ollama not running' };
  }
  const cleanModel = (preferredModel || status.defaultModel || 'llama3.2').replace(/^ollama\//i, '');
  const ctl = new AbortController();
  const timer = window.setTimeout(() => ctl.abort(), 18000);
  try {
    const resp = await fetch(`${status.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctl.signal,
      body: JSON.stringify({
        model: status.models.includes(cleanModel) ? cleanModel : status.defaultModel || cleanModel,
        stream: false,
        messages: [
          ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
          { role: 'user', content: prompt },
        ],
      }),
    });
    if (!resp.ok) {
      return { ok: false, text: '', model: cleanModel, error: `Ollama HTTP ${resp.status}` };
    }
    const data = (await resp.json()) as { message?: { content?: string }; response?: string };
    const text = (data.message?.content || data.response || '').trim();
    if (!text) {
      return { ok: false, text: '', model: cleanModel, error: 'Empty local response' };
    }
    return { ok: true, text, model: `ollama/${cleanModel}` };
  } catch (err: unknown) {
    return {
      ok: false,
      text: '',
      model: cleanModel,
      error: err instanceof Error ? err.message : 'Local Ollama error',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

function evaluateSimpleArithmetic(raw: string): number | null {
  const src = raw.replace(/\s+/g, '');
  if (!src || src.length > 60 || !/^[\d+\-*/().]+$/.test(src)) return null;
  let pos = 0;

  const parseExpression = (): number | null => {
    let left = parseTerm();
    if (left === null) return null;
    while (pos < src.length && (src[pos] === '+' || src[pos] === '-')) {
      const op = src[pos++];
      const right = parseTerm();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number | null => {
    let left = parseFactor();
    if (left === null) return null;
    while (pos < src.length && (src[pos] === '*' || src[pos] === '/')) {
      const op = src[pos++];
      const right = parseFactor();
      if (right === null) return null;
      if (op === '/') {
        if (right === 0) return null;
        left /= right;
      } else {
        left *= right;
      }
    }
    return left;
  };

  const parseFactor = (): number | null => {
    if (src[pos] === '+') {
      pos++;
      return parseFactor();
    }
    if (src[pos] === '-') {
      pos++;
      const v = parseFactor();
      return v === null ? null : -v;
    }
    if (src[pos] === '(') {
      pos++;
      const v = parseExpression();
      if (v === null || src[pos] !== ')') return null;
      pos++;
      return v;
    }
    const start = pos;
    let seenDot = false;
    while (pos < src.length) {
      const ch = src[pos];
      if (ch >= '0' && ch <= '9') {
        pos++;
      } else if (ch === '.' && !seenDot) {
        seenDot = true;
        pos++;
      } else {
        break;
      }
    }
    if (pos === start) return null;
    const num = Number(src.slice(start, pos));
    return Number.isFinite(num) ? num : null;
  };

  const result = parseExpression();
  if (result === null || pos !== src.length || !Number.isFinite(result)) return null;
  return result;
}

/**
 * Instant, context-aware lightweight responder used when the device is offline
 * and no local Ollama daemon is reachable. Avoids dead error loops.
 */
export function generateSmartOfflineReply(prompt: string): string {
  const clean = (prompt || '').trim();
  const lower = clean.toLowerCase();
  const isBangla = /[\u0980-\u09FF]/.test(clean);

  // Simple safe math evaluation (pure TS parser — zero eval/Function)
  const mathMatch = clean.match(/^(?:calc|calculate|হিসাব|=)?\s*([\d\s+\-*/().]{3,60})$/i);
  if (mathMatch && /[+\-*/]/.test(mathMatch[1])) {
    const val = evaluateSimpleArithmetic(mathMatch[1].trim());
    if (val !== null) {
      const rounded = Number.isInteger(val) ? val : Number(val.toFixed(6));
      return isBangla
        ? `**ফলাফল:** \`${mathMatch[1].trim()} = ${rounded}\``
        : `**Result:** \`${mathMatch[1].trim()} = ${rounded}\``;
    }
  }

  // Greetings
  if (/^(hi|hello|hey|salam|assalam|হাই|হ্যালো|সালাম|কেমন আছো|কি খবর)/i.test(clean)) {
    return isBangla
      ? 'হ্যালো! আমি প্রস্তুত। আপনি HTML/App তৈরি, কোড ডিবাগ, হিসাব, অথবা Android প্রজেক্ট নিয়ে যেকোনো প্রশ্ন লিখতে পারেন।'
      : 'Hello! I am ready. Ask me to scaffold an HTML/app prototype, debug code, calculate expressions, or plan your next Android project.';
  }

  // HTML / App / Landing Page request
  if (/\b(html|website|landing|web\s*app|calculator|todo|portfolio|game)\b|ওয়েবসাইট|অ্যাপ|গেম|ক্যালকুলেটর/i.test(clean)) {
    const title = clean.slice(0, 42).replace(/[<>"'`]/g, '');
    return [
      isBangla
        ? `**"${title}"** এর জন্য একটি রেডি-টু-রান অফলাইন HTML স্টার্টার নিচে দিলাম — **Preview (PBV)** বাটনে ক্লিক করে এখনই Virtual Phone-এ দেখুন:`
        : `Here is a ready-to-run starter app for **"${title}"** — click **Preview (PBV)** to run it inside the Virtual Phone Frame:`,
      '```html',
      '<!doctype html>',
      '<html lang="en">',
      '<head>',
      '  <meta charset="utf-8" />',
      '  <meta name="viewport" content="width=device-width,initial-scale=1" />',
      `  <title>${title || 'BNX App'}</title>`,
      '  <style>',
      '    * { box-sizing: border-box; }',
      '    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #070b18; color: #f8fafc; font-family: system-ui, sans-serif; padding: 20px; }',
      '    .card { width: 100%; max-width: 360px; border-radius: 24px; padding: 24px; background: linear-gradient(145deg, rgba(34,211,238,0.12), rgba(168,85,247,0.14)); border: 1px solid rgba(34,211,238,0.35); box-shadow: 0 20px 50px rgba(0,0,0,0.45); }',
      '    h1 { margin: 0 0 8px; font-size: 20px; color: #67e8f9; }',
      '    p { margin: 0 0 18px; font-size: 13px; color: #cbd5e1; line-height: 1.5; }',
      '    button { width: 100%; border: 0; border-radius: 14px; padding: 12px; font-weight: 700; color: #fff; background: linear-gradient(90deg, #06b6d4, #9333ea); cursor: pointer; }',
      '    .count { margin-top: 14px; text-align: center; font-family: monospace; color: #c084fc; font-size: 15px; }',
      '  </style>',
      '</head>',
      '<body>',
      '  <div class="card">',
      `    <h1>${title || 'BNX Starter App'}</h1>`,
      '    <p>Interactive local prototype ready to customize and preview inside BNX AI STUDIO.</p>',
      '    <button id="act">Run Action</button>',
      '    <div class="count" id="out">Ready · 0 taps</div>',
      '  </div>',
      '  <script>',
      '    let n = 0;',
      '    document.getElementById("act").addEventListener("click", () => {',
      '      n++;',
      '      document.getElementById("out").textContent = "Active · " + n + " taps";',
      '    });',
      '  </script>',
      '</body>',
      '</html>',
      '```',
    ].join('\n');
  }

  // Code / Python / Kotlin / JS hints
  if (lower.includes('python') || lower.includes('পাইথন')) {
    return [
      isBangla ? 'পাইথন স্টার্টার স্ক্রিপ্ট:' : 'Here is a clean Python starter script:',
      '```python',
      'def main():',
      `    prompt = ${JSON.stringify(clean.slice(0, 80))}`,
      '    print(f"Processing: {prompt}")',
      '',
      'if __name__ == "__main__":',
      '    main()',
      '```',
    ].join('\n');
  }

  if (lower.includes('kotlin') || lower.includes('apk') || lower.includes('android')) {
    return isBangla
      ? 'Android APK বিল্ড ও Kotlin সেটআপের জন্য প্রজেক্টের `MainActivity.kt` এবং `build.gradle.kts` রেডি আছে। কোনো নির্দিষ্ট স্ক্রিন বা ফিচারের কোড চাইলে সেটির নাম লিখুন — অনলাইন হলেই পূর্ণ কোড জেনারেট হবে, আর এখন স্ট্রাকচার/প্ল্যান দিতে পারি।'
      : 'Your Android project (`MainActivity.kt`, `build.gradle.kts`, JNI security layer) is ready. Specify the exact screen or feature you want scaffolded and I can outline the architecture or generate starter code.';
  }

  return isBangla
    ? `আপনার প্রশ্নটি বুঝতে পেরেছি: **"${clean.slice(0, 120)}"**\n\nএই মুহূর্তে ক্লাউড API বা লোকাল Ollama সংযুক্ত না থাকায় হালকা লোকাল ইঞ্জিন থেকে উত্তর দিচ্ছি।\n- HTML/App চাইলে লিখুন: \`calculator html app\`\n- হিসাব চাইলে লিখুন: \`25 * 14 + 80\`\n- ফুল AI মডেলের জন্য নেটওয়ার্ক কানেক্ট করে অথবা Termux-এ \`ollama serve\` চালু করে আবার পাঠান।`
    : `Got your request: **"${clean.slice(0, 120)}"**\n\nRunning on the lightweight local responder right now because neither the cloud API nor a local Ollama server responded.\n- Ask for an app starter: \`calculator html app\`\n- Run quick math: \`25 * 14 + 80\`\n- Connect internet (or start \`ollama serve\` locally) for full model generation.`;
}

