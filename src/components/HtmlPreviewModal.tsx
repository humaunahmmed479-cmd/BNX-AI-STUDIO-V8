import React from 'react';
import { Download, Smartphone, X } from 'lucide-react';

interface HtmlPreviewModalProps {
  html: string;
  onClose: () => void;
  onSendToApk: () => void;
}

export const HtmlPreviewModal: React.FC<HtmlPreviewModalProps> = ({
  html,
  onClose,
  onSendToApk,
}) => {
  const handleDownload = () => {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-3xl flex-col rounded-3xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Live App Preview
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              HTML
            </button>
            <button
              type="button"
              onClick={onSendToApk}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white"
            >
              <Smartphone className="h-3.5 w-3.5" />
              Package Android
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <iframe
          title="Live HTML Preview"
          srcDoc={html}
          sandbox="allow-scripts allow-forms allow-modals"
          className="h-[62vh] w-full rounded-2xl border border-slate-200 bg-white dark:border-slate-800"
        />
      </div>
    </div>
  );
};
