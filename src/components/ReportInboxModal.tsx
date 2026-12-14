import React, { useEffect, useState } from 'react';
import { CheckCircle2, Inbox, Mail, Send, X } from 'lucide-react';
import type { StudioMailItem } from '../types';

interface ReportInboxModalProps {
  mails: StudioMailItem[];
  currentUid: string;
  currentEmail: string;
  onClose: () => void;
  onMarkMailRead: (mailId: string) => void;
  onSendReport: (subject: string, body: string) => Promise<void> | void;
}

export const ReportInboxModal: React.FC<ReportInboxModalProps> = ({
  mails,
  currentUid,
  currentEmail,
  onClose,
  onMarkMailRead,
  onSendReport,
}) => {
  const [tab, setTab] = useState<'inbox' | 'report'>('inbox');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  const inboxItems = mails.filter(
    (m) =>
      m.type === 'broadcast' ||
      (m.type === 'direct' &&
        (m.recipientUid === currentUid ||
          m.recipientEmail.toLowerCase() === currentEmail.toLowerCase()))
  );

  const mySentReports = mails.filter(
    (m) => m.type === 'report' && m.authorUid === currentUid
  );

  useEffect(() => {
    if (tab !== 'inbox') return;
    for (const item of inboxItems) {
      if (!item.readByUids.includes(currentUid)) {
        onMarkMailRead(item.id);
      }
    }
  }, [tab, inboxItems, currentUid, onMarkMailRead]);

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
        className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-cyan-500" />
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Inbox &amp; Admin Support
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:border-cyan-500 dark:border-slate-700 dark:text-slate-300"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-2 border-b border-slate-200 px-5 py-2.5 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setTab('inbox')}
            className={`inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition ${
              tab === 'inbox'
                ? 'bg-cyan-600 text-white'
                : 'border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <Inbox className="h-3.5 w-3.5" />
            Admin Inbox ({inboxItems.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('report')}
            className={`inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition ${
              tab === 'report'
                ? 'bg-indigo-600 text-white'
                : 'border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <Send className="h-3.5 w-3.5" />
            Report Admin
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'inbox' ? (
            <div className="space-y-3">
              {inboxItems.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  এখনো অ্যাডমিন থেকে কোনো বার্তা আসেনি।
                </div>
              ) : (
                inboxItems.map((mail) => (
                  <div
                    key={mail.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-cyan-600 dark:text-cyan-400">
                        {mail.type === 'broadcast' ? 'Admin Broadcast' : 'Direct Reply'} · {mail.authorName}
                      </span>
                      <span className="font-mono tabular-nums">{mail.createdAt}</span>
                    </div>
                    <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                      {mail.subject}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {mail.body}
                    </p>
                  </div>
                ))
              )}

              {mySentReports.length > 0 && (
                <div className="pt-2">
                  <div className="mb-2 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    আপনার পাঠানো রিপোর্ট ({mySentReports.length})
                  </div>
                  <div className="space-y-2">
                    {mySentReports.map((rep) => (
                      <div
                        key={rep.id}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {rep.subject}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-500">
                            {rep.resolved ? (
                              <>
                                <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                                Resolved
                              </>
                            ) : (
                              'Sent'
                            )}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {rep.body}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmitReport} className="space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                যেকোনো সমস্যা, রিকোয়েস্ট বা ফিচার ফিডব্যাক সরাসরি Master Admin-এর Mailbox-এ পাঠান।
              </p>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Subject
                </label>
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  maxLength={120}
                  placeholder="যেমন: APK বিল্ড বা প্রজেক্ট ফিচার রিকোয়েস্ট"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Details
                </label>
                <textarea
                  rows={4}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  maxLength={1800}
                  placeholder="আপনার বার্তা বিস্তারিত লিখুন…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={sending || !subject.trim() || !body.trim()}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 text-xs font-bold text-white disabled:opacity-50"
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
