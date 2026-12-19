import React, { useState } from 'react';
import {
  Bot,
  CheckCircle2,
  ExternalLink,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { SocialLinksConfig } from '../types';
import { DEFAULT_SOCIAL_LINKS, openSocialUrlWithAppFallback } from '../lib/storage';
import {
  SupportHeadsetIcon,
  TelegramVectorIcon,
  TikTokVectorIcon,
  YouTubeVectorIcon,
} from './BrandIcons';

interface SupportHubModalProps {
  socialLinks?: SocialLinksConfig;
  onClose: () => void;
  onSendReport: (subject: string, body: string) => Promise<void> | void;
  onOpenStudioBot: () => void;
}

export const SupportHubModal: React.FC<SupportHubModalProps> = ({
  socialLinks,
  onClose,
  onSendReport,
  onOpenStudioBot,
}) => {
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const mergedSocial: SocialLinksConfig = {
    ...DEFAULT_SOCIAL_LINKS,
    ...(socialLinks || {}),
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !body.trim() || sending) return;
    setSending(true);
    try {
      await onSendReport(subject.trim(), body.trim());
      setSubject('');
      setBody('');
      setSent(true);
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-cyan-500/35 bg-white shadow-[0_0_50px_rgba(34,211,238,0.22)] dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-cyan-500/10 via-indigo-500/10 to-fuchsia-500/10 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-cyan-400/50 bg-slate-900 shadow-[0_0_20px_rgba(34,211,238,0.45)]">
              <SupportHeadsetIcon className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                BNX Support &amp; Creator Hub
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Founded by NIROB (BNX FF / BNX AI STUDIO)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Official Social Channels (Dynamic Admin-Synced + App Deep-Link Fallback) */}
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => openSocialUrlWithAppFallback('telegram', mergedSocial.telegram)}
              className="group flex flex-col items-center gap-1.5 rounded-2xl border border-sky-500/30 bg-sky-500/10 p-3 text-center transition hover:border-sky-400 hover:bg-sky-500/20"
            >
              <TelegramVectorIcon className="h-6 w-6 transition group-hover:scale-110" />
              <span className="text-xs font-bold text-slate-900 dark:text-white">Telegram</span>
              <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-sky-500">
                Open <ExternalLink className="h-2.5 w-2.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => openSocialUrlWithAppFallback('youtube', mergedSocial.youtube)}
              className="group flex flex-col items-center gap-1.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-center transition hover:border-rose-400 hover:bg-rose-500/20"
            >
              <YouTubeVectorIcon className="h-6 w-6 transition group-hover:scale-110" />
              <span className="text-xs font-bold text-slate-900 dark:text-white">YouTube</span>
              <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-rose-500">
                Open <ExternalLink className="h-2.5 w-2.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => openSocialUrlWithAppFallback('tiktok', mergedSocial.tiktok)}
              className="group flex flex-col items-center gap-1.5 rounded-2xl border border-fuchsia-500/30 bg-fuchsia-500/10 p-3 text-center transition hover:border-fuchsia-400 hover:bg-fuchsia-500/20"
            >
              <TikTokVectorIcon className="h-6 w-6 transition group-hover:scale-110" />
              <span className="text-xs font-bold text-slate-900 dark:text-white">TikTok</span>
              <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-fuchsia-400">
                Open <ExternalLink className="h-2.5 w-2.5" />
              </span>
            </button>
          </div>

          {/* Creator & Studio Bot Shortcut */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-500/30 bg-indigo-500/10 p-3.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                <ShieldCheck className="h-4 w-4 text-cyan-400" />
                অফিশিয়াল সাপোর্ট ও Studio AI Bot
              </div>
              <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                আপনার অ্যাকাউন্টের বর্তমান পারমিশন, কোটা এবং অ্যাপ গাইডলাইন তাৎক্ষণিক দেখুন।
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenStudioBot();
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 px-3.5 text-xs font-bold text-white shadow-md"
            >
              <Bot className="h-3.5 w-3.5" />
              Studio AI Bot
            </button>
          </div>

          {/* Direct Report Form to Admin Mailbox */}
          <form
            onSubmit={handleSubmit}
            className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60"
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-display text-xs font-bold text-slate-900 dark:text-white">
                <Sparkles className="h-3.5 w-3.5 text-cyan-500" />
                সরাসরি অ্যাডমিন রিপোর্ট / সাপোর্ট টিকিট
              </span>
              {sent && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-500">
                  <CheckCircle2 className="h-3.5 w-3.5" /> পাঠানো হয়েছে
                </span>
              )}
            </div>
            <input
              value={subject}
              onChange={(e) => {
                setSent(false);
                setSubject(e.target.value);
              }}
              placeholder="বিষয় (যেমন: APK বিল্ড সাহায্য / PRO অ্যাক্সেস / বাগ রিপোর্ট)…"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <textarea
              rows={3}
              value={body}
              onChange={(e) => {
                setSent(false);
                setBody(e.target.value);
              }}
              placeholder="আপনার সমস্যা বা অনুরোধ বিস্তারিত লিখুন (মেইলবক্সে অ্যাডমিনের সাথে ২-ওয়ে কথা বলতে পারবেন)…"
              className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={sending || !subject.trim() || !body.trim()}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-indigo-500 to-fuchsia-500 text-xs font-bold text-white shadow-lg disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {sending ? 'পাঠানো হচ্ছে…' : 'অ্যাডমিন মেইলবক্সে পাঠান'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
