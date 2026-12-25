import React, { useState } from 'react';
import { ChevronRight, Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import { BnxBrandAtom } from './ProcessingCoreOrb';
import { isDisposableEmail } from '../lib/security';

interface LoginScreenProps {
  remember: boolean;
  onToggleRemember: () => void;
  onGoogleLogin: () => Promise<void>;
  onSubmit: (mode: 'login' | 'register', email: string, password: string) => Promise<void>;
  onForgotPassword: (email: string) => Promise<string>;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  remember,
  onToggleRemember,
  onGoogleLogin,
  onSubmit,
  onForgotPassword,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showRecoveryPanel, setShowRecoveryPanel] = useState(false);
  const [recoveryAltEmail, setRecoveryAltEmail] = useState('');
  const [msg, setMsg] = useState<{ text: string; type: 'err' | 'ok' | '' }>({ text: '', type: '' });

  const handleGoogle = async () => {
    setBusy(true);
    setMsg({ text: '', type: '' });
    try {
      await onGoogleLogin();
    } catch (err: unknown) {
      const text = err instanceof Error ? err.message : 'Google sign-in failed.';
      setMsg({ text, type: 'err' });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setMsg({ text: 'Please enter a valid email address.', type: 'err' });
      return;
    }
    if (isDisposableEmail(cleanEmail)) {
      setMsg({
        text: 'Disposable বা অস্থায়ী ইমেইল (Temp-Mail / Mailinator ইত্যাদি) অনুমোদিত নয়। অনুগ্রহ করে আসল Gmail বা স্থায়ী ইমেইল ব্যবহার করুন।',
        type: 'err',
      });
      return;
    }
    if (password.length < 6) {
      setMsg({ text: 'Password must be at least 6 characters.', type: 'err' });
      return;
    }
    if (mode === 'register' && password !== confirm) {
      setMsg({ text: 'Passwords do not match.', type: 'err' });
      return;
    }
    setBusy(true);
    setMsg({ text: '', type: '' });
    try {
      await onSubmit(mode, cleanEmail, password);
    } catch (err: unknown) {
      const text = err instanceof Error ? err.message : 'Authentication failed.';
      setMsg({ text, type: 'err' });
    } finally {
      setBusy(false);
    }
  };

  const handleForgot = () => {
    setMsg({ text: '', type: '' });
    setShowRecoveryPanel((prev) => !prev);
  };

  const handleSendResetToEmail = async (targetEmail: string) => {
    const cleanEmail = targetEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setMsg({ text: 'আগে একটি সঠিক ইমেইল ঠিকানা লিখুন।', type: 'err' });
      return;
    }
    if (isDisposableEmail(cleanEmail)) {
      setMsg({
        text: 'Disposable বা অস্থায়ী ইমেইল রিকভারির জন্য ব্যবহার করা যাবে না।',
        type: 'err',
      });
      return;
    }
    setBusy(true);
    setMsg({ text: '', type: '' });
    try {
      const status = await onForgotPassword(cleanEmail);
      setMsg({ text: status, type: 'ok' });
    } catch (err: unknown) {
      const text =
        err instanceof Error ? err.message : 'পাসওয়ার্ড রিসেট ইমেইল পাঠানো যায়নি।';
      setMsg({ text, type: 'err' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-center overflow-y-auto bg-[#070B14] px-4 py-8 text-slate-100 bg-circuit-grid">
      {/* Ambient radial lighting */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 12%, rgba(56, 189, 248, 0.2), rgba(139, 92, 246, 0.1) 36%, transparent 70%)',
        }}
      />

      {/* Brand Hero */}
      <div className="relative z-10 mb-6 flex flex-col items-center text-center">
        <div className="flex items-center gap-3.5">
          <img
            src="./app-icon.jpg"
            alt="BNX AI STUDIO icon"
            className="h-14 w-14 rounded-2xl border border-cyan-400/50 object-cover shadow-[0_0_24px_rgba(34,211,238,0.4)] animate-float-orb"
          />
          <div className="text-left">
            <h1 className="font-display text-4xl font-black leading-none tracking-[0.12em] bg-gradient-to-r from-cyan-300 via-indigo-300 to-fuchsia-300 bg-clip-text text-transparent">
              BNX
            </h1>
            <div className="font-display mt-0.5 text-lg font-extrabold tracking-[0.22em] text-slate-100">
              AI STUDIO
            </div>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <span className="h-[1px] w-4 bg-cyan-400/50" />
          <span className="rounded-md border border-cyan-400/40 bg-slate-900/75 px-3.5 py-1 text-[11px] font-semibold tracking-[0.22em] text-cyan-300 uppercase">
            Android App Studio
          </span>
          <span className="h-[1px] w-4 bg-cyan-400/50" />
        </div>
      </div>

      {/* Glassmorphic Auth Card */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="relative z-10 w-full max-w-[400px] rounded-[26px] border border-cyan-400/25 bg-[#10182E]/80 p-6 shadow-[0_24px_60px_rgba(0,0,0,0.65)] backdrop-blur-xl"
      >
        <button
          type="button"
          disabled={busy}
          onClick={handleGoogle}
          className="mb-4 flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-2xl border border-cyan-400/40 bg-white/10 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-white/15 disabled:opacity-60"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-xs font-black text-slate-900">
            G
          </span>
          <span>Continue with Google (Firebase)</span>
        </button>

        <div className="mb-4 flex items-center gap-2 text-[11px] text-slate-400">
          <span className="h-px flex-1 bg-white/10" />
          <span>or Email Access</span>
          <span className="h-px flex-1 bg-white/10" />
        </div>

        {/* Mode Switcher */}
        <div className="relative grid grid-cols-2 rounded-2xl border border-white/10 bg-white/[0.06] p-1">
          <div
            className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-xl bg-gradient-to-r from-cyan-400 via-purple-500 to-pink-500 shadow-lg shadow-cyan-500/20 transition-transform duration-300 ${
              mode === 'register' ? 'translate-x-full' : 'translate-x-0'
            }`}
          />
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setMsg({ text: '', type: '' });
            }}
            className={`relative z-10 min-h-[42px] rounded-xl text-sm font-bold transition-colors ${
              mode === 'login' ? 'text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setMsg({ text: '', type: '' });
            }}
            className={`relative z-10 min-h-[42px] rounded-xl text-sm font-bold transition-colors ${
              mode === 'register' ? 'text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Register
          </button>
        </div>

        {/* Email Field */}
        <label htmlFor="bnx-email" className="mt-4 mb-1.5 block text-xs font-semibold text-slate-200">
          Email Address
        </label>
        <div className="relative">
          <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-cyan-300/80" />
          <input
            id="bnx-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter your email"
            className="w-full rounded-xl border border-slate-400/25 bg-white/[0.06] py-3 pr-4 pl-10 text-sm text-white placeholder-slate-400 outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20"
          />
        </div>

        {/* Password Field */}
        <label htmlFor="bnx-pass" className="mt-3.5 mb-1.5 block text-xs font-semibold text-slate-200">
          Password
        </label>
        <div className="relative">
          <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-violet-300/85" />
          <input
            id="bnx-pass"
            type={showPass ? 'text' : 'password'}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            className="w-full rounded-xl border border-slate-400/25 bg-white/[0.06] py-3 pr-11 pl-10 text-sm text-white placeholder-slate-400 outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20"
          />
          <button
            type="button"
            onClick={() => setShowPass((v) => !v)}
            aria-label={showPass ? 'Hide password' : 'Show password'}
            className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10"
          >
            {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>

        {/* Confirm Password on Register */}
        {mode === 'register' && (
          <div>
            <label htmlFor="bnx-conf" className="mt-3.5 mb-1.5 block text-xs font-semibold text-slate-200">
              Confirm Password
            </label>
            <div className="relative">
              <ShieldCheck className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-cyan-300/85" />
              <input
                id="bnx-conf"
                type={showPass ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Confirm password"
                className="w-full rounded-xl border border-slate-400/25 bg-white/[0.06] py-3 pr-4 pl-10 text-sm text-white placeholder-slate-400 outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20"
              />
            </div>
          </div>
        )}

        {/* Remember + Forgot */}
        <div className="mt-4 flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={onToggleRemember}
            className="inline-flex min-h-[36px] items-center gap-2 text-slate-300"
          >
            <span
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                remember ? 'bg-gradient-to-r from-cyan-400 to-purple-500' : 'bg-white/15'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                  remember ? 'translate-x-4.5' : 'translate-x-1'
                }`}
              />
            </span>
            <span>Remember me</span>
          </button>

          <button
            type="button"
            onClick={handleForgot}
            className="min-h-[36px] font-semibold text-cyan-300 hover:text-cyan-200"
          >
            {showRecoveryPanel ? 'Close Recovery' : 'Forgot Password?'}
          </button>
        </div>

        {showRecoveryPanel && (
          <div className="mt-3 space-y-2.5 rounded-2xl border border-cyan-400/35 bg-slate-950/75 p-3.5 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-cyan-300">
              <ShieldCheck className="h-4 w-4" />
              Account Recovery Options
            </div>
            <p className="text-[11px] leading-relaxed text-slate-300">
              আপনার ভেরিফায়েড রিকভারি মাধ্যম বেছে নিন:
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSendResetToEmail(email)}
              className="flex w-full items-center justify-between rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-3 py-2 text-left text-[11px] font-semibold text-cyan-100 transition hover:bg-cyan-500/20 disabled:opacity-50"
            >
              <span>1. Primary Gmail Reset Link</span>
              <span className="font-mono text-[10px] text-cyan-300">Send Link</span>
            </button>
            <div className="space-y-1.5 rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <div className="text-[11px] font-semibold text-slate-200">
                2. Recovery Gmail Reset
              </div>
              <div className="flex gap-1.5">
                <input
                  type="email"
                  value={recoveryAltEmail}
                  onChange={(e) => setRecoveryAltEmail(e.target.value)}
                  placeholder="recovery@gmail.com"
                  className="min-w-0 flex-1 rounded-lg border border-slate-500/30 bg-slate-900 px-2.5 py-1.5 text-[11px] text-white placeholder-slate-400 outline-none focus:border-cyan-400"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSendResetToEmail(recoveryAltEmail || email)}
                  className="shrink-0 rounded-lg bg-cyan-600 px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-cyan-500 disabled:opacity-50"
                >
                  Send
                </button>
              </div>
            </div>
            <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-[10px] leading-relaxed text-amber-200">
              3. Phone SMS OTP: লাইভ SMS রিকভারির জন্য Firebase Console &gt; Authentication &gt; Phone provider সক্রিয় থাকতে হবে। ফোন নম্বর প্রোফাইলের Security সেকশনে বাইন্ড করে রাখতে পারবেন।
            </div>
          </div>
        )}

        {/* Submit Button */}
        <button
          type="submit"
          disabled={busy}
          className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 via-purple-500 to-pink-500 px-5 py-3 text-sm font-extrabold tracking-wider text-white shadow-[0_0_26px_rgba(34,211,238,0.38)] transition hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
        >
          {busy ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
          ) : (
            <>
              <span>{mode === 'login' ? 'LOGIN' : 'CREATE ACCOUNT'}</span>
              <ChevronRight className="h-4 w-4" />
            </>
          )}
        </button>

        {msg.text && (
          <div
            role="alert"
            className={`mt-3 rounded-xl border px-3 py-2 text-center text-xs leading-relaxed font-medium ${
              msg.type === 'err'
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
            }`}
          >
            {msg.text}
          </div>
        )}
      </form>

      <div className="relative z-10 mt-6 flex flex-col items-center gap-1.5 text-center">
        <BnxBrandAtom size={20} />
        <p className="text-xs text-slate-400">Created &amp; Owned by BNX</p>
      </div>
    </div>
  );
};
