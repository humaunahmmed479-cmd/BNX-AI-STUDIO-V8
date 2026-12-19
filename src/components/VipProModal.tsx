import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  ExternalLink,
  KeyRound,
  Loader2,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import type {
  PackagePricingConfig,
  PaymentGatewayConfig,
  SmsVerifyResult,
  SocialLinksConfig,
} from '../types';
import {
  DEFAULT_PACKAGE_PRICES,
  DEFAULT_PAYMENT_GATEWAY,
  DEFAULT_SOCIAL_LINKS,
  OWNER_EMAIL,
  openSocialUrlWithAppFallback,
} from '../lib/storage';
import { TelegramVectorIcon } from './BrandIcons';

export interface SmsVerifyRequestPayload {
  planId: 'starter_7d' | 'pro_30d' | 'lifetime_elite';
  planLabel: string;
  expectedPriceBdt: number;
  trxId: string;
}

interface VipProModalProps {
  onClose: () => void;
  onRedeem: (code: string) => Promise<void>;
  onRequestVip: () => void;
  onVerifySmsPayment?: (payload: SmsVerifyRequestPayload) => Promise<SmsVerifyResult>;
  onToast?: (msg: string) => void;
  userEmail?: string;
  packagePrices?: PackagePricingConfig;
  paymentGateway?: PaymentGatewayConfig;
  socialLinks?: SocialLinksConfig;
}

interface ProPlanCard {
  id: 'starter_7d' | 'pro_30d' | 'lifetime_elite';
  name: string;
  duration: string;
  priceBdtNum: number;
  priceBdt: string;
  priceUsd: string;
  badge?: string;
  highlight?: boolean;
  features: string[];
}

const PRO_PLANS_BASE: Array<Omit<ProPlanCard, 'priceBdtNum' | 'priceBdt' | 'priceUsd'>> = [
  {
    id: 'starter_7d',
    name: '7 Days Starter',
    duration: '৭ দিনের প্রো ট্রায়াল',
    features: [
      'Unlimited Image Generation (Photo Studio)',
      'Next-Level High-Speed Reasoning (XHIGH)',
      'Auto App & Termux Automation Access',
      'Instant APK Build Priority Queue',
      'Priority Support Access',
    ],
  },
  {
    id: 'pro_30d',
    name: '30 Days Pro',
    duration: '৩০ দিনের মাস্টার প্ল্যান',
    badge: 'Recommended',
    highlight: true,
    features: [
      'Unlimited Image Generation & HD Exports',
      'Next-Level High-Speed Reasoning (TURBO)',
      'Auto App, Macro & Termux Automation',
      'Instant APK Build & GitHub Auto-Fix',
      'Priority Support (@bnxknirob)',
    ],
  },
  {
    id: 'lifetime_elite',
    name: 'Lifetime Elite',
    duration: 'লাইফটাইম ভিআইপি',
    badge: 'VIP Elite',
    features: [
      'Unlimited Image Generation Forever',
      'Next-Level High-Speed Reasoning Unlimited',
      'Full Auto App, Overlay & Termux Automation',
      'Instant APK Build & Netlify/Replit Hub',
      '24/7 Priority VIP Support — Zero Expiry',
    ],
  },
];

