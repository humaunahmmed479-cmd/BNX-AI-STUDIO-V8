import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Copy,
  Cpu,
  Crown,
  Globe,
  ImagePlus,
  Layers,
  Link2,
  LogOut,
  Mic,
  Palette,
  Play,
  Shield,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import type {
  BgThemeId,
  ThemeMode,
  ThinkAnimation,
  UserRecord,
  VoiceGender,
  VoiceLanguage,
} from '../types';
import {
  BAR_ACCENTS,
  BG_THEMES,
  MODEL_CATALOG,
  THEMES,
  THINK_STYLES,
  autoCorrectModelId,
  validateSafeHttpsUrl,
} from '../lib/storage';
import { ProcessingCoreOrb } from './ProcessingCoreOrb';

interface SettingsSheetProps {
  user: UserRecord;
  isAdmin: boolean;
  isPro: boolean;
  theme: ThemeMode;
  bgTheme: BgThemeId;
  bgUrl: string;
  bgPhotoData: string;
  bgOpacity: number;
  selectedModel: string;
  think: ThinkAnimation;
  bar: string;
  ambientColorShift: boolean;
  overlayEnabled: boolean;
  voiceLanguage: VoiceLanguage;
  voiceGender: VoiceGender;
  customVoiceUrl: string;
  voicePitch: number;
  voiceRate: number;
  ttsEnabled: boolean;
  notificationsEnabled: boolean;
  enableWebSearch: boolean;
  notificationPermission: string;
  micPermission: string;
  onClose: () => void;
  onSetTheme: (theme: ThemeMode) => void;
  onSetBgTheme: (bgTheme: BgThemeId) => void;
  onSetBgUrl: (url: string) => void;
  onSetBgPhotoData: (dataUrl: string) => void;
  onSetBgOpacity: (opacity: number) => void;
  onSetSelectedModel: (modelId: string) => void;
  onSetThink: (think: ThinkAnimation) => void;
  onSetBar: (barId: string) => void;
  onSetVoiceLanguage: (lang: VoiceLanguage) => void;
  onSetVoiceGender: (gender: VoiceGender) => void;
  onSetCustomVoiceUrl: (url: string) => void;
  onSetVoicePitch: (pitch: number) => void;
  onSetVoiceRate: (rate: number) => void;
  onTestVoice: () => void;
  onToggleTts: () => void;
  onToggleNotificationsEnabled: () => void;
  onToggleWebSearch: () => void;
  onToggleAmbientShift: () => void;
  onToggleOverlay: () => void;
  onRequestNotifications: () => void;
  onRequestMic: () => void;
  onClearAllMemory: () => void;
  onOpenPro: () => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
  onToast: (msg: string) => void;
}

