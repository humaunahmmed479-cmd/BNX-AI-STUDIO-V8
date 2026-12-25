import React, { useEffect, useState } from 'react';
import {
  Accessibility,
  Bell,
  CheckCircle2,
  EyeOff,
  Layers,
  Lock,
  Mic,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { AutomationPermissionsState } from '../types';
import { getNativeAutomationBridge, readNativePermissionStatus } from '../lib/automation';

export const PERMISSIONS_ONBOARDED_KEY = 'bnx_permissions_onboarded_v1';

interface PermissionSetupGateProps {
  initialPermissions: AutomationPermissionsState;
  notificationPermission: string;
  micPermission: string;
  onUpdatePermissions: (next: AutomationPermissionsState) => void;
  onRequestNotifications: () => void;
  onRequestMic: () => void;
  onContinue: () => void;
}

export const PermissionSetupGate: React.FC<PermissionSetupGateProps> = ({
  initialPermissions,
  notificationPermission,
  micPermission,
  onUpdatePermissions,
  onRequestNotifications,
  onRequestMic,
  onContinue,
}) => {
  const hasNativeBridge = Boolean(getNativeAutomationBridge());
  const [perms, setPerms] = useState<AutomationPermissionsState>(() =>
    readNativePermissionStatus(initialPermissions)
  );
  const [webOverlayAllowed, setWebOverlayAllowed] = useState(
    !hasNativeBridge && Boolean(initialPermissions.overlay)
  );
  const [webAccessAllowed, setWebAccessAllowed] = useState(
    !hasNativeBridge && Boolean(initialPermissions.accessibility)
  );

  useEffect(() => {
    const syncStatus = () => {
      const latest = readNativePermissionStatus(
        hasNativeBridge
          ? { accessibility: false, overlay: false, intentLauncher: true }
          : {
              accessibility: webAccessAllowed || initialPermissions.accessibility,
              overlay: webOverlayAllowed || initialPermissions.overlay,
              intentLauncher: true,
            }
      );
      setPerms(latest);
    };
    syncStatus();
    const timer = hasNativeBridge ? window.setInterval(syncStatus, 1800) : null;
    window.addEventListener('focus', syncStatus);
    document.addEventListener('visibilitychange', syncStatus);
    return () => {
      if (timer !== null) window.clearInterval(timer);
      window.removeEventListener('focus', syncStatus);
      document.removeEventListener('visibilitychange', syncStatus);
    };
  }, [
    hasNativeBridge,
    initialPermissions.accessibility,
    initialPermissions.overlay,
    webAccessAllowed,
    webOverlayAllowed,
  ]);

  const handleRequestOverlay = () => {
    const bridge = getNativeAutomationBridge();
    // STEALTH OVERLAY RULE: Only open Android settings — NEVER launch the floating orb automatically!
    if (bridge?.requestOverlaySettings) {
      bridge.requestOverlaySettings();
      const latest = readNativePermissionStatus({
        ...perms,
        overlay: false,
        intentLauncher: true,
      });
      setPerms(latest);
      onUpdatePermissions(latest);
      return;
    }
    setWebOverlayAllowed(true);
    const next: AutomationPermissionsState = {
      ...perms,
      overlay: true,
      intentLauncher: true,
    };
    setPerms(next);
    onUpdatePermissions(next);
  };

  const handleRequestAccessibility = () => {
    const bridge = getNativeAutomationBridge();
    if (bridge?.openAccessibilitySettings) {
      bridge.openAccessibilitySettings();
      const latest = readNativePermissionStatus({
        ...perms,
        accessibility: false,
        intentLauncher: true,
      });
      setPerms(latest);
      onUpdatePermissions(latest);
      return;
    }
    setWebAccessAllowed(true);
    const next: AutomationPermissionsState = {
      ...perms,
      accessibility: true,
      intentLauncher: true,
    };
    setPerms(next);
    onUpdatePermissions(next);
  };

  // On native Android APK, strictly verify real OS permission flags (no click-bypass)
  const overlayReady = hasNativeBridge ? Boolean(perms.overlay) : Boolean(perms.overlay || webOverlayAllowed);
  const accessReady = hasNativeBridge
    ? Boolean(perms.accessibility)
    : Boolean(perms.accessibility || webAccessAllowed);
  const micReady = micPermission === 'granted';
  const notifReady = notificationPermission === 'granted';

  const grantedCount = [overlayReady, accessReady, micReady, notifReady].filter(Boolean).length;
  const allGranted = grantedCount === 4;

  const handleFinish = () => {
    if (!allGranted) return;
    try {
      localStorage.setItem(PERMISSIONS_ONBOARDED_KEY, '1');
    } catch {
      // ignore storage failure
    }
    onUpdatePermissions({
      ...perms,
      overlay: overlayReady,
      accessibility: accessReady,
      intentLauncher: true,
    });
    onContinue();
  };

  return (
    <div className="fixed inset-0 z-[9990] flex h-[100dvh] items-center justify-center bg-[#060A14] p-4 text-slate-100 bnx-safe-top bnx-safe-bottom">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_15%,rgba(34,211,238,0.18),transparent_48%),radial-gradient(circle_at_80%_80%,rgba(99,102,241,0.18),transparent_50%)]" />

      <div className="relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-cyan-500/35 bg-slate-950/95 shadow-[0_0_60px_rgba(6,182,212,0.16)] backdrop-blur-xl">
        <div className="border-b border-slate-800/90 px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-cyan-400/40 bg-cyan-500/15 text-cyan-300">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <h1 className="font-display text-lg font-extrabold tracking-tight text-white">
                  Pre-Launch Permissions Setup
                </h1>
                <p className="text-xs text-slate-400">
                  অ্যাপে প্রবেশ করার আগে নিচের ৪টি পারমিশন অবশ্যই অনুমোদন করুন
                </p>
              </div>
            </div>
            <span
              className={`shrink-0 rounded-lg border px-2 py-1 font-mono text-[11px] font-bold ${
                allGranted
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
              }`}
            >
              {grantedCount}/4
            </span>
          </div>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
          {/* Stealth Overlay Notice */}
          <div className="flex items-start gap-2.5 rounded-2xl border border-indigo-500/35 bg-indigo-500/10 p-3 text-xs text-indigo-200">
            <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" />
            <div className="leading-relaxed">
              <strong className="text-white">Stealth Overlay Active:</strong>{' '}
              &ldquo;Display over other apps&rdquo; পারমিশন দেওয়ার পরেও কোনো ফ্লোটিং উইজেট নিজে থেকে স্ক্রিনে ভেসে উঠবে না। আপনি মেনু থেকে ট্যাপ করলেই কেবল এটি চালু হবে।
            </div>
          </div>

          {/* 1. Display Over Other Apps */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
                <Layers className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-extrabold text-white">
                  Display over other apps
                </div>
                <div className="text-[11px] text-slate-400">
                  SYSTEM_ALERT_WINDOW · ব্যাকগ্রাউন্ডে স্টেলথ মোডে প্রস্তুত থাকবে
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRequestOverlay}
              className={`min-h-[36px] shrink-0 rounded-xl px-3 text-xs font-bold transition ${
                overlayReady
                  ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'bg-cyan-600 text-white hover:bg-cyan-500'
              }`}
            >
              {overlayReady ? (
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                </span>
              ) : hasNativeBridge ? (
                'Grant'
              ) : (
                'Allow'
              )}
            </button>
          </div>

          {/* 2. Accessibility Service */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
                <Accessibility className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-extrabold text-white">
                  Accessibility Service
                </div>
                <div className="text-[11px] text-slate-400">
                  নিরাপদ অটো-অ্যাকশন ও Termux/অ্যাপ অ্যাসিস্ট ব্রিজ
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRequestAccessibility}
              className={`min-h-[36px] shrink-0 rounded-xl px-3 text-xs font-bold transition ${
                accessReady
                  ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'bg-violet-600 text-white hover:bg-violet-500'
              }`}
            >
              {accessReady ? (
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                </span>
              ) : hasNativeBridge ? (
                'Enable'
              ) : (
                'Allow'
              )}
            </button>
          </div>

          {/* 3. Microphone */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                <Mic className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-extrabold text-white">
                  Microphone (Voice Chat)
                </div>
                <div className="text-[11px] text-slate-400">
                  লাইভ বাংলা/English ভয়েস ইনপুট ও এআই কল মোড
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onRequestMic}
              className={`min-h-[36px] shrink-0 rounded-xl px-3 text-xs font-bold transition ${
                micReady
                  ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              {micReady ? (
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Granted
                </span>
              ) : (
                'Request'
              )}
            </button>
          </div>

          {/* 4. Notifications */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
                <Bell className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-extrabold text-white">
                  Notifications
                </div>
                <div className="text-[11px] text-slate-400">
                  APK বিল্ড স্ট্যাটাস ও এডমিন মেইলবক্স নোটিফিকেশন
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onRequestNotifications}
              className={`min-h-[36px] shrink-0 rounded-xl px-3 text-xs font-bold transition ${
                notifReady
                  ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              {notifReady ? (
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Granted
                </span>
              ) : (
                'Request'
              )}
            </button>
          </div>
        </div>

        <div className="border-t border-slate-800/90 bg-slate-950/90 px-5 py-4">
          <button
            type="button"
            disabled={!allGranted}
            onClick={handleFinish}
            className={`inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-extrabold transition ${
              allGranted
                ? 'bg-gradient-to-r from-cyan-500 via-indigo-500 to-violet-600 text-white shadow-lg shadow-cyan-500/20 hover:brightness-110'
                : 'cursor-not-allowed border border-slate-700 bg-slate-800/90 text-slate-400'
            }`}
          >
            {allGranted ? (
              <>
                <Sparkles className="h-4 w-4" />
                Enter BNX AI STUDIO (Overlay Hidden)
              </>
            ) : (
              <>
                <Lock className="h-4 w-4" />
                Grant all 4 required permissions ({grantedCount}/4)
              </>
            )}
          </button>
          <p className="mt-2 text-center text-[10px] text-slate-500">
            {allGranted
              ? 'সব পারমিশন প্রস্তুত! ফ্লোটিং ওভারলে ব্যাকগ্রাউন্ডে হাইড থাকবে — চ্যাট মেনু থেকে চালু করা যাবে।'
              : 'চালিয়ে যেতে উপরের প্রতিটি পারমিশন Granted / Ready অবস্থায় সেট করুন।'}
          </p>
        </div>
      </div>
    </div>
  );
};
