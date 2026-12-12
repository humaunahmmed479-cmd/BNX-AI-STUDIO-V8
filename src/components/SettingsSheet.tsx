import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Cpu,
  Crown,
  FolderOpen,
  Globe,
  HelpCircle,
  ImagePlus,
  Layers,
  Link2,
  LogOut,
  Mic,
  Palette,
  Shield,
  Trash2,
  Volume2,
} from 'lucide-react';
import type {
  BgThemeId,
  ThemeMode,
  ThinkAnimation,
  UserRecord,
  VoiceLanguage,
} from '../types';
import { BAR_ACCENTS, BG_THEMES, MODEL_CATALOG, THEMES, THINK_STYLES } from '../lib/storage';
import { ProcessingCoreOrb } from './ProcessingCoreOrb';
import { PWAInstallButton } from './PWAInstallButton';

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
  ttsEnabled: boolean;
  notificationsEnabled: boolean;
  enableWebSearch: boolean;
  notificationPermission: string;
  folderName: string | null;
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
  onToggleTts: () => void;
  onToggleNotificationsEnabled: () => void;
  onToggleWebSearch: () => void;
  onToggleAmbientShift: () => void;
  onToggleOverlay: () => void;
  onRequestNotifications: () => void;
  onRequestFolder: () => void;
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
  ttsEnabled,
  notificationsEnabled,
  enableWebSearch,
  notificationPermission,
  folderName,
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
  onToggleTts,
  onToggleNotificationsEnabled,
  onToggleWebSearch,
  onToggleAmbientShift,
  onToggleOverlay,
  onRequestNotifications,
  onRequestFolder,
  onRequestMic,
  onClearAllMemory,
  onOpenPro,
  onOpenAdmin,
  onLogout,
  onToast,
}) => {
  const [urlInput, setUrlInput] = useState(bgUrl);
  const [customModelInput, setCustomModelInput] = useState(selectedModel);
  const [showOverlayGuide, setShowOverlayGuide] = useState(false);
  const [confirmClearMemory, setConfirmClearMemory] = useState(false);
  const photoUploadRef = useRef<HTMLInputElement | null>(null);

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
        <h2 className="font-display text-base font-bold">Settings, Voice, Themes &amp; Memory</h2>
        <span className="w-10" />
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-5">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
          {/* Profile Card */}
          <div className="rounded-3xl border border-slate-200 bg-white p-5 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <img
              src="/app-icon.jpg"
              alt="BNX AI STUDIO"
              className="mx-auto mb-3 h-16 w-16 rounded-2xl border border-cyan-400/50 object-cover shadow-md"
            />
            <div className="font-display text-base font-bold">{user.displayName}</div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{user.email}</div>
            <div className="mt-2 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {isAdmin ? 'MASTER ADMIN' : isPro ? 'PRO VIP' : 'FREE TIER'} · Daily Quota {user.dailyCount}/{user.dailyLimit}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <PWAInstallButton />
              {!isPro && (
                <button
                  type="button"
                  onClick={onOpenPro}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 via-purple-500 to-pink-500 px-4 py-2 text-xs font-bold text-white"
                >
                  <Crown className="h-3.5 w-3.5" />
                  Upgrade to PRO
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500"
                >
                  <Shield className="h-3.5 w-3.5" />
                  Master Admin Console
                </button>
              )}
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </div>

          {/* Voice (BN + EN), TTS, Web Search & Notification Mute Controls */}
          <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <h3 className="font-display text-sm font-bold">ভয়েস, TTS, ওয়েব সার্চ ও নোটিফিকেশন</h3>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center gap-3">
                <Mic className="h-4 w-4 text-cyan-500" />
                <div>
                  <div className="text-xs font-bold">Voice &amp; Speech Language</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    ভয়েস ইনপুট ও TTS-এর ভাষা নির্বাচন করুন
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
                    className={`min-h-[34px] rounded-xl px-3 text-xs font-bold ${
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

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center gap-3">
                <Volume2 className="h-4 w-4 text-violet-500" />
                <div>
                  <div className="text-xs font-bold">Auto Text-to-Speech (TTS)</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    চালু থাকলে AI উত্তর শেষে স্বয়ংক্রিয়ভাবে পড়ে শোনাবে
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleTts}
                className={`min-h-[34px] rounded-xl px-3.5 text-xs font-bold ${
                  ttsEnabled
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {ttsEnabled ? 'TTS On' : 'TTS Off'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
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
                className={`min-h-[34px] rounded-xl px-3.5 text-xs font-bold ${
                  enableWebSearch
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {enableWebSearch ? 'Enabled' : 'Off'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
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
                className={`min-h-[34px] rounded-xl px-3.5 text-xs font-bold ${
                  notificationsEnabled
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {notificationsEnabled ? 'On' : 'Muted'}
              </button>
            </div>
          </div>

          {/* Gemini Engine & Model Selection */}
          <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-cyan-500 to-indigo-600 text-white">
                <Cpu className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold">Gemini Engine &amp; Model Selector</h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  API অ্যাক্সেস সার্ভার সিক্রেট (Settings &gt; Secrets) থেকে সংযুক্ত। নিচ থেকে যেকোনো মডেল বাছাই করুন:
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {MODEL_CATALOG.map((m) => {
                const active = selectedModel === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onSetSelectedModel(m.id);
                      setCustomModelInput(m.id);
                      onToast(`Model set: ${m.id}`);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3 text-left transition ${
                      active
                        ? 'border-cyan-500 bg-cyan-500/10'
                        : 'border-slate-200 bg-slate-50/70 hover:border-cyan-400 dark:border-slate-800 dark:bg-slate-950/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                        <span>{m.label}</span>
                        <span className="font-mono text-[10px] text-cyan-600 dark:text-cyan-400">
                          [{m.era} · {m.tier}]
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {m.bestFor}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-slate-400">{m.id}</div>
                    </div>
                    <span
                      className={`shrink-0 rounded-xl px-2.5 py-1 text-[11px] font-bold ${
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

            <div className="pt-1">
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Custom Gemini Model ID
              </label>
              <div className="flex gap-2">
                <input
                  value={customModelInput}
                  onChange={(e) => setCustomModelInput(e.target.value)}
                  placeholder="e.g. gemini-4-hydrogen, gemini-2.5-flash"
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = customModelInput.trim();
                    if (!clean) return onToast('Enter a valid model name.');
                    onSetSelectedModel(clean);
                    onToast(`Active model: ${clean}`);
                  }}
                  className="min-h-[38px] rounded-xl bg-cyan-600 px-4 text-xs font-bold text-white hover:bg-cyan-500"
                >
                  Apply
                </button>
              </div>
            </div>
          </div>

          {/* Themes & Custom Background Studio */}
          <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <h3 className="font-display text-sm font-bold">Themes &amp; Custom Background</h3>

            <div className="grid grid-cols-3 gap-2.5">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSetTheme(t.id)}
                  className={`overflow-hidden rounded-2xl border-2 text-left transition ${
                    theme === t.id ? 'border-cyan-500' : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="h-11 w-full" style={{ background: t.preview }} />
                  <div className="bg-slate-50 px-3 py-2 text-xs font-bold dark:bg-slate-800">
                    {t.label}
                  </div>
                </button>
              ))}
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                Background Theme Presets
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {BG_THEMES.map((bt) => (
                  <button
                    key={bt.id}
                    type="button"
                    onClick={() => {
                      onSetBgTheme(bt.id);
                      onToast(`Background theme: ${bt.label}`);
                    }}
                    className={`overflow-hidden rounded-2xl border-2 text-left transition ${
                      bgTheme === bt.id ? 'border-cyan-500' : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="h-11 w-full" style={{ background: bt.preview }} />
                    <div className="bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold dark:bg-slate-800">
                      {bt.label}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                Upload Background Photo
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => photoUploadRef.current?.click()}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 px-4 text-xs font-bold text-white"
                >
                  <ImagePlus className="h-4 w-4" />
                  Upload Photo from Device
                </button>
                {bgPhotoData && (
                  <button
                    type="button"
                    onClick={() => {
                      onSetBgPhotoData('');
                      onToast('Uploaded background photo removed');
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-500/40 px-3 text-xs font-semibold text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove Photo
                  </button>
                )}
              </div>
              <input
                ref={photoUploadRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePhotoUpload}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Custom Background Image URL
              </label>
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
                    onSetBgUrl(urlInput.trim());
                    onToast(urlInput.trim() ? 'Background URL applied' : 'Background URL cleared');
                  }}
                  className="min-h-[38px] rounded-xl bg-indigo-600 px-3.5 text-xs font-bold text-white"
                >
                  Apply
                </button>
                {bgUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setUrlInput('');
                      onSetBgUrl('');
                    }}
                    className="min-h-[38px] rounded-xl border border-rose-500/40 px-3 text-xs font-semibold text-rose-500"
                  >
                    Clear
                  </button>
                )}
              </div>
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

          {/* Device Permissions & SYSTEM_ALERT_WINDOW Guide */}
          <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <div>
              <h3 className="font-display text-sm font-bold">Real Device &amp; Browser Permissions</h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                ব্যবহারের ঠিক আগে কারণ জানিয়ে পারমিশন চাওয়া হয়—অস্বীকার করলেও টেক্সট টাইপ চালু থাকবে।
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center gap-3">
                <Bell className="h-4 w-4 text-cyan-500" />
                <div>
                  <div className="text-xs font-bold">System Notifications</div>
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

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center gap-3">
                <FolderOpen className="h-4 w-4 text-violet-500" />
                <div>
                  <div className="text-xs font-bold">Device Folder Access</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {folderName ? `Granted: ${folderName}` : 'ফাইল সেভ করার জন্য ফোল্ডার বাছাই করুন'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onRequestFolder}
                className={`min-h-[34px] rounded-xl px-3 text-xs font-bold ${
                  folderName
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-indigo-600 text-white'
                }`}
              >
                {folderName ? 'Change Folder' : 'Grant Folder'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center gap-3">
                <Mic className="h-4 w-4 text-pink-500" />
                <div>
                  <div className="text-xs font-bold">Microphone Access</div>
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

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Layers className="h-4 w-4 text-amber-500" />
                  <div>
                    <div className="text-xs font-bold">Floating AI Bubble (Overlay)</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      অন্য অ্যাপের উপরে ফ্লোটিং বাবল দেখাতে Android Overlay চালু করুন
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowOverlayGuide((v) => !v)}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-300 text-slate-500 dark:border-slate-700"
                    title="Overlay Guide"
                  >
                    <HelpCircle className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onToggleOverlay}
                    className={`min-h-[34px] rounded-xl px-3 text-xs font-bold ${
                      overlayEnabled
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {overlayEnabled ? 'Active' : 'Off'}
                  </button>
                </div>
              </div>

              {showOverlayGuide && (
                <ol className="mt-3 list-decimal space-y-1 border-t border-slate-200 pt-2.5 pl-4 text-[11px] text-slate-600 dark:border-slate-800 dark:text-slate-300">
                  <li>ফোনের <strong>Settings &gt; Apps &gt; Special app access</strong>-এ যান।</li>
                  <li><strong>Display over other apps</strong> (SYSTEM_ALERT_WINDOW) সিলেক্ট করুন।</li>
                  <li>তালিকা থেকে <strong>BNX AI STUDIO</strong> বেছে নিয়ে সুইচটি <strong>Allow</strong> করুন।</li>
                  <li>ফিরে এসে উপরের Floating AI Bubble বাটনে ট্যাপ করুন।</li>
                </ol>
              )}
            </div>
          </div>

          {/* Gemini Dynamic Color-Shifting Display */}
          <div className="flex items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-cyan-400 via-violet-500 to-pink-500 text-white">
                <Palette className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold">Gemini Ambient Color Shift</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Smoothly cycles display glow colors across cyan, indigo, violet, pink &amp; teal
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleAmbientShift}
              className={`min-h-[38px] rounded-xl px-4 text-xs font-bold transition ${
                ambientColorShift
                  ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white'
                  : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
              }`}
            >
              {ambientColorShift ? 'On' : 'Off'}
            </button>
          </div>

          {/* AI Processing Animation */}
          <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <h3 className="mb-3 font-display text-sm font-bold">AI Processing Wave</h3>
            <div className="grid grid-cols-2 gap-2.5">
              {THINK_STYLES.map((style) => (
                <button
                  key={style.id}
                  type="button"
                  onClick={() => onSetThink(style.id)}
                  className={`overflow-hidden rounded-2xl border-2 text-left transition ${
                    think === style.id ? 'border-cyan-500' : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex h-16 items-center justify-center bg-slate-950/90">
                    <ProcessingCoreOrb size={38} variant={style.id} />
                  </div>
                  <div className="bg-slate-50 px-3 py-2 text-xs font-bold dark:bg-slate-800">
                    {style.label}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Top Bar Accent */}
          <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/85">
            <h3 className="mb-3 font-display text-sm font-bold">Header Accent (Dark Mode)</h3>
            <div className="flex flex-wrap gap-3">
              {BAR_ACCENTS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  title={b.label}
                  onClick={() => onSetBar(b.id)}
                  className={`h-9 w-9 rounded-full border-2 transition ${
                    bar === b.id
                      ? 'scale-110 border-cyan-400'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                  style={{ backgroundColor: b.hex }}
                />
              ))}
            </div>
          </div>

          {/* Clear All Memory (Safe Deletion) */}
          <div className="rounded-3xl border border-rose-500/30 bg-white p-5 shadow-sm dark:bg-slate-900/85">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-bold text-rose-600 dark:text-rose-400">
                  Clear All Studio Memory
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  চ্যাট হিস্ট্রি, সেভ করা প্রজেক্ট, মিউজিক হিস্ট্রি ও PROJECT_NOTES.md মুছে ফেলবে।
                </p>
              </div>
              {!confirmClearMemory ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearMemory(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 text-xs font-bold text-rose-600 dark:text-rose-400"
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
                    হ্যাঁ, সব মুছুন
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
