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
export type StudioView = 'chat' | 'projects' | 'media' | 'code';
export type AdminTab = 'overview' | 'models' | 'users' | 'pro' | 'mail';
export type UserRole = 'USER' | 'PRO' | 'ADMIN';
export type UserFilter = 'ALL' | 'PRO' | 'FREE' | 'BANNED';
export type VoiceLanguage = 'bn-BD' | 'en-US';
export type VoiceGender = 'male' | 'female' | 'custom';
export type AndroidTemplateStyle = 'compose' | 'webview';
export type SavedProjectCategory = 'apps' | 'html' | 'photo';
export type ProjectCategoryFilter = 'all' | SavedProjectCategory;

export interface GroundingSource {
  title: string;
  uri: string;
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
  generatedImageUrl?: string;
  apkBuild?: TurnApkBuildState;
  fallbackUsed?: boolean;
  buildTrack?: 'fast' | 'deep';
  activeStage?: BuildStage;
  activeProjectId?: string;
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
}

export interface UserRecord {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  banned: boolean;
  dailyLimit: number;
  dailyCount: number;
  lastDate: string;
  balance?: number;
  features?: UserFeatureAccess;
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
  proCodes: ProCodeRecord[];
  alerts: SecurityAlert[];
  apkCfg: ApkConfig;
}
