import React, { useMemo, useState } from 'react';
import {
  History,
  MessageSquare,
  Pin,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { ChatTurn } from '../types';

export interface SavedChatSession {
  id: string;
  title: string;
  updatedAt: number;
  pinned?: boolean;
  turnCount: number;
  preview: string;
  turns: ChatTurn[];
}

interface ChatHistoryDrawerProps {
  open: boolean;
  sessions: SavedChatSession[];
  activeSessionId: string | null;
  onClose: () => void;
  onNewChat: () => void;
  onSelectSession: (session: SavedChatSession) => void;
  onTogglePin: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
  onClearAll: () => void;
}

function formatRelativeTime(ts: number): string {
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString();
}

export const ChatHistoryDrawer: React.FC<ChatHistoryDrawerProps> = ({
  open,
  sessions,
  activeSessionId,
  onClose,
  onNewChat,
  onSelectSession,
  onTogglePin,
  onDeleteSession,
  onClearAll,
}) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...sessions].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });
    if (!q) return sorted;
    return sorted.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.preview.toLowerCase().includes(q) ||
        s.turns.some(
          (t) =>
            t.prompt.toLowerCase().includes(q) ||
            (t.response || '').toLowerCase().includes(q)
        )
    );
  }, [query, sessions]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[99980] flex bg-slate-950/60"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Chat History"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="flex h-[100dvh] w-[86vw] max-w-sm flex-col border-r border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-[#070B14] dark:text-slate-100"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-cyan-500" />
            <h2 className="font-display text-sm font-bold">Chat History</h2>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              ({sessions.length})
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onNewChat();
                onClose();
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-cyan-600 px-2.5 text-[11px] font-bold text-white hover:bg-cyan-500"
            >
              <Plus className="h-3.5 w-3.5" />
              New
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Chat History"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="border-b border-slate-200 px-3 py-2.5 dark:border-slate-800">
          <div className="flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-2 dark:bg-slate-900">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search conversations…"
              className="w-full bg-transparent text-xs text-slate-900 placeholder-slate-400 outline-none dark:text-white"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-slate-400 hover:text-slate-200"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 py-2">
          {filtered.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center px-4 text-center">
              <MessageSquare className="mb-2 h-7 w-7 text-slate-400/60" />
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {query ? 'No matching chats found.' : 'Your conversations will appear here automatically.'}
              </p>
            </div>
          ) : (
            filtered.map((session) => {
              const isActive = session.id === activeSessionId;
              return (
                <div
                  key={session.id}
                  className={`group flex items-start justify-between gap-2 rounded-xl px-3 py-2.5 transition ${
                    isActive
                      ? 'bg-cyan-500/12 text-cyan-900 dark:bg-cyan-500/15 dark:text-cyan-100'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-900'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSession(session);
                      onClose();
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-1.5">
                      {session.pinned && (
                        <Pin className="h-3 w-3 shrink-0 text-amber-500" />
                      )}
                      <span className="truncate text-xs font-semibold">
                        {session.title || 'Untitled Chat'}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {session.preview || `${session.turnCount} message(s)`}
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-slate-400 tabular-nums">
                      {formatRelativeTime(session.updatedAt)} · {session.turnCount} msg
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center gap-0.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onTogglePin(session.id)}
                      title={session.pinned ? 'Unpin chat' : 'Pin chat'}
                      className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
                        session.pinned
                          ? 'text-amber-500 hover:bg-amber-500/15'
                          : 'text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSession(session.id)}
                      title="Delete chat"
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {sessions.length > 0 && (
          <div className="border-t border-slate-200 px-3 py-2.5 dark:border-slate-800">
            <button
              type="button"
              onClick={onClearAll}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold text-rose-500 transition hover:bg-rose-500/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear All History
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
