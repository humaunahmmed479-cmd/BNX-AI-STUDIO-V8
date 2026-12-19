import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Columns2,
  Download,
  Globe,
  Loader2,
  Maximize2,
  Minimize2,
  Monitor,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { embedWatermarkInHtml } from '../lib/watermark';
import type { DeployTargetPayload } from './DeployChoiceModal';

interface HtmlPreviewModalProps {
  html: string;
  onClose: () => void;
  onSendToApk: (editedHtml?: string) => void;
  onSaveProject?: (html: string) => void;
  onDeployNetlify?: (html: string) => void;
  onRequestDeploy?: (target: DeployTargetPayload) => void;
  onToast?: (msg: string) => void;
}

export const HtmlPreviewModal: React.FC<HtmlPreviewModalProps> = ({
  html,
  onClose,
  onSendToApk,
  onSaveProject,
  onDeployNetlify,
  onRequestDeploy,
  onToast,
}) => {
  const [viewMode, setViewMode] = useState<'preview' | 'split'>('preview');
  const [deviceView, setDeviceView] = useState<'desktop' | 'mobile'>('desktop');
  const [renderMode, setRenderMode] = useState<'srcdoc' | 'blob'>('srcdoc');
  const [fullscreen, setFullscreen] = useState(false);
  const [liveCode, setLiveCode] = useState(html);
  const [frameKey, setFrameKey] = useState(0);
  const [protecting, setProtecting] = useState(false);
  const [highSecurityNotice, setHighSecurityNotice] = useState<string>('');

  const isAlreadyShielded = useMemo(
    () => /data-bnx-shield="v2"/i.test(liveCode) || Boolean(highSecurityNotice),
    [liveCode, highSecurityNotice]
  );

  const safeSrcDoc = useMemo(() => {
    const trimmed = liveCode.trim();
    if (!trimmed) {
      return '<!doctype html><html><body style="font-family:sans-serif;padding:24px;color:#334155"><h3>Empty HTML Snippet</h3><p>Switch to Split Code to write or paste HTML.</p></body></html>';
    }
    if (/data-bnx-shield="v2"/i.test(trimmed)) {
      return trimmed;
    }
    const baseDoc =
      /<html[\s>]/i.test(trimmed) || /<!doctype\s+html/i.test(trimmed)
        ? trimmed
        : `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:16px;font-family:system-ui,-apple-system,sans-serif;background:#ffffff;color:#0f172a;">${trimmed}</body></html>`;
    return embedWatermarkInHtml(baseDoc, {
      enabled: true,
      text: 'BNX AI STUDIO',
      opacity: 0.24,
      lockTamper: true,
    });
  }, [liveCode]);

  const blobUrl = useMemo(() => {
    if (renderMode !== 'blob') return '';
    const blob = new Blob([safeSrcDoc], { type: 'text/html;charset=utf-8' });
    return URL.createObjectURL(blob);
  }, [renderMode, safeSrcDoc]);

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  const handleDownload = () => {
    const output = /data-bnx-shield="v2"/i.test(liveCode) ? liveCode : safeSrcDoc;
    const blob = new Blob([output], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = /data-bnx-shield="v2"/i.test(liveCode)
      ? 'bnx_studio_protected.html'
      : 'bnx_studio_app.html';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  };

  const handleApplyHighSecurity = async () => {
    if (protecting || !liveCode.trim()) return;
    setProtecting(true);
    try {
      const res = await fetch('/api/security/protect-html', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ html: safeSrcDoc, watermarkText: 'BNX AI STUDIO' }),
      });
      const data = await res.json();
      if (!res.ok || !data.protectedHtml) {
        throw new Error(data.error || 'High-level protection failed');
      }
      setLiveCode(data.protectedHtml);
      setHighSecurityNotice(
        data.notice ||
          'High-Level HTML Security সক্রিয় হয়েছে: ওয়াটারমার্ক ও কোড এনক্রিপশন স্থায়ীভাবে লক করা হয়েছে। সাধারণ HTML ভিউয়ার অ্যাপে এটি নাও চলতে পারে — পূর্ণাঙ্গ ব্রাউজার বা APK কন্টেইনারে রান করুন।'
      );
      setFrameKey((k) => k + 1);
      onToast?.('হাই-লেভেল HTML সিকিউরিটি এনক্রিপশন সফলভাবে যুক্ত হয়েছে');
    } catch (err: unknown) {
      onToast?.(err instanceof Error ? err.message : 'HTML প্রটেকশন ব্যর্থ হয়েছে');
    } finally {
      setProtecting(false);
    }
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
            : 'w-full max-w-5xl'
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
              onClick={() => setDeviceView((d) => (d === 'desktop' ? 'mobile' : 'desktop'))}
              className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 text-xs font-semibold transition ${
                deviceView === 'mobile'
                  ? 'border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                  : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'
              }`}
              title="Toggle Mobile / Desktop Viewport"
            >
              {deviceView === 'mobile' ? (
                <>
                  <Smartphone className="h-3.5 w-3.5" />
                  Mobile View
                </>
              ) : (
                <>
                  <Monitor className="h-3.5 w-3.5" />
                  Desktop View
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setRenderMode((r) => (r === 'srcdoc' ? 'blob' : 'srcdoc'))}
              className={`inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-xl border px-2.5 text-xs font-semibold transition ${
                renderMode === 'blob'
                  ? 'border-teal-500 bg-teal-500/15 text-teal-600 dark:text-teal-300'
                  : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'
              }`}
              title="Toggle srcDoc / Blob URL engine"
            >
              <Globe className="h-3.5 w-3.5" />
              {renderMode === 'blob' ? 'Blob URL' : 'srcDoc'}
            </button>

            <button
              type="button"
              onClick={() => setFrameKey((k) => k + 1)}
              className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-xl border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:border-cyan-500 dark:border-slate-700 dark:text-slate-200"
              title="Reload sandbox"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reload
            </button>

            <button
              type="button"
              disabled={protecting}
              onClick={() => void handleApplyHighSecurity()}
              className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-bold transition ${
                isAlreadyShielded
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'border-rose-500/45 bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 dark:text-rose-300'
              }`}
              title="Encrypt & Obfuscate HTML with anti-tamper watermark"
            >
              {protecting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              {isAlreadyShielded ? 'High Security Active' : 'High Security Lock'}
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
                onClick={() => onSaveProject(safeSrcDoc)}
                className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 text-xs font-bold text-emerald-700 dark:text-emerald-300"
              >
                <Bookmark className="h-3.5 w-3.5" />
                Save
              </button>
            )}

            {(onRequestDeploy || onDeployNetlify) && (
              <button
                type="button"
                onClick={() => {
                  if (onRequestDeploy) {
                    onRequestDeploy({
                      title: 'HTML Sandbox App',
                      html: safeSrcDoc,
                      files: { 'index.html': safeSrcDoc },
                    });
                  } else {
                    onDeployNetlify?.(safeSrcDoc);
                  }
                }}
                className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-teal-500/40 bg-teal-500/10 px-3 text-xs font-bold text-teal-700 dark:text-teal-300"
              >
                <Rocket className="h-3.5 w-3.5" />
                Deploy Live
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
              onClick={() => onSendToApk(safeSrcDoc)}
              className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 px-3 text-xs font-bold text-white hover:brightness-110"
            >
              <Smartphone className="h-3.5 w-3.5" />
              Build APK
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

        {isAlreadyShielded && (
          <div className="mb-3 flex items-start gap-2.5 rounded-2xl border border-amber-500/45 bg-amber-500/12 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <div className="space-y-0.5 leading-relaxed">
              <div className="font-bold">
                High-Level HTML Code Protection Active (BNX AI STUDIO Shield v2)
              </div>
              <p>
                {highSecurityNotice ||
                  '১. ওয়াটারমার্ক ও সুরক্ষা কোড স্থায়ীভাবে এনক্রিপ্টেড ও সেল্ফ-হিলিং করা হয়েছে — সাধারণ ক্র্যাকার সহজে রিমুভ বা কপি করতে পারবে না। ২. যেহেতু HTML/JS এনক্রিপ্টেড ও অবফাস্কেটেড, তাই সাধারণ বা বেসিক HTML Viewer অ্যাপে এটি প্রিভিউ/রান নাও হতে পারে; সর্বদা পূর্ণাঙ্গ আধুনিক ব্রাউজার (Chrome/WebView) অথবা APK বিল্ডে টেস্ট করুন।'}
              </p>
            </div>
          </div>
        )}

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
                fullscreen ? 'h-[74vh]' : 'h-[58vh]'
              }`}
            />
          )}
          <div className="flex w-full items-center justify-center rounded-2xl border border-slate-200 bg-slate-100/80 p-1.5 dark:border-slate-800 dark:bg-slate-950/60">
            <iframe
              key={`${frameKey}-${renderMode}`}
              title="Live HTML Preview"
              src={renderMode === 'blob' && blobUrl ? blobUrl : undefined}
              srcDoc={renderMode === 'srcdoc' ? safeSrcDoc : undefined}
              sandbox="allow-scripts allow-forms allow-modals allow-same-origin"
              className={`rounded-xl border border-slate-200 bg-white transition-all dark:border-slate-800 ${
                deviceView === 'mobile'
                  ? 'mx-auto w-full max-w-[390px] shadow-2xl ring-4 ring-slate-900/20 dark:ring-white/10'
                  : 'w-full'
              } ${fullscreen ? 'h-[72vh]' : 'h-[56vh]'}`}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
