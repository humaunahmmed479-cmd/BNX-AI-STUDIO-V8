export type ThemeMode = 'dark' | 'light' | 'system';
export type BgThemeId =
  | 'aurora'
  | 'cosmic'
  | 'cyber_grid'
  | 'emerald_mist'
  | 'crimson_sunset'
  | 'minimal_dark';
export type SpeedMode = 'NORMAL' | 'SPEED' | 'TURBO';
export type ThinkAnimation = 'orb' | 'pulse' | 'wave' | 'dots';
export type StudioView = 'chat' | 'projects' | 'media' | 'code' | 'linux';
export type AdminTab = 'overview' | 'models' | 'users' | 'pro' | 'mail';
export type UserRole = 'USER' | 'PRO' | 'ADMIN';
export type UserFilter = 'ALL' | 'PRO' | 'FREE' | 'BANNED';
export type VoiceLanguage = 'auto' | 'bn-BD' | 'en-US';
export type VoiceGender = 'male' | 'female' | 'custom';
export type AndroidTemplateStyle = 'compose' | 'webview';
export type SavedProjectCategory = 'apps' | 'html' | 'photo';
export type ProjectCategoryFilter = 'all' | SavedProjectCategory;

export type AiProviderId = 'gemini' | 'ollama' | 'agentrouter' | 'groq' | 'grok' | 'openrouter' | 'hf';

export type ModelTierCategory = 'standard' | 'paid' | 'super_fast';

export interface DetectedAiModel {
  id: string;
  label: string;
  provider: AiProviderId;
  providerLabel: string;
  capabilities: Array<'text' | 'code' | 'image' | 'audio' | 'video' | 'multimodal'>;
  bestFor: string;
  tier: 'Free' | 'Pro';
  category?: ModelTierCategory;
}

export interface ActiveProvidersSummary {
  activeProviders: AiProviderId[];
  models: DetectedAiModel[];
  activeProvider: AiProviderId | null;
  activeModel: string;
  updatedAt: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
  imageUrl?: string;
}

export interface ImageAttachment {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
  base64: string;
}

export interface StudioProfile {
  id: string;
  name: string;
  modelId: string;
  thinkingLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH';
  enabled: boolean;
  desc: string;
  sys: string;
  builtin?: boolean;
}

export interface TurnApkBuildState {
  status: 'idle' | 'pushing' | 'building' | 'success' | 'failed';
  appName: string;
  packageId: string;
  repo?: string;
  appDir?: string;
  runId?: number;
  workflowUrl?: string;
  runHtmlUrl?: string;
  installUrl?: string;
  zipDownloadUrl?: string;
  artifactSizeKb?: number;
  startedAtMs?: number;
  elapsedSec?: number;
  error?: string;
  errorLog?: string;
  fixAttempt?: number;
  autoFixHistory?: Array<{ attempt: number; diagnosis: string; at: string }>;
}

export type BuildStage = 'planning' | 'coding' | 'workflow' | 'compiling' | 'done';

export interface ChatTurn {
  id: string;
  prompt: string;
  response: string;
  model: string;
  profileName: string;
  thinkingLevel: string;
  streaming: boolean;
  ms: number;
  failed: boolean;
  sources?: GroundingSource[];
  isGeneratingImage?: boolean;
  generatedImageUrl?: string;
  generatedVideoUrl?: string;
  highSecurityNotice?: string;
  isHighSecurityHtml?: boolean;
  apkBuild?: TurnApkBuildState;
  fallbackUsed?: boolean;
  activeProvider?: AiProviderId | string;
  buildTrack?: 'fast' | 'deep';
  activeStage?: BuildStage;
  activeProjectId?: string;
  automationAction?: {
    mode: 'A' | 'B';
    targetApp: string;
    command: string;
    blockedReason?: string;
    deepLink?: string;
    status: 'ready' | 'executed' | 'blocked';
  };
}

export type ProjectBuildStatus = 'web_ready' | 'apk_built' | 'building' | 'draft';

