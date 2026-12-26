import React from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  Eye,
  FileCode2,
} from 'lucide-react';
import { bundleHtmlArtifacts, extractArtifactsFromMarkdown, type ExtractedArtifact } from '../lib/artifacts';

interface MarkdownRendererProps {
  content: string;
  isStreaming?: boolean;
  onPreviewHtml?: (html: string) => void;
  onCopy?: (text: string) => void;
  onSaveProject?: () => void;
}

type Segment =
  | { type: 'text'; value: string }
  | { type: 'code'; artifact: ExtractedArtifact };

function parseSegments(raw: string): { segments: Segment[]; artifacts: ExtractedArtifact[] } {
  const segments: Segment[] = [];
  const artifacts = extractArtifactsFromMarkdown(raw);
  const regex = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let artIdx = 0;

  while ((match = regex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: raw.slice(lastIndex, match.index) });
    }
    const matchedArt = artifacts[artIdx] || {
      id: `art_fallback_${artIdx}`,
      filename: `snippet.${(match[1] || 'txt').toLowerCase()}`,
      lang: (match[1] || 'text').toLowerCase(),
      code: match[2].replace(/\s+$/, ''),
      lineCount: match[2].split(/\r?\n/).length,
    };
    segments.push({
      type: 'code',
      artifact: matchedArt,
    });
    artIdx += 1;
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < raw.length) {
    segments.push({ type: 'text', value: raw.slice(lastIndex) });
  }
  return { segments, artifacts };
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

const TOKEN_REGEX =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*|<!--[\s\S]*?-->|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|<\/?[a-zA-Z][a-zA-Z0-9-]*|\b(?:const|let|var|function|return|import|export|from|default|interface|type|class|extends|implements|fun|val|package|object|private|public|override|suspend|async|await|if|else|for|while|switch|case|break|try|catch|finally|throw|new|def|elif|True|False|None|true|false|null|undefined|this|super|void|int|float|double|string|boolean|bool)\b|\b\d+(?:\.\d+)?\b)/g;

function highlightCodeSafe(code: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;
  TOKEN_REGEX.lastIndex = 0;

  while ((match = TOKEN_REGEX.exec(code)) !== null) {
    if (match.index > lastIndex) {
      out.push(<React.Fragment key={keyIdx++}>{code.slice(lastIndex, match.index)}</React.Fragment>);
    }
    const tok = match[0];
    let cls = 'text-slate-200';
    if (tok.startsWith('//') || tok.startsWith('/*') || tok.startsWith('<!--') || tok.startsWith('#')) {
      cls = 'text-slate-500 italic';
    } else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith('`')) {
      cls = 'text-emerald-300';
    } else if (tok.startsWith('<')) {
      cls = 'text-cyan-300';
    } else if (/^\d/.test(tok)) {
      cls = 'text-amber-300';
    } else {
      cls = 'text-fuchsia-300 font-medium';
    }
    out.push(
      <span key={keyIdx++} className={cls}>
        {tok}
      </span>
    );
    lastIndex = TOKEN_REGEX.lastIndex;
    if (keyIdx > 1800) {
      out.push(<React.Fragment key={keyIdx++}>{code.slice(lastIndex)}</React.Fragment>);
      return out;
    }
  }
  if (lastIndex < code.length) {
    out.push(<React.Fragment key={keyIdx++}>{code.slice(lastIndex)}</React.Fragment>);
  }
  return out;
}

