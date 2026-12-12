import React from 'react';
import { Check, Copy, Download, Eye } from 'lucide-react';

interface MarkdownRendererProps {
  content: string;
  onPreviewHtml?: (html: string) => void;
  onCopy?: (text: string) => void;
}

type Segment =
  | { type: 'text'; value: string }
  | { type: 'code'; lang: string; value: string };

function parseSegments(raw: string): Segment[] {
  const segments: Segment[] = [];
  const regex = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: raw.slice(lastIndex, match.index) });
    }
    segments.push({
      type: 'code',
      lang: (match[1] || 'text').toLowerCase(),
      value: match[2].replace(/\s+$/, ''),
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < raw.length) {
    segments.push({ type: 'text', value: raw.slice(lastIndex) });
  }
  return segments;
}

function isSafeHref(url: string): boolean {
  return /^(https?:\/\/|\/[a-zA-Z0-9_./?=&%-]*)/i.test(url.trim());
}

function renderInline(text: string): React.ReactNode[] {
  const tokens = text.split(
    /(`[^`\n]+`|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\((?:https?:\/\/|\/)[^\s)]+\)|https?:\/\/[^\s<)]+)/g
  );
  return tokens.map((tok, i) => {
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length >= 2) {
      return (
        <code
          key={i}
          className="rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[12px] text-sky-700 dark:border-slate-700 dark:bg-slate-800/90 dark:text-cyan-300"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length >= 4) {
      return (
        <strong key={i} className="font-semibold text-slate-900 dark:text-white">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    const mdLink = /^\[([^\]\n]+)\]\(((?:https?:\/\/|\/)[^\s)]+)\)$/.exec(tok);
    if (mdLink && isSafeHref(mdLink[2])) {
      const href = mdLink[2];
      const isRelative = href.startsWith('/');
      return (
        <a
          key={i}
          href={href}
          target={isRelative ? undefined : '_blank'}
          rel={isRelative ? undefined : 'noopener noreferrer'}
          download={href.endsWith('.apk') ? '' : undefined}
          className="font-medium text-cyan-600 underline decoration-cyan-500/40 underline-offset-2 hover:text-cyan-500 dark:text-cyan-400"
        >
          {mdLink[1]}
        </a>
      );
    }
    if (/^https?:\/\/[^\s<)]+$/.test(tok) && isSafeHref(tok)) {
      return (
        <a
          key={i}
          href={tok}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all font-medium text-cyan-600 underline decoration-cyan-500/40 underline-offset-2 hover:text-cyan-500 dark:text-cyan-400"
        >
          {tok}
        </a>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

function renderTextBlock(text: string, keyPrefix: string) {
  const blocks = text
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  return blocks.map((block, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (block.startsWith('### ')) {
      return (
        <h4 key={key} className="mt-3 mb-1.5 font-display text-sm font-bold text-slate-900 dark:text-white">
          {renderInline(block.slice(4))}
        </h4>
      );
    }
    if (block.startsWith('## ')) {
      return (
        <h3 key={key} className="mt-4 mb-2 font-display text-base font-bold text-slate-900 dark:text-white">
          {renderInline(block.slice(3))}
        </h3>
      );
    }
    if (block.startsWith('# ')) {
      return (
        <h2 key={key} className="mt-4 mb-2 font-display text-lg font-bold text-slate-900 dark:text-white">
          {renderInline(block.slice(2))}
        </h2>
      );
    }
    const lines = block.split('\n');
    if (lines.every((l) => /^[-*]\s+/.test(l.trim()))) {
      return (
        <ul key={key} className="my-2 list-disc space-y-1 pl-5 text-sm leading-relaxed">
          {lines.map((l, li) => (
            <li key={li}>{renderInline(l.trim().replace(/^[-*]\s+/, ''))}</li>
          ))}
        </ul>
      );
    }
    if (lines.every((l) => /^\d+\.\s+/.test(l.trim()))) {
      return (
        <ol key={key} className="my-2 list-decimal space-y-1 pl-5 text-sm leading-relaxed">
          {lines.map((l, li) => (
            <li key={li}>{renderInline(l.trim().replace(/^\d+\.\s+/, ''))}</li>
          ))}
        </ol>
      );
    }
    return (
      <p key={key} className="my-2 text-sm leading-relaxed">
        {lines.map((line, li) => (
          <React.Fragment key={li}>
            {li > 0 && <br />}
            {renderInline(line)}
          </React.Fragment>
        ))}
      </p>
    );
  });
}

export const CodeBlockCard: React.FC<{
  lang: string;
  code: string;
  label?: string;
  onPreviewHtml?: (html: string) => void;
  onCopy?: (text: string) => void;
}> = ({ lang, code, label, onPreviewHtml, onCopy }) => {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = () => {
    if (onCopy) {
      onCopy(code);
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleDownload = () => {
    const extMap: Record<string, string> = {
      html: 'html',
      kotlin: 'kt',
      kt: 'kt',
      xml: 'xml',
      typescript: 'ts',
      ts: 'ts',
      javascript: 'js',
      js: 'js',
      python: 'py',
      py: 'py',
      json: 'json',
      css: 'css',
      yaml: 'yml',
      yml: 'yml',
      bash: 'sh',
      sh: 'sh',
    };
    const ext = extMap[lang.toLowerCase()] || 'txt';
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bnx_export.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  };

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-slate-200 bg-[#080C17] text-slate-100 dark:border-slate-800">
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 bg-[#111829] px-3.5 py-2 text-xs text-slate-400">
        <span className="font-mono font-semibold uppercase tracking-wide text-cyan-300">
          {label || lang || 'code'}
        </span>
        <div className="flex items-center gap-1.5">
          {lang.toLowerCase() === 'html' && onPreviewHtml && (
            <button
              type="button"
              onClick={() => onPreviewHtml(code)}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 transition hover:bg-cyan-500/25"
            >
              <Eye className="h-3 w-3" />
              Preview
            </button>
          )}
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:border-slate-500"
            title="Download file"
          >
            <Download className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-cyan-400"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-slate-200">
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  onPreviewHtml,
  onCopy,
}) => {
  const segments = React.useMemo(() => parseSegments(content || ''), [content]);

  return (
    <div className="break-words text-slate-800 dark:text-slate-100">
      {segments.map((seg, i) =>
        seg.type === 'code' ? (
          <CodeBlockCard
            key={i}
            lang={seg.lang}
            code={seg.value}
            onPreviewHtml={onPreviewHtml}
            onCopy={onCopy}
          />
        ) : (
          <React.Fragment key={i}>{renderTextBlock(seg.value, `txt-${i}`)}</React.Fragment>
        )
      )}
    </div>
  );
};