export interface SavedProject {
  id: string;
  title?: string;
  category?: SavedProjectCategory;
  prompt: string;
  res: string;
  model: string;
  profile: string;
  ms: number;
  at: string;
  updatedAtStr?: string;
  buildStatus?: ProjectBuildStatus;
  files?: Record<string, string>;
  chatContext?: Array<{ prompt: string; response: string }>;
  appDir?: string;
  githubRepo?: string;
  apkCfg?: Partial<ApkConfig>;
  embeddedHtml?: string;
  imageUrl?: string;
  projectNotes?: string;
  lastInstallUrl?: string;
  lastBuiltAt?: string;
  liveDeployUrl?: string;
  deployProvider?: 'github' | 'netlify' | 'replit' | 'render';
}

export interface MusicHistoryItem {
  id: string;
  title: string;
  prompt: string;
  content: string;
  model: string;
  tempoBpm: number;
  scale: 'C_MAJOR' | 'A_MINOR' | 'PENTATONIC' | 'SYNTH_LOFI';
  createdAt: string;
}

export interface UserFeatureAccess {
  photo: boolean;
  video: boolean;
  coding: boolean;
  apkBuild: boolean;
  developer: boolean;
  aiCommand: boolean;
  aiApp: boolean;
  displayOver: boolean;
  linuxAi?: boolean;
}

export interface UserRecord {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  role: UserRole;
  banned: boolean;
  isBanned?: boolean;
  isPro?: boolean;
  dailyLimit: number;
  dailyCount: number;
  lastDate: string;
  balance?: number;
  proExpiresAt?: string;
  proExpiryDate?: string;
  redeemedTxId?: string;
  deviceId?: string;
  boundDeviceId?: string;
  deviceLockEnabled?: boolean;
  apkSignatureHash?: string;
  recoveryEmail?: string;
  recoveryEmailMasked?: string;
  recoveryEmailHash?: string;
  emailBindingLockedUntil?: string;
  recoveryPhone?: string;
  recoveryEmailVerified?: boolean;
  recoveryPhoneVerified?: boolean;
  features?: UserFeatureAccess;
}

export interface AdminTokensConfig {
  githubPat: string;
  renderApiKey: string;
  netlifyToken: string;
  linuxAiApiKey?: string;
  linuxAiBaseUrl?: string;
  linuxAiModel?: string;
  geminiApiKey?: string;
  replicateToken?: string;
  hfToken?: string;
  agentRouterToken?: string;
  agentRouterBaseUrl?: string;
  grokApiKey?: string;
  groqApiKey?: string;
  openRouterApiKey?: string;
  ollamaBaseUrl?: string;
  ollamaModel?: string;
  disabledProviders?: AiProviderId[];
  updatedAt?: string;
  updatedBy?: string;
}

export interface AdminTokensStatus {
  hasGithubToken: boolean;
  githubMasked: string;
  hasRenderApiKey: boolean;
  renderMasked: string;
  hasNetlifyToken: boolean;
  netlifyMasked: string;
  hasLinuxAiApiKey: boolean;
  linuxAiKeyMasked: string;
  linuxAiBaseUrl: string;
  linuxAiModel: string;
  hasGeminiApiKey: boolean;
  geminiMasked: string;
  hasReplicateToken: boolean;
  hasHfToken: boolean;
  hfMasked?: string;
  hasAgentRouterToken?: boolean;
  agentRouterMasked?: string;
  agentRouterBaseUrl?: string;
  hasGrokApiKey?: boolean;
  grokMasked?: string;
  hasGroqApiKey?: boolean;
  groqMasked?: string;
  hasOpenRouterApiKey?: boolean;
  openRouterMasked?: string;
  hasOllama?: boolean;
  ollamaBaseUrl?: string;
  ollamaModel?: string;
  disabledProviders?: AiProviderId[];
  activeProviders?: AiProviderId[];
  updatedAt?: string;
}

