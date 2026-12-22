import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Copy,
  Crown,
  Database,
  ExternalLink,
  Eye,
  FolderGit2,
  Github,
  KeyRound,
  Laptop,
  Loader2,
  Lock,
  Mail,
  Plus,
  Power,
  Receipt,
  RotateCw,
  Search,
  Send,
  Shield,
  ShieldAlert,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type {
  ActiveProvidersSummary,
  AdminTab,
  AdminTokensConfig,
  AdminTokensStatus,
  AiProviderId,
  ConnectedRepoRecord,
  DetectedAiModel,
  MailReplyItem,
  OtaUpdateConfig,
  PackagePricingConfig,
  PaymentGatewayConfig,
  PaymentRequestRecord,
  ProCodeRecord,
  SecurityAlert,
  SecurityStatusInfo,
  SmsTransactionRecord,
  SocialLinksConfig,
  StudioMailItem,
  StudioProfile,
  StudioState,
  StudioVisibilityConfig,
  TaskModelMap,
  TransactionRecord,
  UserFeatureAccess,
  UserFilter,
  UserRecord,
  VipTransactionRecord,
} from '../types';
import {
  APP_VERSION_CODE,
  APP_VERSION_NAME,
  BUILTIN_PROFILES,
  DEFAULT_FEATURE_ACCESS,
  DEFAULT_OTA_UPDATE,
  DEFAULT_PACKAGE_PRICES,
  DEFAULT_PAYMENT_GATEWAY,
  DEFAULT_SOCIAL_LINKS,
  DEFAULT_VISIBILITY_CONFIG,
  MODEL_CATALOG,
  TASK_MODEL_GUIDE,
  autoCorrectModelId,
  todayStr,
} from '../lib/storage';
import {
  adminListAllConnectedRepos,
  createSmsTransactionInFirestore,
  createVipTransactionInFirestore,
  deleteSmsTransactionInFirestore,
  deleteVipTransactionInFirestore,
  getCurrentIdToken,
  getFirebaseProjectInfo,
  listPaymentRequestsFromFirestore,
  listSmsTransactionsFromFirestore,
  listVipTransactionsFromFirestore,
  loadAdminTokensVault,
  purgeExpiredSmsTransactionsInFirestore,
  saveAdminTokensVault,
  sendFirebasePasswordReset,
  subscribeMailReplies,
  syncSecurityVaultMetadataToFirestore,
  updatePaymentRequestStatusInFirestore,
} from '../lib/firebase';
import { sha256Hex } from '../lib/crypto';

interface AdminConsoleSheetProps {
  state: StudioState;
  firebaseUserActive: boolean;
  deviceId: string;
  securityStatus: SecurityStatusInfo;
  speakingTurnId: string | null;
  onRefreshSecurityStatus: () => Promise<void>;
  onLockApp?: () => void;
  onBanDevice: (deviceId: string, reason: string, targetUid?: string) => Promise<void>;
  onUnbanDevice: (deviceId: string) => Promise<void>;
  onAddUserTransaction: (params: {
    uid: string;
    type: TransactionRecord['type'];
    amount: number;
    note: string;
    proExpiresAt?: string;
  }) => Promise<void>;
  onSyncGlobalConfig?: (override?: Partial<StudioState>) => Promise<boolean | void>;
  onSyncUsersFromFirebase?: () => Promise<void>;
  onAdminUpdateUser?: (
    uid: string,
    patch: {
      role?: 'USER' | 'PRO';
      isPro?: boolean;
      banned?: boolean;
      isBanned?: boolean;
      dailyLimit?: number;
      balance?: number;
      proExpiresAt?: string;
      proExpiryDate?: string;
      boundDeviceId?: string;
      deviceLockEnabled?: boolean;
      recoveryEmail?: string;
      recoveryPhone?: string;
      recoveryEmailVerified?: boolean;
      recoveryPhoneVerified?: boolean;
      features?: Partial<UserFeatureAccess>;
    }
  ) => Promise<void>;
  onSendAdminMail?: (params: {
    mode: 'broadcast' | 'direct';
    recipientUidOrEmail: string;
    subject: string;
    body: string;
  }) => Promise<void>;
  onReplyMail?: (mailId: string, text: string) => Promise<void>;
  onResolveMail?: (mailId: string, resolved: boolean) => Promise<void> | void;
  activeModels?: DetectedAiModel[];
  activeProviders?: ActiveProvidersSummary | null;
  onRefreshActiveModels?: () => Promise<void> | void;
  onSpeakText: (id: string, text: string) => void;
  onStopSpeak: () => void;
  onUpdateState: (updater: (prev: StudioState) => StudioState) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

const AdminMailThreadCard: React.FC<{
  rep: StudioMailItem;
  speakingTurnId: string | null;
  onSpeakText: (id: string, text: string) => void;
  onStopSpeak: () => void;
  onReplyMail?: (mailId: string, text: string) => Promise<void>;
  onResolveMail?: (mailId: string, resolved: boolean) => Promise<void> | void;
  onPrefillDirect: (rep: StudioMailItem) => void;
}> = ({
  rep,
  speakingTurnId,
  onSpeakText,
  onStopSpeak,
  onReplyMail,
  onResolveMail,
  onPrefillDirect,
}) => {
  const [cloudReplies, setCloudReplies] = useState<MailReplyItem[]>([]);
  const [replyInput, setReplyInput] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);

  useEffect(() => {
    const unsub = subscribeMailReplies(rep.id, (rows) => setCloudReplies(rows));
    return unsub;
  }, [rep.id]);

  const replies = React.useMemo(() => {
    const map = new Map<string, MailReplyItem>();
    for (const r of rep.replies || []) map.set(r.id, r);
    for (const r of cloudReplies) map.set(r.id, r);
    return Array.from(map.values());
  }, [cloudReplies, rep.replies]);

  const speakKey = `adm_mail_${rep.id}`;
  const isSpeaking = speakingTurnId === speakKey;

  const submitThreadReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onReplyMail || !replyInput.trim() || replyBusy) return;
    setReplyBusy(true);
    try {
      await onReplyMail(rep.id, replyInput.trim());
      setReplyInput('');
    } finally {
      setReplyBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold text-slate-900 dark:text-white">{rep.subject}</div>
          <div className="font-mono text-[11px] text-slate-500">
            {rep.authorName} · {rep.authorEmail} · UID: {rep.authorUid}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              isSpeaking ? onStopSpeak() : onSpeakText(speakKey, `${rep.subject}. ${rep.body}`)
            }
            title={isSpeaking ? 'Stop Voice' : 'Listen Voice (TTS)'}
            className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg border px-2 text-[11px] font-bold ${
              isSpeaking
                ? 'border-pink-500 bg-pink-500/15 text-pink-500'
                : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
            }`}
          >
            {isSpeaking ? <Square className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
            {isSpeaking ? 'Stop' : 'TTS'}
          </button>
          <button
            type="button"
            onClick={() => onPrefillDirect(rep)}
            className="min-h-[30px] rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-2.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-300"
          >
            Direct Mail
          </button>
          <button
            type="button"
            onClick={() => void onResolveMail?.(rep.id, !rep.resolved)}
            className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-[11px] font-semibold dark:border-slate-700"
          >
            <CheckCircle2 className="h-3 w-3 text-emerald-500" />
            {rep.resolved ? 'Resolved' : 'Mark Resolved'}
          </button>
        </div>
      </div>

      <p className="mt-1.5 whitespace-pre-wrap text-xs text-slate-600 dark:text-slate-300">
        {rep.body}
      </p>

      {replies.length > 0 && (
        <div className="mt-2.5 space-y-1.5 border-t border-slate-200 pt-2 dark:border-slate-800">
          {replies.map((r) => {
            const rKey = `adm_rep_${r.id}`;
            const rSpk = speakingTurnId === rKey;
            return (
              <div
                key={r.id}
                className={`rounded-lg border px-2.5 py-1.5 text-xs ${
                  r.authorRole === 'ADMIN'
                    ? 'border-cyan-500/35 bg-cyan-500/10'
                    : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">
                    {r.authorName}{' '}
                    <span className="font-mono text-[10px] text-cyan-500">[{r.authorRole}]</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => (rSpk ? onStopSpeak() : onSpeakText(rKey, r.text))}
                    className="flex h-6 w-6 items-center justify-center rounded border border-slate-200 text-slate-500 dark:border-slate-700"
                  >
                    {rSpk ? (
                      <Square className="h-2.5 w-2.5 text-pink-500" />
                    ) : (
                      <Volume2 className="h-3 w-3" />
                    )}
                  </button>
                </div>
                <p className="mt-0.5 text-slate-700 dark:text-slate-200">{r.text}</p>
              </div>
            );
          })}
        </div>
      )}

      {onReplyMail && (
        <form onSubmit={submitThreadReply} className="mt-2 flex gap-1.5">
          <input
            value={replyInput}
            onChange={(e) => setReplyInput(e.target.value)}
            placeholder="এই থ্রেডে সরাসরি ২-ওয়ে রিপ্লাই লিখুন…"
            className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900"
          />
          <button
            type="submit"
            disabled={replyBusy || !replyInput.trim()}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-xl bg-cyan-600 px-3 text-[11px] font-bold text-white disabled:opacity-50"
          >
            <Send className="h-3 w-3" /> Reply
          </button>
        </form>
      )}
    </div>
  );
};