export const CodeBlockCard: React.FC<{
  lang: string;
  code: string;
  label?: string;
  filename?: string;
  lineCount?: number;
  bundledHtml?: string | null;
  defaultCollapsed?: boolean;
  isStreaming?: boolean;
  onPreviewHtml?: (html: string) => void;
  onCopy?: (text: string) => void;
  onSaveProject?: () => void;
}> = ({
  lang,
  code,
  label,
  filename,
  lineCount,
  bundledHtml,
  defaultCollapsed,
  isStreaming = false,
  onPreviewHtml,
  onCopy,
  onSaveProject,
}) => {
  const totalLines = lineCount ?? (code ? code.split(/\r?\n/).length : 0);
  const shouldStartCollapsed =
    typeof defaultCollapsed === 'boolean' ? defaultCollapsed : totalLines > 18;

  const [collapsed, setCollapsed] = React.useState(isStreaming ? false : shouldStartCollapsed);
  const [copied, setCopied] = React.useState(false);

  const displayFilename = filename || label || lang || 'code';
  const canPreview =
    Boolean(onPreviewHtml) &&
    (lang.toLowerCase() === 'html' ||
      lang.toLowerCase() === 'htm' ||
      Boolean(bundledHtml));

  const highlighted = React.useMemo(() => {
    if (code.length > 14000) return code;
    return highlightCodeSafe(code);
  }, [code]);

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
    a.download = filename && filename.includes('.') ? filename.split('/').pop()! : `bnx_export.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  };

  return (
    <div
      className={`my-2.5 overflow-hidden rounded-2xl border bg-[#070B16] text-slate-100 transition-all duration-300 ${
        isStreaming
          ? 'bnx-deepseek-streaming border-cyan-400/70'
          : 'border-slate-200 dark:border-purple-500/25'
      }`}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-gradient-to-r from-[#11182c] via-[#15152e] to-[#0f172a] px-3.5 py-2 text-xs text-slate-400 ${
          isStreaming ? 'bnx-matrix-stream-bar' : ''
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <FileCode2 className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
          <span className="truncate font-mono font-semibold text-cyan-300">
            {displayFilename}
          </span>
          <span className="shrink-0 font-mono text-[10px] uppercase text-slate-400 tabular-nums">
            {lang || 'code'} · {totalLines}L
          </span>
          {isStreaming && (
            <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] font-bold text-purple-300">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
              Streaming
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {canPreview && onPreviewHtml && (
            <button
              type="button"
              onClick={() => onPreviewHtml(bundledHtml || code)}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-cyan-400/50 bg-gradient-to-r from-cyan-500/20 to-purple-500/20 px-2.5 py-1 text-[11px] font-bold text-cyan-200 transition hover:brightness-125"
            >
              <Eye className="h-3 w-3" />
              Preview (PBV)
            </button>
          )}
          {onSaveProject && (
            <button
              type="button"
              onClick={onSaveProject}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-2 py-1 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
            >
              <Bookmark className="h-3 w-3" />
              Save
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-cyan-400"
          >
            {collapsed ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
            {collapsed ? 'Show' : 'Hide'}
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-800/80 px-2 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-cyan-400"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:border-slate-500"
            title="Download file"
          >
            <Download className="h-3 w-3" />
          </button>
        </div>
      </div>

      {collapsed ? (
        <div
          onClick={() => setCollapsed(false)}
          className="flex cursor-pointer items-center justify-between px-3.5 py-2 text-[11px] text-slate-400 transition hover:bg-slate-900/70"
        >
          <span className="truncate font-mono text-slate-400">
            {code.split(/\r?\n/).slice(0, 2).join(' ').slice(0, 96) || 'Collapsed artifact'}
          </span>
          <span className="ml-2 shrink-0 text-cyan-400">Expand ({totalLines}L)</span>
        </div>
      ) : (
        <pre className="max-h-[440px] overflow-auto p-3.5 font-mono text-xs leading-relaxed text-slate-200">
          <code>
            {highlighted}
            {isStreaming && <span className="bnx-stream-cursor" aria-hidden="true" />}
          </code>
        </pre>
      )}
    </div>
  );
};

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  isStreaming = false,
  onPreviewHtml,
  onCopy,
  onSaveProject,
}) => {
  const { segments, artifacts } = React.useMemo(
    () => parseSegments(content || ''),
    [content]
  );

  const bundledHtml = React.useMemo(
    () => bundleHtmlArtifacts(artifacts),
    [artifacts]
  );

  return (
    <div className="break-words text-slate-800 dark:text-slate-100">
      {artifacts.length > 1 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-purple-500/35 bg-gradient-to-r from-cyan-500/10 to-purple-500/10 px-3.5 py-2 text-xs">
          <div className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
            <Code2 className="h-4 w-4 text-cyan-400" />
            <span>
              App Bundle · {artifacts.length} files (
              {artifacts.map((a) => a.filename.split('/').pop()).slice(0, 3).join(', ')}
              {artifacts.length > 3 ? ` +${artifacts.length - 3}` : ''})
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {bundledHtml && onPreviewHtml && (
              <button
                type="button"
                onClick={() => onPreviewHtml(bundledHtml)}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-gradient-to-r from-cyan-500 to-purple-600 px-2.5 py-1 text-[11px] font-bold text-white hover:brightness-110"
              >
                <Eye className="h-3 w-3" />
                Preview (PBV)
              </button>
            )}
            {onSaveProject && (
              <button
                type="button"
                onClick={onSaveProject}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300"
              >
                <Bookmark className="h-3 w-3" />
                Save Project
              </button>
            )}
          </div>
        </div>
      )}

      {segments.map((seg, i) =>
        seg.type === 'code' ? (
          <CodeBlockCard
            key={seg.artifact.id || i}
            lang={seg.artifact.lang}
            code={seg.artifact.code}
            filename={seg.artifact.filename}
            lineCount={seg.artifact.lineCount}
            isStreaming={isStreaming && i === segments.length - 1}
            bundledHtml={
              seg.artifact.lang === 'html' ||
              seg.artifact.lang === 'css' ||
              seg.artifact.lang === 'js' ||
              seg.artifact.lang === 'javascript'
                ? bundledHtml
                : null
            }
            defaultCollapsed={isStreaming ? false : seg.artifact.lineCount > 18}
            onPreviewHtml={onPreviewHtml}
            onCopy={onCopy}
            onSaveProject={onSaveProject}
          />
        ) : (
          <React.Fragment key={i}>
            {renderTextBlock(seg.value, `txt-${i}`)}
          </React.Fragment>
        )
      )}
      {isStreaming && segments.length > 0 && segments[segments.length - 1]?.type === 'text' && (
        <span className="bnx-stream-cursor" aria-hidden="true" />
      )}
    </div>
  );
};
