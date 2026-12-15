import React, { useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Inbox,
  Mail,
  Send,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type { MailReplyItem, StudioMailItem, UserFeatureAccess, UserRecord } from '../types';
import { subscribeMailReplies } from '../lib/firebase';

interface ReportInboxModalProps {
  mails: StudioMailItem[];
  currentUser: UserRecord;
  isAdmin: boolean;
  isProActive: boolean;
  speakingTurnId: string | null;
  initialTab?: 'inbox' | 'bot' | 'report';
  onSpeakText: (id: string, text: string) => void;
  onStopSpeak: () => void;
  onClose: () => void;
  onMarkMailRead: (mailId: string) => void;
  onSendReport: (subject: string, body: string) => Promise<void> | void;
  onReplyMail: (mailId: string, text: string) => Promise<void> | void;
}

interface BotChatItem {
  id: string;
  role: 'user' | 'bot';
  text: string;
}

const ThreadRepliesSection: React.FC<{
  mail: StudioMailItem;
  speakingTurnId: string | null;
  onSpeakText: (id: string, text: string) => void;
  onStopSpeak: () => void;
  onReplyMail: (mailId: string, text: string) => Promise<void> | void;
}> = ({ mail, speakingTurnId, onSpeakText, onStopSpeak, onReplyMail }) => {
  const [cloudReplies, setCloudReplies] = useState<MailReplyItem[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const unsub = subscribeMailReplies(mail.id, (rows) => {
      setCloudReplies(rows);
    });
    return unsub;
  }, [mail.id]);

  // Merge cloud & local replies without duplicates
  const mergedReplies = React.useMemo(() => {
    const map = new Map<string, MailReplyItem>();
    for (const r of mail.replies || []) map.set(r.id, r);
    for (const r of cloudReplies) map.set(r.id, r);
    return Array.from(map.values());
  }, [cloudReplies, mail.replies]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || sending) return;
    setSending(true);
    try {
      await onReplyMail(mail.id, replyText.trim());
      setReplyText('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mt-3 space-y-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
      {mergedReplies.length > 0 && (
        <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
          {mergedReplies.map((rep) => {
            const speakKey = `mail_rep_${rep.id}`;
            const isSpeaking = speakingTurnId === speakKey;
            return (
              <div
                key={rep.id}
                className={`rounded-xl border px-3 py-2 text-xs ${
                  rep.authorRole === 'ADMIN'
                    ? 'border-cyan-500/35 bg-cyan-500/10'
                    : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">
                    {rep.authorName}{' '}
                    <span className="font-mono text-[10px] text-cyan-500">
                      [{rep.authorRole}]
                    </span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] text-slate-400">{rep.createdAt}</span>
                    <button
                      type="button"
                      onClick={() => (isSpeaking ? onStopSpeak() : onSpeakText(speakKey, rep.text))}
                      title={isSpeaking ? 'Stop Voice' : 'Listen Voice Reply'}
                      className={`flex h-6 w-6 items-center justify-center rounded-lg border ${
                        isSpeaking
                          ? 'border-pink-500 bg-pink-500/15 text-pink-500'
                          : 'border-slate-200 text-slate-500 hover:border-cyan-500 dark:border-slate-700'
                      }`}
                    >
                      {isSpeaking ? <Square className="h-2.5 w-2.5" /> : <Volume2 className="h-3 w-3" />}
                    </button>
                  </div>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-slate-700 dark:text-slate-200">{rep.text}</p>
              </div>
            );
          })}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex gap-1.5">
        <input
          value={replyText}
          onChange={(e) => setReplyText(e.target.value)}
          placeholder="রিপ্লাই লিখুন…"
          className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900"
        />
        <button
          type="submit"
          disabled={sending || !replyText.trim()}
          className="inline-flex min-h-[32px] items-center gap-1 rounded-xl bg-cyan-600 px-3 text-[11px] font-bold text-white disabled:opacity-50"
        >
          <Send className="h-3 w-3" /> Reply
        </button>
      </form>
    </div>
  );
};

export const ReportInboxModal: React.FC<ReportInboxModalProps> = ({
  mails,
  currentUser,
  isAdmin,
  isProActive,
  speakingTurnId,
  initialTab = 'inbox',
  onSpeakText,
  onStopSpeak,
  onClose,
  onMarkMailRead,
  onSendReport,
  onReplyMail,
}) => {
  const [tab, setTab] = useState<'inbox' | 'bot' | 'report'>(initialTab);
  const [expandedMailId, setExpandedMailId] = useState<string | null>(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  // Studio AI Bot State
  const [botInput, setBotInput] = useState('');
  const [botHistory, setBotHistory] = useState<BotChatItem[]>([
    {
      id: 'bot_welcome',
      role: 'bot',
      text: `হ্যালো ${currentUser.displayName}! আমি Studio AI Bot। আপনার অ্যাকাউন্টের বর্তমান পারমিশন, কোটা, Developer Access অথবা অ্যাপ ব্যবহারের নিয়ম সম্পর্কে জানতে নিচে প্রশ্ন করুন।`,
    },
  ]);

  const emailLower = currentUser.email.toLowerCase();
  const visibleMails = mails.filter(
    (m) =>
      isAdmin ||
      m.type === 'broadcast' ||
      (m.type === 'direct' &&
        (m.recipientUid === currentUser.uid || m.recipientEmail.toLowerCase() === emailLower)) ||
      m.authorUid === currentUser.uid
  );

  // Auto-mark visible incoming messages read when modal is viewed on inbox
  useEffect(() => {
    if (tab !== 'inbox') return;
    for (const m of visibleMails) {
      if (
        (m.type === 'broadcast' ||
          (m.type === 'direct' &&
            (m.recipientUid === currentUser.uid || m.recipientEmail.toLowerCase() === emailLower))) &&
        !m.readByUids.includes(currentUser.uid)
      ) {
        onMarkMailRead(m.id);
      }
    }
  }, [tab, visibleMails, currentUser.uid, emailLower, onMarkMailRead]);

  const buildBotAnswer = (qRaw: string): string => {
    const q = qRaw.toLowerCase();
    const feats: UserFeatureAccess = {
      photo: currentUser.features?.photo ?? true,
      video: currentUser.features?.video ?? true,
      coding: currentUser.features?.coding ?? true,
      apkBuild: currentUser.features?.apkBuild ?? true,
      developer: currentUser.features?.developer ?? false,
      aiCommand: currentUser.features?.aiCommand ?? false,
      aiApp: currentUser.features?.aiApp ?? false,
      displayOver: currentUser.features?.displayOver ?? false,
    };

    if (/developer|dev|token|ডেভেলপার|টোকেন/i.test(q)) {
      return feats.developer || isAdmin
        ? `আপনার **Developer Option চালু আছে**। Settings > Developer Option থেকে আপনি শুধু আপনার নিজের সেশনের জন্য GitHub টোকেন ব্যবহার করে রিপো ইমপোর্ট ও পাবলিশ করতে পারবেন।`
        : `আপনার অ্যাকাউন্টে **Developer Option বর্তমানে বন্ধ (OFF)** আছে। এটি চালু করতে Support Hub বা Settings > Developer Option থেকে **"Request Developer Access"** বাটনে চাপুন — মাস্টার অ্যাডমিন আপনার অ্যাকাউন্টে এটি অ্যাক্টিভেট করে দেবেন।`;
    }
    if (/pro|vip|expiry|মেয়াদ|প্রো/i.test(q)) {
      return isProActive
        ? `আপনার অ্যাকাউন্টটি **${currentUser.role}** স্ট্যাটাসে সক্রিয় আছে!${
            currentUser.proExpiresAt ? ` মেয়াদ শেষ: ${currentUser.proExpiresAt}` : ' (কোনো মেয়াদ-সীমা নেই)'
          }।`
        : `আপনি বর্তমানে **FREE (${currentUser.role})** প্ল্যানে আছেন। PRO VIP অ্যাক্সেসের জন্য পাসকোড ব্যবহার করুন অথবা অ্যাডমিনকে Request VIP পাঠান।`;
    }
    if (/apk|android|build|এপিকে/i.test(q)) {
      return feats.apkBuild || isAdmin
        ? `আপনার **Android APK Build পারমিশন চালু (ON)** আছে। চ্যাটে অ্যাপ তৈরি করতে বললেই অথবা Projects ট্যাব থেকে সরাসরি Cloud APK বিল্ড করতে পারবেন।`
        : `দুঃখিত, অ্যাডমিন আপনার অ্যাকাউন্টের APK বিল্ড পারমিশন সাময়িকভাবে বন্ধ রেখেছেন।`;
    }

    return `### আপনার অ্যাকাউন্ট পারমিশন রিপোর্ট (${currentUser.displayName})
* **রোল ও প্ল্যান:** ${currentUser.role}${isProActive && currentUser.proExpiresAt ? ` (মেয়াদ: ${currentUser.proExpiresAt})` : ''}
* **ক্রেডিট ব্যালেন্স:** ${currentUser.balance ?? 500} · **দৈনিক কোটা:** ${currentUser.dailyCount}/${currentUser.dailyLimit}
* **Photo Gen:** ${feats.photo || isAdmin ? 'ON ✓' : 'OFF ✕'}
* **Video & Motion:** ${feats.video || isAdmin ? 'ON ✓' : 'OFF ✕'}
* **Coding & Web:** ${feats.coding || isAdmin ? 'ON ✓' : 'OFF ✕'}
* **APK Cloud Build:** ${feats.apkBuild || isAdmin ? 'ON ✓' : 'OFF ✕'}
* **Developer Option:** ${feats.developer || isAdmin ? 'ON ✓ (Isolated Session)' : 'OFF (Admin Approval Required)'}`;
  };

  const handleBotSend = (preset?: string) => {
    const text = (preset ?? botInput).trim();
    if (!text) return;
    const reply = buildBotAnswer(text);
    setBotHistory((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, role: 'user', text },
      { id: `b_${Date.now() + 1}`, role: 'bot', text: reply },
    ]);
    if (!preset) setBotInput('');
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !body.trim() || sending) return;
    setSending(true);
    try {
      await onSendReport(subject.trim(), body.trim());
      setSubject('');
      setBody('');
      setTab('inbox');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[86vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-cyan-500" />
            <div>
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                Two-Way Mailbox &amp; Studio AI Bot
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                ভয়েস রিপ্লাই, সরাসরি থ্রেড চ্যাট ও পারমিশন গাইড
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

        {/* 3 Tabs */}
        <div className="grid grid-cols-3 gap-1.5 border-b border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
          <button
            type="button"
            onClick={() => setTab('inbox')}
            className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl text-xs font-bold transition ${
              tab === 'inbox'
                ? 'bg-cyan-600 text-white'
                : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            <Inbox className="h-3.5 w-3.5" />
            Inbox ({visibleMails.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('bot')}
            className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl text-xs font-bold transition ${
              tab === 'bot'
                ? 'bg-gradient-to-r from-indigo-500 to-fuchsia-500 text-white'
                : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            Studio AI Bot
          </button>
          <button
            type="button"
            onClick={() => setTab('report')}
            className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl text-xs font-bold transition ${
              tab === 'report'
                ? 'bg-indigo-600 text-white'
                : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            <Send className="h-3.5 w-3.5" />
            New Ticket
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {tab === 'inbox' && (
            <div className="space-y-3">
              {visibleMails.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                  এখনো কোনো মেসেজ বা নোটিফিকেশন আসেনি।
                </div>
              ) : (
                visibleMails.map((mail) => {
                  const isRead = mail.readByUids.includes(currentUser.uid);
                  const expanded = expandedMailId === mail.id;
                  const speakKey = `mail_body_${mail.id}`;
                  const isSpeaking = speakingTurnId === speakKey;
                  return (
                    <div
                      key={mail.id}
                      onClick={() => {
                        onMarkMailRead(mail.id);
                        setExpandedMailId(expanded ? null : mail.id);
                      }}
                      className={`cursor-pointer rounded-2xl border p-3.5 transition ${
                        !isRead && mail.authorUid !== currentUser.uid
                          ? 'border-cyan-500/50 bg-cyan-500/5'
                          : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 text-[10px] font-bold text-indigo-600 uppercase dark:text-indigo-300">
                              {mail.type === 'broadcast'
                                ? 'Admin Broadcast'
                                : mail.type === 'direct'
                                ? 'Direct Message'
                                : 'Support Ticket'}
                            </span>
                            {!isRead && mail.authorUid !== currentUser.uid && (
                              <span className="h-2 w-2 rounded-full bg-[#FF3B30]" />
                            )}
                            {mail.resolved && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-500">
                                <CheckCircle2 className="h-3 w-3" /> Resolved
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-xs font-bold text-slate-900 dark:text-white">
                            {mail.subject}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] text-slate-400">
                            {mail.createdAt}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isSpeaking) {
                                onStopSpeak();
                              } else {
                                onSpeakText(speakKey, `${mail.subject}. ${mail.body}`);
                              }
                            }}
                            title={isSpeaking ? 'Stop Voice' : 'Listen Voice (TTS)'}
                            className={`flex h-7 w-7 items-center justify-center rounded-lg border ${
                              isSpeaking
                                ? 'border-pink-500 bg-pink-500/15 text-pink-500'
                                : 'border-slate-200 text-slate-500 hover:border-cyan-500 dark:border-slate-700'
                            }`}
                          >
                            {isSpeaking ? <Square className="h-3 w-3" /> : <Volume2 className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      </div>

                      <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                        {mail.body}
                      </p>

                      <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                        <span>From: {mail.authorName}</span>
                        <span className="font-semibold text-cyan-500">
                          {expanded ? 'Hide Thread ▲' : 'Open Replies / Reply ▼'}
                        </span>
                      </div>

                      {expanded && (
                        <div onClick={(e) => e.stopPropagation()}>
                          <ThreadRepliesSection
                            mail={mail}
                            speakingTurnId={speakingTurnId}
                            onSpeakText={onSpeakText}
                            onStopSpeak={onStopSpeak}
                            onReplyMail={onReplyMail}
                          />
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'bot' && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-1.5">
                {[
                  'আমার অ্যাকাউন্টের পারমিশন কী কী?',
                  'Developer Option কীভাবে পাব?',
                  'আমার PRO মেয়াদ কবে পর্যন্ত?',
                  'APK বিল্ড চালু আছে কি?',
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleBotSend(q)}
                    className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 text-[11px] font-bold text-indigo-600 hover:bg-indigo-500/20 dark:text-indigo-300"
                  >
                    {q}
                  </button>
                ))}
              </div>

              <div className="max-h-72 space-y-2.5 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                {botHistory.map((item) => {
                  const spk = `bot_${item.id}`;
                  const active = speakingTurnId === spk;
                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl p-3 text-xs ${
                        item.role === 'user'
                          ? 'ml-8 bg-indigo-600 text-white'
                          : 'mr-4 border border-slate-200 bg-white text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1 text-[10px] font-bold opacity-80">
                          {item.role === 'bot' && <Sparkles className="h-3 w-3 text-cyan-400" />}
                          {item.role === 'bot' ? 'Studio AI Bot' : 'You'}
                        </span>
                        {item.role === 'bot' && (
                          <button
                            type="button"
                            onClick={() => (active ? onStopSpeak() : onSpeakText(spk, item.text))}
                            className="flex h-6 w-6 items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:border-cyan-500 dark:border-slate-700"
                          >
                            {active ? <Square className="h-2.5 w-2.5 text-pink-500" /> : <Volume2 className="h-3 w-3" />}
                          </button>
                        )}
                      </div>
                      <div className="mt-1 whitespace-pre-wrap leading-relaxed">{item.text}</div>
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleBotSend();
                }}
                className="flex gap-2"
              >
                <input
                  value={botInput}
                  onChange={(e) => setBotInput(e.target.value)}
                  placeholder="আপনার অ্যাকাউন্ট বা ব্যবহার নিয়ে যেকোনো প্রশ্ন লিখুন…"
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="submit"
                  disabled={!botInput.trim()}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-indigo-600 px-3.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" /> Ask
                </button>
              </form>
            </div>
          )}

          {tab === 'report' && (
            <form onSubmit={handleSubmitReport} className="space-y-3">
              <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3 text-xs text-slate-600 dark:text-slate-300">
                আপনার রিপোর্ট বা অনুরোধ সরাসরি Master Admin মেইলবক্সে জমা হবে এবং এখান থেকেই অ্যাডমিনের সাথে ২-ওয়ে রিপ্লাই করতে পারবেন।
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Subject / বিষয়</label>
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="যেমন: APK বিল্ড সমস্যা, PRO অ্যাক্সেস বা ফিচার রিকোয়েস্ট"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Message / বিস্তারিত</label>
                <textarea
                  rows={4}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="বিস্তারিত লিখুন…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <button
                type="submit"
                disabled={sending || !subject.trim() || !body.trim()}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 text-xs font-bold text-white disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {sending ? 'পাঠানো হচ্ছে…' : 'Send to Admin Mailbox'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