export const AdminConsoleSheet: React.FC<AdminConsoleSheetProps> = ({
  state,
  firebaseUserActive,
  deviceId,
  securityStatus,
  speakingTurnId,
  onRefreshSecurityStatus,
  onLockApp,
  onBanDevice,
  onUnbanDevice,
  onAddUserTransaction,
  onSyncGlobalConfig,
  onSyncUsersFromFirebase,
  onAdminUpdateUser,
  onSendAdminMail,
  onReplyMail,
  onResolveMail,
  activeModels = [],
  activeProviders,
  onRefreshActiveModels,
  onSpeakText,
  onStopSpeak,
  onUpdateState,
  onClose,
  onToast,
}) => {
  const fbInfo = getFirebaseProjectInfo();
  const [freeLim, setFreeLim] = useState(String(state.freeDailyLimit));
  const [ann, setAnn] = useState(state.announcement);
  useEffect(() => {
    setFreeLim(String(state.freeDailyLimit));
  }, [state.freeDailyLimit]);
  useEffect(() => {
    setAnn(state.announcement);
  }, [state.announcement]);
  const [newProfName, setNewProfName] = useState('');
  const [newProfModel, setNewProfModel] = useState('gemini-4-hydrogen');
  const [newProfThinking, setNewProfThinking] = useState<'HIGH' | 'XHIGH' | 'MEDIUM'>('HIGH');
  const [newProfSys, setNewProfSys] = useState('');
  const [newUserModal, setNewUserModal] = useState(false);
  const [nuName, setNuName] = useState('');
  const [nuEmail, setNuEmail] = useState('');
  const [nuRole, setNuRole] = useState<'USER' | 'PRO'>('USER');
  const [pcCode, setPcCode] = useState('');
  const [pcMax, setPcMax] = useState('25');
  const [centralRepo, setCentralRepo] = useState(state.githubRepo || '');
  useEffect(() => {
    if (state.githubRepo) setCentralRepo(state.githubRepo);
  }, [state.githubRepo]);
  const [serverHasGhToken, setServerHasGhToken] = useState<boolean | null>(null);
  const [serverHasGeminiKey, setServerHasGeminiKey] = useState<boolean | null>(null);
  const [savingRepo, setSavingRepo] = useState(false);

  // Model Auto-Corrector state
  const [modelCheckInput, setModelCheckInput] = useState(state.selectedModel || 'gemini-4-hydrogen');
  useEffect(() => {
    if (state.selectedModel) setModelCheckInput(state.selectedModel);
  }, [state.selectedModel]);

  // Users search & inline edits (balance, limit, PRO expiry, transactions)
  const [userSearch, setUserSearch] = useState('');
  const [editingBalance, setEditingBalance] = useState<Record<string, string>>({});
  const [editingLimit, setEditingLimit] = useState<Record<string, string>>({});
  const [editingExpiry, setEditingExpiry] = useState<Record<string, string>>({});
  const [txOpenUid, setTxOpenUid] = useState<string | null>(null);
  const [txType, setTxType] = useState<TransactionRecord['type']>('credit');
  const [txAmount, setTxAmount] = useState('100');
  const [txNote, setTxNote] = useState('');
  const [txExpiry, setTxExpiry] = useState('');
  const [txBusy, setTxBusy] = useState(false);

  // Security Vault, PIN, Security Code, Visibility & Device Ban controls
  const [newPinInput, setNewPinInput] = useState('');
  const [encryptPinToggle, setEncryptPinToggle] = useState(true);
  const [lockOnStartToggle, setLockOnStartToggle] = useState(securityStatus.lockOnStart !== false);
  useEffect(() => {
    setLockOnStartToggle(securityStatus.lockOnStart !== false);
  }, [securityStatus.lockOnStart]);
  const [verifyPinInput, setVerifyPinInput] = useState('');
  const [verifyCodeInput, setVerifyCodeInput] = useState('');
  const [pinCheckStatus, setPinCheckStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [visSaving, setVisSaving] = useState(false);
  const [banDeviceIdInput, setBanDeviceIdInput] = useState('');
  const [banDeviceReasonInput, setBanDeviceReasonInput] = useState('');
  const [secBusy, setSecBusy] = useState(false);

  // Watermark local editor
  const [wmText, setWmText] = useState(state.watermark?.text || 'BNX AI STUDIO');
  useEffect(() => {
    if (state.watermark?.text) setWmText(state.watermark.text);
  }, [state.watermark?.text]);

  // Admin Mail Composer
  const [mailMode, setMailMode] = useState<'broadcast' | 'direct'>('broadcast');
  const [mailTarget, setMailTarget] = useState('');
  const [mailSubject, setMailSubject] = useState('');
  const [mailBody, setMailBody] = useState('');
  const [sendingMail, setSendingMail] = useState(false);

  // Tokens Vault Modal & Server Status State
  const [tokensModalOpen, setTokensModalOpen] = useState(false);
  const [tokensVault, setTokensVault] = useState<AdminTokensConfig>({
    githubPat: '',
    renderApiKey: '',
    netlifyToken: '',
    linuxAiApiKey: '',
    linuxAiBaseUrl: 'https://api.openai.com/v1',
    linuxAiModel: 'gpt-4o-mini',
    geminiApiKey: '',
    agentRouterToken: '',
    agentRouterBaseUrl: 'https://agentrouter.org/v1',
    groqApiKey: '',
    grokApiKey: '',
    openRouterApiKey: '',
    replicateToken: '',
    hfToken: '',
    ollamaBaseUrl: '',
    ollamaModel: 'llama3.2',
    disabledProviders: [],
  });
  const [serverTokensStatus, setServerTokensStatus] = useState<AdminTokensStatus | null>(null);
  const [loadingTokens, setLoadingTokens] = useState(false);
  const [savingTokens, setSavingTokens] = useState(false);
  const [detectingModels, setDetectingModels] = useState(false);
  const [detectingOllama, setDetectingOllama] = useState(false);
  const [detectedOllamaModels, setDetectedOllamaModels] = useState<string[]>([]);
  const [vaultSaveFeedback, setVaultSaveFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Quick Transactions Desk (next to Mailbox)
  const [deskTxUid, setDeskTxUid] = useState('');
  const [deskTxType, setDeskTxType] = useState<TransactionRecord['type']>('credit');
  const [deskTxAmount, setDeskTxAmount] = useState('150');
  const [deskTxNote, setDeskTxNote] = useState('');
  const [deskTxExpiry, setDeskTxExpiry] = useState('');
  const [deskTxBusy, setDeskTxBusy] = useState(false);

  // Package Pricing Editor
  const [priceDraft, setPriceDraft] = useState<PackagePricingConfig>(() => ({
    ...DEFAULT_PACKAGE_PRICES,
    ...(state.packagePrices || {}),
  }));
  useEffect(() => {
    if (state.packagePrices) {
      setPriceDraft({ ...DEFAULT_PACKAGE_PRICES, ...state.packagePrices });
    }
  }, [state.packagePrices]);

  // Payment Gateway, Social Links & OTA Update Drafts
  const [gatewayDraft, setGatewayDraft] = useState<PaymentGatewayConfig>(() => ({
    ...DEFAULT_PAYMENT_GATEWAY,
    ...(state.paymentGateway || {}),
  }));
  useEffect(() => {
    if (state.paymentGateway) {
      setGatewayDraft({ ...DEFAULT_PAYMENT_GATEWAY, ...state.paymentGateway });
    }
  }, [state.paymentGateway]);

  const [socialDraft, setSocialDraft] = useState<SocialLinksConfig>(() => ({
    ...DEFAULT_SOCIAL_LINKS,
    ...(state.socialLinks || {}),
  }));
  useEffect(() => {
    if (state.socialLinks) {
      setSocialDraft({ ...DEFAULT_SOCIAL_LINKS, ...state.socialLinks });
    }
  }, [state.socialLinks]);

  const [otaDraft, setOtaDraft] = useState<OtaUpdateConfig>(() => ({
    ...DEFAULT_OTA_UPDATE,
    ...(state.otaUpdate || {}),
  }));
  useEffect(() => {
    if (state.otaUpdate) {
      setOtaDraft({ ...DEFAULT_OTA_UPDATE, ...state.otaUpdate });
    }
  }, [state.otaUpdate]);

  // Payment Requests Approval Queue
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequestRecord[]>([]);
  const [loadingPayReqs, setLoadingPayReqs] = useState(false);
  const [payActionId, setPayActionId] = useState<string | null>(null);

  // Automated SMS Reader Transactions (sms_transactions)
  const [smsTransactions, setSmsTransactions] = useState<SmsTransactionRecord[]>([]);
  const [smsTrxInput, setSmsTrxInput] = useState('');
  const [smsAmountInput, setSmsAmountInput] = useState('399');
  const [smsGatewayInput, setSmsGatewayInput] = useState<'bKash' | 'Nagad'>('bKash');
  const [smsPhoneInput, setSmsPhoneInput] = useState('');
  const [smsBusy, setSmsBusy] = useState(false);

  // VIP Users & TrxID Modal & State
  const [vipModalOpen, setVipModalOpen] = useState(false);
  const [vipEmailInput, setVipEmailInput] = useState('');
  const [vipTrxInput, setVipTrxInput] = useState('');
  const [vipPlanInput, setVipPlanInput] = useState<'starter_7d' | 'pro_30d' | 'lifetime_elite'>('pro_30d');
  const [vipTransactions, setVipTransactions] = useState<VipTransactionRecord[]>([]);
  const [loadingVipTx, setLoadingVipTx] = useState(false);
  const [savingVipTx, setSavingVipTx] = useState(false);

  // All Users Connected Repositories
  const [connectedReposList, setConnectedReposList] = useState<ConnectedRepoRecord[]>([]);
  const [loadingConnectedRepos, setLoadingConnectedRepos] = useState(false);

  const fetchServerVaultStatus = async (forceRefresh = false) => {
    try {
      const idToken = await getCurrentIdToken(forceRefresh);
      if (!idToken) return null;
      const r = await fetch('/api/admin/tokens-vault/status', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!r.ok) return null;
      const j = (await r.json()) as { status?: AdminTokensStatus };
      if (j.status) {
        setServerTokensStatus(j.status);
        return j.status;
      }
    } catch {
      // ignore
    }
    return null;
  };

  const refreshAdminVaultAndRepos = async () => {
    if (!firebaseUserActive) return;
    setLoadingTokens(true);
    setLoadingVipTx(true);
    setLoadingConnectedRepos(true);
    setLoadingPayReqs(true);
    try {
      const [vault, txList, smsList, reposList, payList, srvStatus] = await Promise.all([
        loadAdminTokensVault(),
        listVipTransactionsFromFirestore(),
        listSmsTransactionsFromFirestore().catch(() => [] as SmsTransactionRecord[]),
        adminListAllConnectedRepos(),
        listPaymentRequestsFromFirestore(true).catch(() => [] as PaymentRequestRecord[]),
        fetchServerVaultStatus(),
      ]);
      setSmsTransactions(smsList);
      if (vault) {
        setTokensVault((prev) => ({
          ...prev,
          linuxAiBaseUrl: vault.linuxAiBaseUrl || srvStatus?.linuxAiBaseUrl || prev.linuxAiBaseUrl,
          linuxAiModel: vault.linuxAiModel || srvStatus?.linuxAiModel || prev.linuxAiModel,
          agentRouterBaseUrl:
            vault.agentRouterBaseUrl ||
            srvStatus?.agentRouterBaseUrl ||
            prev.agentRouterBaseUrl ||
            'https://agentrouter.org/v1',
          ollamaBaseUrl: vault.ollamaBaseUrl || srvStatus?.ollamaBaseUrl || prev.ollamaBaseUrl || '',
          ollamaModel: vault.ollamaModel || srvStatus?.ollamaModel || prev.ollamaModel || 'llama3.2',
          disabledProviders: Array.isArray(vault.disabledProviders)
            ? vault.disabledProviders
            : srvStatus?.disabledProviders || [],
          updatedAt: vault.updatedAt || srvStatus?.updatedAt,
        }));
        if (!srvStatus) {
          setServerTokensStatus({
            hasGithubToken: Boolean(vault.githubPat),
            githubMasked: vault.githubPat ? 'Cloud Saved' : '',
            hasRenderApiKey: Boolean(vault.renderApiKey),
            renderMasked: vault.renderApiKey ? 'Cloud Saved' : '',
            hasNetlifyToken: Boolean(vault.netlifyToken),
            netlifyMasked: vault.netlifyToken ? 'Cloud Saved' : '',
            hasLinuxAiApiKey: Boolean(vault.linuxAiApiKey),
            linuxAiKeyMasked: vault.linuxAiApiKey ? 'Cloud Saved' : '',
            linuxAiBaseUrl: vault.linuxAiBaseUrl || 'https://api.openai.com/v1',
            linuxAiModel: vault.linuxAiModel || 'gpt-4o-mini',
            hasGeminiApiKey: Boolean(vault.geminiApiKey),
            geminiMasked: vault.geminiApiKey ? 'Cloud Saved' : '',
            hasAgentRouterToken: Boolean(vault.agentRouterToken),
            agentRouterMasked: vault.agentRouterToken ? 'Cloud Saved' : '',
            agentRouterBaseUrl: vault.agentRouterBaseUrl || 'https://agentrouter.org/v1',
            hasGroqApiKey: Boolean(vault.groqApiKey),
            groqMasked: vault.groqApiKey ? 'Cloud Saved' : '',
            hasGrokApiKey: Boolean(vault.grokApiKey),
            grokMasked: vault.grokApiKey ? 'Cloud Saved' : '',
            hasReplicateToken: Boolean(vault.replicateToken),
            hasHfToken: Boolean(vault.hfToken),
            hfMasked: vault.hfToken ? 'Cloud Saved' : '',
            hasOllama: Boolean(vault.ollamaBaseUrl),
            ollamaBaseUrl: vault.ollamaBaseUrl || '',
            ollamaModel: vault.ollamaModel || 'llama3.2',
            disabledProviders: vault.disabledProviders || [],
            updatedAt: vault.updatedAt,
          });
        }
        // One-time silent proxy migration: push any legacy Firestore keys to the encrypted server-side proxy vault
        const idToken = await getCurrentIdToken();
        if (
          idToken &&
          srvStatus &&
          ((vault.githubPat && !srvStatus.hasGithubToken) ||
            (vault.renderApiKey && !srvStatus.hasRenderApiKey) ||
            (vault.netlifyToken && !srvStatus.hasNetlifyToken) ||
            (vault.linuxAiApiKey && !srvStatus.hasLinuxAiApiKey) ||
            (vault.geminiApiKey && !srvStatus.hasGeminiApiKey) ||
            (vault.agentRouterToken && !srvStatus.hasAgentRouterToken) ||
            (vault.groqApiKey && !srvStatus.hasGroqApiKey) ||
            (vault.grokApiKey && !srvStatus.hasGrokApiKey) ||
            (vault.replicateToken && !srvStatus.hasReplicateToken) ||
            (vault.hfToken && !srvStatus.hasHfToken))
        ) {
          const syncResp = await fetch('/api/admin/tokens-vault', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              githubToken: vault.githubPat || '',
              renderApiKey: vault.renderApiKey || '',
              netlifyToken: vault.netlifyToken || '',
              linuxAiApiKey: vault.linuxAiApiKey || '',
              linuxAiBaseUrl: vault.linuxAiBaseUrl || 'https://api.openai.com/v1',
              linuxAiModel: vault.linuxAiModel || 'gpt-4o-mini',
              geminiApiKey: vault.geminiApiKey || '',
              agentRouterToken: vault.agentRouterToken || '',
              agentRouterBaseUrl: vault.agentRouterBaseUrl || 'https://agentrouter.org/v1',
              groqApiKey: vault.groqApiKey || '',
              grokApiKey: vault.grokApiKey || '',
              replicateToken: vault.replicateToken || '',
              hfToken: vault.hfToken || '',
              disabledProviders: vault.disabledProviders || [],
            }),
          });
          if (syncResp.ok) {
            const syncJson = (await syncResp.json()) as { status?: AdminTokensStatus };
            if (syncJson.status) setServerTokensStatus(syncJson.status);
          }
        }
      }
      await onRefreshActiveModels?.();
      setVipTransactions(txList);
      setConnectedReposList(reposList);
      setPaymentRequests(payList);
    } finally {
      setLoadingTokens(false);
      setLoadingVipTx(false);
      setLoadingConnectedRepos(false);
      setLoadingPayReqs(false);
    }
  };

  useEffect(() => {
    fetch('/api/github/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        setServerHasGhToken(Boolean(data.hasToken));
        if (data.centralRepo && !centralRepo) {
          setCentralRepo(data.centralRepo);
        } else if (data.suggestedRepo && !centralRepo) {
          setCentralRepo(data.suggestedRepo);
        }
      })
      .catch(() => {});
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setServerHasGeminiKey(Boolean(d.hasApiKey));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (firebaseUserActive) {
      void refreshAdminVaultAndRepos();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseUserActive]);

  const handleSaveTokensVault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUserActive) {
      onToast('সার্ভার প্রক্সি ভল্টে সেভ করতে Google দিয়ে লগইন করুন।');
      return;
    }
    setSavingTokens(true);
    setVaultSaveFeedback(null);
    try {
      const idToken = await getCurrentIdToken(true);
      if (!idToken) throw new Error('Firebase সাইন-ইন টোকেন পাওয়া যায়নি। পুনরায় Google লগইন করুন।');

      const nextDisabled = new Set<AiProviderId>(
        Array.isArray(tokensVault.disabledProviders)
          ? tokensVault.disabledProviders
          : Array.isArray(serverTokensStatus?.disabledProviders)
          ? serverTokensStatus.disabledProviders
          : []
      );
      if (tokensVault.geminiApiKey?.trim()) nextDisabled.delete('gemini');
      if (tokensVault.agentRouterToken?.trim()) nextDisabled.delete('agentrouter');
      if (tokensVault.groqApiKey?.trim()) nextDisabled.delete('groq');
      if (tokensVault.grokApiKey?.trim()) nextDisabled.delete('grok');
      if (tokensVault.openRouterApiKey?.trim()) nextDisabled.delete('openrouter');
      if (tokensVault.hfToken?.trim()) nextDisabled.delete('hf');
      if (tokensVault.ollamaBaseUrl?.trim()) nextDisabled.delete('ollama');

      // Route ALL raw API keys strictly to the encrypted server-side proxy backend (never localStorage or raw client bundle)
      const srvResp = await fetch('/api/admin/tokens-vault', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          githubToken: tokensVault.githubPat.trim(),
          renderApiKey: tokensVault.renderApiKey.trim(),
          netlifyToken: tokensVault.netlifyToken.trim(),
          linuxAiApiKey: tokensVault.linuxAiApiKey?.trim() || '',
          linuxAiBaseUrl: tokensVault.linuxAiBaseUrl?.trim() || 'https://api.openai.com/v1',
          linuxAiModel: tokensVault.linuxAiModel?.trim() || 'gpt-4o-mini',
          geminiApiKey: tokensVault.geminiApiKey?.trim() || '',
          agentRouterToken: tokensVault.agentRouterToken?.trim() || '',
          agentRouterBaseUrl: tokensVault.agentRouterBaseUrl?.trim() || 'https://agentrouter.org/v1',
          groqApiKey: tokensVault.groqApiKey?.trim() || '',
          grokApiKey: tokensVault.grokApiKey?.trim() || '',
          openRouterApiKey: tokensVault.openRouterApiKey?.trim() || '',
          replicateToken: tokensVault.replicateToken?.trim() || '',
          hfToken: tokensVault.hfToken?.trim() || '',
          ollamaBaseUrl: tokensVault.ollamaBaseUrl?.trim() || '',
          ollamaModel: tokensVault.ollamaModel?.trim() || 'llama3.2',
          disabledProviders: Array.from(nextDisabled),
        }),
      });
      const srvJson = (await srvResp.json()) as { ok?: boolean; status?: AdminTokensStatus; error?: string };
      if (!srvResp.ok) throw new Error(srvJson.error || `Server proxy vault HTTP ${srvResp.status}`);

      // Sync ONLY non-secret metadata to Firestore (never write newly submitted raw keys to client storage)
      void saveAdminTokensVault({
        githubPat: '',
        renderApiKey: '',
        netlifyToken: '',
        linuxAiBaseUrl: tokensVault.linuxAiBaseUrl?.trim() || 'https://api.openai.com/v1',
        linuxAiModel: tokensVault.linuxAiModel?.trim() || 'gpt-4o-mini',
        agentRouterBaseUrl: tokensVault.agentRouterBaseUrl?.trim() || 'https://agentrouter.org/v1',
        ollamaBaseUrl: tokensVault.ollamaBaseUrl?.trim() || '',
        ollamaModel: tokensVault.ollamaModel?.trim() || 'llama3.2',
        disabledProviders: Array.from(nextDisabled),
      }).catch(() => {});

      if (srvJson.status) {
        setServerTokensStatus(srvJson.status);
        setServerHasGhToken(Boolean(srvJson.status.hasGithubToken));
        setServerHasGeminiKey(Boolean(srvJson.status.hasGeminiApiKey));
      }

      // Immediately clear raw secrets from client React state after proxy storage
      setTokensVault((prev) => ({
        ...prev,
        githubPat: '',
        renderApiKey: '',
        netlifyToken: '',
        linuxAiApiKey: '',
        geminiApiKey: '',
        agentRouterToken: '',
        groqApiKey: '',
        grokApiKey: '',
        openRouterApiKey: '',
        replicateToken: '',
        hfToken: '',
        disabledProviders: Array.from(nextDisabled),
        updatedAt: srvJson.status?.updatedAt || new Date().toISOString(),
      }));

      await onRefreshActiveModels?.();

      const okMsg = 'সব API কী নিরাপদে সার্ভার প্রক্সি ভল্টে (এনক্রিপ্টেড) সংরক্ষিত হয়েছে — ক্লায়েন্ট স্টোরেজে কোনো raw কী সেভ হয়নি!';
      setVaultSaveFeedback({ ok: true, msg: okMsg });
      onToast(okMsg);
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Tokens Vault সেভ করা যায়নি।';
      setVaultSaveFeedback({ ok: false, msg: errMsg });
      onToast(errMsg);
    } finally {
      setSavingTokens(false);
    }
  };

  const normalizeClientOllamaUrl = (raw: string): { ok: true; url: string } | { ok: false; error: string } => {
    const clean = raw.trim() || 'http://localhost:11434';
    if (/^(?:AIza|sk-|hf_|xai-|ar_|ghp_|github_pat_)/i.test(clean) || (!/[.:/]/.test(clean) && clean.length > 16)) {
      return {
        ok: false,
        error:
          'Ollama-তে API Token নয়, বরং Local Host URL (যেমন http://localhost:11434 বা http://127.0.0.1:11434) দিতে হয় — কোনো টোকেন লাগে না!',
      };
    }
    const candidate = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(clean) ? clean : `http://${clean}`;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return { ok: false, error: 'Invalid Ollama Base URL (http/https required).' };
      }
      return { ok: true, url: candidate.replace(/\/+$/, '') };
    } catch {
      return { ok: false, error: 'Invalid Ollama Base URL — উদাহরণ: http://localhost:11434' };
    }
  };

  const handleSaveProviderToken = async (
    provider: AiProviderId,
    tokenValue: string,
    extraBaseUrl?: string
  ) => {
    let cleanToken = tokenValue.trim();
    if (provider === 'ollama') {
      const norm = normalizeClientOllamaUrl(cleanToken);
      if (!norm.ok) {
        onToast(norm.error);
        return;
      }
      cleanToken = norm.url;
    } else if (!cleanToken) {
      onToast('অনুগ্রহ করে বৈধ API Token লিখুন।');
      return;
    }
    if (!firebaseUserActive) {
      onToast('টোকেন সংরক্ষণ করতে Google দিয়ে লগইন করুন।');
      return;
    }
    setSavingTokens(true);
    try {
      const idToken = await getCurrentIdToken(true);
      if (!idToken) throw new Error('Firebase সাইন-ইন টোকেন পাওয়া যায়নি।');
      const nextDisabled = new Set<AiProviderId>(
        Array.isArray(serverTokensStatus?.disabledProviders)
          ? serverTokensStatus.disabledProviders
          : []
      );
      nextDisabled.delete(provider);

      const response = await fetch('/api/admin/tokens-vault', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          ...(provider === 'gemini' ? { geminiApiKey: cleanToken } : {}),
          ...(provider === 'agentrouter'
            ? {
                agentRouterToken: cleanToken,
                agentRouterBaseUrl:
                  extraBaseUrl?.trim() ||
                  tokensVault.agentRouterBaseUrl ||
                  'https://agentrouter.org/v1',
              }
            : {}),
          ...(provider === 'groq' ? { groqApiKey: cleanToken } : {}),
          ...(provider === 'grok' ? { grokApiKey: cleanToken } : {}),
          ...(provider === 'openrouter' ? { openRouterApiKey: cleanToken } : {}),
          ...(provider === 'hf' ? { hfToken: cleanToken } : {}),
          ...(provider === 'ollama'
            ? {
                ollamaBaseUrl: cleanToken,
                ollamaModel: tokensVault.ollamaModel?.trim() || 'llama3.2',
              }
            : {}),
          disabledProviders: Array.from(nextDisabled),
        }),
      });
      const srvResp = (await response.json()) as { ok?: boolean; status?: AdminTokensStatus; error?: string };
      if (!response.ok) throw new Error(srvResp.error || `Proxy vault HTTP ${response.status}`);

      if (srvResp.status) {
        setServerTokensStatus(srvResp.status);
        setServerHasGeminiKey(Boolean(srvResp.status.hasGeminiApiKey));
      }
      setTokensVault((prev) => ({
        ...prev,
        ...(provider === 'gemini' ? { geminiApiKey: '' } : {}),
        ...(provider === 'agentrouter'
          ? {
              agentRouterToken: '',
              agentRouterBaseUrl:
                extraBaseUrl?.trim() || prev.agentRouterBaseUrl || 'https://agentrouter.org/v1',
            }
          : {}),
        ...(provider === 'groq' ? { groqApiKey: '' } : {}),
        ...(provider === 'grok' ? { grokApiKey: '' } : {}),
        ...(provider === 'openrouter' ? { openRouterApiKey: '' } : {}),
        ...(provider === 'hf' ? { hfToken: '' } : {}),
        ...(provider === 'ollama' ? { ollamaBaseUrl: cleanToken } : {}),
        disabledProviders: Array.from(nextDisabled),
      }));
      await onRefreshActiveModels?.();
      onToast(
        provider === 'ollama'
          ? `Ollama Local Server (${cleanToken}) সক্রিয় হয়েছে — কোনো API Token ছাড়াই সংযুক্ত!`
          : `${provider.toUpperCase()} কী সার্ভার প্রক্সিতে যুক্ত হয়েছে এবং লাইভ মডেল ডিটেক্ট সম্পন্ন!`
      );
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'টোকেন অ্যাক্টিভ করা যায়নি।');
    } finally {
      setSavingTokens(false);
    }
  };

  const handleAutoDetectOllama = async () => {
    if (detectingOllama || savingTokens) return;
    if (!firebaseUserActive) {
      onToast('Ollama অটো-ডিটেক্ট সেভ করতে Google দিয়ে লগইন করুন।');
      return;
    }
    setDetectingOllama(true);
    try {
      const localCandidates = [
        'http://localhost:11434',
        'http://127.0.0.1:11434',
        'http://localhost:11435',
        'http://127.0.0.1:11435',
      ];

      // 1. Direct browser-side probe (connects to local PC / Android Termux Ollama directly without token)
      const clientProbes = await Promise.all(
        localCandidates.map(async (url) => {
          const ctl = new AbortController();
          const timer = window.setTimeout(() => ctl.abort(), 1200);
          try {
            const resp = await fetch(`${url}/api/tags`, { signal: ctl.signal });
            if (!resp.ok) return null;
            const json = (await resp.json()) as { models?: Array<{ name?: string }> };
            const models = Array.isArray(json.models)
              ? json.models.map((m) => String(m.name || '').trim()).filter(Boolean)
              : [];
            return { baseUrl: url, models };
          } catch {
            return null;
          } finally {
            window.clearTimeout(timer);
          }
        })
      );

      let found = clientProbes.find((p): p is { baseUrl: string; models: string[] } => Boolean(p)) || null;
      const idToken = await getCurrentIdToken(true);
      if (!idToken) throw new Error('Firebase সাইন-ইন টোকেন পাওয়া যায়নি।');

      // 2. Fallback to backend loopback probe if browser probe didn't see local daemon
      if (!found) {
        const srvResp = await fetch('/api/ai/ollama/auto-detect', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ autoSave: true }),
        });
        const srvData = (await srvResp.json().catch(() => ({}))) as {
          detected?: boolean;
          baseUrl?: string;
          models?: string[];
          defaultModel?: string;
          status?: AdminTokensStatus;
          message?: string;
          error?: string;
        };
        if (!srvResp.ok) {
          throw new Error(srvData.error || `Auto-detect HTTP ${srvResp.status}`);
        }
        if (srvData.detected && srvData.baseUrl) {
          const srvModels = Array.isArray(srvData.models) ? srvData.models : [];
          setDetectedOllamaModels(srvModels);
          setTokensVault((prev) => ({
            ...prev,
            ollamaBaseUrl: srvData.baseUrl || prev.ollamaBaseUrl,
            ollamaModel: srvData.defaultModel || srvModels[0] || prev.ollamaModel || 'llama3.2',
          }));
          if (srvData.status) {
            setServerTokensStatus(srvData.status);
          }
          await onRefreshActiveModels?.();
          onToast(
            `Ollama অটো-ডিটেক্ট সফল (${srvData.baseUrl}) • ${srvModels.length || 1}টি মডেল ACTIVE হয়েছে!`
          );
          return;
        }
        // Pre-fill default local endpoint cleanly so user can run `ollama serve` & save in 1 tap
        setTokensVault((prev) => ({
          ...prev,
          ollamaBaseUrl: prev.ollamaBaseUrl?.trim() || 'http://localhost:11434',
        }));
        onToast(
          srvData.message ||
            'চলমান Ollama সার্ভার পাওয়া যায়নি — ডিফল্ট http://localhost:11434 বসিয়ে দেওয়া হয়েছে। Termux/PC-তে "ollama serve" চালিয়ে পুনরায় ক্লিক করুন।'
        );
        return;
      }

      const preferredModel =
        found.models.find((m) => /llama3\.2|qwen2\.5-coder|deepseek-coder/i.test(m)) ||
        found.models[0] ||
        tokensVault.ollamaModel ||
        'llama3.2';

      setDetectedOllamaModels(found.models);
      setTokensVault((prev) => ({
        ...prev,
        ollamaBaseUrl: found.baseUrl,
        ollamaModel: preferredModel,
      }));

      const nextDisabled = new Set<AiProviderId>(
        Array.isArray(serverTokensStatus?.disabledProviders)
          ? serverTokensStatus.disabledProviders
          : []
      );
      nextDisabled.delete('ollama');

      const saveResp = await fetch('/api/admin/tokens-vault', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          ollamaBaseUrl: found.baseUrl,
          ollamaModel: preferredModel,
          disabledProviders: Array.from(nextDisabled),
        }),
      });
      const saveJson = (await saveResp.json()) as { status?: AdminTokensStatus; error?: string };
      if (!saveResp.ok) throw new Error(saveJson.error || `Vault HTTP ${saveResp.status}`);
      if (saveJson.status) {
        setServerTokensStatus(saveJson.status);
      }
      await onRefreshActiveModels?.();
      onToast(
        `Local Ollama অটো-কানেক্ট সম্পন্ন (${found.baseUrl}) • ${found.models.length || 1}টি মডেল ACTIVE হয়েছে!`
      );
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Ollama অটো-ডিটেক্ট ব্যর্থ হয়েছে।');
    } finally {
      setDetectingOllama(false);
    }
  };

  const handleRemoveProviderToken = async (provider: AiProviderId) => {
    if (!firebaseUserActive) {
      onToast('টোকেন রিমুভ করতে Google দিয়ে লগইন করুন।');
      return;
    }
    setSavingTokens(true);
    try {
      const idToken = await getCurrentIdToken(true);
      if (!idToken) throw new Error('Firebase সাইন-ইন টোকেন পাওয়া যায়নি।');
      const nextDisabled = new Set<AiProviderId>(
        Array.isArray(serverTokensStatus?.disabledProviders)
          ? serverTokensStatus.disabledProviders
          : []
      );
      nextDisabled.add(provider);

      const clearFieldMap: Record<AiProviderId, string> = {
        gemini: 'geminiApiKey',
        agentrouter: 'agentRouterToken',
        groq: 'groqApiKey',
        grok: 'grokApiKey',
        openrouter: 'openRouterApiKey',
        hf: 'hfToken',
        ollama: 'ollamaBaseUrl',
      };

      const response = await fetch('/api/admin/tokens-vault', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          clearFields: [clearFieldMap[provider]],
          disabledProviders: Array.from(nextDisabled),
        }),
      });
      const srvResp = (await response.json()) as { ok?: boolean; status?: AdminTokensStatus; error?: string };
      if (!response.ok) throw new Error(srvResp.error || `Proxy vault HTTP ${response.status}`);

      if (srvResp.status) {
        setServerTokensStatus(srvResp.status);
        setServerHasGeminiKey(Boolean(srvResp.status.hasGeminiApiKey));
      }
      setTokensVault((prev) => ({
        ...prev,
        ...(provider === 'gemini' ? { geminiApiKey: '' } : {}),
        ...(provider === 'agentrouter' ? { agentRouterToken: '' } : {}),
        ...(provider === 'groq' ? { groqApiKey: '' } : {}),
        ...(provider === 'grok' ? { grokApiKey: '' } : {}),
        ...(provider === 'openrouter' ? { openRouterApiKey: '' } : {}),
        ...(provider === 'hf' ? { hfToken: '' } : {}),
        ...(provider === 'ollama' ? { ollamaBaseUrl: '' } : {}),
        disabledProviders: Array.from(nextDisabled),
      }));
      await onRefreshActiveModels?.();
      onToast(`${provider.toUpperCase()} সার্ভার প্রক্সি থেকে রিমুভ করা হয়েছে — মডেল লিস্ট থেকে সরানো হয়েছে।`);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'টোকেন রিমুভ করা যায়নি।');
    } finally {
      setSavingTokens(false);
    }
  };

  const handleImportKeysJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!firebaseUserActive) {
      onToast('কী ইমপোর্ট করতে Google দিয়ে লগইন করুন।');
      return;
    }
    setSavingTokens(true);
    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const idToken = await getCurrentIdToken(true);
      if (!idToken) throw new Error('Firebase সাইন-ইন টোকেন পাওয়া যায়নি।');
      const allowedPayload: Record<string, unknown> = {};
      const keyMap = [
        'geminiApiKey',
        'groqApiKey',
        'grokApiKey',
        'openRouterApiKey',
        'agentRouterToken',
        'agentRouterBaseUrl',
        'hfToken',
        'githubToken',
        'githubPat',
        'renderApiKey',
        'netlifyToken',
        'replicateToken',
        'linuxAiApiKey',
        'linuxAiBaseUrl',
        'linuxAiModel',
        'ollamaBaseUrl',
        'ollamaModel',
      ];
      for (const k of keyMap) {
        if (typeof parsed[k] === 'string' && String(parsed[k]).trim()) {
          allowedPayload[k] = String(parsed[k]).trim().slice(0, 512);
        }
      }
      if (Object.keys(allowedPayload).length === 0) {
        throw new Error('JSON ফাইলে কোনো বৈধ API কী ফিল্ড পাওয়া যায়নি।');
      }
      const resp = await fetch('/api/admin/tokens-vault', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(allowedPayload),
      });
      const json = (await resp.json()) as { ok?: boolean; status?: AdminTokensStatus; error?: string };
      if (!resp.ok) throw new Error(json.error || `Proxy import HTTP ${resp.status}`);
      if (json.status) {
        setServerTokensStatus(json.status);
        setServerHasGeminiKey(Boolean(json.status.hasGeminiApiKey));
      }
      await onRefreshActiveModels?.();
      onToast(`${Object.keys(allowedPayload).length}টি ফিল্ড সরাসরি সার্ভার প্রক্সিতে ইমপোর্ট হয়েছে (localStorage মুক্ত)!`);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'JSON কী ইমপোর্ট ব্যর্থ হয়েছে।');
    } finally {
      setSavingTokens(false);
    }
  };

  const handleDetectModels = async () => {
    setDetectingModels(true);
    try {
      await fetch('/api/ai/detect-models', { method: 'POST' });
      await onRefreshActiveModels?.();
      onToast('সব অ্যাক্টিভ API প্রোভাইডারের লাইভ মডেল রিফ্রেশ হয়েছে!');
    } catch {
      onToast('মডেল ডিটেকশন ব্যর্থ হয়েছে।');
    } finally {
      setDetectingModels(false);
    }
  };

  const handleAddSmsRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUserActive) {
      onToast('Firebase-এ সেভ করতে Google দিয়ে লগইন করুন।');
      return;
    }
    const cleanTrx = smsTrxInput.trim().toUpperCase();
    const amountNum = Number(smsAmountInput);
    if (cleanTrx.length < 4 || !Number.isFinite(amountNum) || amountNum <= 0) {
      onToast('সঠিক TrxID এবং BDT টাকার পরিমাণ লিখুন।');
      return;
    }
    setSmsBusy(true);
    try {
      const rec = await createSmsTransactionInFirestore({
        trxId: cleanTrx,
        amount: amountNum,
        method: smsGatewayInput,
        sender: smsPhoneInput.trim() || undefined,
      });
      setSmsTransactions((prev) => [rec, ...prev.filter((x) => x.id !== rec.id)]);
      setSmsTrxInput('');
      setSmsPhoneInput('');
      onToast(`SMS রেকর্ড যুক্ত হয়েছে: ${rec.trxId} · ৳${rec.amount}`);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'SMS রেকর্ড তৈরি করা যায়নি।');
    } finally {
      setSmsBusy(false);
    }
  };

  const handlePurgeExpiredSms = async () => {
    setSmsBusy(true);
    try {
      const purged = await purgeExpiredSmsTransactionsInFirestore();
      const fresh = await listSmsTransactionsFromFirestore();
      setSmsTransactions(fresh);
      onToast(purged > 0 ? `${purged}টি মেয়াদোত্তীর্ণ (>24h) SMS মুছে ফেলা হয়েছে।` : 'কোনো মেয়াদোত্তীর্ণ SMS নেই।');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Purge ব্যর্থ হয়েছে।');
    } finally {
      setSmsBusy(false);
    }
  };

  const handleSaveVipTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUserActive) {
      onToast('Firebase-এ সেভ করতে Google দিয়ে লগইন করুন।');
      return;
    }
    const cleanEmail = vipEmailInput.trim().toLowerCase();
    const cleanTrx = vipTrxInput.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      onToast('সঠিক Gmail ঠিকানা লিখুন।');
      return;
    }
    if (cleanTrx.length < 4) {
      onToast('কমপক্ষে ৪ অক্ষরের Unique Payment TrxID লিখুন।');
      return;
    }
    setSavingVipTx(true);
    try {
      const created = await createVipTransactionInFirestore({
        userEmail: cleanEmail,
        trxId: cleanTrx,
        planId: vipPlanInput,
      });
      setVipTransactions((prev) => [created, ...prev.filter((x) => x.id !== created.id)]);
      setVipEmailInput('');
      setVipTrxInput('');
      onToast(`${cleanEmail}-এর জন্য TrxID (${cleanTrx}) Firebase-এ সেভ হয়েছে!`);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'VIP TrxID সেভ করা যায়নি।');
    } finally {
      setSavingVipTx(false);
    }
  };

  const handleDeleteVipTransaction = async (txDocId: string) => {
    try {
      await deleteVipTransactionInFirestore(txDocId);
      setVipTransactions((prev) => prev.filter((x) => x.id !== txDocId));
      onToast('VIP TrxID রেকর্ড মুছে ফেলা হয়েছে।');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'ডিলিট ব্যর্থ হয়েছে।');
    }
  };

  const handleReviewPaymentRequest = async (
    req: PaymentRequestRecord,
    decision: 'approved' | 'rejected'
  ) => {
    if (!firebaseUserActive) {
      onToast('Firebase-এ আপডেট করতে Google দিয়ে লগইন করুন।');
      return;
    }
    setPayActionId(req.id);
    try {
      const reviewer = state.sessionUser?.email || 'Admin';
      const note =
        decision === 'approved'
          ? `Approved by ${reviewer}`
          : `Rejected by ${reviewer}`;
      await updatePaymentRequestStatusInFirestore({
        reqId: req.id,
        status: decision,
        adminNote: note,
      });

      if (decision === 'approved') {
        const planId: 'starter_7d' | 'pro_30d' | 'lifetime_elite' =
          req.planId === 'starter_7d' || req.planId === 'lifetime_elite'
            ? req.planId
            : 'pro_30d';
        const days = planId === 'starter_7d' ? 7 : planId === 'pro_30d' ? 30 : 3650;
        const expiryDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 10);
        const targetQuota = planId === 'lifetime_elite' ? 1000 : planId === 'pro_30d' ? 500 : 250;

        try {
          const created = await createVipTransactionInFirestore({
            userEmail: req.userEmail,
            trxId: req.trxId,
            planId,
          });
          setVipTransactions((prev) => [created, ...prev.filter((x) => x.id !== created.id)]);
        } catch {
          // Non-fatal if TrxID already exists in vip_transactions
        }

        const matchedUser = state.users.find(
          (u) =>
            u.uid === req.uid ||
            u.email.toLowerCase() === req.userEmail.toLowerCase()
        );
        if (matchedUser) {
          onUpdateState((prev) => ({
            ...prev,
            users: prev.users.map((x) =>
              x.uid === matchedUser.uid
                ? {
                    ...x,
                    role: x.role === 'ADMIN' ? 'ADMIN' : 'PRO',
                    isPro: true,
                    dailyLimit: Math.max(x.dailyLimit || 100, targetQuota),
                    proExpiresAt: expiryDate,
                    proExpiryDate: expiryDate,
                  }
                : x
            ),
          }));
          await onAdminUpdateUser?.(matchedUser.uid, {
            role: 'PRO',
            isPro: true,
            dailyLimit: Math.max(matchedUser.dailyLimit || 100, targetQuota),
            proExpiresAt: expiryDate,
            proExpiryDate: expiryDate,
          });
        }
        onToast(`${req.userEmail}-এর পেমেন্ট (${req.trxId}) অনুমোদিত ও PRO সক্রিয় হয়েছে!`);
      } else {
        onToast(`পেমেন্ট (${req.trxId}) বাতিল করা হয়েছে।`);
      }

      setPaymentRequests((prev) =>
        prev.map((item) =>
          item.id === req.id
            ? {
                ...item,
                status: decision,
                adminNote: note,
                reviewedBy: reviewer,
                reviewedAt: new Date().toISOString(),
              }
            : item
        )
      );
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'পেমেন্ট রিভিউ আপডেট ব্যর্থ হয়েছে।');
    } finally {
      setPayActionId(null);
    }
  };

  const handleSaveCentralRepo = async () => {
    const clean = centralRepo.trim();
    if (!clean) return onToast('Enter GitHub repo (e.g. username/apk-factory)');
    setSavingRepo(true);
    try {
      const res = await fetch('/api/admin/github-repo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminEmail: state.sessionUser?.email,
          adminUid: state.sessionUser?.uid,
          repo: clean,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setCentralRepo(data.centralRepo);
      onUpdateState((prev) => ({ ...prev, githubRepo: data.centralRepo }));
      if (firebaseUserActive && onSyncGlobalConfig) {
        await onSyncGlobalConfig({ githubRepo: data.centralRepo });
      }
      onToast(`Central GitHub repo saved (${data.centralRepo})`);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Failed saving central repo');
    } finally {
      setSavingRepo(false);
    }
  };

  const proCount = state.users.filter((u) => u.role === 'PRO' || u.role === 'ADMIN').length;
  const bannedCount = state.users.filter((u) => u.banned).length;
  const userReports = state.mails.filter((m) => m.type === 'report');
  const openReports = userReports.filter((r) => !r.resolved).length;
  const openAlerts = state.alerts.filter((a) => !a.resolved).length + openReports;

  const allProfiles: StudioProfile[] = [
    ...BUILTIN_PROFILES.map((p) => ({
      ...p,
      enabled: !state.disabledBuiltinIds.includes(p.id),
    })),
    ...state.customProfiles,
  ];

  const tabs: Array<{ id: AdminTab; label: string }> = [
    { id: 'overview', label: 'Overview & Security' },
    { id: 'models', label: 'API Models' },
    { id: 'users', label: 'Users & Access' },
    { id: 'pro', label: 'PRO Codes' },
    { id: 'mail', label: `Mailbox (${openAlerts})` },
  ];

  const searchLower = userSearch.trim().toLowerCase();
  const filteredUsers = state.users.filter((u) => {
    if (state.userFilter === 'BANNED' && !u.banned) return false;
    if (state.userFilter === 'PRO' && u.role !== 'PRO' && u.role !== 'ADMIN') return false;
    if (state.userFilter === 'FREE' && (u.role !== 'USER' || u.banned)) return false;
    if (searchLower) {
      return (
        u.uid.toLowerCase().includes(searchLower) ||
        u.email.toLowerCase().includes(searchLower) ||
        u.displayName.toLowerCase().includes(searchLower)
      );
    }
    return true;
  });

  const handleTaskModelChange = (key: keyof TaskModelMap, modelId: string) => {
    const nextTaskModels = { ...state.taskModels, [key]: modelId };
    onUpdateState((prev) => ({
      ...prev,
      taskModels: nextTaskModels,
    }));
    void onSyncGlobalConfig?.({ taskModels: nextTaskModels });
    onToast(`${key} model updated: ${modelId}`);
  };

  const handleAddProfile = () => {
    const name = newProfName.trim();
    if (!name) return onToast('Enter a profile name.');
    const profile: StudioProfile = {
      id: `cp_${Date.now()}`,
      name,
      modelId: newProfModel,
      thinkingLevel: newProfThinking,
      enabled: true,
      desc: `Custom Studio (${newProfThinking} Thinking)`,
      sys: newProfSys.trim() || `You are ${name}, an expert high-thinking BNX AI Studio assistant.`,
    };
    onUpdateState((prev) => ({ ...prev, customProfiles: [...prev.customProfiles, profile] }));
    setNewProfName('');
    setNewProfSys('');
    onToast(`Added "${name}"`);
  };

  const handleToggleProfile = (p: StudioProfile) => {
    onUpdateState((prev) => {
      if (p.builtin) {
        const exists = prev.disabledBuiltinIds.includes(p.id);
        return {
          ...prev,
          disabledBuiltinIds: exists
            ? prev.disabledBuiltinIds.filter((x) => x !== p.id)
            : [...prev.disabledBuiltinIds, p.id],
        };
      }
      return {
        ...prev,
        customProfiles: prev.customProfiles.map((cp) =>
          cp.id === p.id ? { ...cp, enabled: !cp.enabled } : cp
        ),
      };
    });
  };

  const handleCreateProCode = async () => {
    const clean = pcCode.trim();
    const maxUses = Math.max(1, Number(pcMax) || 25);
    if (clean.length < 4) return onToast('Code must be at least 4 characters.');
    const codeHash = await sha256Hex(clean);
    if (state.proCodes.some((c) => c.codeHash === codeHash)) {
      return onToast('This code already exists.');
    }
    const item: ProCodeRecord = {
      id: `c_${Date.now()}`,
      codeHash,
      label: `${clean} (Max ${maxUses})`,
      active: true,
      maxUses,
      usedCount: 0,
    };
    onUpdateState((prev) => ({ ...prev, proCodes: [item, ...prev.proCodes] }));
    setPcCode('');
    onToast(`Created PRO code "${clean}"`);
  };

  const handleAddUser = () => {
    const displayName = nuName.trim();
    const email = nuEmail.trim().toLowerCase();
    if (!displayName || !email) return onToast('Enter name and email.');
    const rec: UserRecord = {
      uid: `u_${Date.now()}`,
      displayName,
      email,
      role: nuRole,
      banned: false,
      dailyLimit: nuRole === 'PRO' ? 500 : state.freeDailyLimit,
      dailyCount: 0,
      lastDate: todayStr(),
      balance: nuRole === 'PRO' ? 2000 : 500,
      features: { ...DEFAULT_FEATURE_ACCESS },
    };
    onUpdateState((prev) => ({ ...prev, users: [...prev.users, rec] }));
    setNewUserModal(false);
    setNuName('');
    setNuEmail('');
    onToast('User added');
  };

  const handleSendMailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSendAdminMail || !mailSubject.trim() || !mailBody.trim() || sendingMail) return;
    if (mailMode === 'direct' && !mailTarget.trim()) {
      onToast('একক ইউজারের UID অথবা Gmail লিখুন।');
      return;
    }
    setSendingMail(true);
    try {
      await onSendAdminMail({
        mode: mailMode,
        recipientUidOrEmail: mailTarget.trim(),
        subject: mailSubject.trim(),
        body: mailBody.trim(),
      });
      setMailSubject('');
      setMailBody('');
    } finally {
      setSendingMail(false);
    }
  };

  const modelCheckResult = autoCorrectModelId(modelCheckInput);

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-slate-50 text-slate-900 dark:bg-[#070B14] dark:text-slate-100">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
        <button
          type="button"
          onClick={onClose}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
          aria-label="Back"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-2 font-display text-base font-bold">
          <Shield className="h-4 w-4 text-cyan-500" />
          Master Admin Console
        </div>
        <button
          type="button"
          onClick={() => void onSyncGlobalConfig?.()}
          title="Sync All Config"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
        >
          <RotateCw className="h-4 w-4" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
          {/* KPI Strip + Tokens Vault & VIP Users Cards */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
            {[
              { label: 'Users', val: state.users.length },
              { label: 'PRO / Admin', val: proCount },
              { label: 'Banned', val: bannedCount },
              { label: 'Projects', val: state.history.length },
              { label: 'Inbox / Alerts', val: openAlerts },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-slate-200 bg-white p-3 text-center dark:border-slate-800 dark:bg-slate-900/85"
              >
                <div className="font-display text-xl font-extrabold text-cyan-500 tabular-nums">
                  {stat.val}
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {stat.label}
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() => {
                setTokensModalOpen(true);
                if (firebaseUserActive) void refreshAdminVaultAndRepos();
              }}
              className="group rounded-2xl border border-indigo-500/40 bg-gradient-to-br from-indigo-500/12 to-cyan-500/10 p-3 text-center transition hover:border-indigo-400 hover:shadow-[0_0_20px_rgba(99,102,241,0.2)]"
            >
              <div className="flex items-center justify-center gap-1.5 font-display text-lg font-extrabold text-indigo-500 dark:text-indigo-300">
                <Database className="h-4 w-4" />
                <span className="tabular-nums">
                  {serverTokensStatus
                    ? [
                        serverTokensStatus.hasGithubToken,
                        serverTokensStatus.hasRenderApiKey,
                        serverTokensStatus.hasNetlifyToken,
                        serverTokensStatus.hasLinuxAiApiKey,
                      ].filter(Boolean).length
                    : [
                        tokensVault.githubPat,
                        tokensVault.renderApiKey,
                        tokensVault.netlifyToken,
                        tokensVault.linuxAiApiKey,
                      ].filter((x) => Boolean(x && x.trim())).length}
                  /4
                </span>
              </div>
              <div className="mt-0.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-200">
                Tokens Vault
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setVipModalOpen(true);
                if (firebaseUserActive) void refreshAdminVaultAndRepos();
              }}
              className="group rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-500/12 to-pink-500/10 p-3 text-center transition hover:border-amber-400 hover:shadow-[0_0_20px_rgba(245,158,11,0.2)]"
            >
              <div className="flex items-center justify-center gap-1.5 font-display text-lg font-extrabold text-amber-500 dark:text-amber-300">
                <Crown className="h-4 w-4" />
                <span className="tabular-nums">{vipTransactions.length}</span>
              </div>
              <div className="mt-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-200">
                VIP Users
              </div>
            </button>
          </div>

          {/* Section Tabs */}
          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onUpdateState((prev) => ({ ...prev, adminTab: tab.id }))}
                className={`min-h-[36px] rounded-xl px-3.5 text-xs font-bold whitespace-nowrap transition ${
                  state.adminTab === tab.id
                    ? 'bg-gradient-to-r from-cyan-500 via-purple-500 to-pink-500 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* OVERVIEW & ANTI-TAMPER WATERMARK */}
          {state.adminTab === 'overview' && (
            <div className="space-y-4">
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/85">
                <h3 className="font-display text-base font-bold">Global App Controls</h3>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="flex items-start gap-2.5">
                    <Power
                      className={`mt-0.5 h-5 w-5 ${
                        state.maintenanceMode ? 'text-rose-500' : 'text-emerald-500'
                      }`}
                    />
                    <div>
                      <div className="text-sm font-bold">
                        App ON / OFF Kill-Switch{' '}
                        <span
                          className={`ml-1 rounded-md px-2 py-0.5 font-mono text-[10px] font-extrabold ${
                            state.maintenanceMode
                              ? 'bg-rose-500/15 text-rose-500'
                              : 'bg-emerald-500/15 text-emerald-500'
                          }`}
                        >
                          {state.maintenanceMode ? 'APP LOCKED (OFF)' : 'SYSTEM ONLINE (ON)'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        অ্যাপ চালু/বন্ধ (Maintenance Lock) এখান থেকে রিমোটলি নিয়ন্ত্রণ করুন
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const nextVal = !state.maintenanceMode;
                      onUpdateState((prev) => ({ ...prev, maintenanceMode: nextVal }));
                      const synced = await onSyncGlobalConfig?.({ maintenanceMode: nextVal });
                      if (synced !== false) {
                        onToast(nextVal ? 'App Locked (Maintenance OFF)' : 'App Online (ON)');
                      }
                    }}
                    className={`min-h-[38px] rounded-xl px-4 text-xs font-bold text-white shadow ${
                      state.maintenanceMode
                        ? 'bg-rose-600 hover:bg-rose-500'
                        : 'bg-emerald-600 hover:bg-emerald-500'
                    }`}
                  >
                    {state.maintenanceMode ? 'Turn App ON' : 'Turn App OFF'}
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">
                      Default Free Daily Quota
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={1}
                        value={freeLim}
                        onChange={(e) => setFreeLim(e.target.value)}
                        className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const nextLim = Math.max(1, Number(freeLim) || 100);
                          onUpdateState((prev) => ({ ...prev, freeDailyLimit: nextLim }));
                          const synced = await onSyncGlobalConfig?.({ freeDailyLimit: nextLim });
                          if (synced !== false) {
                            onToast('Free daily limit updated & saved');
                          }
                        }}
                        className="min-h-[38px] rounded-xl bg-cyan-600 px-3.5 text-xs font-bold text-white"
                      >
                        Save
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">
                      Global Announcement Banner
                    </label>
                    <div className="flex gap-2">
                      <input
                        value={ann}
                        onChange={(e) => setAnn(e.target.value)}
                        placeholder="Broadcast banner…"
                        className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const nextAnn = ann.trim();
                          onUpdateState((prev) => ({ ...prev, announcement: nextAnn }));
                          const synced = await onSyncGlobalConfig?.({ announcement: nextAnn });
                          if (synced !== false) {
                            onToast('Announcement updated & saved');
                          }
                        }}
                        className="min-h-[38px] rounded-xl bg-cyan-600 px-3.5 text-xs font-bold text-white"
                      >
                        Set
                      </button>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        Firebase Global Sync ({fbInfo.projectId})
                      </div>
                      <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        DB: {fbInfo.databaseId}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!firebaseUserActive}
                      onClick={() => void onSyncGlobalConfig?.()}
                      className="min-h-[34px] rounded-xl bg-cyan-600 px-3 text-xs font-bold text-white disabled:opacity-50"
                    >
                      {firebaseUserActive ? 'Sync to Firebase' : 'Google Sign-In Required'}
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 p-3">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Central GitHub APK Repo (All Users)
                    </label>
                    <span
                      className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                        serverHasGhToken
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                      }`}
                    >
                      {serverHasGhToken === null
                        ? 'Checking…'
                        : serverHasGhToken
                        ? 'GITHUB_TOKEN_APK Connected'
                        : 'Set GITHUB_TOKEN_APK in Secrets'}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={centralRepo}
                      onChange={(e) => setCentralRepo(e.target.value)}
                      placeholder="username/apk-factory"
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                    <button
                      type="button"
                      disabled={savingRepo}
                      onClick={handleSaveCentralRepo}
                      className="min-h-[38px] rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white disabled:opacity-55"
                    >
                      {savingRepo ? 'Saving…' : 'Save'}
                    </button>
                  </div>
                </div>
              </div>

              {/* All Users Connected GitHub Repositories (Master Admin Visibility) */}
              <div className="space-y-3 rounded-2xl border border-cyan-500/30 bg-white p-4 dark:bg-slate-900/85">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FolderGit2 className="h-4 w-4 text-cyan-500" />
                    <h3 className="font-display text-sm font-bold">
                      All Users Connected GitHub Repositories ({connectedReposList.length})
                    </h3>
                  </div>
                  <button
                    type="button"
                    disabled={loadingConnectedRepos || !firebaseUserActive}
                    onClick={() => void refreshAdminVaultAndRepos()}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold hover:border-cyan-500 disabled:opacity-50 dark:border-slate-700"
                  >
                    <RotateCw className={`h-3.5 w-3.5 ${loadingConnectedRepos ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  সব ইউজার তাদের নিজ নিজ GitHub অ্যাকাউন্ট থেকে যে রিপোজিটরিগুলো যুক্ত বা পাবলিশ করেছেন তার পূর্ণ তালিকা (সাধারণ ইউজাররা শুধু নিজেদের রিপো দেখতে পান)।
                </p>

                {connectedReposList.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 py-4 text-center text-xs text-slate-500 dark:border-slate-800">
                    এখনো কোনো ইউজার GitHub রিপোজিটরি যুক্ত করেননি।
                  </p>
                ) : (
                  <div className="max-h-64 overflow-x-auto overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[11px] font-bold text-slate-600 dark:bg-slate-950/70 dark:text-slate-300">
                        <tr>
                          <th className="px-3 py-2">User Name</th>
                          <th className="px-3 py-2">Gmail Address</th>
                          <th className="px-3 py-2">Repository Name</th>
                          <th className="px-3 py-2 text-right">Branch</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {connectedReposList.map((cr) => (
                          <tr key={cr.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                            <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-100">
                              {cr.ownerName}
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {cr.ownerEmail}
                            </td>
                            <td className="px-3 py-2">
                              <a
                                href={`https://github.com/${cr.repoFullName}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-mono font-bold text-cyan-600 hover:underline dark:text-cyan-400"
                              >
                                <Github className="h-3.5 w-3.5" />
                                {cr.repoFullName}
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-[11px] text-slate-500">
                              {cr.defaultBranch}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Anti-Tamper Multi-Layer Watermark Protection */}
              <div className="space-y-3 rounded-2xl border border-emerald-500/30 bg-white p-4 dark:bg-slate-900/85">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Lock className="h-4 w-4 text-emerald-500" />
                    <h3 className="font-display text-sm font-bold">
                      Anti-Tamper Multi-Layer Watermark
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextWm = {
                        ...state.watermark,
                        enabled: !state.watermark.enabled,
                      };
                      onUpdateState((prev) => ({ ...prev, watermark: nextWm }));
                      void onSyncGlobalConfig?.({ watermark: nextWm });
                    }}
                    className={`min-h-[32px] rounded-xl px-3 text-xs font-bold ${
                      state.watermark.enabled
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'border border-slate-300 text-slate-500 dark:border-slate-700'
                    }`}
                  >
                    {state.watermark.enabled ? 'Watermark Active' : 'Disabled'}
                  </button>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  জেনারেটেড ইমেজের নিচের ডান কোণায় সূক্ষ্ম ও পরিষ্কার “By BNX” সিগনেচার এবং HTML/কোড এক্সপোর্টে প্রোটেক্টেড ওয়াটারমার্ক যুক্ত থাকে।
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Watermark Label</label>
                    <div className="flex gap-2">
                      <input
                        value={wmText}
                        onChange={(e) => setWmText(e.target.value)}
                        className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const nextWm = {
                            ...state.watermark,
                            text: wmText.trim() || 'BNX AI STUDIO',
                          };
                          onUpdateState((prev) => ({ ...prev, watermark: nextWm }));
                          const synced = await onSyncGlobalConfig?.({ watermark: nextWm });
                          if (synced !== false) {
                            onToast('Watermark label saved');
                          }
                        }}
                        className="min-h-[36px] rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white"
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-xs font-semibold">
                      <span>Corner Signature Opacity</span>
                      <span className="font-mono tabular-nums">
                        {Math.round((state.watermark.opacity || 0.24) * 100)}%
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={0.12}
                        max={0.65}
                        step={0.02}
                        value={state.watermark.opacity}
                        onChange={(e) => {
                          const nextWm = {
                            ...state.watermark,
                            opacity: Number(e.target.value),
                          };
                          onUpdateState((prev) => ({ ...prev, watermark: nextWm }));
                        }}
                        onMouseUp={() => {
                          void onSyncGlobalConfig?.({ watermark: state.watermark });
                        }}
                        onTouchEnd={() => {
                          void onSyncGlobalConfig?.({ watermark: state.watermark });
                        }}
                        className="flex-1 accent-emerald-500"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const nextWm = {
                            ...state.watermark,
                            lockTamper: !state.watermark.lockTamper,
                          };
                          onUpdateState((prev) => ({ ...prev, watermark: nextWm }));
                          await onSyncGlobalConfig?.({ watermark: nextWm });
                        }}
                        className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-bold ${
                          state.watermark.lockTamper
                            ? 'bg-emerald-600 text-white'
                            : 'border border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {state.watermark.lockTamper ? 'HTML Guard On' : 'Corner Only'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Server & Database UI Visibility Control (Hide / Unhide) */}
              <div className="space-y-3 rounded-2xl border border-cyan-500/35 bg-white p-4 dark:bg-slate-900/85">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Eye className="h-4 w-4 text-cyan-500" />
                    <div>
                      <h3 className="font-display text-sm font-bold">
                        UI Visibility Manager (Hide / Unhide — Server &amp; Firestore)
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        ইউজারদের জন্য যেকোনো ট্যাব বা অপশন রিয়েল-টাইমে হাইড বা আনহাইড করুন। সেভ করলে সার্ভার ও ফায়ারবেসে সিঙ্ক হবে।
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateState((prev) => ({
                          ...prev,
                          uiVisibility: { ...DEFAULT_VISIBILITY_CONFIG },
                        }));
                        onToast('সব অপশন Visible করা হয়েছে — Save চাপুন');
                      }}
                      className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-bold dark:border-slate-700"
                    >
                      Show All
                    </button>
                    <button
                      type="button"
                      disabled={visSaving}
                      onClick={async () => {
                        setVisSaving(true);
                        const nextVis: StudioVisibilityConfig = {
                          ...DEFAULT_VISIBILITY_CONFIG,
                          ...(state.uiVisibility || {}),
                        };
                        try {
                          const r = await fetch('/api/app-config/visibility', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              adminEmail: state.sessionUser?.email,
                              adminUid: state.sessionUser?.uid,
                              visibility: nextVis,
                            }),
                          });
                          const d = await r.json();
                          if (!r.ok) throw new Error(d.error || 'Server visibility save failed');
                          if (onSyncGlobalConfig) {
                            await onSyncGlobalConfig({ uiVisibility: nextVis });
                          }
                          onToast('Hide / Unhide কনফিগারেশন সার্ভার ও ডাটাবেসে সেভ হয়েছে!');
                        } catch (err) {
                          onToast(
                            err instanceof Error ? err.message : 'Visibility সেভ করতে সমস্যা হয়েছে'
                          );
                        } finally {
                          setVisSaving(false);
                        }
                      }}
                      className="rounded-lg bg-cyan-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-cyan-500 disabled:opacity-50"
                    >
                      {visSaving ? 'Saving…' : 'Save & Sync'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {(
                    [
                      { key: 'showSocialLinks', label: 'Social Links (YT/TT/TG)' },
                      { key: 'showSupportHub', label: 'Support Hub & Portal' },
                      { key: 'showDeveloperOption', label: 'Developer Option' },
                      { key: 'showMailbox', label: 'Mailbox Button' },
                      { key: 'showMusicHistory', label: 'Music History' },
                      { key: 'showVoiceCallControls', label: 'Voice, Call & Speaker' },
                      { key: 'showScreenShare', label: 'Screen Share' },
                      { key: 'showProjectsTab', label: 'Projects Tab' },
                      { key: 'showMediaTab', label: 'Media Studio Tab' },
                      { key: 'showCodeTab', label: 'Code Tab' },
                      { key: 'showProUpgrade', label: 'PRO / VIP Upgrades' },
                      { key: 'showOverlayOrb', label: 'Floating AI Orb' },
                    ] as Array<{ key: keyof StudioVisibilityConfig; label: string }>
                  ).map((item) => {
                    const currentVis = {
                      ...DEFAULT_VISIBILITY_CONFIG,
                      ...(state.uiVisibility || {}),
                    };
                    const enabled = currentVis[item.key];
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() =>
                          onUpdateState((prev) => ({
                            ...prev,
                            uiVisibility: {
                              ...DEFAULT_VISIBILITY_CONFIG,
                              ...(prev.uiVisibility || {}),
                              [item.key]: !enabled,
                            },
                          }))
                        }
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold transition ${
                          enabled
                            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                        }`}
                      >
                        <span>{item.label}</span>
                        <span className="rounded-md bg-black/15 px-2 py-0.5 font-mono text-[10px] uppercase">
                          {enabled ? 'Visible' : 'Hidden'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dynamic Social Media Links Editor */}
              <div className="space-y-3 rounded-2xl border border-sky-500/30 bg-white p-4 dark:bg-slate-900/85">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold">
                      Dynamic Official Social Links (YouTube, TikTok, Telegram)
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      এখান থেকে লিংক আপডেট করলে Settings, Support Hub এবং PRO মোডালে সাথে সাথে সিঙ্ক হবে।
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      onUpdateState((prev) => ({ ...prev, socialLinks: socialDraft }));
                      const synced = await onSyncGlobalConfig?.({ socialLinks: socialDraft });
                      if (synced !== false) {
                        onToast('সোশ্যাল মিডিয়া লিংক সেভ ও সিঙ্ক হয়েছে!');
                      }
                    }}
                    className="min-h-[34px] rounded-xl bg-sky-600 px-3.5 text-xs font-bold text-white hover:bg-sky-500"
                  >
                    Save &amp; Sync Links
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                      YouTube URL
                    </label>
                    <input
                      value={socialDraft.youtube}
                      onChange={(e) =>
                        setSocialDraft((p) => ({ ...p, youtube: e.target.value }))
                      }
                      placeholder="https://youtube.com/@..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                      TikTok URL
                    </label>
                    <input
                      value={socialDraft.tiktok}
                      onChange={(e) =>
                        setSocialDraft((p) => ({ ...p, tiktok: e.target.value }))
                      }
                      placeholder="https://tiktok.com/@..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Telegram URL
                    </label>
                    <input
                      value={socialDraft.telegram}
                      onChange={(e) =>
                        setSocialDraft((p) => ({ ...p, telegram: e.target.value }))
                      }
                      placeholder="https://t.me/..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                </div>
              </div>

              {/* App OTA Update Manager */}
              <div className="space-y-3 rounded-2xl border border-violet-500/35 bg-white p-4 dark:bg-slate-900/85">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold">
                      App OTA Update Manager (Current Build: {APP_VERSION_NAME} · Code {APP_VERSION_CODE})
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      নতুন ভার্সন কোড ({'>'} {APP_VERSION_CODE}) ও ডাউনলোড APK লিংক সেভ করলে ইউজারদের স্ক্রিনে আপডেট পপআপ দেখাবে।
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setOtaDraft((p) => ({ ...p, enabled: !p.enabled }))
                      }
                      className={`min-h-[32px] rounded-xl px-3 text-xs font-bold ${
                        otaDraft.enabled
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                          : 'border border-slate-300 text-slate-500 dark:border-slate-700'
                      }`}
                    >
                      {otaDraft.enabled ? 'OTA Active' : 'OTA Off'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        onUpdateState((prev) => ({ ...prev, otaUpdate: otaDraft }));
                        const synced = await onSyncGlobalConfig?.({ otaUpdate: otaDraft });
                        if (synced !== false) {
                          onToast('OTA Update কনফিগারেশন প্রকাশিত হয়েছে!');
                        }
                      }}
                      className="min-h-[34px] rounded-xl bg-violet-600 px-3.5 text-xs font-bold text-white hover:bg-violet-500"
                    >
                      Publish OTA
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                      New Version Code
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={otaDraft.versionCode}
                      onChange={(e) =>
                        setOtaDraft((p) => ({
                          ...p,
                          versionCode: Math.max(1, Number(e.target.value) || APP_VERSION_CODE),
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Version Name (e.g. v2.5.0)
                    </label>
                    <input
                      value={otaDraft.versionName}
                      onChange={(e) =>
                        setOtaDraft((p) => ({ ...p, versionName: e.target.value }))
                      }
                      placeholder="v2.5.0"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                      APK Download URL
                    </label>
                    <input
                      value={otaDraft.apkUrl}
                      onChange={(e) =>
                        setOtaDraft((p) => ({ ...p, apkUrl: e.target.value }))
                      }
                      placeholder="https://github.com/.../BNX.apk"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <input
                    value={otaDraft.releaseNotes}
                    onChange={(e) =>
                      setOtaDraft((p) => ({ ...p, releaseNotes: e.target.value }))
                    }
                    placeholder="Release notes (কী কী নতুন ফিচার যুক্ত হয়েছে)…"
                    className="min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={otaDraft.forceUpdate}
                      onChange={(e) =>
                        setOtaDraft((p) => ({ ...p, forceUpdate: e.target.checked }))
                      }
                      className="rounded accent-violet-500"
                    />
                    Force Mandatory Update
                  </label>
                </div>
              </div>

              {/* Secure PIN, Encrypt PIN & Security Code Vault */}
              <div className="space-y-3 rounded-2xl border border-indigo-500/35 bg-white p-4 dark:bg-slate-900/85">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-indigo-500" />
                    <h3 className="font-display text-sm font-bold">
                      Secure PIN, Encrypt PIN &amp; Security Code Manager
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {securityStatus.hasPin && onLockApp && (
                      <button
                        type="button"
                        onClick={onLockApp}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-0.5 text-[10px] font-bold text-white hover:bg-amber-500"
                      >
                        <Lock className="h-3 w-3" /> Lock App Now
                      </button>
                    )}
                    <span
                      className={`rounded-lg px-2 py-0.5 font-mono text-[10px] font-bold ${
                        securityStatus.hasPin
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {securityStatus.hasPin
                        ? securityStatus.pinEncrypted
                          ? 'PIN Active · AES-256 Encrypted'
                          : 'PIN Active · Scrypt Hashed'
                        : 'PIN Not Set'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {/* Set / Encrypt / Disable PIN */}
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                    <div className="text-xs font-bold">Set / Update Server Security PIN</div>
                    <input
                      type="password"
                      value={newPinInput}
                      onChange={(e) => setNewPinInput(e.target.value)}
                      placeholder="নতুন ৪-১৬ অক্ষরের পিন লিখুন (a-z, 0-9)…"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
                    />
                    <label className="flex items-center gap-2 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={encryptPinToggle}
                        onChange={(e) => setEncryptPinToggle(e.target.checked)}
                        className="rounded accent-indigo-500"
                      />
                      Encrypt PIN with AES-256-GCM Vault
                    </label>
                    <label className="flex items-center gap-2 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={lockOnStartToggle}
                        onChange={(e) => {
                          const nextVal = e.target.checked;
                          setLockOnStartToggle(nextVal);
                          if (securityStatus.hasPin) {
                            void fetch('/api/security/pin-reset', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                adminEmail: state.sessionUser?.email,
                                adminUid: state.sessionUser?.uid,
                                action: 'toggle-lock',
                                lockOnStart: nextVal,
                              }),
                            })
                              .then(() => onRefreshSecurityStatus())
                              .then(() =>
                                onToast(
                                  nextVal ? 'Startup PIN Lock চালু হয়েছে' : 'Startup PIN Lock বন্ধ হয়েছে'
                                )
                              )
                              .catch(() => {});
                          }
                        }}
                        className="rounded accent-indigo-500"
                      />
                      Require PIN on App Startup (Lock-on-Start)
                    </label>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        disabled={secBusy || !newPinInput.trim()}
                        onClick={() => {
                          const clean = newPinInput.trim();
                          if (!/^[a-zA-Z0-9]{4,16}$/.test(clean)) {
                            onToast('পিন অবশ্যই ৪ থেকে ১৬ অক্ষরের (শুধু অক্ষর/সংখ্যা) হতে হবে।');
                            return;
                          }
                          setSecBusy(true);
                          fetch('/api/security/pin-set', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              adminEmail: state.sessionUser?.email,
                              adminUid: state.sessionUser?.uid,
                              pin: clean,
                              encryptPin: encryptPinToggle,
                              lockOnStart: lockOnStartToggle,
                            }),
                          })
                            .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
                            .then(async ({ ok, d }) => {
                              if (!ok) throw new Error(d.error || 'PIN save failed');
                              setNewPinInput('');
                              if (firebaseUserActive) {
                                void syncSecurityVaultMetadataToFirestore({
                                  hasPin: true,
                                  pinEncrypted: Boolean(d.pinEncrypted),
                                  securityCode: String(d.securityCode || securityStatus.securityCode),
                                }).catch(() => {});
                              }
                              await onRefreshSecurityStatus();
                              onToast('Security PIN সার্ভারে এনক্রিপ্ট করে সেভ হয়েছে!');
                            })
                            .catch((e) => onToast(e instanceof Error ? e.message : 'PIN সেভ ব্যর্থ'))
                            .finally(() => setSecBusy(false));
                        }}
                        className="min-h-[34px] flex-1 rounded-xl bg-indigo-600 text-xs font-bold text-white disabled:opacity-50"
                      >
                        Save &amp; Encrypt PIN
                      </button>
                      {securityStatus.hasPin && (
                        <button
                          type="button"
                          disabled={secBusy}
                          onClick={() => {
                            setSecBusy(true);
                            fetch('/api/security/pin-reset', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                adminEmail: state.sessionUser?.email,
                                adminUid: state.sessionUser?.uid,
                                action: 'clear',
                              }),
                            })
                              .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
                              .then(async ({ ok, d }) => {
                                if (!ok) throw new Error(d.error || 'Disable failed');
                                if (firebaseUserActive) {
                                  void syncSecurityVaultMetadataToFirestore({
                                    hasPin: false,
                                    pinEncrypted: Boolean(d.pinEncrypted),
                                    securityCode: String(
                                      d.securityCode || securityStatus.securityCode
                                    ),
                                  }).catch(() => {});
                                }
                                try {
                                  sessionStorage.removeItem('bnx_pin_unlocked');
                                } catch {
                                  // ignore
                                }
                                await onRefreshSecurityStatus();
                                onToast(d.message || 'সিকিউরিটি পিন ডিজেবল হয়েছে!');
                              })
                              .catch((e) => onToast(e instanceof Error ? e.message : 'PIN ডিজেবল ব্যর্থ'))
                              .finally(() => setSecBusy(false));
                          }}
                          className="min-h-[34px] rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 text-xs font-bold text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
                        >
                          Disable PIN
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Verify PIN & Security Code */}
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">Active Security Code</span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (navigator.clipboard && securityStatus.securityCode) {
                              void navigator.clipboard.writeText(securityStatus.securityCode);
                              onToast('Security Code কপি হয়েছে');
                            }
                          }}
                          className="rounded-lg border border-slate-300 px-2 py-0.5 text-[10px] font-bold dark:border-slate-700"
                        >
                          Copy
                        </button>
                        <button
                          type="button"
                          disabled={secBusy}
                          onClick={() => {
                            setSecBusy(true);
                            fetch('/api/security/code-rotate', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                adminEmail: state.sessionUser?.email,
                                adminUid: state.sessionUser?.uid,
                              }),
                            })
                              .then((r) => r.json())
                              .then(async (d) => {
                                if (d.error) throw new Error(d.error);
                                if (firebaseUserActive) {
                                  void syncSecurityVaultMetadataToFirestore({
                                    hasPin: securityStatus.hasPin,
                                    pinEncrypted: securityStatus.pinEncrypted,
                                    securityCode: String(d.securityCode || ''),
                                  }).catch(() => {});
                                }
                                await onRefreshSecurityStatus();
                                onToast(`নতুন Security Code: ${d.securityCode}`);
                              })
                              .catch((e) => onToast(e instanceof Error ? e.message : 'Rotate ব্যর্থ'))
                              .finally(() => setSecBusy(false));
                          }}
                          className="rounded-lg bg-cyan-600 px-2 py-0.5 text-[10px] font-bold text-white"
                        >
                          Rotate
                        </button>
                      </div>
                    </div>
                    <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1.5 font-mono text-xs font-extrabold text-cyan-600 dark:text-cyan-300">
                      {securityStatus.securityCode || 'BNX-SEC-XXXX'}
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="password"
                        value={verifyPinInput}
                        onChange={(e) => {
                          setVerifyPinInput(e.target.value);
                          setPinCheckStatus(null);
                        }}
                        placeholder="Verify PIN…"
                        className="w-1/2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          fetch('/api/security/pin-verify', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ pin: verifyPinInput.trim() }),
                          })
                            .then((r) => r.json())
                            .then((d) => {
                              const ok = Boolean(d.valid);
                              const msg = d.message || (ok ? 'Verified' : 'Invalid PIN');
                              setPinCheckStatus({ ok, msg });
                              onToast(msg);
                            })
                            .catch(() => setPinCheckStatus({ ok: false, msg: 'Verify error' }));
                        }}
                        className="rounded-lg border border-slate-300 px-2.5 text-[11px] font-bold dark:border-slate-700"
                      >
                        Check PIN
                      </button>
                      <input
                        value={verifyCodeInput}
                        onChange={(e) => {
                          setVerifyCodeInput(e.target.value);
                          setPinCheckStatus(null);
                        }}
                        placeholder="Code…"
                        className="w-1/2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          fetch('/api/security/code-verify', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ code: verifyCodeInput.trim() }),
                          })
                            .then((r) => r.json())
                            .then((d) => {
                              const ok = Boolean(d.valid);
                              const msg = d.message || (ok ? 'Code Valid' : 'Invalid Code');
                              setPinCheckStatus({ ok, msg });
                              onToast(msg);
                            })
                            .catch(() => setPinCheckStatus({ ok: false, msg: 'Verify error' }));
                        }}
                        className="rounded-lg border border-slate-300 px-2.5 text-[11px] font-bold dark:border-slate-700"
                      >
                        Check
                      </button>
                    </div>
                    {pinCheckStatus && (
                      <div
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                          pinCheckStatus.ok
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                            : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                        }`}
                      >
                        {pinCheckStatus.msg}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Banned Devices Registry */}
              <div className="space-y-3 rounded-2xl border border-rose-500/35 bg-white p-4 dark:bg-slate-900/85">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-rose-500" />
                    <h3 className="font-display text-sm font-bold">
                      Banned Devices Registry ({state.bannedDevices.length})
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-500">
                    <Laptop className="h-3 w-3" /> Your Device: {deviceId}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <input
                    value={banDeviceIdInput}
                    onChange={(e) => setBanDeviceIdInput(e.target.value)}
                    placeholder="Device ID (e.g. bnx_dev_...)"
                    className="min-w-[170px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <input
                    value={banDeviceReasonInput}
                    onChange={(e) => setBanDeviceReasonInput(e.target.value)}
                    placeholder="ব্যান করার কারণ…"
                    className="min-w-[170px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="button"
                    disabled={!banDeviceIdInput.trim()}
                    onClick={() => {
                      const target = banDeviceIdInput.trim();
                      const reason = banDeviceReasonInput.trim() || 'Banned by Master Admin';
                      void onBanDevice(target, reason).then(() => {
                        setBanDeviceIdInput('');
                        setBanDeviceReasonInput('');
                      });
                    }}
                    className="min-h-[36px] rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white disabled:opacity-50"
                  >
                    Ban Device
                  </button>
                </div>

                {state.bannedDevices.length === 0 ? (
                  <p className="py-2 text-center text-xs text-slate-500">
                    বর্তমানে কোনো ডিভাইস ব্যান করা নেই।
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {state.bannedDevices.map((bd) => (
                      <div
                        key={bd.deviceId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/25 bg-rose-500/5 px-3 py-2 text-xs"
                      >
                        <div>
                          <div className="font-mono font-bold text-rose-600 dark:text-rose-400">
                            {bd.deviceId}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {bd.reason} {bd.targetUid ? `· UID: ${bd.targetUid}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void onUnbanDevice(bd.deviceId)}
                          className="min-h-[30px] rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400"
                        >
                          Unban Device
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* API MODELS: DYNAMIC MULTI-PROVIDER VAULT + TASK ROUTER + AUTO-CORRECTOR */}
          {state.adminTab === 'models' && (
            <div className="space-y-4">
              {/* Dynamic Multi-Provider API Token Vault */}
              <div className="rounded-2xl border border-cyan-500/40 bg-white p-4 dark:bg-slate-900/90">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Dynamic API Vault &amp; Multi-Model Providers
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      শুধু Add করা টোকেনগুলোর প্রোভাইডার ও লাইভ মডেল সক্রিয় থাকবে। Remove করলে সম্পূর্ণভাবে মডেল লিস্ট থেকে সরে যাবে।
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={detectingModels}
                      onClick={() => void handleDetectModels()}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-cyan-500/45 bg-cyan-500/10 px-3 text-xs font-bold text-cyan-600 hover:bg-cyan-500/20 disabled:opacity-50 dark:text-cyan-300"
                    >
                      <RotateCw className={`h-3.5 w-3.5 ${detectingModels ? 'animate-spin' : ''}`} />
                      {detectingModels ? 'Detecting…' : 'Detect Live Models'}
                    </button>
                    <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-500/45 bg-emerald-500/10 px-3 text-xs font-bold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300">
                      <Upload className="h-3.5 w-3.5" />
                      Import Keys JSON
                      <input
                        type="file"
                        accept="application/json,.json"
                        onChange={(e) => void handleImportKeysJson(e)}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setTokensModalOpen(true)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3 text-xs font-bold text-indigo-600 dark:text-indigo-300"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Full Vault Modal
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {(
                    [
                      {
                        id: 'gemini' as AiProviderId,
                        title: 'Google Gemini API',
                        subtitle: 'Multimodal Reasoning, Search & Native Image',
                        active:
                          !serverTokensStatus?.disabledProviders?.includes('gemini') &&
                          (Boolean(activeProviders?.activeProviders?.includes('gemini')) ||
                            Boolean(serverTokensStatus?.hasGeminiApiKey)),
                        masked: serverTokensStatus?.geminiMasked || (serverHasGeminiKey ? 'Env Key' : ''),
                        value: tokensVault.geminiApiKey || '',
                        placeholder: 'AIzaSy...',
                        onChange: (val: string) =>
                          setTokensVault((p) => ({ ...p, geminiApiKey: val })),
                      },
                      {
                        id: 'agentrouter' as AiProviderId,
                        title: 'Agent Router API (agentrouter)',
                        subtitle: 'Multi-Agent Compatible Autonomous Routing',
                        active:
                          !serverTokensStatus?.disabledProviders?.includes('agentrouter') &&
                          (Boolean(activeProviders?.activeProviders?.includes('agentrouter')) ||
                            Boolean(serverTokensStatus?.hasAgentRouterToken)),
                        masked: serverTokensStatus?.agentRouterMasked || '',
                        value: tokensVault.agentRouterToken || '',
                        placeholder: 'ar_... / Bearer token',
                        onChange: (val: string) =>
                          setTokensVault((p) => ({ ...p, agentRouterToken: val })),
                        hasBaseUrl: true,
                      },
                      {
                        id: 'groq' as AiProviderId,
                        title: 'Groq LPU API (Paid & Super Fast)',
                        subtitle: 'Llama 3.3 70B Versatile, GPT-OSS 120B, Llama 3.1 8B & 3.2 11B',
                        active:
                          !serverTokensStatus?.disabledProviders?.includes('groq') &&
                          (Boolean(activeProviders?.activeProviders?.includes('groq')) ||
                            Boolean(serverTokensStatus?.hasGroqApiKey)),
                        masked: serverTokensStatus?.groqMasked || '',
                        value: tokensVault.groqApiKey || '',
                        placeholder: 'gsk_...',
                        onChange: (val: string) =>
                          setTokensVault((p) => ({ ...p, groqApiKey: val })),
                      },
                      {
                        id: 'grok' as AiProviderId,
                        title: 'Grok API (xAI)',
                        subtitle: 'Grok-3 Reasoning, Vision & Aurora Image Generation',
                        active:
                          !serverTokensStatus?.disabledProviders?.includes('grok') &&
                          (Boolean(activeProviders?.activeProviders?.includes('grok')) ||
                            Boolean(serverTokensStatus?.hasGrokApiKey)),
                        masked: serverTokensStatus?.grokMasked || '',
                        value: tokensVault.grokApiKey || '',
                        placeholder: 'xai-...',
                        onChange: (val: string) =>
                          setTokensVault((p) => ({ ...p, grokApiKey: val })),
                      },
                      {
                        id: 'openrouter' as AiProviderId,
                        title: 'OpenRouter API (Proxy)',
                        subtitle: 'Unified Proxy Routing: GPT-4o, Claude, DeepSeek & Free Models',
                        active:
                          !serverTokensStatus?.disabledProviders?.includes('openrouter') &&
                          (Boolean(activeProviders?.activeProviders?.includes('openrouter')) ||
                            Boolean(serverTokensStatus?.hasOpenRouterApiKey)),
                        masked: serverTokensStatus?.openRouterMasked || '',
                        value: tokensVault.openRouterApiKey || '',
                        placeholder: 'sk-or-v1-...',
                        onChange: (val: string) =>
                          setTokensVault((p) => ({ ...p, openRouterApiKey: val })),
                      },
                      {
                        id: 'hf' as AiProviderId,
                        title: 'Hugging Face API (All Feedback)',
                        subtitle: 'Full Multimodal: Text, Image, Audio & Code Inference',
                        active:
                          !serverTokensStatus?.disabledProviders?.includes('hf') &&
                          (Boolean(activeProviders?.activeProviders?.includes('hf')) ||
                            Boolean(serverTokensStatus?.hasHfToken)),
                        masked: serverTokensStatus?.hfMasked || '',
                        value: tokensVault.hfToken || '',
                        placeholder: 'hf_...',
                        onChange: (val: string) =>
                          setTokensVault((p) => ({ ...p, hfToken: val })),
                      },
                      {
                        id: 'ollama' as AiProviderId,
                        title: 'Ollama LLM (Local / Reverse-Proxy)',
                        subtitle: 'Llama 3.2, Qwen 2.5 Coder & DeepSeek Coder v2 via Ollama API',
                        active:
                          !serverTokensStatus?.disabledProviders?.includes('ollama') &&
                          (Boolean(activeProviders?.activeProviders?.includes('ollama')) ||
                            Boolean(serverTokensStatus?.hasOllama)),
                        masked: serverTokensStatus?.ollamaModel || '',
                        value: tokensVault.ollamaBaseUrl || '',
                        placeholder: 'https://ollama-host.example বা http://127.0.0.1:11434',
                        onChange: (val: string) =>
                          setTokensVault((p) => ({ ...p, ollamaBaseUrl: val })),
                      },
                    ]
                  ).map((prov) => {
                    const provModels = activeModels.filter((m) => m.provider === prov.id);
                    return (
                      <div
                        key={prov.id}
                        className={`space-y-2.5 rounded-2xl border p-3.5 transition ${
                          prov.active
                            ? 'border-emerald-500/40 bg-emerald-500/5'
                            : 'border-slate-200 bg-slate-50/75 dark:border-slate-800 dark:bg-slate-950/60'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                              {prov.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {prov.subtitle}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-extrabold ${
                              prov.active
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {prov.active ? `ACTIVE${prov.masked ? ` · ${prov.masked}` : ''}` : 'INACTIVE'}
                          </span>
                        </div>

                        {'hasBaseUrl' in prov && prov.hasBaseUrl && (
                          <input
                            type="text"
                            value={tokensVault.agentRouterBaseUrl || ''}
                            onChange={(e) =>
                              setTokensVault((p) => ({ ...p, agentRouterBaseUrl: e.target.value }))
                            }
                            placeholder="https://agentrouter.org/v1"
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-[11px] outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900"
                          />
                        )}

                        {prov.id === 'ollama' && (
                          <select
                            value={tokensVault.ollamaModel || 'llama3.2'}
                            onChange={(e) =>
                              setTokensVault((p) => ({ ...p, ollamaModel: e.target.value }))
                            }
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-[11px] outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900"
                          >
                            {Array.from(
                              new Set([
                                ...detectedOllamaModels,
                                'llama3.2',
                                'qwen2.5-coder',
                                'deepseek-coder-v2',
                                'mistral',
                                'gemma2',
                              ])
                            ).map((mName) => (
                              <option key={mName} value={mName}>
                                {mName}
                                {detectedOllamaModels.includes(mName) ? ' (Local Installed)' : ''}
                              </option>
                            ))}
                          </select>
                        )}

                        <div className="flex flex-wrap gap-1.5">
                          <input
                            type={prov.id === 'ollama' ? 'text' : 'password'}
                            value={prov.value}
                            onChange={(e) => prov.onChange(e.target.value)}
                            placeholder={
                              prov.active
                                ? prov.id === 'ollama'
                                  ? 'Configured — http://localhost:11434 বা নতুন URL দিন (টোকেন লাগে না)'
                                  : 'Configured — নতুন টোকেন দিলে আপডেট হবে'
                                : prov.placeholder
                            }
                            className="min-w-[160px] flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900"
                          />
                          <button
                            type="button"
                            disabled={
                              savingTokens || (prov.id !== 'ollama' && !prov.value.trim())
                            }
                            onClick={() =>
                              void handleSaveProviderToken(
                                prov.id,
                                prov.value,
                                'hasBaseUrl' in prov && prov.hasBaseUrl
                                  ? tokensVault.agentRouterBaseUrl
                                  : undefined
                              )
                            }
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 px-3 text-xs font-bold text-white disabled:opacity-45"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add / Save
                          </button>
                          {prov.id === 'ollama' && (
                            <button
                              type="button"
                              disabled={detectingOllama || savingTokens}
                              onClick={() => void handleAutoDetectOllama()}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-emerald-500/45 bg-emerald-500/12 px-2.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-300"
                              title="Probe localhost:11434 & 127.0.0.1:11434 automatically with no API key"
                            >
                              {detectingOllama ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <RotateCw className="h-3.5 w-3.5" />
                              )}
                              Auto-Detect Local Ollama
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={savingTokens || !prov.active}
                            onClick={() => void handleRemoveProviderToken(prov.id)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-2.5 text-xs font-bold text-rose-600 hover:bg-rose-500/20 disabled:opacity-40 dark:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        </div>

                        {prov.active && provModels.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {provModels.slice(0, 6).map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  onUpdateState((prev) => ({ ...prev, selectedModel: m.id }));
                                  void onSyncGlobalConfig?.({ selectedModel: m.id });
                                  onToast(`Active Model: ${m.id}`);
                                }}
                                className={`rounded-lg border px-2 py-0.5 font-mono text-[10px] font-semibold transition ${
                                  state.selectedModel === m.id
                                    ? 'border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                                    : 'border-slate-200 bg-white text-slate-600 hover:border-cyan-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                                }`}
                              >
                                {m.id}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-cyan-500/35 bg-white p-4 dark:bg-slate-900/85">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold">
                    Admin Task-Based API Model Router
                  </h3>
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
                      ? 'API Key Active (Secrets)'
                      : 'Set GEMINI_API_KEY in Vault / Secrets'}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  সক্রিয় প্রোভাইডারগুলোর মধ্য থেকে প্রতিটি কাজের জন্য সেরা মডেল নির্ধারণ করুন (অটো-ফেলওভার সক্রিয়):
                </p>

                <div className="mt-3 space-y-2.5">
                  {TASK_MODEL_GUIDE.map((item) => {
                    const combinedOptions = Array.from(
                      new Set([
                        ...MODEL_CATALOG.map((m) => m.id),
                        ...activeModels.map((m) => m.id),
                      ])
                    );
                    return (
                      <div
                        key={item.key}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/75 p-3 dark:border-slate-800 dark:bg-slate-950/60"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-slate-900 dark:text-white">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {item.desc} · Recommended:{' '}
                            <span className="font-mono text-cyan-600 dark:text-cyan-400">
                              {item.recommended}
                            </span>
                          </div>
                        </div>
                        <select
                          value={state.taskModels[item.key]}
                          onChange={(e) => handleTaskModelChange(item.key, e.target.value)}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        >
                          {combinedOptions.map((id) => (
                            <option key={id} value={id}>
                              {id}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Fuzzy Model Typo & Legacy Auto-Corrector */}
              <div className="rounded-2xl border border-indigo-500/35 bg-white p-4 dark:bg-slate-900/85">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <Sparkles className="h-4 w-4 text-indigo-500" />
                  Smart Model Name Auto-Corrector &amp; Tester
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  মডেলের নামে বানান ভুল বা পুরনো মডেল লিখলে এটি স্বয়ংক্রিয়ভাবে সঠিক ও কার্যকর মডেল সাজেস্ট ও কপি করার সুবিধা দেবে।
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <input
                    value={modelCheckInput}
                    onChange={(e) => setModelCheckInput(e.target.value)}
                    placeholder="যেমন: gemini-1.5-pro বা gemini-4-hydrgen"
                    className="min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (navigator.clipboard) void navigator.clipboard.writeText(modelCheckResult.corrected);
                      onToast(`কপি হয়েছে: ${modelCheckResult.corrected}`);
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-xs font-bold dark:border-slate-700"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy Fixed
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setModelCheckInput(modelCheckResult.corrected);
                      onUpdateState((prev) => ({
                        ...prev,
                        selectedModel: modelCheckResult.corrected,
                      }));
                      void onSyncGlobalConfig?.({ selectedModel: modelCheckResult.corrected });
                      onToast(`সক্রিয় মডেল সেট হয়েছে: ${modelCheckResult.corrected}`);
                    }}
                    className="min-h-[38px] rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white"
                  >
                    Apply as Default
                  </button>
                </div>
                <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                  <strong>{modelCheckResult.corrected}</strong> — {modelCheckResult.reason}
                </div>
              </div>

              {/* Global Default API Model Grid */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/85">
                <h3 className="mb-2.5 font-display text-sm font-bold">
                  Primary Global API Model ({state.selectedModel})
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {MODEL_CATALOG.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        onUpdateState((prev) => ({ ...prev, selectedModel: m.id }));
                        void onSyncGlobalConfig?.({ selectedModel: m.id });
                        onToast(`Default API Model: ${m.id}`);
                      }}
                      className={`rounded-xl border p-3 text-left transition ${
                        state.selectedModel === m.id
                          ? 'border-cyan-500 bg-cyan-500/10'
                          : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/50'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>{m.label}</span>
                        <span className="font-mono text-[10px] text-cyan-500">{m.era}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {m.bestFor}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-slate-400">{m.id}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Studio Profiles */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/85">
                <h3 className="mb-3 font-display text-sm font-bold">
                  Studio Profiles ({allProfiles.length})
                </h3>
                <div className="space-y-2">
                  {allProfiles.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50"
                    >
                      <div>
                        <div className="text-sm font-bold">{p.name}</div>
                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {p.modelId} · Thinking {p.thinkingLevel}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleProfile(p)}
                          className="min-h-[32px] rounded-lg border border-slate-300 px-3 text-xs font-semibold dark:border-slate-700"
                        >
                          {p.enabled ? 'Disable' : 'Enable'}
                        </button>
                        {!p.builtin && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateState((prev) => ({
                                ...prev,
                                customProfiles: prev.customProfiles.filter((cp) => cp.id !== p.id),
                              }))
                            }
                            className="min-h-[32px] rounded-lg border border-rose-500/30 px-2.5 text-xs font-semibold text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
                  <h4 className="mb-2 font-display text-xs font-bold">Add Custom Studio Profile</h4>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      value={newProfName}
                      onChange={(e) => setNewProfName(e.target.value)}
                      placeholder="Profile name"
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                    <select
                      value={newProfModel}
                      onChange={(e) => setNewProfModel(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                    >
                      {MODEL_CATALOG.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.id}
                        </option>
                      ))}
                    </select>
                    <select
                      value={newProfThinking}
                      onChange={(e) =>
                        setNewProfThinking(e.target.value as 'HIGH' | 'XHIGH' | 'MEDIUM')
                      }
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                    >
                      <option value="HIGH">Thinking HIGH</option>
                      <option value="XHIGH">Thinking XHIGH</option>
                      <option value="MEDIUM">Thinking MEDIUM</option>
                    </select>
                  </div>
                  <input
                    value={newProfSys}
                    onChange={(e) => setNewProfSys(e.target.value)}
                    placeholder="System instruction…"
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="button"
                    onClick={handleAddProfile}
                    className="mt-2 min-h-[38px] w-full rounded-xl bg-indigo-600 text-xs font-bold text-white hover:bg-indigo-500"
                  >
                    Add Studio Profile
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* USERS & INDIVIDUAL FEATURE CONTROLS */}
          {state.adminTab === 'users' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/85">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold">
                  Users, Credits &amp; Feature Controls ({filteredUsers.length}/{state.users.length})
                </h3>
                <div className="flex items-center gap-2">
                  {firebaseUserActive && onSyncUsersFromFirebase && (
                    <button
                      type="button"
                      onClick={() => void onSyncUsersFromFirebase()}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3 text-xs font-bold text-indigo-600 dark:text-indigo-300"
                    >
                      <RotateCw className="h-3.5 w-3.5" /> Sync Firebase
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setNewUserModal(true)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 text-xs font-bold text-cyan-600 dark:text-cyan-300"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add User
                  </button>
                </div>
              </div>

              <div className="mb-3 flex flex-wrap items-center gap-2">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search by UID, Gmail, or Name…"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div className="flex gap-1.5">
                  {(['ALL', 'PRO', 'FREE', 'BANNED'] as UserFilter[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => onUpdateState((prev) => ({ ...prev, userFilter: f }))}
                      className={`min-h-[34px] rounded-xl px-3 text-xs font-bold ${
                        state.userFilter === f
                          ? 'bg-cyan-600 text-white'
                          : 'border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                {filteredUsers.map((u) => {
                  const feats: UserFeatureAccess = {
                    ...DEFAULT_FEATURE_ACCESS,
                    ...(u.features || {}),
                  };
                  const balVal = editingBalance[u.uid] ?? String(u.balance ?? 500);
                  const limVal = editingLimit[u.uid] ?? String(u.dailyLimit ?? 100);

                  return (
                    <div
                      key={u.uid}
                      className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/50"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold">
                            {u.displayName}{' '}
                            <span className="font-mono text-xs text-cyan-500">
                              · {u.role} {u.banned ? '· BANNED' : ''}
                            </span>
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                            {u.email} · UID: {u.uid}
                            {u.deviceId ? ` · Device: ${u.deviceId}` : ''}
                            {u.boundDeviceId ? ` · Bound: ${u.boundDeviceId}${u.deviceLockEnabled ? ' (LOCKED)' : ''}` : ''}
                            {u.recoveryEmail ? ` · Recovery Gmail: ${u.recoveryEmail}` : ''}
                            {u.recoveryPhone ? ` · Recovery Phone: ${u.recoveryPhone}` : ''}
                            {u.proExpiresAt ? ` · PRO Expiry: ${u.proExpiresAt}` : ''}
                          </div>
                        </div>

                        {u.role !== 'ADMIN' && (
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const nextRole = u.role === 'PRO' ? 'USER' : 'PRO';
                                const nextPro = nextRole === 'PRO';
                                const nextLim = nextRole === 'USER' ? state.freeDailyLimit : 500;
                                onUpdateState((prev) => ({
                                  ...prev,
                                  users: prev.users.map((x) =>
                                    x.uid === u.uid
                                      ? { ...x, role: nextRole, isPro: nextPro, dailyLimit: nextLim }
                                      : x
                                  ),
                                }));
                                void onAdminUpdateUser?.(u.uid, {
                                  role: nextRole,
                                  isPro: nextPro,
                                  dailyLimit: nextLim,
                                });
                              }}
                              className="min-h-[32px] rounded-lg border border-slate-300 px-2.5 text-xs font-semibold dark:border-slate-700"
                            >
                              {u.role === 'PRO' ? 'Make Free' : 'Make PRO'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const nextBanned = !u.banned;
                                onUpdateState((prev) => ({
                                  ...prev,
                                  users: prev.users.map((x) =>
                                    x.uid === u.uid
                                      ? { ...x, banned: nextBanned, isBanned: nextBanned }
                                      : x
                                  ),
                                }));
                                void onAdminUpdateUser?.(u.uid, {
                                  banned: nextBanned,
                                  isBanned: nextBanned,
                                });
                              }}
                              className="min-h-[32px] rounded-lg border border-rose-500/35 px-2.5 text-xs font-semibold text-rose-500"
                            >
                              {u.banned ? 'Unban' : 'Ban'}
                            </button>
                            {(u.deviceLockEnabled || u.boundDeviceId) && (
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateState((prev) => ({
                                    ...prev,
                                    users: prev.users.map((x) =>
                                      x.uid === u.uid
                                        ? { ...x, boundDeviceId: '', deviceLockEnabled: false }
                                        : x
                                    ),
                                  }));
                                  void onAdminUpdateUser?.(u.uid, {
                                    boundDeviceId: '',
                                    deviceLockEnabled: false,
                                  });
                                  onToast(`${u.displayName}-এর ডিভাইস লক রিসেট হয়েছে`);
                                }}
                                className="min-h-[32px] rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 text-[11px] font-bold text-amber-600 dark:text-amber-300"
                              >
                                Unbind Device
                              </button>
                            )}
                            {(u.recoveryEmail || u.recoveryPhone) && (
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateState((prev) => ({
                                    ...prev,
                                    users: prev.users.map((x) =>
                                      x.uid === u.uid
                                        ? {
                                            ...x,
                                            recoveryEmail: '',
                                            recoveryPhone: '',
                                            recoveryEmailVerified: false,
                                            recoveryPhoneVerified: false,
                                          }
                                        : x
                                    ),
                                  }));
                                  void onAdminUpdateUser?.(u.uid, {
                                    recoveryEmail: '',
                                    recoveryPhone: '',
                                    recoveryEmailVerified: false,
                                    recoveryPhoneVerified: false,
                                  });
                                  onToast(`${u.displayName}-এর রিকভারি তথ্য মুছে ফেলা হয়েছে`);
                                }}
                                className="min-h-[32px] rounded-lg border border-slate-400/40 px-2.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                              >
                                Clear Recovery
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                void sendFirebasePasswordReset(u.email)
                                  .then((msg) => onToast(msg))
                                  .catch((err: unknown) =>
                                    onToast(
                                      err instanceof Error
                                        ? err.message
                                        : 'রিসেট ইমেইল পাঠানো যায়নি।'
                                    )
                                  );
                              }}
                              className="min-h-[32px] rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 text-[11px] font-bold text-cyan-600 dark:text-cyan-300"
                            >
                              Reset Password Link
                            </button>
                            {u.deviceId && (
                              <button
                                type="button"
                                onClick={() =>
                                  void onBanDevice(
                                    u.deviceId!,
                                    `Banned via user ${u.email}`,
                                    u.uid
                                  )
                                }
                                className="min-h-[32px] rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 text-[11px] font-bold text-rose-500"
                              >
                                Ban Device
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {u.role !== 'ADMIN' && (
                        <div className="mt-3 space-y-2.5 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                          {/* Per-User Balance, Daily Limit & PRO Expiry Date */}
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <label className="flex items-center gap-1.5">
                              <span className="text-[11px] font-semibold text-slate-500">Balance:</span>
                              <input
                                type="number"
                                min={0}
                                value={balVal}
                                onChange={(e) =>
                                  setEditingBalance((p) => ({ ...p, [u.uid]: e.target.value }))
                                }
                                className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                              />
                            </label>
                            <label className="flex items-center gap-1.5">
                              <span className="text-[11px] font-semibold text-slate-500">Daily Quota:</span>
                              <input
                                type="number"
                                min={1}
                                value={limVal}
                                onChange={(e) =>
                                  setEditingLimit((p) => ({ ...p, [u.uid]: e.target.value }))
                                }
                                className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                const nextBal = Math.max(0, Number(balVal) || 0);
                                const nextLim = Math.max(1, Number(limVal) || 100);
                                onUpdateState((prev) => ({
                                  ...prev,
                                  users: prev.users.map((x) =>
                                    x.uid === u.uid ? { ...x, balance: nextBal, dailyLimit: nextLim } : x
                                  ),
                                }));
                                void onAdminUpdateUser?.(u.uid, {
                                  balance: nextBal,
                                  dailyLimit: nextLim,
                                });
                                onToast(`${u.displayName} ব্যালেন্স ও লিমিট আপডেট হয়েছে`);
                              }}
                              className="min-h-[28px] rounded-lg bg-cyan-600 px-2.5 text-[11px] font-bold text-white"
                            >
                              Save Credits
                            </button>

                            <label className="flex items-center gap-1.5">
                              <Calendar className="h-3.5 w-3.5 text-amber-500" />
                              <span className="text-[11px] font-semibold text-slate-500">PRO Expiry:</span>
                              <input
                                type="date"
                                value={editingExpiry[u.uid] ?? u.proExpiresAt ?? ''}
                                onChange={(e) =>
                                  setEditingExpiry((p) => ({ ...p, [u.uid]: e.target.value }))
                                }
                                className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                const nextExp = (editingExpiry[u.uid] ?? u.proExpiresAt ?? '').trim();
                                const grantsPro = Boolean(nextExp && nextExp >= todayStr());
                                const nextRole: 'USER' | 'PRO' = grantsPro
                                  ? 'PRO'
                                  : u.role === 'PRO'
                                  ? 'PRO'
                                  : 'USER';
                                const nextLim = grantsPro
                                  ? Math.max(u.dailyLimit || 100, 500)
                                  : u.dailyLimit;
                                onUpdateState((prev) => ({
                                  ...prev,
                                  users: prev.users.map((x) =>
                                    x.uid === u.uid
                                      ? {
                                          ...x,
                                          proExpiresAt: nextExp,
                                          proExpiryDate: nextExp,
                                          isPro: grantsPro ? true : nextRole === 'PRO',
                                          role: x.role === 'ADMIN' ? 'ADMIN' : nextRole,
                                          dailyLimit: nextLim,
                                        }
                                      : x
                                  ),
                                }));
                                void onAdminUpdateUser?.(u.uid, {
                                  proExpiresAt: nextExp,
                                  proExpiryDate: nextExp,
                                  ...(grantsPro ? { role: 'PRO', isPro: true, dailyLimit: nextLim } : {}),
                                });
                                onToast(
                                  nextExp
                                    ? `${u.displayName} PRO মেয়াদ ও স্ট্যাটাস আপডেট: ${nextExp}`
                                    : `${u.displayName} PRO মেয়াদ রিসেট হয়েছে`
                                );
                              }}
                              className="min-h-[28px] rounded-lg bg-amber-600 px-2.5 text-[11px] font-bold text-white"
                            >
                              Save Expiry
                            </button>
                          </div>

                          {/* Individual Feature Toggles (including Dual-Layer Developer/Command/App/Overlay) + Add Transaction */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(
                                [
                                  { key: 'photo', label: 'Photo' },
                                  { key: 'video', label: 'Video' },
                                  { key: 'coding', label: 'Coding' },
                                  { key: 'apkBuild', label: 'APK Build' },
                                  { key: 'developer', label: 'Developer' },
                                  { key: 'linuxAi', label: 'Linux AI' },
                                  { key: 'aiCommand', label: 'AI Command' },
                                  { key: 'aiApp', label: 'AI App' },
                                  { key: 'displayOver', label: 'Display Over' },
                                ] as Array<{ key: keyof UserFeatureAccess; label: string }>
                              ).map((fk) => {
                                const enabled = feats[fk.key];
                                return (
                                  <button
                                    key={fk.key}
                                    type="button"
                                    onClick={() => {
                                      const nextFeatures = { ...feats, [fk.key]: !enabled };
                                      onUpdateState((prev) => ({
                                        ...prev,
                                        users: prev.users.map((x) =>
                                          x.uid === u.uid ? { ...x, features: nextFeatures } : x
                                        ),
                                      }));
                                      void onAdminUpdateUser?.(u.uid, { features: nextFeatures });
                                      onToast(`${u.displayName} ${fk.label}: ${!enabled ? 'ON' : 'OFF'}`);
                                    }}
                                    className={`min-h-[28px] rounded-lg px-2.5 text-[11px] font-bold transition ${
                                      enabled
                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-rose-500/15 text-rose-600 line-through dark:text-rose-400'
                                    }`}
                                  >
                                    {fk.label}: {enabled ? 'ON' : 'OFF'}
                                  </button>
                                );
                              })}
                            </div>

                            <button
                              type="button"
                              onClick={() => setTxOpenUid(txOpenUid === u.uid ? null : u.uid)}
                              className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-2.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-300"
                            >
                              <Receipt className="h-3 w-3" />
                              Add Transaction
                            </button>
                          </div>

                          {/* Inline Add Transaction & History Ledger */}
                          {txOpenUid === u.uid && (
                            <div className="space-y-2 rounded-xl border border-indigo-500/30 bg-white p-3 dark:bg-slate-900">
                              <div className="text-xs font-bold text-indigo-600 dark:text-indigo-300">
                                New Server-Verified Transaction ({u.displayName})
                              </div>
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                                <select
                                  value={txType}
                                  onChange={(e) =>
                                    setTxType(e.target.value as TransactionRecord['type'])
                                  }
                                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                                >
                                  <option value="credit">Credit (+)</option>
                                  <option value="debit">Debit (-)</option>
                                  <option value="pro_grant">PRO Grant (+)</option>
                                  <option value="refund">Refund (+)</option>
                                </select>
                                <input
                                  type="number"
                                  min={0}
                                  value={txAmount}
                                  onChange={(e) => setTxAmount(e.target.value)}
                                  placeholder="Amount"
                                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                                />
                                <input
                                  value={txNote}
                                  onChange={(e) => setTxNote(e.target.value)}
                                  placeholder="Transaction note…"
                                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                                />
                                <input
                                  type="date"
                                  value={txExpiry}
                                  onChange={(e) => setTxExpiry(e.target.value)}
                                  title="Optional PRO Expiry Date"
                                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                                />
                              </div>
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setTxOpenUid(null)}
                                  className="rounded-lg border border-slate-300 px-3 py-1 text-xs dark:border-slate-700"
                                >
                                  Close
                                </button>
                                <button
                                  type="button"
                                  disabled={txBusy}
                                  onClick={() => {
                                    setTxBusy(true);
                                    void onAddUserTransaction({
                                      uid: u.uid,
                                      type: txType,
                                      amount: Math.max(0, Number(txAmount) || 0),
                                      note: txNote.trim() || `${txType.toUpperCase()} by Admin`,
                                      proExpiresAt: txExpiry.trim() || undefined,
                                    })
                                      .then(() => {
                                        setTxNote('');
                                        setTxExpiry('');
                                      })
                                      .finally(() => setTxBusy(false));
                                  }}
                                  className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-bold text-white disabled:opacity-50"
                                >
                                  {txBusy ? 'Saving…' : 'Record Transaction'}
                                </button>
                              </div>

                              {state.transactions.filter((t) => t.uid === u.uid).length > 0 && (
                                <div className="max-h-32 space-y-1 overflow-y-auto border-t border-slate-200 pt-2 dark:border-slate-800">
                                  {state.transactions
                                    .filter((t) => t.uid === u.uid)
                                    .slice(0, 8)
                                    .map((tx) => (
                                      <div
                                        key={tx.id}
                                        className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300"
                                      >
                                        <span>
                                          <strong className="uppercase">{tx.type}</strong> · {tx.note}
                                        </span>
                                        <span className="font-mono font-bold tabular-nums">
                                          {tx.type === 'debit' ? '-' : '+'}
                                          {tx.amount} (Bal: {tx.balanceAfter})
                                        </span>
                                      </div>
                                    ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* PRO CODES, PAYMENT GATEWAY, PAYMENT REQUESTS QUEUE & PRICING EDITOR */}
          {state.adminTab === 'pro' && (
            <div className="space-y-4">
              {/* Payment Gateway Settings */}
              <div className="rounded-2xl border border-emerald-500/35 bg-white p-4 dark:bg-slate-900/85">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold">
                      Payment Gateway Settings (bKash / Nagad / Rocket / Binance Pay)
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      এখানে যে পেমেন্ট নম্বরগুলো সেট করবেন, তা PRO Upgrade মোডালে সব ইউজারের সামনে স্বয়ংক্রিয়ভাবে দেখাবে।
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      onUpdateState((prev) => ({ ...prev, paymentGateway: gatewayDraft }));
                      const synced = await onSyncGlobalConfig?.({ paymentGateway: gatewayDraft });
                      if (synced !== false) {
                        onToast('পেমেন্ট গেটওয়ে নম্বর Firebase-এ সেভ হয়েছে!');
                      }
                    }}
                    className="min-h-[36px] rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-500"
                  >
                    Save Gateway Numbers
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                      bKash Personal
                    </label>
                    <input
                      value={gatewayDraft.bkash}
                      onChange={(e) =>
                        setGatewayDraft((p) => ({ ...p, bkash: e.target.value }))
                      }
                      placeholder="017XXXXXXXX"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Nagad Personal
                    </label>
                    <input
                      value={gatewayDraft.nagad}
                      onChange={(e) =>
                        setGatewayDraft((p) => ({ ...p, nagad: e.target.value }))
                      }
                      placeholder="018XXXXXXXX"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Rocket Personal
                    </label>
                    <input
                      value={gatewayDraft.rocket}
                      onChange={(e) =>
                        setGatewayDraft((p) => ({ ...p, rocket: e.target.value }))
                      }
                      placeholder="019XXXXXXXX"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Binance Pay ID / Email
                    </label>
                    <input
                      value={gatewayDraft.binancePay}
                      onChange={(e) =>
                        setGatewayDraft((p) => ({ ...p, binancePay: e.target.value }))
                      }
                      placeholder="Binance Pay ID"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                </div>
                <input
                  value={gatewayDraft.instructions}
                  onChange={(e) =>
                    setGatewayDraft((p) => ({ ...p, instructions: e.target.value }))
                  }
                  placeholder="পেমেন্ট নির্দেশনা (ইউজারের জন্য)…"
                  className="mt-2.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              {/* Automated Cloud Firestore SMS Transactions (bKash / Nagad 24h Auto-Verify) */}
              <div className="rounded-2xl border border-emerald-500/35 bg-white p-4 dark:bg-slate-900/85">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold">
                      Automated SMS Reader Transactions ({smsTransactions.length})
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      companion SMS App অথবা নিচের ফর্ম থেকে আসা bKash/Nagad SMS রেকর্ড (২৪ ঘণ্টা মেয়াদ, হুবহু টাকার সাথে ম্যাচ করে অটো-ভেরিফাই হয়)।
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={smsBusy || !firebaseUserActive}
                      onClick={() => void handlePurgeExpiredSms()}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 text-xs font-bold text-rose-600 hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Purge &gt;24h Expired
                    </button>
                  </div>
                </div>

                <form onSubmit={handleAddSmsRecord} className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-5">
                  <input
                    value={smsTrxInput}
                    onChange={(e) => setSmsTrxInput(e.target.value)}
                    placeholder="TrxID (e.g. BKH82M9K2P)"
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs uppercase dark:border-slate-700 dark:bg-slate-800 sm:col-span-2"
                  />
                  <input
                    type="number"
                    min={1}
                    value={smsAmountInput}
                    onChange={(e) => setSmsAmountInput(e.target.value)}
                    placeholder="BDT (e.g. 399)"
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <select
                    value={smsGatewayInput}
                    onChange={(e) => setSmsGatewayInput(e.target.value as 'bKash' | 'Nagad')}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="bKash">bKash</option>
                    <option value="Nagad">Nagad</option>
                  </select>
                  <button
                    type="submit"
                    disabled={smsBusy || !firebaseUserActive}
                    className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add SMS Tx
                  </button>
                </form>

                {smsTransactions.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 py-4 text-center text-xs text-slate-500 dark:border-slate-800">
                    এখনো কোনো bKash/Nagad SMS লেনদেন পাওয়া যায়নি।
                  </p>
                ) : (
                  <div className="max-h-64 space-y-2 overflow-y-auto">
                    {smsTransactions.map((sms) => {
                      const expired = !sms.used && Date.now() - sms.receivedAtMs > 24 * 60 * 60 * 1000;
                      return (
                        <div
                          key={sms.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                              <span className="font-mono text-slate-900 dark:text-white">
                                {sms.trxId}
                              </span>
                              <span className="font-mono text-cyan-600 dark:text-cyan-400">
                                ৳{sms.amount} · {sms.method}
                              </span>
                              <span
                                className={`rounded px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                  sms.used || sms.verified
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                    : expired
                                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                                }`}
                              >
                                {sms.used || sms.verified ? 'Verified' : expired ? 'Expired >24h' : 'Ready (<24h)'}
                              </span>
                            </div>
                            <div className="truncate font-mono text-[10px] text-slate-500">
                              {sms.verifiedByUid
                                ? `Claimed by ${sms.verifiedByUid} · ${sms.packageId || ''}`
                                : new Date(sms.receivedAtMs || Date.now()).toLocaleString()}
                            </div>
                          </div>
                          {!sms.used && (
                            <button
                              type="button"
                              onClick={() =>
                                void deleteSmsTransactionInFirestore(sms.id)
                                  .then(() => {
                                    setSmsTransactions((p) => p.filter((x) => x.id !== sms.id));
                                    onToast('SMS রেকর্ড ডিলিট হয়েছে।');
                                  })
                                  .catch(() => onToast('ডিলিট করা যায়নি।'))
                              }
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/35 text-rose-500 hover:bg-rose-500/10"
                              title="Delete SMS Record"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Payment Requests (TrxID Queue) */}
              <div className="rounded-2xl border border-cyan-500/35 bg-white p-4 dark:bg-slate-900/85">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold">
                      User Payment Requests &amp; TrxID Queue ({paymentRequests.length})
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      ইউজারের পাঠানো TrxID এক ক্লিকে Approve করলে স্বয়ংক্রিয়ভাবে PRO ও TrxID আনলক হবে।
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={loadingPayReqs || !firebaseUserActive}
                    onClick={() => void refreshAdminVaultAndRepos()}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold hover:border-cyan-500 disabled:opacity-50 dark:border-slate-700"
                  >
                    <RotateCw className={`h-3.5 w-3.5 ${loadingPayReqs ? 'animate-spin' : ''}`} />
                    Refresh Queue
                  </button>
                </div>

                {paymentRequests.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 py-5 text-center text-xs text-slate-500 dark:border-slate-800">
                    এখনো কোনো ইউজার পেমেন্ট রিকোয়েস্ট পাওয়া যায়নি।
                  </p>
                ) : (
                  <div className="max-h-80 space-y-2 overflow-y-auto">
                    {paymentRequests.map((req) => (
                      <div
                        key={req.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                            <span className="font-mono text-slate-900 dark:text-white">
                              {req.trxId}
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                req.status === 'approved'
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                  : req.status === 'rejected'
                                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                              }`}
                            >
                              {req.status}
                            </span>
                            <span className="text-[11px] font-semibold text-cyan-600 dark:text-cyan-400">
                              {req.planLabel} · {req.amountLabel}
                            </span>
                          </div>
                          <div className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {req.userEmail} · {req.method}: {req.senderAccount} · {req.createdAt}
                          </div>
                        </div>

                        {req.status === 'pending' && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={payActionId === req.id}
                              onClick={() => void handleReviewPaymentRequest(req, 'approved')}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={payActionId === req.id}
                              onClick={() => void handleReviewPaymentRequest(req, 'rejected')}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 text-xs font-bold text-rose-600 hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Live Package Price Editor */}
              <div className="rounded-2xl border border-amber-500/35 bg-white p-4 dark:bg-slate-900/85">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold">
                      PRO Package Price Editor (BDT &amp; USD)
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      প্যাকেজ কার্ডের দাম এখান থেকে বাড়ালে বা কমালে সব ইউজারের মেম্বারশিপ কার্ডে সাথে সাথে আপডেট হবে।
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      onUpdateState((prev) => ({ ...prev, packagePrices: priceDraft }));
                      const synced = await onSyncGlobalConfig?.({ packagePrices: priceDraft });
                      if (synced !== false) {
                        onToast('প্যাকেজের মূল্য আপডেট ও সিঙ্ক হয়েছে!');
                      }
                    }}
                    className="min-h-[36px] rounded-xl bg-gradient-to-r from-amber-500 to-pink-500 px-4 text-xs font-bold text-white shadow"
                  >
                    Save &amp; Publish Prices
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                  {(
                    [
                      {
                        label: '7 Days Starter',
                        bdtKey: 'starter7dBdt',
                        usdKey: 'starter7dUsd',
                        stepBdt: 10,
                        stepUsd: 0.5,
                      },
                      {
                        label: '30 Days Pro',
                        bdtKey: 'pro30dBdt',
                        usdKey: 'pro30dUsd',
                        stepBdt: 50,
                        stepUsd: 0.5,
                      },
                      {
                        label: 'Lifetime Elite',
                        bdtKey: 'lifetimeBdt',
                        usdKey: 'lifetimeUsd',
                        stepBdt: 100,
                        stepUsd: 1,
                      },
                    ] as const
                  ).map((pkg) => (
                    <div
                      key={pkg.bdtKey}
                      className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {pkg.label}
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                          <span>BDT (৳)</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setPriceDraft((p) => ({
                                  ...p,
                                  [pkg.bdtKey]: Math.max(0, Number(p[pkg.bdtKey]) - pkg.stepBdt),
                                }))
                              }
                              className="h-6 w-6 rounded border border-slate-300 bg-white font-bold dark:border-slate-700 dark:bg-slate-900"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              min={0}
                              value={priceDraft[pkg.bdtKey]}
                              onChange={(e) =>
                                setPriceDraft((p) => ({
                                  ...p,
                                  [pkg.bdtKey]: Math.max(0, Number(e.target.value) || 0),
                                }))
                              }
                              className="w-20 rounded border border-slate-300 bg-white px-2 py-0.5 text-center font-mono text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setPriceDraft((p) => ({
                                  ...p,
                                  [pkg.bdtKey]: Number(p[pkg.bdtKey]) + pkg.stepBdt,
                                }))
                              }
                              className="h-6 w-6 rounded border border-slate-300 bg-white font-bold dark:border-slate-700 dark:bg-slate-900"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                          <span>USD ($)</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setPriceDraft((p) => ({
                                  ...p,
                                  [pkg.usdKey]: Math.max(
                                    0,
                                    Number((Number(p[pkg.usdKey]) - pkg.stepUsd).toFixed(2))
                                  ),
                                }))
                              }
                              className="h-6 w-6 rounded border border-slate-300 bg-white font-bold dark:border-slate-700 dark:bg-slate-900"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              min={0}
                              step={0.5}
                              value={priceDraft[pkg.usdKey]}
                              onChange={(e) =>
                                setPriceDraft((p) => ({
                                  ...p,
                                  [pkg.usdKey]: Math.max(0, Number(e.target.value) || 0),
                                }))
                              }
                              className="w-20 rounded border border-slate-300 bg-white px-2 py-0.5 text-center font-mono text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setPriceDraft((p) => ({
                                  ...p,
                                  [pkg.usdKey]: Number((Number(p[pkg.usdKey]) + pkg.stepUsd).toFixed(2)),
                                }))
                              }
                              className="h-6 w-6 rounded border border-slate-300 bg-white font-bold dark:border-slate-700 dark:bg-slate-900"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/8 p-4 dark:bg-emerald-950/25">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Automated Payment Verification Active
                    </h3>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      Legacy local passcodes have been retired from the checkout UI. All upgrades are strictly verified via exact-price &amp; &lt;24h <code className="font-mono text-emerald-600 dark:text-emerald-400">sms_transactions</code> matching above, with automatic expiry purge.
                    </p>
                  </div>
                  <span className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 font-mono text-[10px] font-bold text-emerald-700 uppercase dark:text-emerald-300">
                    SMS Auto-Verify Only
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* TWO-WAY MAILBOX + TRANSACTIONS DESK SIDE-BY-SIDE */}
          {state.adminTab === 'mail' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
              {/* Send Message Composer */}
              <div className="rounded-2xl border border-cyan-500/35 bg-white p-4 dark:bg-slate-900/85">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-cyan-500" />
                    <h3 className="font-display text-sm font-bold">
                      Send Message / Alert to Users (মেইলবক্স)
                    </h3>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMailMode('broadcast')}
                      className={`min-h-[32px] rounded-xl px-3 text-xs font-bold ${
                        mailMode === 'broadcast'
                          ? 'bg-cyan-600 text-white'
                          : 'border border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      All Users
                    </button>
                    <button
                      type="button"
                      onClick={() => setMailMode('direct')}
                      className={`min-h-[32px] rounded-xl px-3 text-xs font-bold ${
                        mailMode === 'direct'
                          ? 'bg-indigo-600 text-white'
                          : 'border border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      Single User (UID / Gmail)
                    </button>
                  </div>
                </div>

                <form onSubmit={handleSendMailSubmit} className="space-y-2.5">
                  {mailMode === 'direct' && (
                    <input
                      value={mailTarget}
                      onChange={(e) => setMailTarget(e.target.value)}
                      placeholder="ইউজারের UID অথবা Gmail লিখুন…"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  )}
                  <input
                    value={mailSubject}
                    onChange={(e) => setMailSubject(e.target.value)}
                    placeholder="Subject / শিরোনাম…"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <textarea
                    rows={3}
                    value={mailBody}
                    onChange={(e) => setMailBody(e.target.value)}
                    placeholder="ইউজারদের ইনবক্সে পাঠানোর জন্য বার্তা লিখুন (সবার স্ক্রিনে লাল ডট সূচক দেখাবে)…"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="submit"
                    disabled={sendingMail || !mailSubject.trim() || !mailBody.trim()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 px-4 text-xs font-bold text-white disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {sendingMail
                      ? 'Sending…'
                      : mailMode === 'broadcast'
                      ? 'Broadcast to All Users'
                      : 'Send Direct Message'}
                  </button>
                </form>
              </div>

              {/* Incoming User Reports */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/85">
                <h3 className="mb-3 font-display text-sm font-bold">
                  User Reports &amp; Requests ({userReports.length})
                </h3>
                {userReports.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">
                    এখনো কোনো ইউজার রিপোর্ট আসেনি।
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {userReports.map((rep: StudioMailItem) => (
                      <AdminMailThreadCard
                        key={rep.id}
                        rep={rep}
                        speakingTurnId={speakingTurnId}
                        onSpeakText={onSpeakText}
                        onStopSpeak={onStopSpeak}
                        onReplyMail={onReplyMail}
                        onResolveMail={onResolveMail}
                        onPrefillDirect={(r) => {
                          setMailMode('direct');
                          setMailTarget(r.authorUid || r.authorEmail);
                          setMailSubject(`Re: ${r.subject}`);
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* System Security Alerts */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/85">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold">Security &amp; VIP Alerts</h3>
                  {state.alerts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onUpdateState((prev) => ({ ...prev, alerts: [] }))}
                      className="min-h-[32px] rounded-xl border border-rose-500/35 px-3 text-xs font-semibold text-rose-500"
                    >
                      Clear All
                    </button>
                  )}
                </div>
                {state.alerts.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">No alerts or VIP requests.</p>
                ) : (
                  <div className="space-y-2">
                    {state.alerts.map((a: SecurityAlert) => (
                      <div
                        key={a.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50"
                      >
                        <div>
                          <div
                            className={`text-xs font-bold ${
                              a.resolved ? 'text-emerald-500' : 'text-amber-500'
                            }`}
                          >
                            {a.action}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {a.details} · {a.time}
                          </div>
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateState((prev) => ({
                                ...prev,
                                alerts: prev.alerts.map((x) =>
                                  x.id === a.id ? { ...x, resolved: !x.resolved } : x
                                ),
                              }))
                            }
                            className="min-h-[30px] rounded-lg border border-slate-300 px-2.5 text-xs font-semibold dark:border-slate-700"
                          >
                            {a.resolved ? 'Reopen' : 'Resolve'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateState((prev) => ({
                                ...prev,
                                alerts: prev.alerts.filter((x) => x.id !== a.id),
                              }))
                            }
                            className="min-h-[30px] rounded-lg border border-rose-500/35 px-2.5 text-xs font-semibold text-rose-500"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              </div>

              {/* Dedicated Transactions & VIP TrxID Desk Directly Next to Mailbox */}
              <div className="space-y-4 lg:col-span-5">
                <div className="rounded-2xl border border-indigo-500/35 bg-white p-4 dark:bg-slate-900/85">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Receipt className="h-4 w-4 text-indigo-500" />
                      <h3 className="font-display text-sm font-bold">
                        Transactions &amp; Credits Desk
                      </h3>
                    </div>
                    <span className="font-mono text-[10px] font-bold text-indigo-500">
                      {state.transactions.length} LOGS
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    <select
                      value={deskTxUid}
                      onChange={(e) => setDeskTxUid(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                    >
                      <option value="">ইউজারের নাম / Gmail নির্বাচন করুন…</option>
                      {state.users
                        .filter((u) => u.role !== 'ADMIN')
                        .map((u) => (
                          <option key={u.uid} value={u.uid}>
                            {u.displayName} ({u.email}) · Bal: {u.balance ?? 0}
                          </option>
                        ))}
                    </select>

                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={deskTxType}
                        onChange={(e) => setDeskTxType(e.target.value as TransactionRecord['type'])}
                        className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                      >
                        <option value="credit">Credit (+)</option>
                        <option value="debit">Debit (-)</option>
                        <option value="pro_grant">PRO Grant</option>
                        <option value="refund">Refund (+)</option>
                      </select>
                      <input
                        type="number"
                        min={0}
                        value={deskTxAmount}
                        onChange={(e) => setDeskTxAmount(e.target.value)}
                        placeholder="Amount"
                        className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        value={deskTxNote}
                        onChange={(e) => setDeskTxNote(e.target.value)}
                        placeholder="Note / Payment Ref…"
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                      />
                      <input
                        type="date"
                        value={deskTxExpiry}
                        onChange={(e) => setDeskTxExpiry(e.target.value)}
                        title="Optional PRO Expiry"
                        className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={deskTxBusy || !deskTxUid}
                      onClick={() => {
                        if (!deskTxUid) return;
                        setDeskTxBusy(true);
                        void onAddUserTransaction({
                          uid: deskTxUid,
                          type: deskTxType,
                          amount: Math.max(0, Number(deskTxAmount) || 0),
                          note: deskTxNote.trim() || `${deskTxType.toUpperCase()} via Mailbox Desk`,
                          proExpiresAt: deskTxExpiry.trim() || undefined,
                        })
                          .then(() => {
                            setDeskTxNote('');
                            setDeskTxExpiry('');
                          })
                          .finally(() => setDeskTxBusy(false));
                      }}
                      className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50"
                    >
                      <Receipt className="h-3.5 w-3.5" />
                      {deskTxBusy ? 'Recording…' : 'Record Transaction'}
                    </button>
                  </div>

                  {state.transactions.length > 0 && (
                    <div className="mt-3 max-h-44 space-y-1.5 overflow-y-auto border-t border-slate-200 pt-2.5 dark:border-slate-800">
                      {state.transactions.slice(0, 12).map((tx) => (
                        <div
                          key={tx.id}
                          className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] dark:bg-slate-950/60"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-bold text-slate-800 dark:text-slate-100">
                              {tx.type.toUpperCase()} · {tx.note}
                            </div>
                            <div className="truncate font-mono text-[10px] text-slate-500">
                              UID: {tx.uid}
                            </div>
                          </div>
                          <span className="shrink-0 font-mono font-bold tabular-nums text-indigo-600 dark:text-indigo-300">
                            {tx.type === 'debit' ? '-' : '+'}
                            {tx.amount} ({tx.balanceAfter})
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Quick VIP TrxID Approval Box right beside Mailbox */}
                <div className="rounded-2xl border border-amber-500/35 bg-white p-4 dark:bg-slate-900/85">
                  <div className="mb-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Crown className="h-4 w-4 text-amber-500" />
                      <h3 className="font-display text-sm font-bold">Quick VIP TrxID Approval</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setVipModalOpen(true)}
                      className="text-[11px] font-bold text-amber-600 hover:underline dark:text-amber-300"
                    >
                      Full Manager ({vipTransactions.length})
                    </button>
                  </div>
                  <form onSubmit={handleSaveVipTransaction} className="space-y-2">
                    <input
                      type="email"
                      value={vipEmailInput}
                      onChange={(e) => setVipEmailInput(e.target.value)}
                      placeholder="User Gmail (user@gmail.com)"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={vipTrxInput}
                        onChange={(e) => setVipTrxInput(e.target.value)}
                        placeholder="Payment TrxID"
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                      />
                      <select
                        value={vipPlanInput}
                        onChange={(e) =>
                          setVipPlanInput(e.target.value as 'starter_7d' | 'pro_30d' | 'lifetime_elite')
                        }
                        className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                      >
                        <option value="starter_7d">7 Days</option>
                        <option value="pro_30d">30 Days</option>
                        <option value="lifetime_elite">Lifetime</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={savingVipTx || !firebaseUserActive}
                      className="flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-pink-500 text-xs font-bold text-white disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {savingVipTx ? 'Saving…' : 'Approve VIP TrxID'}
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Server-Encrypted Tokens Vault Modal (Admin Only) */}
      {tokensModalOpen && (
        <div
          onClick={() => setTokensModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-indigo-500/40 bg-white shadow-2xl dark:border-indigo-500/40 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-500">
                  <Database className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold">
                    Server Secrets &amp; Linux AI Vault (Admin Only)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    সার্ভারে AES-256-GCM এনক্রিপ্টেড থাকে — ব্রাউজার বা সাধারণ কোডে কখনো প্রকাশ পায় না
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTokensModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTokensVault} className="flex-1 space-y-3 overflow-y-auto p-5">
              {/* Dedicated Linux AI API Section */}
              <div className="space-y-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/5 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                    Linux AI Dedicated API (Isolated from Main Chat)
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                      serverTokensStatus?.hasLinuxAiApiKey
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                    }`}
                  >
                    {serverTokensStatus?.hasLinuxAiApiKey
                      ? `Server Active (${serverTokensStatus.linuxAiKeyMasked})`
                      : 'Not Set'}
                  </span>
                </div>
                <input
                  type="password"
                  value={tokensVault.linuxAiApiKey || ''}
                  onChange={(e) =>
                    setTokensVault((prev) => ({ ...prev, linuxAiApiKey: e.target.value }))
                  }
                  placeholder={
                    serverTokensStatus?.hasLinuxAiApiKey
                      ? `Configured (${serverTokensStatus.linuxAiKeyMasked}) — নতুন কী দিলে রিপ্লেস হবে`
                      : 'sk-... / OpenRouter / Groq / Dedicated Linux AI Key'
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800"
                />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={tokensVault.linuxAiBaseUrl || ''}
                    onChange={(e) =>
                      setTokensVault((prev) => ({ ...prev, linuxAiBaseUrl: e.target.value }))
                    }
                    placeholder="Agent Router Base URL (https://agentrouter.org/v1)"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                  <input
                    type="text"
                    value={tokensVault.linuxAiModel || ''}
                    onChange={(e) =>
                      setTokensVault((prev) => ({ ...prev, linuxAiModel: e.target.value }))
                    }
                    placeholder="Model (e.g. gpt-4o-mini, llama-3.3-70b)"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    GitHub Personal Access Token (PAT)
                  </label>
                  {serverTokensStatus?.hasGithubToken && (
                    <span className="font-mono text-[10px] font-bold text-emerald-500">
                      Active ({serverTokensStatus.githubMasked})
                    </span>
                  )}
                </div>
                <input
                  type="password"
                  value={tokensVault.githubPat}
                  onChange={(e) =>
                    setTokensVault((prev) => ({ ...prev, githubPat: e.target.value }))
                  }
                  placeholder={
                    serverTokensStatus?.hasGithubToken
                      ? `Configured (${serverTokensStatus.githubMasked})`
                      : 'ghp_xxxxxxxxxxxxxxxxxxxx'
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Render API Key
                    </label>
                    {serverTokensStatus?.hasRenderApiKey && (
                      <span className="font-mono text-[10px] font-bold text-emerald-500">
                        {serverTokensStatus.renderMasked}
                      </span>
                    )}
                  </div>
                  <input
                    type="password"
                    value={tokensVault.renderApiKey}
                    onChange={(e) =>
                      setTokensVault((prev) => ({ ...prev, renderApiKey: e.target.value }))
                    }
                    placeholder={
                      serverTokensStatus?.hasRenderApiKey
                        ? `Active (${serverTokensStatus.renderMasked})`
                        : 'rnd_xxxxxxxxxxxx'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Netlify API Token
                    </label>
                    {serverTokensStatus?.hasNetlifyToken && (
                      <span className="font-mono text-[10px] font-bold text-emerald-500">
                        {serverTokensStatus.netlifyMasked}
                      </span>
                    )}
                  </div>
                  <input
                    type="password"
                    value={tokensVault.netlifyToken}
                    onChange={(e) =>
                      setTokensVault((prev) => ({ ...prev, netlifyToken: e.target.value }))
                    }
                    placeholder={
                      serverTokensStatus?.hasNetlifyToken
                        ? `Active (${serverTokensStatus.netlifyMasked})`
                        : 'nfp_xxxxxxxxxxxx'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Gemini API Key
                    </label>
                    {serverTokensStatus?.hasGeminiApiKey && (
                      <span className="font-mono text-[10px] font-bold text-emerald-500">
                        {serverTokensStatus.geminiMasked}
                      </span>
                    )}
                  </div>
                  <input
                    type="password"
                    value={tokensVault.geminiApiKey || ''}
                    onChange={(e) =>
                      setTokensVault((prev) => ({ ...prev, geminiApiKey: e.target.value }))
                    }
                    placeholder={
                      serverTokensStatus?.hasGeminiApiKey
                        ? `Active (${serverTokensStatus.geminiMasked})`
                        : 'AIza...'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Hugging Face API (All Feedback)
                    </label>
                    {serverTokensStatus?.hasHfToken && (
                      <span className="font-mono text-[10px] font-bold text-emerald-500">
                        {serverTokensStatus.hfMasked || 'Active'}
                      </span>
                    )}
                  </div>
                  <input
                    type="password"
                    value={tokensVault.hfToken || ''}
                    onChange={(e) =>
                      setTokensVault((prev) => ({ ...prev, hfToken: e.target.value }))
                    }
                    placeholder={serverTokensStatus?.hasHfToken ? 'Active on Server' : 'hf_...'}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Agent Router Token
                    </label>
                    {serverTokensStatus?.hasAgentRouterToken && (
                      <span className="font-mono text-[10px] font-bold text-emerald-500">
                        {serverTokensStatus.agentRouterMasked}
                      </span>
                    )}
                  </div>
                  <input
                    type="password"
                    value={tokensVault.agentRouterToken || ''}
                    onChange={(e) =>
                      setTokensVault((prev) => ({ ...prev, agentRouterToken: e.target.value }))
                    }
                    placeholder={
                      serverTokensStatus?.hasAgentRouterToken
                        ? `Active (${serverTokensStatus.agentRouterMasked})`
                        : 'ar_... / Agent Router API key'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Grok API Key (xAI)
                    </label>
                    {serverTokensStatus?.hasGrokApiKey && (
                      <span className="font-mono text-[10px] font-bold text-emerald-500">
                        {serverTokensStatus.grokMasked}
                      </span>
                    )}
                  </div>
                  <input
                    type="password"
                    value={tokensVault.grokApiKey || ''}
                    onChange={(e) =>
                      setTokensVault((prev) => ({ ...prev, grokApiKey: e.target.value }))
                    }
                    placeholder={
                      serverTokensStatus?.hasGrokApiKey
                        ? `Active (${serverTokensStatus.grokMasked})`
                        : 'xai-...'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      OpenRouter API Key (Proxy)
                    </label>
                    {serverTokensStatus?.hasOpenRouterApiKey && (
                      <span className="font-mono text-[10px] font-bold text-emerald-500">
                        {serverTokensStatus.openRouterMasked}
                      </span>
                    )}
                  </div>
                  <input
                    type="password"
                    value={tokensVault.openRouterApiKey || ''}
                    onChange={(e) =>
                      setTokensVault((prev) => ({ ...prev, openRouterApiKey: e.target.value }))
                    }
                    placeholder={
                      serverTokensStatus?.hasOpenRouterApiKey
                        ? `Active (${serverTokensStatus.openRouterMasked})`
                        : 'sk-or-v1-...'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Agent Router Base URL (Optional)
                  </label>
                  <input
                    type="text"
                    value={tokensVault.agentRouterBaseUrl || ''}
                    onChange={(e) =>
                      setTokensVault((prev) => ({ ...prev, agentRouterBaseUrl: e.target.value }))
                    }
                    placeholder="https://agentrouter.org/v1"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Ollama Reverse-Proxy Base URL
                  </label>
                  <input
                    type="text"
                    value={tokensVault.ollamaBaseUrl || ''}
                    onChange={(e) =>
                      setTokensVault((prev) => ({ ...prev, ollamaBaseUrl: e.target.value }))
                    }
                    placeholder="https://ollama-node.example বা http://127.0.0.1:11434"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Ollama Default Model
                  </label>
                  <input
                    type="text"
                    value={tokensVault.ollamaModel || 'llama3.2'}
                    onChange={(e) =>
                      setTokensVault((prev) => ({ ...prev, ollamaModel: e.target.value }))
                    }
                    placeholder="llama3.2 / qwen2.5-coder / deepseek-coder-v2"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              {(serverTokensStatus?.updatedAt || tokensVault.updatedAt) && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Last encrypted sync: {serverTokensStatus?.updatedAt || tokensVault.updatedAt}
                </div>
              )}

              {vaultSaveFeedback && (
                <div
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                    vaultSaveFeedback.ok
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {vaultSaveFeedback.msg}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTokensModalOpen(false)}
                  className="min-h-[40px] rounded-xl border border-slate-300 px-4 text-xs font-semibold dark:border-slate-700"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={savingTokens || loadingTokens || !firebaseUserActive}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-600 px-4 text-xs font-bold text-white disabled:opacity-50"
                >
                  {savingTokens ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
                  {savingTokens ? 'Encrypting & Saving…' : 'Save to Server Vault'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIP Users & TrxID Approval Modal */}
      {vipModalOpen && (
        <div
          onClick={() => setVipModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-amber-500/40 bg-white shadow-2xl dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
                  <Crown className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold">VIP Users &amp; Approved TrxID Manager</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Gmail + Unique Payment TrxID সেভ করলে ইউজার সাথে সাথে TrxID দিয়ে PRO আনলক করতে পারবেন
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setVipModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              <form
                onSubmit={handleSaveVipTransaction}
                className="space-y-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4"
              >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                      User&apos;s Gmail Address
                    </label>
                    <input
                      type="email"
                      value={vipEmailInput}
                      onChange={(e) => setVipEmailInput(e.target.value)}
                      placeholder="user@gmail.com"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                      Unique Payment Transaction ID (TrxID)
                    </label>
                    <input
                      value={vipTrxInput}
                      onChange={(e) => setVipTrxInput(e.target.value)}
                      placeholder="e.g. BNX9A8B7C6"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <select
                    value={vipPlanInput}
                    onChange={(e) =>
                      setVipPlanInput(e.target.value as 'starter_7d' | 'pro_30d' | 'lifetime_elite')
                    }
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="starter_7d">7 Days Starter (7 Days)</option>
                    <option value="pro_30d">30 Days Pro (30 Days)</option>
                    <option value="lifetime_elite">Lifetime Elite (Zero Expiry)</option>
                  </select>

                  <button
                    type="submit"
                    disabled={savingVipTx || !firebaseUserActive}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-pink-500 px-4 text-xs font-bold text-white shadow disabled:opacity-50"
                  >
                    {savingVipTx ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                    {savingVipTx ? 'Saving…' : 'Save to Firebase'}
                  </button>
                </div>
              </form>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Saved VIP TrxID Records ({vipTransactions.length})
                  </h4>
                  <button
                    type="button"
                    disabled={loadingVipTx}
                    onClick={() => void refreshAdminVaultAndRepos()}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-500"
                  >
                    <RotateCw className={`h-3 w-3 ${loadingVipTx ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>

                {vipTransactions.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500 dark:border-slate-800">
                    এখনো কোনো VIP TrxID সেভ করা হয়নি।
                  </p>
                ) : (
                  <div className="space-y-2">
                    {vipTransactions.map((tx) => (
                      <div
                        key={tx.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/60"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-extrabold text-slate-900 dark:text-white">
                              {tx.trxId}
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                tx.redeemed
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                              }`}
                            >
                              {tx.redeemed ? 'Redeemed' : 'Ready to Redeem'}
                            </span>
                            <span className="rounded-md bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold text-cyan-600 dark:text-cyan-300">
                              {tx.planId === 'lifetime_elite'
                                ? 'Lifetime'
                                : tx.planId === 'pro_30d'
                                ? '30 Days'
                                : '7 Days'}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {tx.userEmail} · {tx.createdAt}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleDeleteVipTransaction(tx.id)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-500/35 px-2.5 text-[11px] font-semibold text-rose-500 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-3 w-3" /> Delete
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add User Modal */}
      {newUserModal && (
        <div
          onClick={() => setNewUserModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <h3 className="font-display text-base font-bold">Add Studio User</h3>
            <input
              value={nuName}
              onChange={(e) => setNuName(e.target.value)}
              placeholder="Display Name"
              className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              value={nuEmail}
              onChange={(e) => setNuEmail(e.target.value)}
              placeholder="Email Address"
              className="mt-2.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <select
              value={nuRole}
              onChange={(e) => setNuRole(e.target.value as 'USER' | 'PRO')}
              className="mt-2.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="USER">FREE USER</option>
              <option value="PRO">PRO VIP</option>
            </select>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewUserModal(false)}
                className="min-h-[40px] rounded-xl border border-slate-300 px-4 text-xs font-semibold dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddUser}
                className="min-h-[40px] rounded-xl bg-cyan-600 px-4 text-xs font-bold text-white"
              >
                Add User
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