export interface PackagePricingConfig {
  starter7dBdt: number;
  starter7dUsd: number;
  pro30dBdt: number;
  pro30dUsd: number;
  lifetimeBdt: number;
  lifetimeUsd: number;
}

export interface PaymentGatewayConfig {
  bkash: string;
  nagad: string;
  rocket: string;
  binancePay: string;
  instructions: string;
}

export interface SocialLinksConfig {
  youtube: string;
  tiktok: string;
  telegram: string;
}

export interface OtaUpdateConfig {
  versionCode: number;
  versionName: string;
  apkUrl: string;
  releaseNotes: string;
  forceUpdate: boolean;
  enabled?: boolean;
}

export interface PaymentRequestRecord {
  id: string;
  uid: string;
  userEmail: string;
  userName: string;
  planId: 'starter_7d' | 'pro_30d' | 'lifetime_elite';
  planLabel: string;
  amountLabel: string;
  method: 'bKash' | 'Nagad' | 'Rocket' | 'Binance/USDT' | 'PayPal';
  senderAccount: string;
  trxId: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewedAt?: string;
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface VipTransactionRecord {
  id: string;
  userEmail: string;
  trxId: string;
  planId: 'starter_7d' | 'pro_30d' | 'lifetime_elite';
  proDays: number;
  createdBy: string;
  createdAt: string;
  redeemed: boolean;
  redeemedByUid?: string;
  redeemedAt?: string;
}

export interface SmsTransactionRecord {
  id: string;
  trxId: string;
  amount: number;
  method: 'bKash' | 'Nagad';
  sender?: string;
  recipientNumber?: string;
  rawMessage?: string;
  receivedAtMs: number;
  createdAt: string;
  used: boolean;
  verified: boolean;
  verifiedByUid?: string;
  verifiedAt?: string;
  packageId?: 'starter_7d' | 'pro_30d' | 'lifetime_elite';
  packagePriceBdt?: number;
}

export interface SmsVerifyResult {
  ok: boolean;
  proExpiryDate?: string;
  planId?: 'starter_7d' | 'pro_30d' | 'lifetime_elite';
  amount?: number;
  method?: 'bKash' | 'Nagad';
  reason?: string;
}

export interface ConnectedRepoRecord {
  id: string;
  ownerUid: string;
  ownerName: string;
  ownerEmail: string;
  repoFullName: string;
  defaultBranch: string;
  privateRepo: boolean;
  updatedAt: string;
}

export interface SavedMacro {
  id: string;
  name: string;
  targetApp: string;
  command: string;
  autoRun: boolean;
  createdAt: string;
}

export interface AutomationPermissionsState {
  accessibility: boolean;
  overlay: boolean;
  intentLauncher: boolean;
}

export interface TransactionRecord {
  id: string;
  uid: string;
  type: 'credit' | 'debit' | 'pro_grant' | 'refund';
  amount: number;
  balanceAfter: number;
  note: string;
  createdBy: string;
  createdAt: string;
}

export interface BannedDeviceRecord {
  deviceId: string;
  reason: string;
  targetUid?: string;
  bannedBy: string;
  createdAt: string;
}

export interface StudioVisibilityConfig {
  showSocialLinks: boolean;
  showSupportHub: boolean;
  showDeveloperOption: boolean;
  showMailbox: boolean;
  showMusicHistory: boolean;
  showVoiceCallControls: boolean;
  showScreenShare: boolean;
  showProjectsTab: boolean;
  showMediaTab: boolean;
  showCodeTab: boolean;
  showProUpgrade: boolean;
  showOverlayOrb: boolean;
}

export interface SecurityStatusInfo {
  hasPin: boolean;
  pinEncrypted: boolean;
  securityCode: string;
  pinLocked?: boolean;
  lockOnStart?: boolean;
  failedAttempts?: number;
  lockoutRemainingSec?: number;
  updatedAt?: string;
}

export interface GithubRepoSummary {
  fullName: string;
  name: string;
  private: boolean;
  defaultBranch: string;
  htmlUrl: string;
  updatedAt: string;
}

export interface LocalAccount {
  uid: string;
  email: string;
  passHash: string;
  displayName: string;
}

export interface ProCodeRecord {
  id: string;
  codeHash: string;
  label: string;
  active: boolean;
  maxUses: number;
  usedCount: number;
}

export interface SecurityAlert {
  id: string;
  action: string;
  details: string;
  time: string;
  resolved: boolean;
}

export interface MailReplyItem {
  id: string;
  mailId: string;
  authorUid: string;
  authorName: string;
  authorRole: 'USER' | 'ADMIN';
  text: string;
  createdAt: string;
}

export interface StudioMailItem {
  id: string;
  type: 'report' | 'broadcast' | 'direct';
  authorUid: string;
  authorEmail: string;
  authorName: string;
  recipientUid: string; // 'ALL', 'ADMIN', or target UID
  recipientEmail: string;
  subject: string;
  body: string;
  readByUids: string[];
  resolved?: boolean;
  replies?: MailReplyItem[];
  createdAt: string;
}

export interface TaskModelMap {
  coding: string;
  apk: string;
  image: string;
  videoAudio: string;
  chat: string;
}

export interface WatermarkSettings {
  enabled: boolean;
  text: string;
  opacity: number;
  lockTamper: boolean;
}

export interface ApkConfig {
  appName: string;
  pkg: string;
  ver: string;
  versionCode: number;
  targetSdk: string;
  thinkingPower: 'HIGH' | 'XHIGH' | 'MEDIUM' | 'LOW';
  templateStyle: AndroidTemplateStyle;
}

export interface CachedBuildItem {
  buildId: string;
  appName: string;
  packageId: string;
  versionName: string;
  targetSdk: number;
  zipName: string;
  sizeBytes: number;
  createdAt: string;
  cachePath: string;
  filesCount?: number;
  files?: Array<{ path: string; size: number }>;
  tookMs?: number;
}

export interface SessionUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
}