export const VipProModal: React.FC<VipProModalProps> = ({
  onClose,
  onRedeem,
  onRequestVip,
  onVerifySmsPayment,
  onToast,
  userEmail,
  packagePrices,
  paymentGateway,
  socialLinks,
}) => {
  const [selectedPlanId, setSelectedPlanId] = useState<'starter_7d' | 'pro_30d' | 'lifetime_elite'>('pro_30d');
  const [trxId, setTrxId] = useState('');
  const [verifyingSms, setVerifyingSms] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const mergedPrices: PackagePricingConfig = {
    ...DEFAULT_PACKAGE_PRICES,
    ...(packagePrices || {}),
  };
  const mergedGateway: PaymentGatewayConfig = {
    ...DEFAULT_PAYMENT_GATEWAY,
    ...(paymentGateway || {}),
  };
  const mergedSocial: SocialLinksConfig = {
    ...DEFAULT_SOCIAL_LINKS,
    ...(socialLinks || {}),
  };

  const gatewayChannels = [
    { key: 'bkash', label: 'bKash Personal (SMS Auto-Verify)', value: mergedGateway.bkash?.trim() || '' },
    { key: 'nagad', label: 'Nagad Personal (SMS Auto-Verify)', value: mergedGateway.nagad?.trim() || '' },
    { key: 'rocket', label: 'Rocket Personal', value: mergedGateway.rocket?.trim() || '' },
    { key: 'binance', label: 'Binance Pay ID', value: mergedGateway.binancePay?.trim() || '' },
  ].filter((c) => Boolean(c.value));

  const dynamicPlans: ProPlanCard[] = PRO_PLANS_BASE.map((plan) => {
    if (plan.id === 'starter_7d') {
      const bdt = Number(mergedPrices.starter7dBdt) || DEFAULT_PACKAGE_PRICES.starter7dBdt;
      const usd = Number(mergedPrices.starter7dUsd) || DEFAULT_PACKAGE_PRICES.starter7dUsd;
      return {
        ...plan,
        priceBdtNum: bdt,
        priceBdt: `৳${bdt.toLocaleString('en-US')}`,
        priceUsd: `$${usd}`,
      };
    }
    if (plan.id === 'pro_30d') {
      const bdt = Number(mergedPrices.pro30dBdt) || DEFAULT_PACKAGE_PRICES.pro30dBdt;
      const usd = Number(mergedPrices.pro30dUsd) || DEFAULT_PACKAGE_PRICES.pro30dUsd;
      return {
        ...plan,
        priceBdtNum: bdt,
        priceBdt: `৳${bdt.toLocaleString('en-US')}`,
        priceUsd: `$${usd}`,
      };
    }
    const bdt = Number(mergedPrices.lifetimeBdt) || DEFAULT_PACKAGE_PRICES.lifetimeBdt;
    const usd = Number(mergedPrices.lifetimeUsd) || DEFAULT_PACKAGE_PRICES.lifetimeUsd;
    return {
      ...plan,
      priceBdtNum: bdt,
      priceBdt: `৳${bdt.toLocaleString('en-US')}`,
      priceUsd: `$${usd}`,
    };
  });

  const selectedPlan = dynamicPlans.find((p) => p.id === selectedPlanId) || dynamicPlans[1];

  const handleCopy = (key: string, value: string) => {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(value).then(() => {
        setCopiedKey(key);
        onToast?.(`কপি হয়েছে: ${value}`);
        window.setTimeout(() => setCopiedKey(null), 1800);
      });
    }
  };

  const handleRedeem = async () => {
    setBusy(true);
    try {
      await onRedeem(code);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifySmsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTrx = trxId.trim().toUpperCase();
    if (cleanTrx.length < 4) {
      const msg = 'সঠিক bKash বা Nagad Transaction ID (TrxID) লিখুন।';
      setVerifyFeedback({ ok: false, msg });
      onToast?.(msg);
      return;
    }
    setVerifyingSms(true);
    setVerifyFeedback(null);
    try {
      if (!onVerifySmsPayment) {
        onRequestVip();
        return;
      }
      const result = await onVerifySmsPayment({
        planId: selectedPlan.id,
        planLabel: selectedPlan.name,
        expectedPriceBdt: selectedPlan.priceBdtNum,
        trxId: cleanTrx,
      });
      if (result.ok) {
        const okMsg = `পেমেন্ট সফলভাবে ভেরিফাই হয়েছে! ${selectedPlan.name} (${selectedPlan.priceBdt}) PRO সক্রিয় — মেয়াদ: ${result.proExpiryDate || 'Active'}`;
        setVerifyFeedback({ ok: true, msg: okMsg });
        setTrxId('');
      } else {
        setVerifyFeedback({
          ok: false,
          msg: result.reason || 'পেমেন্ট যাচাই করা যায়নি। অনুগ্রহ করে সঠিক TrxID ও নির্ধারিত টাকা যাচাই করুন।',
        });
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'SMS পেমেন্ট যাচাই ব্যর্থ হয়েছে।';
      setVerifyFeedback({ ok: false, msg: errMsg });
      onToast?.(errMsg);
    } finally {
      setVerifyingSms(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-md sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-violet-500/40 bg-white/95 shadow-[0_0_60px_rgba(139,92,246,0.3)] backdrop-blur-xl dark:bg-[#0B1120]/95"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-cyan-500/12 via-violet-500/12 to-fuchsia-500/12 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-tr from-cyan-400 via-purple-500 to-pink-500 text-white shadow-[0_0_24px_rgba(168,85,247,0.5)]">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-black text-slate-900 dark:text-white sm:text-lg">
                BNX AI STUDIO — PRO VIP Membership
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                প্যাকেজ নির্বাচন করে bKash / Nagad-এ নির্ধারিত টাকা পাঠান এবং TrxID দিয়ে তাৎক্ষণিক PRO আনলক করুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close PRO modal"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
          {/* 3 Fixed-Price Dynamic Pricing Cards */}
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
            {dynamicPlans.map((plan) => {
              const active = selectedPlanId === plan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => {
                    setSelectedPlanId(plan.id);
                    setVerifyFeedback(null);
                  }}
                  className={`relative flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                    active
                      ? 'border-cyan-400 bg-gradient-to-b from-cyan-500/12 via-violet-500/10 to-fuchsia-500/10 shadow-[0_0_28px_rgba(34,211,238,0.22)] ring-1 ring-cyan-400/50'
                      : plan.highlight
                      ? 'border-violet-500/45 bg-slate-50 hover:border-cyan-400/60 dark:bg-slate-900/75'
                      : 'border-slate-200 bg-slate-50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-slate-700'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-black text-slate-900 dark:text-white">
                        {plan.name}
                      </span>
                      {plan.badge && (
                        <span className="rounded-lg bg-gradient-to-r from-cyan-500 to-fuchsia-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                          {plan.badge}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {plan.duration}
                    </div>
                    <div className="mt-3 flex items-baseline gap-2 font-mono tabular-nums">
                      <span className="text-2xl font-black text-slate-900 dark:text-white">
                        {plan.priceBdt}
                      </span>
                      <span className="text-xs font-semibold text-cyan-600 dark:text-cyan-400">
                        / {plan.priceUsd}
                      </span>
                    </div>
                    <ul className="mt-3 space-y-1.5 border-t border-slate-200/80 pt-3 dark:border-slate-800">
                      {plan.features.map((feat) => (
                        <li
                          key={feat}
                          className="flex items-start gap-1.5 text-[11px] leading-snug text-slate-700 dark:text-slate-300"
                        >
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div
                    className={`mt-4 flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition ${
                      active
                        ? 'bg-gradient-to-r from-cyan-500 to-indigo-600 text-white'
                        : 'border border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Zap className="h-3.5 w-3.5" />
                    {active ? 'Selected Plan' : 'Select Plan'}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Automated Payment Channels & TrxID SMS Verification */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Official Payment Numbers with One-Tap Copy */}
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/65">
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-white">
                <Wallet className="h-4 w-4 text-cyan-500" />
                অফিশিয়াল bKash / Nagad পেমেন্ট নম্বর
              </div>
              <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                {mergedGateway.instructions ||
                  `নিচের bKash বা Nagad নম্বরে ঠিক ${selectedPlan.priceBdt} (${selectedPlan.priceBdtNum} টাকা) Send Money করুন। কম বা বেশি পাঠালে স্বয়ংক্রিয় ভেরিফিকেশন সম্পন্ন হবে না।`}
              </p>

              <div className="space-y-2 text-xs">
                {gatewayChannels.map((ch) => (
                  <div
                    key={ch.key}
                    className="flex items-center justify-between gap-2 rounded-xl border border-cyan-500/25 bg-white px-3 py-2 dark:border-cyan-500/20 dark:bg-slate-900"
                  >
                    <div className="min-w-0 truncate">
                      <div className="text-[10px] font-semibold text-slate-500">{ch.label}</div>
                      <div className="truncate font-mono font-bold text-slate-900 tabular-nums dark:text-white">
                        {ch.value}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(ch.key, ch.value)}
                      className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-3 text-[11px] font-semibold hover:border-cyan-500 dark:border-slate-700"
                    >
                      {copiedKey === ch.key ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      Copy
                    </button>
                  </div>
                ))}

                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex min-w-0 items-center gap-2">
                    <TelegramVectorIcon className="h-4 w-4 shrink-0" />
                    <div className="truncate">
                      <div className="text-[10px] font-semibold text-slate-500">Admin Telegram</div>
                      <div className="font-mono font-bold text-slate-900 dark:text-white">@bnxknirob</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopy('tg', '@bnxknirob')}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-[11px] font-semibold dark:border-slate-700"
                    >
                      {copiedKey === 'tg' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                      Copy
                    </button>
                    <button
                      type="button"
                      onClick={() => openSocialUrlWithAppFallback('telegram', mergedSocial.telegram)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-sky-500 px-2.5 text-[11px] font-bold text-white"
                    >
                      Open <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
                  <div className="min-w-0 truncate">
                    <div className="text-[10px] font-semibold text-slate-500">Master Admin Email</div>
                    <div className="truncate font-mono font-bold text-slate-900 dark:text-white">
                      {OWNER_EMAIL}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('email', OWNER_EMAIL)}
                    className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-[11px] font-semibold dark:border-slate-700"
                  >
                    {copiedKey === 'email' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                    Copy
                  </button>
                </div>

                {gatewayChannels.length === 0 && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
                    <div className="min-w-0">
                      <div className="text-[10px] font-semibold text-slate-500">bKash / Nagad</div>
                      <div className="text-[11px] font-bold text-amber-600 dark:text-amber-300">
                        @bnxknirob থেকে পেমেন্ট নম্বর নিন
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy('payreq', `BNX PRO Plan: ${selectedPlan.name} (${selectedPlan.priceBdt}) | User: ${userEmail || ''}`)}
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-[11px] font-semibold dark:border-slate-700"
                    >
                      {copiedKey === 'payreq' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                      Copy Plan
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Automated Cloud Firestore SMS TrxID Verification */}
            <form
              onSubmit={handleVerifySmsSubmit}
              className="flex flex-col justify-between space-y-3 rounded-2xl border border-cyan-500/35 bg-slate-50 p-4 dark:bg-slate-950/65"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
                    <Sparkles className="h-4 w-4 text-fuchsia-500" />
                    Automated SMS TrxID Verification
                  </span>
                  <span className="font-mono text-[11px] font-bold text-cyan-600 tabular-nums dark:text-cyan-400">
                    {selectedPlan.name} · {selectedPlan.priceBdt}
                  </span>
                </div>

                <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 px-3 py-2.5 text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
                  <div>
                    নির্ধারিত মূল্য: <strong className="font-mono text-cyan-600 dark:text-cyan-300">{selectedPlan.priceBdt} ({selectedPlan.priceBdtNum} BDT)</strong>
                  </div>
                  <div className="mt-0.5 text-slate-500 dark:text-slate-400">
                    ২৪ ঘণ্টার মধ্যে প্রাপ্ত bKash/Nagad SMS রেকর্ড থেকে TrxID ও ঠিক {selectedPlan.priceBdtNum} টাকা মিললে স্বয়ংক্রিয়ভাবে PRO সক্রিয় হবে।
                  </div>
                </div>

                {verifyFeedback && (
                  <div
                    className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                      verifyFeedback.ok
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {verifyFeedback.ok ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <span>{verifyFeedback.msg}</span>
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    Transaction ID (TrxID) লিখুন
                  </label>
                  <input
                    value={trxId}
                    onChange={(e) => setTrxId(e.target.value)}
                    placeholder="উদাহরণ: BKH82M9K2P বা 73J9X4Q1"
                    autoComplete="off"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 uppercase outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={verifyingSms || trxId.trim().length < 4}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-purple-500 to-pink-500 px-4 text-xs font-extrabold text-white shadow-md transition hover:brightness-110 disabled:opacity-50"
              >
                {verifyingSms ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                {verifyingSms ? 'Cloud Firestore SMS যাচাই হচ্ছে…' : 'Verify Payment & Activate PRO'}
              </button>
            </form>
          </div>

          {/* Bottom VIP Passcode / Approved TrxID Redemption Bar */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/65">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                <KeyRound className="h-3.5 w-3.5 text-amber-500" />
                VIP Passcode / Legacy Approved TrxID (Starter: <code className="font-mono text-cyan-600 dark:text-cyan-400">BNX-PRO-2026</code>)
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" /> Atomic Firestore Lock · 24h Window
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="অ্যাডমিন অনুমোদিত TrxID বা VIP পাসকোড লিখুন…"
                className="min-w-[180px] flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={busy || !code.trim()}
                onClick={handleRedeem}
                className="min-h-[44px] rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 text-xs font-extrabold text-white disabled:opacity-50"
              >
                Unlock PRO Now
              </button>
              <button
                type="button"
                onClick={onRequestVip}
                className="min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-xs font-semibold text-slate-700 hover:border-cyan-500 dark:border-slate-700 dark:text-slate-200"
              >
                Request VIP Review
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
