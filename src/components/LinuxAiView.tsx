import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  Bot,
  Check,
  Copy,
  Eraser,
  Flame,
  Loader2,
  Lock,
  Play,
  Send,
  ShieldAlert,
  Sparkles,
  Terminal,
  X,
  Zap,
} from 'lucide-react';
import { getCurrentIdToken } from '../lib/firebase';
import {
  executeTermuxBridgeCommand,
  getTermuxBridgeStatus,
  type TermuxBridgeStatus,
} from '../lib/automation';
import { MarkdownRenderer } from './MarkdownRenderer';
import { TermuxFanModePanel } from './TermuxFanModePanel';
import { queryLocalOllamaChat } from '../lib/ollamaAuto';

interface LinuxAiViewProps {
  canAccess: boolean;
  isAdmin: boolean;
  userEmail?: string;
  userName?: string;
  filterEnabled?: boolean;
  onBack: () => void;
}

interface LinuxMessage {
  id: string;
  role: 'user' | 'assistant';
  mode: 'bot' | 'terminal';
  content: string;
  model?: string;
  ms?: number;
  error?: boolean;
  at: string;
}

const TERMUX_PRESETS = [
  'pkg update && pkg upgrade -y',
  'Docker Compose setup for Node + Nginx on Ubuntu',
  'PM2 process manager setup & auto-restart',
  'Termux SSH server + key setup',
  'Fix EACCES permission denied in npm global',
];