export interface StudioState {
  theme: ThemeMode;
  bgTheme: BgThemeId;
  bar: string;
  bgUrl: string;
  bgPhotoData: string;
  bgOpacity: number;
  selectedModel: string;
  taskModels: TaskModelMap;
  speed: SpeedMode;
  think: ThinkAnimation;
  ambientColorShift: boolean;
  remember: boolean;
  activeProfile: string;
  view: StudioView;
  adminTab: AdminTab;
  userFilter: UserFilter;
  freeDailyLimit: number;
  maintenanceMode: boolean;
  announcement: string;
  overlayEnabled: boolean;
  floatingBubbleOpen: boolean;
  voiceLanguage: VoiceLanguage;
  voiceGender: VoiceGender;
  customVoiceUrl: string;
  voicePitch: number;
  voiceRate: number;
  ttsEnabled: boolean;
  notificationsEnabled: boolean;
  enableWebSearch: boolean;
  githubRepo: string;
  projectNotes: string;
  watermark: WatermarkSettings;
  customProfiles: StudioProfile[];
  disabledBuiltinIds: string[];
  turns: ChatTurn[];
  history: SavedProject[];
  musicHistory: MusicHistoryItem[];
  mails: StudioMailItem[];
  localAccounts: Record<string, LocalAccount>;
  sessionUser: SessionUser | null;
  users: UserRecord[];
  transactions: TransactionRecord[];
  bannedDevices: BannedDeviceRecord[];
  proCodes: ProCodeRecord[];
  alerts: SecurityAlert[];
  apkCfg: ApkConfig;
  macros: SavedMacro[];
  automationPermissions: AutomationPermissionsState;
  uiVisibility: StudioVisibilityConfig;
  packagePrices?: PackagePricingConfig;
  paymentGateway?: PaymentGatewayConfig;
  socialLinks?: SocialLinksConfig;
  otaUpdate?: OtaUpdateConfig;
  sycophancyEnabled?: boolean;
  contentFilterEnabled?: boolean;
  modelLocked?: boolean;
  masterAgentMode?: boolean;
}
