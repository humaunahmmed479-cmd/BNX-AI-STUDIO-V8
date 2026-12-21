import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  Maximize2,
  Play,
  Terminal,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { getCurrentIdToken } from '../lib/firebase';
import { executeTermuxBridgeCommand } from '../lib/automation';

interface TopTermuxConsoleProps {
  open: boolean;
  isAdmin?: boolean;
  adminEmail?: string;
  adminUid?: string;
  onClose: () => void;
  onOpenFullLinux?: () => void;
  onToast: (msg: string) => void;
}

interface ConsoleEntry {
  id: string;
  cmd: string;
  out: string;
  source: 'bridge' | 'ai';
  at: string;
}

const QUICK_CMDS = [
  'pkg update && pkg upgrade -y',
  'ls -la',
  'uname -a',
  'node -v && npm -v',
];

export const TopTermuxConsole: React.FC<TopTermuxConsoleProps> = ({
  open,
  isAdmin = false,
  adminEmail,
  adminUid,
  onClose,
  onOpenFullLinux,
  onToast,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [cmdInput, setCmdInput] = useState('');
  const [running, setRunning] = useState(false);
  const [entries, setEntries] = useState<ConsoleEntry[]>([
    {
      id: 'init',
      cmd: 'termux-status',
      out: 'BNX Termux Bridge Ready. Type a shell command or AI query below for live output.',
      source: 'bridge',
      at: new Date().toLocaleTimeString(),
    },
  ]);
  const outputRef = useRef<HTMLDivElement | null>(null);

  if (!open) return null;

  const runCommand = async (rawCmd?: string) => {
    const clean = (rawCmd ?? cmdInput).trim();
    if (!clean || running) return;
    setRunning(true);
    if (!rawCmd) setCmdInput('');

    const entryId = `tx_${Date.now()}`;
    try {
      const bridgeRes = await executeTermuxBridgeCommand(clean);
      if (bridgeRes.ok && bridgeRes.method === 'termux-launch') {
        setEntries((prev) =>
          [
            ...prev,
            {
              id: entryId,
              cmd: clean,
              out: bridgeRes.message || 'Executed via Termux Bridge.',
              source: 'bridge' as const,
              at: new Date().toLocaleTimeString(),
            },
          ].slice(-25)
        );
      } else {
        const idToken = await getCurrentIdToken();
        setEntries((prev) =>
          [
            ...prev,
            {
              id: entryId,
              cmd: clean,
              out: 'Streaming output…',
              source: 'ai' as const,
              at: new Date().toLocaleTimeString(),
            },
          ].slice(-25)
        );
        const res = await fetch('/api/linux-ai/query', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
          },
          body: JSON.stringify({
            prompt: clean,
            mode: 'terminal',
            stream: true,
            lowLatency: true,
            adminEmail: isAdmin ? adminEmail : undefined,
            adminUid: isAdmin ? adminUid : undefined,
          }),
        });
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('text/event-stream') && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buf = '';
          let accumulated = '';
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
                const evt = JSON.parse(payload) as { delta?: string; error?: string };
                if (evt.error) {
                  accumulated = evt.error;
                } else if (evt.delta) {
                  accumulated += evt.delta;
                }
                const snap = accumulated.slice(0, 1800);
                if (snap) {
                  setEntries((prev) =>
                    prev.map((e) => (e.id === entryId ? { ...e, out: snap } : e))
                  );
                }
              } catch {
                // ignore partial frame
              }
            }
          }
          if (!accumulated.trim()) {
            setEntries((prev) =>
              prev.map((e) =>
                e.id === entryId
                  ? { ...e, out: bridgeRes.message || `Command queued: ${clean}` }
                  : e
              )
            );
          }
        } else {
          const data = (await res.json().catch(() => ({}))) as {
            text?: string;
            reply?: string;
            output?: string;
            error?: string;
          };
          const output =
            data.text ||
            data.reply ||
            data.output ||
            data.error ||
            bridgeRes.message ||
            `Command queued: ${clean}`;
          setEntries((prev) =>
            prev.map((e) =>
              e.id === entryId ? { ...e, out: String(output).slice(0, 1800) } : e
            )
          );
        }
      }
      window.setTimeout(() => {
        outputRef.current?.scrollTo({
          top: outputRef.current.scrollHeight,
          behavior: 'smooth',
        });
      }, 40);
    } catch {
      setEntries((prev) =>
        prev.map((e) =>
          e.id === entryId
            ? { ...e, out: 'Bridge offline — command copied for manual Termux run.', source: 'bridge' }
            : e
        )
      );
      void navigator.clipboard?.writeText(clean).catch(() => undefined);
    } finally {
      setRunning(false);
    }
  };

  return (
    <section
      aria-label="Interactive Termux Display"
      className="relative z-20 mx-auto w-full max-w-4xl px-3 pt-2 sm:px-4"
    >
      <div className="overflow-hidden rounded-2xl border border-emerald-500/35 bg-[#040914]/95 text-slate-100 shadow-lg backdrop-blur-xl">
        <div className="flex items-center justify-between gap-2 border-b border-emerald-500/20 px-3 py-1.5">
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="flex min-w-0 items-center gap-2 text-left"
          >
            <Terminal className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span className="truncate font-mono text-[11px] font-bold text-emerald-300">
              Termux Console
            </span>
            <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[9px] font-semibold tracking-wider text-cyan-400 uppercase">
              <Zap className="h-2.5 w-2.5 text-emerald-400" />
              FAST STREAM
            </span>
          </button>
          <div className="flex shrink-0 items-center gap-1">
            {onOpenFullLinux && (
              <button
                type="button"
                onClick={onOpenFullLinux}
                title="Open Full Linux AI Environment"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-cyan-300"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setEntries([])}
              title="Clear console"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              title={collapsed ? 'Expand console' : 'Collapse console'}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white"
            >
              {collapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Hide Termux Console"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-rose-400"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {!collapsed && (
          <div className="space-y-2 p-2.5">
            <div
              ref={outputRef}
              className="max-h-36 space-y-2 overflow-y-auto rounded-xl border border-slate-800 bg-black/70 p-2.5 font-mono text-[11px] leading-relaxed"
            >
              {entries.length === 0 ? (
                <div className="text-slate-500">Terminal output cleared. Run a command below.</div>
              ) : (
                entries.map((entry) => (
                  <div key={entry.id} className="space-y-0.5 border-b border-slate-800/70 pb-1.5 last:border-b-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2 text-emerald-300">
                      <span className="truncate">$ {entry.cmd}</span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(entry.out).then(() => {
                            onToast('Terminal output কপি হয়েছে');
                          });
                        }}
                        className="shrink-0 text-slate-500 hover:text-cyan-300"
                        title="Copy output"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                    </div>
                    <pre className="whitespace-pre-wrap break-words text-[10px] text-slate-200">
                      {entry.out}
                    </pre>
                  </div>
                ))
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_CMDS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void runCommand(q)}
                  className="rounded-lg border border-slate-700/80 bg-slate-900 px-2 py-1 font-mono text-[10px] text-slate-300 transition hover:border-emerald-400/60 hover:text-emerald-300"
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runCommand();
              }}
              className="flex items-center gap-2"
            >
              <input
                value={cmdInput}
                onChange={(e) => setCmdInput(e.target.value)}
                placeholder="pkg install python, ls -la, or ask Linux command…"
                className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-1.5 font-mono text-[11px] text-emerald-200 placeholder-slate-500 outline-none focus:border-emerald-400"
              />
              <button
                type="submit"
                disabled={running || !cmdInput.trim()}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-[11px] font-bold text-white transition hover:bg-emerald-500 disabled:opacity-50"
              >
                {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3 w-3" />}
                Run
              </button>
            </form>
          </div>
        )}
      </div>
    </section>
  );
};
