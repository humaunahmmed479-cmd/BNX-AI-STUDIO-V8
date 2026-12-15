import React, { useEffect, useState } from 'react';
import { KeyRound, Lock, LogOut, ShieldAlert, ShieldCheck, Unlock } from 'lucide-react';

interface PinLockOverlayProps {
  open: boolean;
  userEmail?: string;
  onUnlocked: () => void;
  onSignOut?: () => void;
}

export const PinLockOverlay: React.FC<PinLockOverlayProps> = ({
  open,
  userEmail,
  onUnlocked,
  onSignOut,
}) => {
  const [mode, setMode] = useState<'pin' | 'recovery'>('pin');
  const [pin, setPin] = useState('');
  const [securityCode, setSecurityCode] = useState('');
  const [newPin, setNewPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lockoutSec, setLockoutSec] = useState(0);

  useEffect(() => {
    if (!open) {
      setPin('');
      setSecurityCode('');
      setNewPin('');
      setErrorMsg(null);
      setLockoutSec(0);
      setMode('pin');
    }
  }, [open]);

  useEffect(() => {
    if (lockoutSec <= 0) return;
    const t = window.setInterval(() => {
      setLockoutSec((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [lockoutSec]);

  if (!open) return null;

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pin.trim();
    if (!clean) {
      setErrorMsg('আপনার ৪–১৬ অক্ষরের সিকিউরিটি পিন লিখুন।');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/security/pin-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: clean }),
      });
      const data = await res.json();
      if (data.valid) {
        onUnlocked();
        return;
      }
      if (data.lockedOut && typeof data.retryAfterSec === 'number') {
        setLockoutSec(data.retryAfterSec);
      }
      setErrorMsg(data.message || 'ভুল পিন — আবার চেষ্টা করুন।');
    } catch {
      setErrorMsg('সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে।');
    } finally {
      setBusy(false);
    }
  };

  const handleRecoveryUnlockOrReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = securityCode.trim().toUpperCase();
    if (!cleanCode) {
      setErrorMsg('আপনার BNX-SEC-... Security Code প্রদান করুন।');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      if (newPin.trim()) {
        if (!/^[a-zA-Z0-9]{4,16}$/.test(newPin.trim())) {
          setErrorMsg('নতুন পিন অবশ্যই ৪ থেকে ১৬ অক্ষরের হতে হবে।');
          setBusy(false);
          return;
        }
        const res = await fetch('/api/security/pin-reset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            securityCode: cleanCode,
            action: 'reset',
            newPin: newPin.trim(),
            encryptPin: true,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          setErrorMsg(data.error || 'Security Code দিয়ে পিন রিসেট ব্যর্থ হয়েছে।');
          return;
        }
        onUnlocked();
        return;
      }

      const res = await fetch('/api/security/pin-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ securityCode: cleanCode }),
      });
      const data = await res.json();
      if (data.valid) {
        onUnlocked();
        return;
      }
      setErrorMsg(data.message || 'Security Code সঠিক নয়।');
    } catch {
      setErrorMsg('সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[#060913]/95 backdrop-blur-2xl p-4">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#0d1426] p-6 shadow-2xl text-white">
        <div className="flex flex-col items-center text-center mb-5">
          <div className="w-14 h-14 rounded-2xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center mb-3">
            <Lock className="w-7 h-7 text-indigo-400" />
          </div>
          <h2 className="text-lg font-bold tracking-tight">BNX AI Studio সুরক্ষিত লক</h2>
          <p className="text-xs text-slate-400 mt-1">
            {userEmail ? `${userEmail} • ` : ''}অ্যাপ ব্যবহার করতে সিকিউরিটি পিন দিন
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white/5 p-1 mb-4 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode('pin');
              setErrorMsg(null);
            }}
            className={`py-2 rounded-lg transition ${
              mode === 'pin' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            PIN দিয়ে আনলক
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('recovery');
              setErrorMsg(null);
            }}
            className={`py-2 rounded-lg transition ${
              mode === 'recovery' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            Security Code রিকভারি
          </button>
        </div>

        {errorMsg && (
          <div className="mb-4 flex items-start gap-2 rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2.5 text-xs text-rose-200">
            <ShieldAlert className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {mode === 'pin' ? (
          <form onSubmit={handleVerifyPin} className="space-y-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">
                সিকিউরিটি পিন (৪–১৬ অক্ষর)
              </label>
              <input
                type="password"
                autoFocus
                autoComplete="current-password"
                value={pin}
                disabled={busy || lockoutSec > 0}
                onChange={(e) => setPin(e.target.value)}
                placeholder="••••••"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-4 py-3 text-center text-lg tracking-[0.35em] text-white placeholder:text-slate-600 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
              />
            </div>

            <button
              type="submit"
              disabled={busy || lockoutSec > 0}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3 text-sm font-bold text-white shadow-lg hover:opacity-95 disabled:opacity-50"
            >
              <Unlock className="w-4 h-4" />
              <span>
                {lockoutSec > 0 ? `অপেক্ষা করুন (${lockoutSec}s)` : busy ? 'যাচাই হচ্ছে...' : 'আনলক করুন'}
              </span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleRecoveryUnlockOrReset} className="space-y-3.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                Master Security Code
              </label>
              <input
                type="text"
                value={securityCode}
                onChange={(e) => setSecurityCode(e.target.value)}
                placeholder="BNX-SEC-XXXX-XXXX"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm font-mono uppercase text-white placeholder:text-slate-600 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                নতুন পিন সেট করুন (ঐচ্ছিক — খালি রাখলে শুধু আনলক হবে)
              </label>
              <input
                type="password"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                placeholder="নতুন ৪–১৬ অক্ষরের পিন"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-lg hover:bg-emerald-500 disabled:opacity-50"
            >
              <KeyRound className="w-4 h-4" />
              <span>{busy ? 'প্রক্রিয়া চলছে...' : newPin.trim() ? 'রিসেট ও আনলক করুন' : 'কোড দিয়ে আনলক করুন'}</span>
            </button>
          </form>
        )}

        <div className="mt-5 pt-4 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Server Vault Verified
          </span>
          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>অ্যাকাউন্ট পরিবর্তন</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
