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
export type AndroidTemplateStyle = 'compose' | 'webview';

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface StudioProfile {
  id: string;
  name: string;
  modelId: string;
  thinkingLevel: 'MEDIUM' | 'HIGH' | 'XHIGH';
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
  error?: string;
  errorLog?: string;
  fixAttempt?: number;
}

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
  apkBuild?: TurnApkBuildState;
}

export interface SavedProject {
  id: string;
  prompt: string;
  res: string;
  model: string;
  profile: string;
  ms: number;
  at: string;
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

export interface UserRecord {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  banned: boolean;
  dailyLimit: number;
  dailyCount: number;
  lastDate: string;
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
  ttsEnabled: boolean;
  notificationsEnabled: boolean;
  enableWebSearch: boolean;
  githubRepo: string;
  projectNotes: string;
  customProfiles: StudioProfile[];
  disabledBuiltinIds: string[];
  turns: ChatTurn[];
  history: SavedProject[];
  musicHistory: MusicHistoryItem[];
  localAccounts: Record<string, LocalAccount>;
  sessionUser: SessionUser | null;
  users: UserRecord[];
  proCodes: ProCodeRecord[];
  alerts: SecurityAlert[];
  apkCfg: ApkConfig;
}
