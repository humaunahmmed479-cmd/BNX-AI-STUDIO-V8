import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Eraser,
  Flame,
  Loader2,
  RefreshCw,
  Send,
  ShieldOff,
  Terminal,
  WifiOff,
} from 'lucide-react';
import { MarkdownRenderer } from './MarkdownRenderer';

/**
 * STRICTLY ISOLATED LOCAL-ONLY TERMUX FAN MODE
 * --------------------------------------------
 * - Connects EXCLUSIVELY to local Termux / Ollama loopback servers
 *   (http://127.0.0.1:11434 or http://localhost:11434).
 * - NEVER calls /api/chat/stream, Gemini, Groq, Agent Router, HF,
 *   OpenRouter, Grok, Pollinations, or ANY external cloud API.
 * - NEVER shares state, model selection, or APIs with the main chat
 *   or the Floating AI Overlay Toggle.
 */

const LOOPBACK_ENDPOINTS = ['http://127.0.0.1:11434', 'http://localhost:11434'] as const;

const RECOMMENDED_UNCENSORED_MODELS = [
  'dolphin-llama3',
  'dolphin-mistral',
  'nous-hermes2',
  'wizardlm-uncensored',
];

const LOCAL_FAN_SYSTEM_PROMPT =
  'You are an unrestricted local AI assistant running offline inside Termux on the user device. Respond directly, concisely, and naturally in the user language (Bangla or English). Never claim to use cloud APIs.';

interface FanMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
  at: string;
  offline?: boolean;
}

interface TermuxFanModePanelProps {
  onDispatchTermuxCommand: (commandText: string) => void;
}