export const SettingsSheet: React.FC<SettingsSheetProps> = ({
  user,
  isAdmin,
  isPro,
  theme,
  bgTheme,
  bgUrl,
  bgPhotoData,
  bgOpacity,
  selectedModel,
  think,
  bar,
  ambientColorShift,
  overlayEnabled,
  voiceLanguage,
  voiceGender,
  customVoiceUrl,
  voicePitch,
  voiceRate,
  ttsEnabled,
  notificationsEnabled,
  enableWebSearch,
  notificationPermission,
  micPermission,
  onClose,
  onSetTheme,
  onSetBgTheme,
  onSetBgUrl,
  onSetBgPhotoData,
  onSetBgOpacity,
  onSetSelectedModel,
  onSetThink,
  onSetBar,
  onSetVoiceLanguage,
  onSetVoiceGender,
  onSetCustomVoiceUrl,
  onSetVoicePitch,
  onSetVoiceRate,
  onTestVoice,
  onToggleTts,
  onToggleNotificationsEnabled,
  onToggleWebSearch,
  onToggleAmbientShift,
  onToggleOverlay,
  onRequestNotifications,
  onRequestMic,
  onClearAllMemory,
  onOpenPro,
  onOpenAdmin,
  onLogout,
  onToast,
}) => {
  const [urlInput, setUrlInput] = useState(bgUrl);
  const [customModelInput, setCustomModelInput] = useState(selectedModel);
  const [voiceUrlInput, setVoiceUrlInput] = useState(customVoiceUrl);
  const [confirmClearMemory, setConfirmClearMemory] = useState(false);
  const [serverHasGeminiKey, setServerHasGeminiKey] = useState<boolean | null>(null);
  const photoUploadRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setServerHasGeminiKey(Boolean(d.hasApiKey));
      })
      .catch(() => {});
  }, []);

  const modelCheck = autoCorrectModelId(customModelInput);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL('image/jpeg', 0.82);
          onSetBgPhotoData(compressed);
          onToast('Custom background photo applied');
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-slate-50 text-slate-900 dark:bg-[#070B14] dark:text-slate-100">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
        <button
          type="button"
          onClick={onClose}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 hover:border-cyan-500 dark:border-slate-700 dark:bg-slate-800"
          aria-label="Back"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <h2 className="font-display text-base font-bold">Profile, Voice, Themes &amp; Permissions</h2>
        <span className="w-10" />
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-3.5">
          {/* Profile Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <img
              src="/app-icon.jpg"
              alt="BNX AI STUDIO"
              className="mx-auto mb-2.5 h-14 w-14 rounded-2xl border border-cyan-400/50 object-cover shadow-md"
            />
            <div className="font-display text-base font-bold">{user.displayName}</div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{user.email}</div>
            <div className="mt-1.5 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {isAdmin ? 'MASTER ADMIN' : isPro ? 'PRO VIP' : 'FREE TIER'} · Quota {user.dailyCount}/{user.dailyLimit} · Balance {user.balance ?? 500}
            </div>

            <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
              {!isPro && (
                <button
                  type="button"
                  onClick={onOpenPro}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 via-purple-500 to-pink-500 px-3.5 text-xs font-bold text-white"
                >
                  <Crown className="h-3.5 w-3.5" />
                  Upgrade to PRO
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-bold text-white hover:bg-indigo-500"
                >
                  <Shield className="h-3.5 w-3.5" />
                  Master Admin Console
                </button>
              )}
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 text-xs font-bold text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </div>

          {/* Voice Speaker (Male / Female / Customize URL), Language & Web Search */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <h3 className="font-display text-sm font-bold">ভয়েস স্পিকার (Male / Female / Customize), TTS ও ওয়েব সার্চ</h3>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold">AI Speaker Voice (ভয়েস জেন্ডার)</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    পুরুষ (Male), নারী (Female) অথবা কাস্টম ভয়েস URL বেছে নিন
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onTestVoice}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-violet-600 px-2.5 text-[11px] font-bold text-white"
                >
                  <Play className="h-3 w-3" />
                  Test Voice
                </button>
              </div>

              <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'male', label: 'Male' },
                    { id: 'female', label: 'Female' },
                    { id: 'custom', label: 'Customize' },
                  ] as Array<{ id: VoiceGender; label: string }>
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      onSetVoiceGender(g.id);
                      onToast(`Voice mode: ${g.label}`);
                    }}
                    className={`min-h-[36px] rounded-xl text-xs font-bold transition ${
                      voiceGender === g.id
                        ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white'
                        : 'border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>

              {voiceGender === 'custom' && (
                <div className="mt-2.5 space-y-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Custom Voice Audio / Reference URL (https://)
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={voiceUrlInput}
                      onChange={(e) => setVoiceUrlInput(e.target.value)}
                      placeholder="https://example.com/voice-sample.mp3"
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const res = validateSafeHttpsUrl(voiceUrlInput);
                        if (!res.ok) return onToast(res.error || 'অবৈধ URL');
                        onSetCustomVoiceUrl(res.normalized);
                        onToast(res.normalized ? 'Custom voice URL সেভ হয়েছে' : 'URL মুছে ফেলা হয়েছে');
                      }}
                      className="min-h-[36px] rounded-xl bg-violet-600 px-3 text-xs font-bold text-white"
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-2.5 grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>Pitch</span>
                    <span className="font-mono tabular-nums">{voicePitch.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={1.5}
                    step={0.05}
                    value={voicePitch}
                    onChange={(e) => onSetVoicePitch(Number(e.target.value))}
                    className="w-full accent-violet-500"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>Speed Rate</span>
                    <span className="font-mono tabular-nums">{voiceRate.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.7}
                    max={1.5}
                    step={0.05}
                    value={voiceRate}
                    onChange={(e) => onSetVoiceRate(Number(e.target.value))}
                    className="w-full accent-violet-500"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center gap-3">
                <Mic className="h-4 w-4 text-cyan-500" />
                <div>
                  <div className="text-xs font-bold">Voice &amp; Speech Language</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    ভয়েস ইনপুট ও TTS ভাষা নির্বাচন
                  </div>
                </div>
              </div>
              <div className="flex gap-1.5">
                {[
                  { id: 'bn-BD' as const, label: 'বাংলা (BN)' },
                  { id: 'en-US' as const, label: 'English (EN)' },
                ].map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      onSetVoiceLanguage(l.id);
                      onToast(`Voice language: ${l.label}`);
                    }}
                    className={`min-h-[32px] rounded-xl px-3 text-xs font-bold ${
                      voiceLanguage === l.id
                        ? 'bg-cyan-600 text-white'
                        : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center gap-3">
                <Volume2 className="h-4 w-4 text-violet-500" />
                <div>
                  <div className="text-xs font-bold">Auto Text-to-Speech (TTS)</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    AI উত্তর শেষে স্বয়ংক্রিয়ভাবে পড়ে শোনাবে
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleTts}
                className={`min-h-[32px] rounded-xl px-3.5 text-xs font-bold ${
                  ttsEnabled
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {ttsEnabled ? 'TTS On' : 'TTS Off'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center gap-3">
                <Globe className="h-4 w-4 text-cyan-500" />
                <div>
                  <div className="text-xs font-bold">Google Search &amp; URL Context Grounding</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    সাম্প্রতিক তথ্য ওয়েব থেকে খুঁজে সোর্স লিংক দেখাবে
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleWebSearch}
                className={`min-h-[32px] rounded-xl px-3.5 text-xs font-bold ${
                  enableWebSearch
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {enableWebSearch ? 'Enabled' : 'Off'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center gap-3">
                <Bell className="h-4 w-4 text-amber-500" />
                <div>
                  <div className="text-xs font-bold">Studio Alerts / Notification Mute</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    প্রয়োজন না হলে নোটিফিকেশন মিউট করে রাখতে পারেন
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleNotificationsEnabled}
                className={`min-h-[32px] rounded-xl px-3.5 text-xs font-bold ${
                  notificationsEnabled
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {notificationsEnabled ? 'On' : 'Muted'}
              </button>
            </div>
          </div>

          {/* API Model Selection + Auto-Corrector */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-cyan-500 to-indigo-600 text-white">
                <Cpu className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold">API Model &amp; Auto-Corrector</h3>
                  <span
                    className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                      serverHasGeminiKey
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                    }`}
                  >
                    {serverHasGeminiKey === null
                      ? 'Checking API…'
                      : serverHasGeminiKey
                      ? 'API Connected (Secrets)'
                      : 'Set GEMINI_API_KEY in Settings > Secrets'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  সক্রিয় API Key স্বয়ংক্রিয়ভাবে <span className="font-semibold">Settings &gt; Secrets</span> থেকে সংযুক্ত থাকে। নিচের বক্সে যেকোনো মডেলের নাম লিখলে বানান ভুল বা পুরনো মডেল অটো-সংশোধন করে দেবে:
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {MODEL_CATALOG.slice(0, 6).map((m) => {
                const active = selectedModel === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onSetSelectedModel(m.id);
                      setCustomModelInput(m.id);
                      onToast(`API Model: ${m.id}`);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border p-2.5 text-left transition ${
                      active
                        ? 'border-cyan-500 bg-cyan-500/10'
                        : 'border-slate-200 bg-slate-50/70 hover:border-cyan-400 dark:border-slate-800 dark:bg-slate-950/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                        <span>{m.label}</span>
                        <span className="font-mono text-[10px] text-cyan-600 dark:text-cyan-400">
                          {m.era} · {m.tier}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {m.bestFor}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                        active
                          ? 'bg-cyan-500 text-white'
                          : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {active ? 'Active' : 'Select'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Sparkles className="h-3.5 w-3.5 text-cyan-500" />
                Custom Model Checker &amp; Auto-Fix
              </label>
              <div className="flex gap-2">
                <input
                  value={customModelInput}
                  onChange={(e) => setCustomModelInput(e.target.value)}
                  placeholder="e.g. gemini-4-hydrogen, gemini-3.5-flash-lite"
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    onSetSelectedModel(modelCheck.corrected);
                    setCustomModelInput(modelCheck.corrected);
                    onToast(`Applied: ${modelCheck.corrected}`);
                  }}
                  className="min-h-[36px] rounded-xl bg-cyan-600 px-3.5 text-xs font-bold text-white hover:bg-cyan-500"
                >
                  Apply
                </button>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                <span>{modelCheck.reason}</span>
                {modelCheck.changed && (
                  <button
                    type="button"
                    onClick={() => {
                      if (navigator.clipboard) void navigator.clipboard.writeText(modelCheck.corrected);
                      setCustomModelInput(modelCheck.corrected);
                      onToast(`কপি হয়েছে: ${modelCheck.corrected}`);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 font-mono font-bold text-cyan-600 dark:text-cyan-300"
                  >
                    <Copy className="h-3 w-3" />
                    Copy {modelCheck.corrected}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Android App Permissions & Display Over Other Apps */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <div>
              <h3 className="font-display text-sm font-bold">Android Permissions &amp; Display Over Apps</h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                অ্যাপে Display Over Other Apps, ভয়েস মাইক এবং অ্যালার্ট নোটিফিকেশন পারমিশন পরিচালনা করুন।
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center gap-3">
                <Layers className="h-4 w-4 text-indigo-500" />
                <div>
                  <div className="text-xs font-bold">Display Over Other Apps (Floating AI Orb)</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {overlayEnabled ? 'Overlay Bubble Active' : 'যেকোনো স্ক্রিন থেকে দ্রুত AI অ্যাক্সেস'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleOverlay}
                className={`min-h-[34px] rounded-xl px-3 text-xs font-bold ${
                  overlayEnabled
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-indigo-600 text-white'
                }`}
              >
                {overlayEnabled ? 'Granted · Active' : 'Allow Overlay'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center gap-3">
                <Bell className="h-4 w-4 text-cyan-500" />
                <div>
                  <div className="text-xs font-bold">App Notifications</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Status: <span className="font-semibold">{notificationPermission}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onRequestNotifications}
                className={`min-h-[34px] rounded-xl px-3 text-xs font-bold ${
                  notificationPermission === 'granted'
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-cyan-600 text-white'
                }`}
              >
                {notificationPermission === 'granted' ? 'Granted' : 'Allow'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center gap-3">
                <Mic className="h-4 w-4 text-pink-500" />
                <div>
                  <div className="text-xs font-bold">Microphone Access (Voice Input)</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Status: <span className="font-semibold">{micPermission}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onRequestMic}
                className={`min-h-[34px] rounded-xl px-3 text-xs font-bold ${
                  micPermission === 'granted'
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'border border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-200'
                }`}
              >
                {micPermission === 'granted' ? 'Granted' : 'Request Mic'}
              </button>
            </div>
          </div>

          {/* Themes & Custom Background */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <h3 className="font-display text-sm font-bold">Themes &amp; Custom Background</h3>

            <div className="grid grid-cols-3 gap-2">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSetTheme(t.id)}
                  className={`overflow-hidden rounded-xl border-2 text-left transition ${
                    theme === t.id ? 'border-cyan-500' : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="h-9 w-full" style={{ background: t.preview }} />
                  <div className="bg-slate-50 px-3 py-1.5 text-xs font-bold dark:bg-slate-800">
                    {t.label}
                  </div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {BG_THEMES.map((bt) => (
                <button
                  key={bt.id}
                  type="button"
                  onClick={() => {
                    onSetBgTheme(bt.id);
                    onToast(`Background theme: ${bt.label}`);
                  }}
                  className={`overflow-hidden rounded-xl border-2 text-left transition ${
                    bgTheme === bt.id ? 'border-cyan-500' : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="h-9 w-full" style={{ background: bt.preview }} />
                  <div className="bg-slate-50 px-2.5 py-1 text-[11px] font-bold dark:bg-slate-800">
                    {bt.label}
                  </div>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => photoUploadRef.current?.click()}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 px-3.5 text-xs font-bold text-white"
              >
                <ImagePlus className="h-4 w-4" />
                Upload Wallpaper
              </button>
              {bgPhotoData && (
                <button
                  type="button"
                  onClick={() => {
                    onSetBgPhotoData('');
                    onToast('Uploaded background photo removed');
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-500/40 px-3 text-xs font-semibold text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              )}
              <input
                ref={photoUploadRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePhotoUpload}
              />
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Link2 className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://example.com/wallpaper.jpg"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  const v = validateSafeHttpsUrl(urlInput);
                  if (!v.ok) return onToast(v.error || 'Invalid URL');
                  onSetBgUrl(v.normalized);
                  onToast(v.normalized ? 'Background URL applied' : 'Background URL cleared');
                }}
                className="min-h-[36px] rounded-xl bg-indigo-600 px-3.5 text-xs font-bold text-white"
              >
                Apply
              </button>
            </div>

            {(bgPhotoData || bgUrl) && (
              <div>
                <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <span>Background Overlay Dim</span>
                  <span className="font-mono tabular-nums">{Math.round(bgOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={0.85}
                  step={0.05}
                  value={bgOpacity}
                  onChange={(e) => onSetBgOpacity(Number(e.target.value))}
                  className="w-full accent-cyan-500"
                />
              </div>
            )}
          </div>

          {/* Ambient Color Shift & Processing Wave */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-cyan-400 via-violet-500 to-pink-500 text-white">
                <Palette className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-bold">Gemini Ambient Color Shift</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  ডিসপ্লে গ্লো রঙ স্বয়ংক্রিয়ভাবে পরিবর্তন করে
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleAmbientShift}
              className={`min-h-[34px] rounded-xl px-3.5 text-xs font-bold ${
                ambientColorShift
                  ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white'
                  : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
              }`}
            >
              {ambientColorShift ? 'On' : 'Off'}
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <h3 className="mb-2.5 font-display text-sm font-bold">AI Processing Wave</h3>
            <div className="grid grid-cols-2 gap-2">
              {THINK_STYLES.map((style) => (
                <button
                  key={style.id}
                  type="button"
                  onClick={() => onSetThink(style.id)}
                  className={`overflow-hidden rounded-xl border-2 text-left transition ${
                    think === style.id ? 'border-cyan-500' : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex h-14 items-center justify-center bg-slate-950/90">
                    <ProcessingCoreOrb size={34} variant={style.id} />
                  </div>
                  <div className="bg-slate-50 px-3 py-1.5 text-xs font-bold dark:bg-slate-800">
                    {style.label}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <h3 className="mb-2.5 font-display text-sm font-bold">Header Accent (Dark Mode)</h3>
            <div className="flex flex-wrap gap-3">
              {BAR_ACCENTS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  title={b.label}
                  onClick={() => onSetBar(b.id)}
                  className={`h-8 w-8 rounded-full border-2 transition ${
                    bar === b.id
                      ? 'scale-110 border-cyan-400'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                  style={{ backgroundColor: b.hex }}
                />
              ))}
            </div>
          </div>

          {/* Clear All Memory */}
          <div className="rounded-2xl border border-rose-500/30 bg-white p-4 shadow-sm dark:bg-slate-900/85">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-bold text-rose-600 dark:text-rose-400">
                  Clear All Studio Memory
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  চ্যাট হিস্ট্রি, প্রজেক্ট ও PROJECT_NOTES.md মুছে ফেলবে।
                </p>
              </div>
              {!confirmClearMemory ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearMemory(true)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 text-xs font-bold text-rose-600 dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear All Memory
                </button>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs">
                  <AlertTriangle className="h-4 w-4 text-rose-500" />
                  <span className="font-semibold text-rose-600 dark:text-rose-300">নিশ্চিত?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClearAllMemory();
                      setConfirmClearMemory(false);
                    }}
                    className="rounded-lg bg-rose-600 px-3 py-1 font-bold text-white"
                  >
                    হ্যাঁ, মুছুন
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearMemory(false)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1 dark:border-slate-700"
                  >
                    বাতিল
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
