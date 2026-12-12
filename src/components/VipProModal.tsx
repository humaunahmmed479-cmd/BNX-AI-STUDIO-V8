import React, { useState } from 'react';
import { Crown, X } from 'lucide-react';

interface VipProModalProps {
  onClose: () => void;
  onRedeem: (code: string) => Promise<void>;
  onRequestVip: () => void;
}

export const VipProModal: React.FC<VipProModalProps> = ({
  onClose,
  onRedeem,
  onRequestVip,
}) => {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const handleRedeem = async () => {
    setBusy(true);
    try {
      await onRedeem(code);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-violet-500/35 bg-white p-5 shadow-2xl dark:bg-slate-900"
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-tr from-cyan-400 via-purple-500 to-pink-500 text-white">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                BNX AI PRO — VIP Access
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Unlock Turbo XHigh Thinking &amp; 500+ Daily Quota
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="font-bold text-slate-900 dark:text-white">Turbo XHigh</div>
            <div className="text-slate-500 dark:text-slate-400">Maximum reasoning depth</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="font-bold text-slate-900 dark:text-white">500+ Daily Quota</div>
            <div className="text-slate-500 dark:text-slate-400">5x daily studio cap</div>
          </div>
        </div>

        <label className="mt-4 block text-xs text-slate-500 dark:text-slate-400">
          VIP Passcode (Starter code: <strong className="font-mono text-slate-800 dark:text-slate-200">BNX-PRO-2026</strong>)
        </label>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Enter VIP passcode"
          className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleRedeem}
            className="min-h-[42px] flex-1 rounded-xl bg-gradient-to-r from-cyan-500 via-purple-500 to-pink-500 text-xs font-bold text-white"
          >
            Unlock PRO Now
          </button>
          <button
            type="button"
            onClick={onRequestVip}
            className="min-h-[42px] rounded-xl border border-slate-300 px-3.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
          >
            Request VIP
          </button>
        </div>
      </div>
    </div>
  );
};