function extractRunnableCommands(markdown: string): string[] {
  const blocks: string[] = [];
  const regex = /```(?:bash|sh|shell|zsh|termux)?\r?\n([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(markdown)) !== null) {
    const cleaned = match[1].trim();
    if (cleaned) blocks.push(cleaned);
  }
  return blocks.slice(0, 4);
}

export const LinuxAiView: React.FC<LinuxAiViewProps> = ({
  canAccess,
  isAdmin,
  userEmail,
  userName,
  filterEnabled = true,
  onBack,
}) => {
  const [mobilePane, setMobilePane] = useState<'terminal' | 'assistant' | 'fan'>('terminal');
  const [fanModeOpen, setFanModeOpen] = useState(false);
  const [terminalInput, setTerminalInput] = useState('');
  const [terminalLoading, setTerminalLoading] = useState(false);
  const [terminalMessages, setTerminalMessages] = useState<LinuxMessage[]>([]);

  const [assistantInput, setAssistantInput] = useState('');
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [assistantMessages, setAssistantMessages] = useState<LinuxMessage[]>([]);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [termuxStatus, setTermuxStatus] = useState<TermuxBridgeStatus>(() => getTermuxBridgeStatus());
  const [bridgeBanner, setBridgeBanner] = useState<{ ok: boolean; msg: string } | null>(null);
  const [termuxSending, setTermuxSending] = useState(false);
  const [fastMode, setFastMode] = useState(true);
  const [bridgePingMs, setBridgePingMs] = useState<number | null>(null);
  const [refreshingBridge, setRefreshingBridge] = useState(false);
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const usernamePart = userName
    ? userName.toLowerCase().replace(/[^a-z0-9_-]/g, '')
    : userEmail
    ? userEmail.split('@')[0].toLowerCase().replace(/[^a-z0-9_-]/g, '')
    : 'nirob';
  const promptPrefix = `${usernamePart || 'nirob'}@bnx-linux:~$ `;

  const terminalScrollRef = useRef<HTMLDivElement | null>(null);
  const assistantScrollRef = useRef<HTMLDivElement | null>(null);
  const terminalInputRef = useRef<HTMLInputElement | null>(null);

  const refreshBridgeAsync = async (silent = false) => {
    if (!silent) setRefreshingBridge(true);
    setTermuxStatus(getTermuxBridgeStatus());
    try {
      const idToken = await getCurrentIdToken();
      if (!idToken) return;
      const t0 = performance.now();
      const resp = await fetch('/api/linux-ai/bridge-ping', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (resp.ok) {
        setBridgePingMs(Math.max(1, Math.round(performance.now() - t0)));
      }
    } catch {
      // keep silent in background polling
    } finally {
      if (!silent) setRefreshingBridge(false);
    }
  };

  useEffect(() => {
    void refreshBridgeAsync(true);
    const onFocus = () => {
      void refreshBridgeAsync(true);
    };
    window.addEventListener('focus', onFocus);
    const interval = window.setInterval(() => {
      void refreshBridgeAsync(true);
    }, 30000);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    terminalScrollRef.current?.scrollTo({
      top: terminalScrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [terminalMessages, terminalLoading]);

  useEffect(() => {
    assistantScrollRef.current?.scrollTo({
      top: assistantScrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [assistantMessages, assistantLoading]);

  if (!canAccess) {
    return (
      <div className="fixed inset-0 z-[99990] flex h-[100dvh] w-screen flex-col items-center justify-center bg-slate-950 px-5 text-center text-white">
        <button
          type="button"
          onClick={onBack}
          aria-label="Exit Linux AI"
          className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-slate-200 transition hover:bg-rose-500/20 hover:text-rose-300"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-rose-500/40 bg-rose-500/10 text-rose-400">
          <Lock className="h-8 w-8" />
        </div>
        <h2 className="text-lg font-extrabold text-white">
          Linux AI Virtual Sandbox Restricted
        </h2>
        <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-300">
          এই মডিউলটি লক করা আছে। এটি ব্যবহার করতে Developer Option এবং Master Admin-এর অনুমোদিত Linux AI অ্যাক্সেস থাকতে হবে।
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-5 inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-white/10 px-5 text-xs font-bold text-white transition hover:bg-white/20"
        >
          <X className="h-4 w-4" />
          Exit Virtual Phone
        </button>
      </div>
    );
  }

  const runLinuxQuery = async (targetMode: 'terminal' | 'bot', overridePrompt?: string) => {
    const raw =
      overridePrompt ?? (targetMode === 'terminal' ? terminalInput : assistantInput);
    const prompt = raw.trim();
    const isBusy = targetMode === 'terminal' ? terminalLoading : assistantLoading;
    if (!prompt || isBusy) return;

    const reqStarted = performance.now();
    const userMsg: LinuxMessage = {
      id: `lx_${targetMode}_u_${Date.now()}`,
      role: 'user',
      mode: targetMode,
      content: prompt,
      at: new Date().toLocaleTimeString(),
    };
    const streamMsgId = `lx_${targetMode}_a_${Date.now() + 1}`;
    const placeholderReply: LinuxMessage = {
      id: streamMsgId,
      role: 'assistant',
      mode: targetMode,
      content: '',
      model: fastMode ? 'FAST STREAM' : 'LINUX ENGINE',
      at: new Date().toLocaleTimeString(),
    };

    const currentHistory = targetMode === 'terminal' ? terminalMessages : assistantMessages;
    const maxLogItems = fastMode ? 40 : 80;
    const nextHistory = [...currentHistory, userMsg].slice(-maxLogItems);
    const setTargetMessages =
      targetMode === 'terminal' ? setTerminalMessages : setAssistantMessages;

    setTargetMessages([...nextHistory, placeholderReply].slice(-maxLogItems));
    if (targetMode === 'terminal') {
      if (prompt) {
        setCommandHistory((prev) => [...prev, prompt]);
        setHistoryIndex(-1);
      }
      if (!overridePrompt) setTerminalInput('');
      setTerminalLoading(true);
    } else {
      if (!overridePrompt) setAssistantInput('');
      setAssistantLoading(true);
    }

    const buildOfflineTermuxGuide = (q: string): string => {
      const low = q.toLowerCase();
      if (/pkg\s+update|upgrade/.test(low)) {
        return `### Offline Termux Quick Fix\n\`\`\`bash\npkg update -y && pkg upgrade -y\n\`\`\``;
      }
      if (/eacces|permission denied/.test(low)) {
        return `### Fix npm EACCES (Offline)\n\`\`\`bash\nmkdir -p ~/.npm-global\nnpm config set prefix '~/.npm-global'\nexport PATH=~/.npm-global/bin:$PATH\n\`\`\``;
      }
      if (/ssh/.test(low)) {
        return `### Termux SSH Server (Offline)\n\`\`\`bash\npkg install openssh -y\npasswd\nsshd\n# Default port: 8022\n\`\`\``;
      }
      if (/ollama|tinyllama|gguf|local llm/.test(low)) {
        return `### Local Model Quick Start (Offline)\n\`\`\`bash\nollama serve\nollama run llama3.2\n\`\`\`\nExternal GGUF path: \`/storage/emulated/0/BNX_AI/models/tinyllama-1.1b-Q4_K_M.gguf\``;
      }
      return `### Offline Local Termux/Linux Mode\nইন্টারনেট ছাড়াই আপনার ডিভাইসে Ollama (\`127.0.0.1:11434\`) চালু থাকলে সরাসরি উত্তর পাবেন।\n\`\`\`bash\n# Quick command check\npwd && ls -la\n\`\`\``;
    };

    try {
      // Zero-latency offline shortcut: route straight to local loopback Ollama before touching cloud
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const localRes = await queryLocalOllamaChat(
          prompt,
          'You are an instant offline Termux and Linux automation bot. Return runnable bash commands concisely.'
        );
        setTargetMessages((prev) =>
          prev.map((m) =>
            m.id === streamMsgId
              ? {
                  ...m,
                  content: localRes.ok ? localRes.text : buildOfflineTermuxGuide(prompt),
                  model: localRes.ok ? localRes.model : 'OFFLINE-LOCAL',
                  ms: Math.max(1, Math.round(performance.now() - reqStarted)),
                  error: false,
                }
              : m
          )
        );
        return;
      }

      const idToken = await getCurrentIdToken();
      if (!idToken) {
        const localRes = await queryLocalOllamaChat(
          prompt,
          'You are an instant offline Termux and Linux automation bot. Return runnable bash commands concisely.'
        );
        if (localRes.ok) {
          setTargetMessages((prev) =>
            prev.map((m) =>
              m.id === streamMsgId
                ? {
                    ...m,
                    content: localRes.text,
                    model: localRes.model,
                    ms: Math.max(1, Math.round(performance.now() - reqStarted)),
                    error: false,
                  }
                : m
            )
          );
          return;
        }
        throw new Error('ভেরিফায়েড Google সেশন টোকেন পাওয়া যায়নি। পুনরায় লগইন করুন।');
      }

      const historyPayload = nextHistory.slice(fastMode ? -4 : -8).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const res = await fetch('/api/linux-ai/query', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          prompt,
          mode: targetMode,
          history: historyPayload,
          filterEnabled,
          stream: true,
          lowLatency: fastMode,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok && !contentType.includes('text/event-stream')) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error || `Linux AI request failed (${res.status})`);
      }

      if (contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        let accumulated = '';
        let finalModel = '';
        let finalMs: number | undefined;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split('\n');
          buf = lines.pop() ?? '';
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const payload = line.slice(5).trim();
            if (!payload || payload === '[DONE]') continue;
            try {
              const evt = JSON.parse(payload) as {
                delta?: string;
                done?: boolean;
                model?: string;
                ms?: number;
                error?: string;
              };
              if (evt.error) {
                throw new Error(evt.error);
              }
              if (evt.model) finalModel = evt.model;
              if (typeof evt.ms === 'number') finalMs = evt.ms;
              if (evt.delta) {
                accumulated += evt.delta;
                const snapshot = accumulated;
                const snapModel = finalModel;
                setTargetMessages((prev) =>
                  prev.map((m) =>
                    m.id === streamMsgId
                      ? { ...m, content: snapshot, model: snapModel || m.model }
                      : m
                  )
                );
              }
            } catch (parseErr) {
              if (parseErr instanceof Error && !/JSON/i.test(parseErr.message)) {
                throw parseErr;
              }
            }
          }
        }

        const totalMs = finalMs ?? Math.round(performance.now() - reqStarted);
        setTargetMessages((prev) =>
          prev.map((m) =>
            m.id === streamMsgId
              ? {
                  ...m,
                  content: accumulated.trim() || 'কোনো আউটপুট পাওয়া যায়নি।',
                  model: finalModel || m.model,
                  ms: totalMs,
                }
              : m
          )
        );
      } else {
        const data = (await res.json().catch(() => ({}))) as {
          text?: string;
          model?: string;
          ms?: number;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || `Linux AI request failed (${res.status})`);
        }
        setTargetMessages((prev) =>
          prev.map((m) =>
            m.id === streamMsgId
              ? {
                  ...m,
                  content: data.text || 'কোনো আউটপুট পাওয়া যায়নি।',
                  model: data.model || m.model,
                  ms: data.ms ?? Math.round(performance.now() - reqStarted),
                }
              : m
          )
        );
      }
    } catch (err: unknown) {
      const errText = err instanceof Error ? err.message : 'Linux AI সংযোগে সমস্যা হয়েছে।';
      setTargetMessages((prev) =>
        prev.map((m) =>
          m.id === streamMsgId
            ? {
                ...m,
                content: errText,
                error: true,
              }
            : m
        )
      );
    } finally {
      if (targetMode === 'terminal') {
        setTerminalLoading(false);
      } else {
        setAssistantLoading(false);
      }
    }
  };

  const handleCopyMsg = (id: string, text: string) => {
    if (!navigator.clipboard) return;
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1400);
    });
  };

  const handleInsertToTerminal = (commandText: string) => {
    setTerminalInput(commandText);
    setMobilePane('terminal');
    window.setTimeout(() => terminalInputRef.current?.focus(), 60);
  };

  const handleRunInTerminal = (commandText: string) => {
    setMobilePane('terminal');
    void runLinuxQuery('terminal', commandText);
  };

  const handleDispatchToTermux = async (commandText: string) => {
    const clean = commandText.trim();
    if (!clean || termuxSending) return;
    setTermuxSending(true);
    try {
      const res = await executeTermuxBridgeCommand(clean);
      setBridgeBanner({ ok: res.ok, msg: res.message });
      setTermuxStatus(getTermuxBridgeStatus());
      window.setTimeout(() => {
        setBridgeBanner((curr) => (curr?.msg === res.message ? null : curr));
      }, 4500);
    } finally {
      setTermuxSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[99990] flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#040814] text-slate-100">
      {/* Sleek Compact Exit Bar — No Bulky Banner Obstructing Terminal */}
      <header className="shrink-0 flex items-center justify-between gap-2 border-b border-slate-800/80 bg-[#040814] px-3 pt-[max(0.45rem,env(safe-area-inset-top))] pb-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Terminal className="h-4 w-4 shrink-0 text-emerald-400" />
          <span className="truncate font-mono text-xs font-bold text-slate-100">
            Linux AI
          </span>
          <span className="hidden rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-emerald-300 sm:inline">
            {isAdmin ? 'ROOT' : 'DEV'}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Mobile Pane Switcher */}
          <div className="flex rounded-lg border border-slate-800 bg-slate-900 p-0.5 lg:hidden">
            <button
              type="button"
              onClick={() => {
                setFanModeOpen(false);
                setMobilePane('terminal');
              }}
              className={`inline-flex min-h-[28px] items-center gap-1 rounded-md px-2 text-[11px] font-bold transition ${
                !fanModeOpen && mobilePane === 'terminal'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Terminal className="h-3 w-3" />
              Terminal
            </button>
            <button
              type="button"
              onClick={() => {
                setFanModeOpen(false);
                setMobilePane('assistant');
              }}
              className={`inline-flex min-h-[28px] items-center gap-1 rounded-md px-2 text-[11px] font-bold transition ${
                !fanModeOpen && mobilePane === 'assistant'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Bot className="h-3 w-3" />
              AI Chat
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setFanModeOpen((open) => {
                const next = !open;
                if (next) setMobilePane('fan');
                else setMobilePane('terminal');
                return next;
              });
            }}
            title="Isolated Local Uncensored Fan Mode (Termux Ollama Only — Zero Cloud API)"
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-bold transition ${
              fanModeOpen
                ? 'border-rose-500/60 bg-rose-500/20 text-rose-200'
                : 'border-slate-800 bg-slate-900 text-rose-300/85 hover:border-rose-500/45 hover:text-rose-200'
            }`}
          >
            <Flame className="h-3 w-3" />
            <span className="hidden sm:inline">Fan Mode</span>
          </button>

          <button
            type="button"
            onClick={() => setFastMode((f) => !f)}
            title="Toggle Fast Execution / Low-Latency Terminal Streaming"
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-bold transition ${
              fastMode
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.22)]'
                : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
            }`}
          >
            <Zap className="h-3 w-3" />
            <span className="hidden sm:inline">{fastMode ? 'Fast Mode' : 'Standard'}</span>
          </button>

          {(terminalMessages.length > 0 || assistantMessages.length > 0) && (
            <button
              type="button"
              onClick={() => {
                setTerminalMessages([]);
                setAssistantMessages([]);
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2 text-[11px] font-semibold text-slate-400 transition hover:text-rose-400"
              title="Clear sandbox history"
            >
              <Eraser className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onBack}
            aria-label="Exit Linux AI Mode"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-500/45 bg-rose-500/15 px-3 text-xs font-bold text-rose-200 transition hover:bg-rose-600 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
            <span>Exit</span>
          </button>
        </div>
      </header>

      {/* Main Responsive Split Workspace */}
      {fanModeOpen ? (
        <div className="flex min-h-0 flex-1 overflow-hidden p-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] sm:p-4">
          <TermuxFanModePanel
            onDispatchTermuxCommand={(cmd) => {
              void handleDispatchToTermux(cmd);
            }}
          />
        </div>
      ) : (
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden p-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] sm:p-4 lg:grid-cols-12">
        {/* LEFT / PRIMARY: Terminal Engine Pane */}
        <section
          className={`${
            mobilePane === 'terminal' ? 'flex' : 'hidden lg:flex'
          } min-h-0 flex-col overflow-hidden rounded-2xl border border-emerald-500/30 bg-slate-950/95 shadow-2xl lg:col-span-7`}
        >
          {/* Termux Bridge Status Strip */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/70 px-3 py-1.5 text-[10px]">
            <div className="flex items-center gap-2 font-mono">
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  termuxStatus.nativeBridgeAvailable
                    ? termuxStatus.installed && termuxStatus.hasRunCommandPermission
                      ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]'
                      : termuxStatus.installed
                      ? 'bg-amber-400'
                      : 'bg-rose-400'
                    : 'bg-cyan-400'
                }`}
              />
              <span className="font-bold text-slate-200">
                Termux Bridge:{' '}
                {termuxStatus.nativeBridgeAvailable
                  ? termuxStatus.installed && termuxStatus.hasRunCommandPermission
                    ? 'Native RUN_COMMAND Ready'
                    : termuxStatus.installed
                    ? 'Termux Installed (Launch + Paste)'
                    : 'Termux App Not Detected'
                  : 'Async Web Bridge Ready'}
              </span>
              {bridgePingMs !== null && (
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300 tabular-nums">
                  {bridgePingMs}ms
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={refreshingBridge}
              onClick={() => void refreshBridgeAsync(false)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-[10px] text-slate-300 hover:border-emerald-500/50 disabled:opacity-60"
            >
              {refreshingBridge && <Loader2 className="h-2.5 w-2.5 animate-spin text-emerald-400" />}
              Refresh Bridge
            </button>
          </div>

          {bridgeBanner && (
            <div
              className={`shrink-0 border-b px-3 py-1.5 text-[11px] font-semibold ${
                bridgeBanner.ok
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
              }`}
            >
              {bridgeBanner.msg}
            </div>
          )}

          {/* Presets Ribbon */}
          <div className="shrink-0 flex items-center gap-1.5 overflow-x-auto border-b border-slate-800/80 px-3 py-2 no-scrollbar">
            <span className="shrink-0 font-mono text-[10px] font-bold text-emerald-400 uppercase">
              Presets:
            </span>
            {TERMUX_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => void runLinuxQuery('terminal', preset)}
                className="shrink-0 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 font-mono text-[11px] font-medium text-slate-300 transition hover:border-emerald-500/50 hover:text-emerald-300"
              >
                $ {preset}
              </button>
            ))}
          </div>

          {/* Scrollable Terminal Log */}
          <div
            ref={terminalScrollRef}
            className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5"
          >
            {terminalMessages.length === 0 ? (
              <div className="flex h-full min-h-[200px] flex-col items-center justify-center text-center">
                <Sparkles className="mb-2 h-8 w-8 text-emerald-400/85" />
                <p className="text-xs font-bold text-slate-200">
                  Termux / Debian / Ubuntu Virtual Terminal প্রস্তুত
                </p>
                <p className="mt-1 max-w-md text-[11px] leading-relaxed text-slate-400">
                  নিচের কমান্ড বারে যেকোনো Linux বা Termux কমান্ড লিখুন, অথবা ডান/AI Chat প্যানেল থেকে কমান্ড জেনারেট করে সরাসরি এখানে Run করুন।
                </p>
              </div>
            ) : (
              terminalMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-2xl border p-3 ${
                    msg.role === 'user'
                      ? 'ml-auto max-w-[90%] border-emerald-500/35 bg-emerald-500/10 text-emerald-100'
                      : msg.error
                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                      : 'border-slate-800 bg-slate-900/90 text-slate-100'
                  }`}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                    <span className="flex items-center gap-1.5">
                      {msg.role === 'user' ? (
                        <>
                          <Terminal className="h-3 w-3 text-emerald-400" />
                          SHELL INPUT
                        </>
                      ) : msg.error ? (
                        <>
                          <ShieldAlert className="h-3 w-3 text-rose-400" />
                          NOTICE
                        </>
                      ) : (
                        <>
                          <Terminal className="h-3 w-3 text-cyan-400" />
                          {msg.model || 'LINUX ENGINE'}
                          {typeof msg.ms === 'number' ? ` · ${msg.ms}ms` : ''}
                        </>
                      )}
                    </span>
                    <div className="flex items-center gap-2 font-mono tabular-nums">
                      <span>{msg.at}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyMsg(msg.id, msg.content)}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-slate-400 hover:bg-slate-800 hover:text-white"
                      >
                        {copiedId === msg.id ? (
                          <Check className="h-3 w-3 text-emerald-400" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        {copiedId === msg.id ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                  {msg.role === 'user' ? (
                    <pre className="whitespace-pre-wrap font-mono text-xs text-emerald-200">
                      {promptPrefix}{msg.content}
                    </pre>
                  ) : (
                    <div className="text-xs leading-relaxed">
                      <MarkdownRenderer
                        content={msg.content}
                        onCopy={(t) => handleCopyMsg(msg.id, t)}
                      />
                    </div>
                  )}
                </div>
              ))
            )}

            {terminalLoading && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300">
                <Loader2 className="h-4 w-4 animate-spin" />
                টার্মিনাল কমান্ড প্রসেস হচ্ছে…
              </div>
            )}
          </div>

          {/* Pinned Bottom Command Input Bar (Guaranteed 100% Visible) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runLinuxQuery('terminal');
            }}
            className="shrink-0 flex items-center gap-2 border-t border-slate-800 bg-slate-900/95 p-2.5"
          >
            <span className="shrink-0 pl-1 font-mono text-xs font-bold text-emerald-400">
              {promptPrefix}
            </span>
            <input
              ref={terminalInputRef}
              type="text"
              value={terminalInput}
              onChange={(e) => setTerminalInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  if (commandHistory.length === 0) return;
                  const nextIdx = historyIndex === -1 ? commandHistory.length - 1 : Math.max(0, historyIndex - 1);
                  setHistoryIndex(nextIdx);
                  setTerminalInput(commandHistory[nextIdx] || '');
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  if (historyIndex === -1 || commandHistory.length === 0) return;
                  const nextIdx = historyIndex + 1;
                  if (nextIdx >= commandHistory.length) {
                    setHistoryIndex(-1);
                    setTerminalInput('');
                  } else {
                    setHistoryIndex(nextIdx);
                    setTerminalInput(commandHistory[nextIdx] || '');
                  }
                }
              }}
              placeholder="Termux বা Linux কমান্ড লিখুন (Up/Down history)…"
              className="min-w-0 flex-1 bg-transparent px-1 py-2 font-mono text-xs text-white placeholder-slate-500 outline-none"
            />
            <button
              type="button"
              disabled={termuxSending || !terminalInput.trim()}
              onClick={() => void handleDispatchToTermux(terminalInput)}
              title="Execute directly in Android Termux"
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-2.5 text-[11px] font-bold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-45"
            >
              <Terminal className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Termux</span>
            </button>
            <button
              type="submit"
              disabled={terminalLoading || !terminalInput.trim()}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {terminalLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Run
            </button>
          </form>
        </section>

        {/* RIGHT / SECONDARY: Integrated AI Chat Assistant */}
        <aside
          className={`${
            mobilePane === 'assistant' ? 'flex' : 'hidden lg:flex'
          } min-h-0 flex-col overflow-hidden rounded-2xl border border-cyan-500/30 bg-slate-950/90 shadow-2xl lg:col-span-5`}
        >
          <div className="shrink-0 flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-cyan-400" />
              <div>
                <div className="text-xs font-extrabold text-white">
                  Integrated Linux AI Assistant
                </div>
                <div className="text-[10px] text-slate-400">
                  কমান্ড জেনারেট করে সরাসরি Terminal-এ Insert বা Run করুন
                </div>
              </div>
            </div>
          </div>

          <div
            ref={assistantScrollRef}
            className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5"
          >
            {assistantMessages.length === 0 ? (
              <div className="flex h-full min-h-[180px] flex-col items-center justify-center text-center">
                <Bot className="mb-2 h-8 w-8 text-cyan-400/80" />
                <p className="text-xs font-bold text-slate-200">
                  Linux &amp; Server AI Helper
                </p>
                <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-slate-400">
                  যেমন: &ldquo;Ubuntu-তে Node 20 ও Nginx reverse proxy সেটআপ কমান্ড দাও&rdquo; — এরপর এক ক্লিকে Terminal-এ পাঠান।
                </p>
              </div>
            ) : (
              assistantMessages.map((msg) => {
                const extractedCmds =
                  msg.role === 'assistant' && !msg.error
                    ? extractRunnableCommands(msg.content)
                    : [];
                return (
                  <div
                    key={msg.id}
                    className={`rounded-2xl border p-3 ${
                      msg.role === 'user'
                        ? 'ml-auto max-w-[90%] border-cyan-500/35 bg-cyan-500/10 text-cyan-100'
                        : msg.error
                        ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                        : 'border-slate-800 bg-slate-900/90 text-slate-100'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase">
                      <span>{msg.role === 'user' ? 'YOU' : msg.model || 'LINUX AI'}</span>
                      <span className="font-mono tabular-nums">{msg.at}</span>
                    </div>
                    {msg.role === 'user' ? (
                      <p className="text-xs text-cyan-100">{msg.content}</p>
                    ) : (
                      <div className="text-xs leading-relaxed">
                        <MarkdownRenderer
                          content={msg.content}
                          onCopy={(t) => handleCopyMsg(msg.id, t)}
                        />
                        {extractedCmds.length > 0 && (
                          <div className="mt-2.5 space-y-1.5 border-t border-slate-800 pt-2">
                            {extractedCmds.map((cmd, idx) => (
                              <div
                                key={`${msg.id}_cmd_${idx}`}
                                className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-emerald-500/25 bg-slate-950 px-2.5 py-1.5"
                              >
                                <code className="max-w-full truncate font-mono text-[10px] text-emerald-300">
                                  {cmd.split('\n')[0]}
                                </code>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleInsertToTerminal(cmd)}
                                    className="inline-flex min-h-[26px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 text-[10px] font-bold text-slate-200 hover:border-cyan-400"
                                  >
                                    <ArrowDownToLine className="h-3 w-3" />
                                    Insert
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRunInTerminal(cmd)}
                                    className="inline-flex min-h-[26px] items-center gap-1 rounded-lg bg-emerald-500 px-2 text-[10px] font-extrabold text-slate-950 hover:bg-emerald-400"
                                  >
                                    <Play className="h-3 w-3" />
                                    AI Run
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDispatchToTermux(cmd)}
                                    className="inline-flex min-h-[26px] items-center gap-1 rounded-lg border border-cyan-500/45 bg-cyan-500/15 px-2 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/25"
                                  >
                                    <Terminal className="h-3 w-3" />
                                    Termux
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {assistantLoading && (
              <div className="flex items-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-300">
                <Loader2 className="h-4 w-4 animate-spin" />
                সহকারী উত্তর লিখছে…
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runLinuxQuery('bot');
            }}
            className="shrink-0 flex items-center gap-2 border-t border-slate-800 bg-slate-900/95 p-2.5"
          >
            <input
              type="text"
              value={assistantInput}
              onChange={(e) => setAssistantInput(e.target.value)}
              placeholder="Linux / VPS / Docker প্রশ্ন লিখুন…"
              className="min-w-0 flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-500"
            />
            <button
              type="submit"
              disabled={assistantLoading || !assistantInput.trim()}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 text-xs font-extrabold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
            >
              {assistantLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Ask
            </button>
          </form>
        </aside>
      </div>
      )}
    </div>
  );
};