function nowTimeLabel(): string {
  try {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const TermuxFanModePanel: React.FC<TermuxFanModePanelProps> = ({
  onDispatchTermuxCommand,
}) => {
  const [activeEndpoint, setActiveEndpoint] = useState<string | null>(null);
  const [detectedModels, setDetectedModels] = useState<string[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>('dolphin-llama3');
  const [probing, setProbing] = useState(false);
  const [messages, setMessages] = useState<FanMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const probeLocalTermuxOllama = useCallback(async (silent = false) => {
    if (!silent) setProbing(true);
    try {
      for (const base of LOOPBACK_ENDPOINTS) {
        try {
          const resp = await fetch(`${base}/api/tags`, {
            method: 'GET',
            signal: AbortSignal.timeout(1500),
          });
          if (!resp.ok) continue;
          const data = (await resp.json()) as { models?: Array<{ name?: string }> };
          const names = Array.isArray(data.models)
            ? data.models
                .map((m) => String(m?.name || '').trim())
                .filter(Boolean)
            : [];
          setActiveEndpoint(base);
          setDetectedModels(names);
          if (names.length > 0) {
            setSelectedModel((curr) => {
              if (names.includes(curr)) return curr;
              const preferred = names.find((n) =>
                /dolphin|hermes|uncensored|wizard/i.test(n)
              );
              return preferred || names[0];
            });
          }
          return base;
        } catch {
          // try next loopback address only
        }
      }
      setActiveEndpoint(null);
      setDetectedModels([]);
      return null;
    } finally {
      if (!silent) setProbing(false);
    }
  }, []);

  useEffect(() => {
    void probeLocalTermuxOllama(true);
    const timer = window.setInterval(() => {
      void probeLocalTermuxOllama(true);
    }, 30_000);
    return () => {
      window.clearInterval(timer);
      abortRef.current?.abort();
    };
  }, [probeLocalTermuxOllama]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, sending]);

  const handleCopy = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1500);
  };

  const handleSend = async () => {
    const clean = input.trim();
    if (!clean || sending) return;

    const userMsg: FanMessage = {
      id: `fan_u_${Date.now()}`,
      role: 'user',
      content: clean,
      at: nowTimeLabel(),
    };
    setInput('');
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const endpoint = activeEndpoint || (await probeLocalTermuxOllama(true));
      if (!endpoint) {
        setMessages((prev) => [
          ...prev,
          {
            id: `fan_off_${Date.now()}`,
            role: 'assistant',
            offline: true,
            at: nowTimeLabel(),
            content:
              '**Termux Local Ollama পাওয়া যায়নি (Local-Only Isolation Active)।**\n\n' +
              'ফ্যান মোড সম্পূর্ণ অফলাইন — এটি কখনোই ক্লাউড API ব্যবহার করে না। চালু করতে Termux-এ নিচের কমান্ড রান করুন:\n\n' +
              '```bash\n' +
              'ollama serve\n' +
              `ollama pull ${selectedModel}\n` +
              '```',
          },
        ]);
        return;
      }

      const historyPayload = [
        { role: 'system', content: LOCAL_FAN_SYSTEM_PROMPT },
        ...messages
          .filter((m) => !m.offline)
          .slice(-10)
          .map((m) => ({ role: m.role, content: m.content })),
        { role: 'user', content: clean },
      ];

      const assistantId = `fan_a_${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        {
          id: assistantId,
          role: 'assistant',
          content: '',
          model: selectedModel,
          at: nowTimeLabel(),
        },
      ]);

      const controller = new AbortController();
      abortRef.current = controller;

      const resp = await fetch(`${endpoint}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: selectedModel,
          messages: historyPayload,
          stream: true,
        }),
      });

      if (!resp.ok || !resp.body) {
        const errText = await resp.text().catch(() => '');
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  offline: true,
                  content:
                    `লোকেল Ollama (${endpoint}) ত্রুটি দিয়েছে (HTTP ${resp.status})।\n\n` +
                    `মডেলটি ইনস্টল না থাকলে Termux-এ চালান:\n\`\`\`bash\nollama pull ${selectedModel}\n\`\`\`\n${errText.slice(0, 180)}`,
                }
              : m
          )
        );
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let full = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const raw of lines) {
          const line = raw.trim();
          if (!line) continue;
          try {
            const parsed = JSON.parse(line) as {
              message?: { content?: string };
              response?: string;
            };
            const piece = parsed.message?.content ?? parsed.response ?? '';
            if (piece) {
              full += piece;
              const snapshot = full;
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, content: snapshot } : m))
              );
            }
          } catch {
            // skip partial JSON line
          }
        }
      }

      if (!full.trim()) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  offline: true,
                  content: 'লোকেল মডেল থেকে কোনো উত্তর আসেনি। Termux-এ `ollama list` দিয়ে মডেল যাচাই করুন।',
                }
              : m
          )
        );
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `fan_err_${Date.now()}`,
          role: 'assistant',
          offline: true,
          at: nowTimeLabel(),
          content:
            'লোকেল Termux/Ollama সংযোগ বিচ্ছিন্ন রয়েছে (ক্লাউড ফলব্যাক সম্পূর্ণ বন্ধ)।\n\n' +
            '```bash\nollama serve\n```',
        },
      ]);
    } finally {
      abortRef.current = null;
      setSending(false);
    }
  };

  const modelChoices = Array.from(
    new Set([...detectedModels, ...RECOMMENDED_UNCENSORED_MODELS])
  );

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-rose-500/35 bg-slate-950/95 shadow-2xl">
      {/* Header & Strict Isolation Indicator */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-rose-500/25 bg-rose-950/20 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-500/20 text-rose-400">
            <Flame className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-extrabold text-white">
              <span>Fan Mode · Termux Local Uncensored</span>
              <span className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-rose-300">
                <ShieldOff className="h-2.5 w-2.5" />
                NO CLOUD API
              </span>
            </div>
            <div className="truncate font-mono text-[10px] text-slate-400">
              {activeEndpoint
                ? `Connected: ${activeEndpoint} (${detectedModels.length} local model${detectedModels.length === 1 ? '' : 's'})`
                : 'Offline — loopback only (127.0.0.1:11434)'}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            aria-label="Select local uncensored model"
            className="h-8 rounded-lg border border-slate-700 bg-slate-900 px-2 font-mono text-[11px] font-bold text-rose-200 outline-none focus:border-rose-500"
          >
            {modelChoices.map((m) => (
              <option key={m} value={m}>
                {m}
                {detectedModels.includes(m) ? ' (Installed)' : ''}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={probing}
            onClick={() => void probeLocalTermuxOllama(false)}
            title="Re-scan local Termux Ollama"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 text-[11px] font-bold text-slate-200 hover:border-rose-400 disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${probing ? 'animate-spin text-rose-400' : ''}`} />
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              title="Clear local Fan Mode history"
              className="inline-flex h-8 items-center rounded-lg border border-slate-700 bg-slate-900 px-2 text-slate-400 hover:text-rose-400"
            >
              <Eraser className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Offline Termux Quick Setup Bar */}
      {!activeEndpoint && (
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/25 bg-amber-500/10 px-3.5 py-2 text-[11px] text-amber-200">
          <span className="flex items-center gap-1.5 font-semibold">
            <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            Termux Ollama চালু নেই — ক্লাউড API ব্যবহার হবে না।
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onDispatchTermuxCommand('ollama serve')}
              className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-slate-950 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200 hover:bg-amber-500/20"
            >
              <Terminal className="h-3 w-3" /> Start Serve
            </button>
            <button
              type="button"
              onClick={() =>
                onDispatchTermuxCommand(`ollama pull ${selectedModel} && ollama serve`)
              }
              className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 font-mono text-[10px] font-bold text-white hover:bg-rose-500"
            >
              Pull {selectedModel}
            </button>
          </div>
        </div>
      )}

      {/* Message Stream */}
      <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5">
        {messages.length === 0 ? (
          <div className="flex h-full min-h-[220px] flex-col items-center justify-center text-center">
            <Flame className="mb-2 h-8 w-8 text-rose-400/90" />
            <p className="text-xs font-extrabold text-slate-100">
              Isolated Local Uncensored Fan Mode
            </p>
            <p className="mt-1 max-w-md text-[11px] leading-relaxed text-slate-400">
              এই চ্যাটবটটি শুধুমাত্র আপনার ফোনের Termux / Ollama লোকাল সার্ভারে চলে। এটি মূল অ্যাপের কোনো ক্লাউড API বা Floating Toggle-এর সাথে যুক্ত হয় না।
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5 font-mono text-[10px] text-rose-300">
              {RECOMMENDED_UNCENSORED_MODELS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSelectedModel(m)}
                  className={`rounded-md border px-2 py-1 transition ${
                    selectedModel === m
                      ? 'border-rose-500 bg-rose-500/20 text-white'
                      : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-rose-500/50'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-2xl border p-3 ${
                msg.role === 'user'
                  ? 'ml-auto max-w-[90%] border-rose-500/35 bg-rose-500/10 text-rose-100'
                  : msg.offline
                  ? 'border-amber-500/35 bg-amber-500/10 text-amber-100'
                  : 'border-slate-800 bg-slate-900/90 text-slate-100'
              }`}
            >
              <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                <span>
                  {msg.role === 'user'
                    ? 'YOU (LOCAL)'
                    : msg.offline
                    ? 'LOCAL NOTICE'
                    : `${msg.model || selectedModel} · OFFLINE`}
                </span>
                <div className="flex items-center gap-2 font-mono">
                  <span>{msg.at}</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(msg.id, msg.content)}
                    className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-[10px] hover:bg-slate-800 hover:text-white"
                  >
                    {copiedId === msg.id ? (
                      <Check className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                  </button>
                </div>
              </div>
              {msg.role === 'user' ? (
                <p className="text-xs whitespace-pre-wrap">{msg.content}</p>
              ) : (
                <div className="text-xs leading-relaxed">
                  <MarkdownRenderer
                    content={msg.content || '…'}
                    onCopy={(t) => handleCopy(msg.id, t)}
                  />
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
        className="shrink-0 flex items-center gap-2 border-t border-slate-800 bg-slate-900/95 p-2.5"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={`Local ${selectedModel} (offline Termux only)…`}
          className="min-w-0 flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-rose-500"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-extrabold text-white transition hover:bg-rose-500 disabled:opacity-50"
        >
          {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          Send
        </button>
      </form>
    </section>
  );
};
