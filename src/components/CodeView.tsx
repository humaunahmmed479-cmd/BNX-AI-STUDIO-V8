import React from 'react';
import { Code2 } from 'lucide-react';
import type { ChatTurn } from '../types';
import { CodeBlockCard } from './MarkdownRenderer';

interface CodeViewProps {
  turns: ChatTurn[];
  onPreviewHtml: (html: string) => void;
  onCopy: (text: string) => void;
}

export const CodeView: React.FC<CodeViewProps> = ({ turns, onPreviewHtml, onCopy }) => {
  const blocks = React.useMemo(() => {
    const out: Array<{ lang: string; code: string; turnPrompt: string }> = [];
    const regex = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g;
    for (const turn of turns) {
      let match: RegExpExecArray | null;
      while ((match = regex.exec(turn.response || '')) !== null) {
        out.push({
          lang: (match[1] || 'text').toLowerCase(),
          code: match[2].replace(/\s+$/, ''),
          turnPrompt: turn.prompt,
        });
      }
    }
    return out;
  }, [turns]);

  if (!blocks.length) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white/85 p-10 text-center dark:border-slate-800 dark:bg-slate-900/80">
        <Code2 className="mb-3 h-8 w-8 text-cyan-500" />
        <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
          No Extracted Code Yet
        </h3>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Generate Kotlin, Jetpack Compose, HTML5, or media pipeline scripts in Chat to inspect, copy, download, or live-preview them here.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
          Extracted Code Blocks ({blocks.length})
        </h2>
      </div>
      {blocks.map((block, idx) => (
        <div key={idx}>
          <div className="mb-1 truncate text-xs text-slate-500 dark:text-slate-400">
            From: {block.turnPrompt}
          </div>
          <CodeBlockCard
            lang={block.lang}
            code={block.code}
            label={`${block.lang} #${idx + 1}`}
            onPreviewHtml={onPreviewHtml}
            onCopy={onCopy}
          />
        </div>
      ))}
    </div>
  );
};
