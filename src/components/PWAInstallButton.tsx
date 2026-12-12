import React, { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          compact
            ? 'inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 px-3 text-xs font-bold text-white shadow-sm hover:brightness-110'
            : 'inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-indigo-500 to-purple-600 px-4 text-xs font-bold text-white shadow-md hover:brightness-110'
        }
      >
        <Download className="h-3.5 w-3.5" />
        Install App
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={
          compact
            ? 'inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 text-xs font-bold text-cyan-600 dark:text-cyan-300'
            : 'inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 text-xs font-bold text-cyan-600 dark:text-cyan-300'
        }
      >
        <Smartphone className="h-3.5 w-3.5" />
        Install to Phone
      </button>

      {showGuide && (
        <div
          onClick={() => setShowGuide(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Install BNX AI STUDIO on Your Phone
            </h3>
            {isIOS ? (
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                1. Tap the <strong>Share</strong> button in Safari.<br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.<br />
                3. Launch directly with the BNX AI icon — no PC or cable needed.
              </p>
            ) : (
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                1. Open Chrome menu (<strong>⋮</strong>) at top right.<br />
                2. Tap <strong>Add to Home screen</strong> / <strong>Install app</strong>.<br />
                3. Chrome installs BNX AI STUDIO directly as a standalone phone app with its icon — no PC, USB cable, or GitHub needed.
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 min-h-[40px] w-full rounded-xl bg-cyan-600 text-xs font-bold text-white"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};
