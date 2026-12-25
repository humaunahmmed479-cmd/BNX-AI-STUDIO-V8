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
