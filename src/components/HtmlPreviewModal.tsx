import React, { useState } from 'react';
import {
  Bookmark,
  Columns2,
  Download,
  Maximize2,
  Minimize2,
  RefreshCw,
  Smartphone,
  X,
} from 'lucide-react';

interface HtmlPreviewModalProps {
  html: string;
  onClose: () => void;
  onSendToApk: () => void;
  onSaveProject?: (html: string) => void;
}

export const HtmlPreviewModal: React.FC<HtmlPreviewModalProps> = ({
  html,
  onClose,
  onSendToApk,
  onSaveProject,
}) => {
  const [viewMode, setViewMode] = useState<'preview' | 'split'>('preview');
  const [fullscreen, setFullscreen] = useState(false);
  const [liveCode, setLiveCode] = useState(html);
  const [frameKey, setFrameKey] = useState(0);

  const handleDownload = () => {
    const blob = new Blob([liveCode], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bnx_studio_app.html';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-2 backdrop-blur-sm sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex flex-col rounded-3xl border border-slate-200 bg-white p-3 shadow-2xl transition-all dark:border-slate-800 dark:bg-slate-900 sm:p-4 ${
          fullscreen
            ? 'h-[96vh] w-[98vw]'
            : viewMode === 'split'
            ? 'w-full max-w-6xl'
            : 'w-full max-w-4xl'
        }`}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white sm:text-base">
              Interactive Sandbox Preview
            </h3>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {liveCode.split(/\r?\n/).length} lines
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'preview' ? 'split' : 'preview'))}
              className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 text-xs font-semibold transition ${
                viewMode === 'split'
                  ? 'border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                  : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              {viewMode === 'split' ? 'Preview Only' : 'Split Code'}
            </button>

            <button
              type="button"
              onClick={() => setFrameKey((k) => k + 1)}
              className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-xl border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:border-cyan-500 dark:border-slate-700 dark:text-slate-200"
              title="Reload sandbox"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Run
            </button>

            <button
              type="button"
              onClick={() => setFullscreen((f) => !f)}
              className="flex h-[34px] w-[34px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:border-cyan-500 dark:border-slate-700 dark:text-slate-300"
              title={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            >
              {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>

            {onSaveProject && (
              <button
                type="button"
                onClick={() => onSaveProject(liveCode)}
                className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 text-xs font-bold text-emerald-700 dark:text-emerald-300"
              >
                <Bookmark className="h-3.5 w-3.5" />
                Save
              </button>
            )}

            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              HTML
            </button>

            <button
              type="button"
              onClick={onSendToApk}
              className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white hover:bg-indigo-500"
            >
              <Smartphone className="h-3.5 w-3.5" />
              Package Android
            </button>

            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          className={`grid flex-1 gap-3 ${
            viewMode === 'split' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {viewMode === 'split' && (
            <textarea
              value={liveCode}
              onChange={(e) => setLiveCode(e.target.value)}
              spellCheck={false}
              className={`w-full resize-none rounded-2xl border border-slate-200 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-200 outline-none focus:border-cyan-500 dark:border-slate-800 ${
                fullscreen ? 'h-[78vh]' : 'h-[62vh]'
              }`}
            />
          )}
          <iframe
            key={frameKey}
            title="Live HTML Preview"
            srcDoc={liveCode}
            sandbox="allow-scripts allow-forms allow-modals"
            className={`w-full rounded-2xl border border-slate-200 bg-white dark:border-slate-800 ${
              fullscreen ? 'h-[78vh]' : 'h-[62vh]'
            }`}
          />
        </div>
      </div>
    </div>
  );
};
