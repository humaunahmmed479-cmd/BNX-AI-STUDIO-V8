import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithPopup,
  signOut,
  type Unsubscribe,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  BannedDeviceRecord,
  MailReplyItem,
  SavedProject,
  StudioMailItem,
  StudioVisibilityConfig,
  TransactionRecord,
  UserFeatureAccess,
  UserRecord,
} from '../types';
import { DEFAULT_FEATURE_ACCESS, DEFAULT_VISIBILITY_CONFIG } from './storage';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function subscribeFirebaseAuth(cb: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGooglePopup(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export async function sendFirebasePasswordReset(email: string): Promise<string> {
  const clean = (email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    throw new Error('সঠিক ইমেইল ঠিকানা লিখুন।');
  }
  try {
    await sendPasswordResetEmail(auth, clean);
    return 'পাসওয়ার্ড রিসেট লিংক আপনার ইমেইলে পাঠানো হয়েছে! অনুগ্রহ করে Inbox এবং Spam ফোল্ডার চেক করুন।';
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/user-not-found') {
      throw new Error('এই ইমেইলে কোনো Firebase অ্যাকাউন্ট পাওয়া যায়নি। Google Sign-In অথবা Register ব্যবহার করুন।');
    }
    if (code === 'auth/invalid-email') {
      throw new Error('ইমেইল ফরম্যাট সঠিক নয়।');
    }
    if (code === 'auth/too-many-requests') {
      throw new Error('অনেকবার চেষ্টা করা হয়েছে — কিছুক্ষণ পর আবার চেষ্টা করুন।');
    }
    throw new Error(
      err instanceof Error ? err.message : 'পাসওয়ার্ড রিসেট ইমেইল পাঠানো যায়নি।'
    );
  }
}

export interface GlobalStudioConfigDoc {
  selectedModel: string;
  thinkingLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH';
  githubRepo: string;
  maintenanceMode: boolean;
  freeDailyLimit: number;
  announcement: string;
  taskCodingModel?: string;
  taskApkModel?: string;
  taskImageModel?: string;
  taskMediaModel?: string;
  taskChatModel?: string;
  watermarkEnabled?: boolean;
  watermarkText?: string;
  watermarkOpacity?: number;
  watermarkLock?: boolean;
  uiVisibility?: StudioVisibilityConfig;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export function sanitizeFirestoreId(raw: string, fallbackPrefix = 'item'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (VALID_ID_RE.test(cleaned)) return cleaned;
  return `${fallbackPrefix}_${Date.now()}`;
}

export function subscribeGlobalAppConfig(
  onData: (cfg: Partial<GlobalStudioConfigDoc>) => void,
  onPermissionError?: (err: Error) => void
): Unsubscribe {
  const path = 'appConfig/global';
  const ref = doc(db, 'appConfig', 'global');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const d = snap.data() as Partial<GlobalStudioConfigDoc>;
        onData({
          selectedModel: typeof d.selectedModel === 'string' ? d.selectedModel.slice(0, 64) : undefined,
          thinkingLevel:
            d.thinkingLevel === 'LOW' ||
            d.thinkingLevel === 'MEDIUM' ||
            d.thinkingLevel === 'HIGH' ||
            d.thinkingLevel === 'XHIGH'
              ? d.thinkingLevel
              : undefined,
          githubRepo: typeof d.githubRepo === 'string' ? d.githubRepo.slice(0, 128) : undefined,
          maintenanceMode: typeof d.maintenanceMode === 'boolean' ? d.maintenanceMode : undefined,
          freeDailyLimit: typeof d.freeDailyLimit === 'number' ? d.freeDailyLimit : undefined,
          announcement: typeof d.announcement === 'string' ? d.announcement.slice(0, 500) : undefined,
          taskCodingModel: typeof d.taskCodingModel === 'string' ? d.taskCodingModel.slice(0, 64) : undefined,
          taskApkModel: typeof d.taskApkModel === 'string' ? d.taskApkModel.slice(0, 64) : undefined,
          taskImageModel: typeof d.taskImageModel === 'string' ? d.taskImageModel.slice(0, 64) : undefined,
          taskMediaModel: typeof d.taskMediaModel === 'string' ? d.taskMediaModel.slice(0, 64) : undefined,
          taskChatModel: typeof d.taskChatModel === 'string' ? d.taskChatModel.slice(0, 64) : undefined,
          watermarkEnabled: typeof d.watermarkEnabled === 'boolean' ? d.watermarkEnabled : undefined,
          watermarkText: typeof d.watermarkText === 'string' ? d.watermarkText.slice(0, 64) : undefined,
          watermarkOpacity: typeof d.watermarkOpacity === 'number' ? d.watermarkOpacity : undefined,
          watermarkLock: typeof d.watermarkLock === 'boolean' ? d.watermarkLock : undefined,
          uiVisibility:
            d.uiVisibility && typeof d.uiVisibility === 'object'
              ? {
                  ...DEFAULT_VISIBILITY_CONFIG,
                  ...(d.uiVisibility as Partial<StudioVisibilityConfig>),
                }
              : undefined,
        });
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onPermissionError && wrapped instanceof Error) {
          onPermissionError(wrapped);
        }
      }
    }
  );
}

export async function saveGlobalAppConfig(cfg: GlobalStudioConfigDoc): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Firebase Admin sign-in required.');
  const path = 'appConfig/global';
  const ref = doc(db, 'appConfig', 'global');
  const rawVis = cfg.uiVisibility || DEFAULT_VISIBILITY_CONFIG;
  const uiVisibility: StudioVisibilityConfig = {
    showSocialLinks: rawVis.showSocialLinks !== false,
    showSupportHub: rawVis.showSupportHub !== false,
    showDeveloperOption: rawVis.showDeveloperOption !== false,
    showMailbox: rawVis.showMailbox !== false,
    showMusicHistory: rawVis.showMusicHistory !== false,
    showVoiceCallControls: rawVis.showVoiceCallControls !== false,
    showScreenShare: rawVis.showScreenShare !== false,
    showProjectsTab: rawVis.showProjectsTab !== false,
    showMediaTab: rawVis.showMediaTab !== false,
    showCodeTab: rawVis.showCodeTab !== false,
    showProUpgrade: rawVis.showProUpgrade !== false,
    showOverlayOrb: rawVis.showOverlayOrb !== false,
  };
  const payload = {
    selectedModel: (cfg.selectedModel || 'gemini-4-hydrogen').trim().slice(0, 64),
    thinkingLevel: cfg.thinkingLevel,
    githubRepo: (cfg.githubRepo || '').trim().slice(0, 128),
    maintenanceMode: Boolean(cfg.maintenanceMode),
    freeDailyLimit: Math.min(100000, Math.max(1, Math.round(Number(cfg.freeDailyLimit) || 100))),
    announcement: (cfg.announcement || '').trim().slice(0, 500),
    taskCodingModel: (cfg.taskCodingModel || 'gemini-4-hydrogen').trim().slice(0, 64),
    taskApkModel: (cfg.taskApkModel || 'gemini-4-neon').trim().slice(0, 64),
    taskImageModel: (cfg.taskImageModel || 'gemini-3.1-flash-lite-image').trim().slice(0, 64),
    taskMediaModel: (cfg.taskMediaModel || 'gemini-3.8-flash-lite-tts').trim().slice(0, 64),
    taskChatModel: (cfg.taskChatModel || 'gemini-3.5-flash-lite').trim().slice(0, 64),
    watermarkEnabled: cfg.watermarkEnabled ?? true,
    watermarkText: (cfg.watermarkText || 'BNX AI STUDIO').trim().slice(0, 64),
    watermarkOpacity: Math.min(0.9, Math.max(0.05, Number(cfg.watermarkOpacity) || 0.24)),
    watermarkLock: cfg.watermarkLock ?? true,
    uiVisibility,
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  };
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncSecurityVaultMetadataToFirestore(meta: {
  hasPin: boolean;
  pinEncrypted: boolean;
  securityCode: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = 'securityVault/primary';
  try {
    await setDoc(doc(db, 'securityVault', 'primary'), {
      hasPin: Boolean(meta.hasPin),
      pinEncrypted: Boolean(meta.pinEncrypted),
      securityCode: String(meta.securityCode || '').slice(0, 64),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function extractUserFeatures(d: Record<string, unknown>): UserFeatureAccess {
  return {
    photo: typeof d.featPhoto === 'boolean' ? d.featPhoto : DEFAULT_FEATURE_ACCESS.photo,
    video: typeof d.featVideo === 'boolean' ? d.featVideo : DEFAULT_FEATURE_ACCESS.video,
    coding: typeof d.featCoding === 'boolean' ? d.featCoding : DEFAULT_FEATURE_ACCESS.coding,
    apkBuild: typeof d.featApkBuild === 'boolean' ? d.featApkBuild : DEFAULT_FEATURE_ACCESS.apkBuild,
    developer: typeof d.featDeveloper === 'boolean' ? d.featDeveloper : DEFAULT_FEATURE_ACCESS.developer,
    aiCommand: typeof d.featAiCommand === 'boolean' ? d.featAiCommand : DEFAULT_FEATURE_ACCESS.aiCommand,
    aiApp: typeof d.featAiApp === 'boolean' ? d.featAiApp : DEFAULT_FEATURE_ACCESS.aiApp,
    displayOver:
      typeof d.featDisplayOver === 'boolean' ? d.featDisplayOver : DEFAULT_FEATURE_ACCESS.displayOver,
  };
}

export async function ensureUserProfileDoc(
  user: User,
  todayStr: string,
  defaultDailyLimit = 100,
  deviceId = ''
): Promise<UserRecord | null> {
  const uid = user.uid;
  if (!VALID_ID_RE.test(uid)) return null;
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const displayName = (user.displayName || user.email?.split('@')[0] || 'Creator').trim().slice(0, 120);
      const email = (user.email || 'user@bnxaistudio.app').trim().toLowerCase().slice(0, 180);
      await setDoc(ref, {
        uid,
        displayName,
        email,
        role: 'USER',
        isPro: false,
        banned: false,
        isBanned: false,
        dailyLimit: Math.min(100000, Math.max(1, defaultDailyLimit)),
        dailyCount: 0,
        lastDate: todayStr,
        balance: 500,
        proExpiresAt: '',
        proExpiryDate: '',
        deviceId: deviceId.slice(0, 128),
        featPhoto: true,
        featVideo: true,
        featCoding: true,
        featApkBuild: true,
        featDeveloper: false,
        featAiCommand: false,
        featAiApp: false,
        featDisplayOver: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        uid,
        displayName,
        email,
        role: 'USER',
        isPro: false,
        banned: false,
        isBanned: false,
        dailyLimit: Math.min(100000, Math.max(1, defaultDailyLimit)),
        dailyCount: 0,
        lastDate: todayStr,
        balance: 500,
        proExpiresAt: '',
        proExpiryDate: '',
        deviceId: deviceId.slice(0, 128),
        features: { ...DEFAULT_FEATURE_ACCESS },
      };
    }
    const d = snap.data() as Record<string, unknown>;
    if (deviceId && d.deviceId !== deviceId && !Boolean(d.banned || d.isBanned)) {
      await updateDoc(ref, {
        deviceId: deviceId.slice(0, 128),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    const resolvedRole = d.role === 'ADMIN' || d.role === 'PRO' ? d.role : 'USER';
    const resolvedBan = Boolean(d.banned || d.isBanned);
    const resolvedExpiry =
      typeof d.proExpiryDate === 'string' && d.proExpiryDate
        ? d.proExpiryDate
        : typeof d.proExpiresAt === 'string'
        ? d.proExpiresAt
        : '';
    return {
      uid,
      displayName: String(d.displayName || user.displayName || 'Creator'),
      email: String(d.email || user.email || ''),
      role: resolvedRole,
      isPro: typeof d.isPro === 'boolean' ? d.isPro : resolvedRole === 'PRO' || resolvedRole === 'ADMIN',
      banned: resolvedBan,
      isBanned: resolvedBan,
      dailyLimit: typeof d.dailyLimit === 'number' ? d.dailyLimit : defaultDailyLimit,
      dailyCount: d.lastDate === todayStr && typeof d.dailyCount === 'number' ? d.dailyCount : 0,
      lastDate: typeof d.lastDate === 'string' ? d.lastDate : todayStr,
      balance: typeof d.balance === 'number' ? d.balance : 500,
      proExpiresAt: resolvedExpiry,
      proExpiryDate: resolvedExpiry,
      deviceId: typeof d.deviceId === 'string' ? d.deviceId : deviceId,
      features: extractUserFeatures(d),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserProfile(
  uid: string,
  todayStr: string,
  defaultDailyLimit = 100,
  onProfile: (profile: UserRecord) => void
): Unsubscribe {
  if (!auth.currentUser || !VALID_ID_RE.test(uid)) {
    return () => {};
  }
  const ref = doc(db, 'users', uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data() as Record<string, unknown>;
      const resolvedRole = d.role === 'ADMIN' || d.role === 'PRO' ? d.role : 'USER';
      const resolvedBan = Boolean(d.banned || d.isBanned);
      const resolvedExpiry =
        typeof d.proExpiryDate === 'string' && d.proExpiryDate
          ? d.proExpiryDate
          : typeof d.proExpiresAt === 'string'
          ? d.proExpiresAt
          : '';
      onProfile({
        uid,
        displayName: String(d.displayName || auth.currentUser?.displayName || 'Creator'),
        email: String(d.email || auth.currentUser?.email || ''),
        role: resolvedRole,
        isPro: typeof d.isPro === 'boolean' ? d.isPro : resolvedRole === 'PRO' || resolvedRole === 'ADMIN',
        banned: resolvedBan,
        isBanned: resolvedBan,
        dailyLimit: typeof d.dailyLimit === 'number' ? d.dailyLimit : defaultDailyLimit,
        dailyCount: d.lastDate === todayStr && typeof d.dailyCount === 'number' ? d.dailyCount : 0,
        lastDate: typeof d.lastDate === 'string' ? d.lastDate : todayStr,
        balance: typeof d.balance === 'number' ? d.balance : 500,
        proExpiresAt: resolvedExpiry,
        proExpiryDate: resolvedExpiry,
        deviceId: typeof d.deviceId === 'string' ? d.deviceId : '',
        features: extractUserFeatures(d),
      });
    },
    () => {
      // Non-fatal
    }
  );
}

export async function incrementUserDailyUsage(
  uid: string,
  nextCount: number,
  todayStr: string
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      dailyCount: Math.min(100000, Math.max(0, nextCount)),
      lastDate: todayStr,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listUserSavedProjects(uid: string): Promise<SavedProject[]> {
  if (!auth.currentUser) return [];
  const path = `users/${uid}/projects`;
  try {
    const q = query(collection(db, 'users', uid, 'projects'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const cat =
        d.category === 'apps' || d.category === 'html' || d.category === 'photo'
          ? d.category
          : undefined;
      return {
        id: docSnap.id,
        title: typeof d.title === 'string' ? d.title : undefined,
        category: cat,
        buildStatus:
          d.buildStatus === 'web_ready' ||
          d.buildStatus === 'apk_built' ||
          d.buildStatus === 'building' ||
          d.buildStatus === 'draft'
            ? d.buildStatus
            : undefined,
        prompt: String(d.prompt || ''),
        res: String(d.res || ''),
        model: String(d.model || 'gemini-4-hydrogen'),
        profile: String(d.profile || 'Auto Smart'),
        ms: typeof d.ms === 'number' ? d.ms : 0,
        at: d.createdAt?.toDate ? d.createdAt.toDate().toLocaleString() : new Date().toLocaleString(),
        appDir: typeof d.appDir === 'string' ? d.appDir : undefined,
        githubRepo: typeof d.githubRepo === 'string' ? d.githubRepo : undefined,
        embeddedHtml: typeof d.embeddedHtml === 'string' ? d.embeddedHtml : undefined,
        lastInstallUrl: typeof d.lastInstallUrl === 'string' ? d.lastInstallUrl : undefined,
        lastBuiltAt: typeof d.lastBuiltAt === 'string' ? d.lastBuiltAt : undefined,
        liveDeployUrl: typeof d.liveDeployUrl === 'string' ? d.liveDeployUrl : undefined,
        deployProvider:
          d.deployProvider === 'github' ||
          d.deployProvider === 'netlify' ||
          d.deployProvider === 'replit'
            ? d.deployProvider
            : undefined,
        files:
          d.files && typeof d.files === 'object' && !Array.isArray(d.files)
            ? (d.files as Record<string, string>)
            : undefined,
        chatContext: Array.isArray(d.chatContext)
          ? (d.chatContext as Array<{ prompt: string; response: string }>)
          : undefined,
        apkCfg:
          d.appName || d.pkg || d.ver
            ? {
                appName: typeof d.appName === 'string' ? d.appName : undefined,
                pkg: typeof d.pkg === 'string' ? d.pkg : undefined,
                ver: typeof d.ver === 'string' ? d.ver : undefined,
              }
            : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserProjectToFirestore(
  uid: string,
  project: SavedProject
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const safeId = sanitizeFirestoreId(project.id, 'p');
  const path = `users/${uid}/projects/${safeId}`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      prompt: (project.prompt || 'Prompt').slice(0, 4000),
      res: (project.res || 'Response').slice(0, 20000),
      model: (project.model || 'gemini-4-hydrogen').slice(0, 80),
      profile: (project.profile || 'Auto Smart').slice(0, 80),
      ms: Math.min(600000, Math.max(0, Math.round(project.ms || 0))),
      createdAt: serverTimestamp(),
    };
    if (project.title) payload.title = project.title.slice(0, 160);
    if (project.category) payload.category = project.category;
    if (project.buildStatus) payload.buildStatus = project.buildStatus;
    if (project.appDir) payload.appDir = project.appDir.slice(0, 160);
    if (project.githubRepo) payload.githubRepo = project.githubRepo.slice(0, 128);
    if (project.apkCfg?.appName) payload.appName = project.apkCfg.appName.slice(0, 80);
    if (project.apkCfg?.pkg) payload.pkg = project.apkCfg.pkg.slice(0, 120);
    if (project.apkCfg?.ver) payload.ver = project.apkCfg.ver.slice(0, 32);
    if (project.embeddedHtml) payload.embeddedHtml = project.embeddedHtml.slice(0, 50000);
    if (project.lastInstallUrl) payload.lastInstallUrl = project.lastInstallUrl.slice(0, 512);
    if (project.lastBuiltAt) payload.lastBuiltAt = project.lastBuiltAt.slice(0, 80);
    if (project.liveDeployUrl) payload.liveDeployUrl = project.liveDeployUrl.slice(0, 512);
    if (project.deployProvider) payload.deployProvider = project.deployProvider;
    if (project.files && typeof project.files === 'object') {
      const boundedFiles: Record<string, string> = {};
      let usedBytes = 0;
      for (const [k, v] of Object.entries(project.files).slice(0, 10)) {
        if (typeof v === 'string' && v.length > 0) {
          const val = v.slice(0, 14000);
          if (usedBytes + val.length <= 120000) {
            boundedFiles[k.slice(0, 80)] = val;
            usedBytes += val.length;
          }
        }
      }
      if (Object.keys(boundedFiles).length > 0) {
        payload.files = boundedFiles;
      }
    }
    if (Array.isArray(project.chatContext) && project.chatContext.length > 0) {
      payload.chatContext = project.chatContext.slice(-6).map((c) => ({
        prompt: String(c.prompt || '').slice(0, 1000),
        response: String(c.response || '').slice(0, 4000),
      }));
    }

    await setDoc(doc(db, 'users', uid, 'projects', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserProjectFromFirestore(
  uid: string,
  projectId: string
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const safeId = sanitizeFirestoreId(projectId, 'p');
  const path = `users/${uid}/projects/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'projects', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminListAllUsers(): Promise<UserRecord[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      const resolvedRole = d.role === 'ADMIN' || d.role === 'PRO' ? d.role : 'USER';
      const resolvedBan = Boolean(d.banned || d.isBanned);
      const resolvedExpiry =
        typeof d.proExpiryDate === 'string' && d.proExpiryDate
          ? d.proExpiryDate
          : typeof d.proExpiresAt === 'string'
          ? d.proExpiresAt
          : '';
      return {
        uid: docSnap.id,
        displayName: String(d.displayName || 'Creator'),
        email: String(d.email || ''),
        role: resolvedRole,
        isPro: typeof d.isPro === 'boolean' ? d.isPro : resolvedRole === 'PRO' || resolvedRole === 'ADMIN',
        banned: resolvedBan,
        isBanned: resolvedBan,
        dailyLimit: typeof d.dailyLimit === 'number' ? d.dailyLimit : 100,
        dailyCount: typeof d.dailyCount === 'number' ? d.dailyCount : 0,
        lastDate: String(d.lastDate || ''),
        balance: typeof d.balance === 'number' ? d.balance : 500,
        proExpiresAt: resolvedExpiry,
        proExpiryDate: resolvedExpiry,
        deviceId: typeof d.deviceId === 'string' ? d.deviceId : '',
        features: extractUserFeatures(d),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateUserAccess(
  targetUid: string,
  patch: Partial<
    Pick<
      UserRecord,
      'role' | 'isPro' | 'banned' | 'isBanned' | 'dailyLimit' | 'balance' | 'proExpiresAt' | 'proExpiryDate'
    >
  > & {
    features?: Partial<UserFeatureAccess>;
  }
): Promise<void> {
  const safeUid = sanitizeFirestoreId(targetUid, 'u');
  const path = `users/${safeUid}`;
  const firestorePatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.role) {
    firestorePatch.role = patch.role;
    if (typeof patch.isPro !== 'boolean') {
      firestorePatch.isPro = patch.role === 'PRO' || patch.role === 'ADMIN';
    }
  }
  if (typeof patch.isPro === 'boolean') firestorePatch.isPro = patch.isPro;
  if (typeof patch.banned === 'boolean') {
    firestorePatch.banned = patch.banned;
    firestorePatch.isBanned = patch.banned;
  } else if (typeof patch.isBanned === 'boolean') {
    firestorePatch.banned = patch.isBanned;
    firestorePatch.isBanned = patch.isBanned;
  }
  if (typeof patch.dailyLimit === 'number') {
    firestorePatch.dailyLimit = Math.min(100000, Math.max(1, Math.round(patch.dailyLimit)));
  }
  if (typeof patch.balance === 'number') {
    firestorePatch.balance = Math.min(10000000, Math.max(0, Math.round(patch.balance)));
  }
  const expiryVal =
    typeof patch.proExpiryDate === 'string'
      ? patch.proExpiryDate
      : typeof patch.proExpiresAt === 'string'
      ? patch.proExpiresAt
      : undefined;
  if (typeof expiryVal === 'string') {
    const cleanExp = expiryVal.trim().slice(0, 24);
    firestorePatch.proExpiresAt = cleanExp;
    firestorePatch.proExpiryDate = cleanExp;
  }
  if (patch.features) {
    if (typeof patch.features.photo === 'boolean') firestorePatch.featPhoto = patch.features.photo;
    if (typeof patch.features.video === 'boolean') firestorePatch.featVideo = patch.features.video;
    if (typeof patch.features.coding === 'boolean') firestorePatch.featCoding = patch.features.coding;
    if (typeof patch.features.apkBuild === 'boolean') firestorePatch.featApkBuild = patch.features.apkBuild;
    if (typeof patch.features.developer === 'boolean') firestorePatch.featDeveloper = patch.features.developer;
    if (typeof patch.features.aiCommand === 'boolean') firestorePatch.featAiCommand = patch.features.aiCommand;
    if (typeof patch.features.aiApp === 'boolean') firestorePatch.featAiApp = patch.features.aiApp;
    if (typeof patch.features.displayOver === 'boolean') {
      firestorePatch.featDisplayOver = patch.features.displayOver;
    }
  }

  try {
    await updateDoc(doc(db, 'users', safeUid), firestorePatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitAlertToFirestore(
  action: string,
  details: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const alertId = sanitizeFirestoreId(`al_${Date.now()}`, 'al');
  const path = `alerts/${alertId}`;
  try {
    await setDoc(doc(db, 'alerts', alertId), {
      authorUid: uid,
      action: action.slice(0, 120) || 'Alert',
      details: details.slice(0, 600) || 'Details',
      resolved: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function submitMailToFirestore(mail: StudioMailItem): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const mailId = sanitizeFirestoreId(mail.id, 'mail');
  const path = `mails/${mailId}`;
  try {
    await setDoc(doc(db, 'mails', mailId), {
      type: mail.type,
      authorUid: uid,
      authorEmail: (mail.authorEmail || 'user@bnxaistudio.app').slice(0, 180),
      authorName: (mail.authorName || 'Creator').slice(0, 120),
      recipientUid: sanitizeFirestoreId(mail.recipientUid || 'ADMIN', 'rcp'),
      recipientEmail: (mail.recipientEmail || 'ADMIN').slice(0, 180),
      subject: (mail.subject || 'Message').slice(0, 160),
      body: (mail.body || '').slice(0, 2000) || '-',
      readByUids: Array.isArray(mail.readByUids) ? mail.readByUids.slice(0, 50) : [],
      resolved: Boolean(mail.resolved),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeAccessibleMails(
  uid: string,
  isAdminUser: boolean,
  onMails: (mails: StudioMailItem[]) => void,
  onPermissionError?: (err: Error) => void
): Unsubscribe {
  if (!auth.currentUser || !uid) {
    return () => {};
  }
  const path = 'mails';
  const buckets: Record<string, Map<string, StudioMailItem>> = {
    all: new Map(),
    broadcast: new Map(),
    direct: new Map(),
    sent: new Map(),
  };

  const emitMerged = () => {
    const merged = new Map<string, StudioMailItem>();
    for (const bucket of Object.values(buckets)) {
      bucket.forEach((item, key) => merged.set(key, item));
    }
    onMails(Array.from(merged.values()));
  };

  const mapDoc = (docSnap: { id: string; data: () => Record<string, unknown> }): StudioMailItem => {
    const d = docSnap.data();
    const t = d.createdAt as { toDate?: () => Date } | undefined;
    return {
      id: docSnap.id,
      type: d.type === 'broadcast' || d.type === 'direct' ? d.type : 'report',
      authorUid: String(d.authorUid || ''),
      authorEmail: String(d.authorEmail || ''),
      authorName: String(d.authorName || 'User'),
      recipientUid: String(d.recipientUid || ''),
      recipientEmail: String(d.recipientEmail || ''),
      subject: String(d.subject || ''),
      body: String(d.body || ''),
      readByUids: Array.isArray(d.readByUids) ? (d.readByUids as string[]) : [],
      resolved: Boolean(d.resolved),
      createdAt: t?.toDate ? t.toDate().toLocaleString() : new Date().toLocaleString(),
    };
  };

  const handleErr = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch (wrapped) {
      if (onPermissionError && wrapped instanceof Error) {
        onPermissionError(wrapped);
      }
    }
  };

  if (isAdminUser) {
    return onSnapshot(
      query(collection(db, path), limit(80)),
      (snap) => {
        buckets.all.clear();
        snap.docs.forEach((d) => buckets.all.set(d.id, mapDoc(d)));
        emitMerged();
      },
      handleErr
    );
  }

  const unsubs: Unsubscribe[] = [
    onSnapshot(
      query(collection(db, path), where('recipientUid', '==', 'ALL'), limit(30)),
      (snap) => {
        buckets.broadcast.clear();
        snap.docs.forEach((d) => buckets.broadcast.set(d.id, mapDoc(d)));
        emitMerged();
      },
      handleErr
    ),
    onSnapshot(
      query(collection(db, path), where('recipientUid', '==', uid), limit(30)),
      (snap) => {
        buckets.direct.clear();
        snap.docs.forEach((d) => buckets.direct.set(d.id, mapDoc(d)));
        emitMerged();
      },
      handleErr
    ),
    onSnapshot(
      query(collection(db, path), where('authorUid', '==', uid), limit(30)),
      (snap) => {
        buckets.sent.clear();
        snap.docs.forEach((d) => buckets.sent.set(d.id, mapDoc(d)));
        emitMerged();
      },
      handleErr
    ),
  ];

  return () => {
    unsubs.forEach((u) => u());
  };
}

export async function listAccessibleMails(uid: string, isAdminUser: boolean): Promise<StudioMailItem[]> {
  if (!auth.currentUser) return [];
  const path = 'mails';
  try {
    const map = new Map<string, StudioMailItem>();
    const mapDoc = (docSnap: { id: string; data: () => Record<string, unknown> }) => {
      const d = docSnap.data();
      const t = d.createdAt as { toDate?: () => Date } | undefined;
      map.set(docSnap.id, {
        id: docSnap.id,
        type: d.type === 'broadcast' || d.type === 'direct' ? d.type : 'report',
        authorUid: String(d.authorUid || ''),
        authorEmail: String(d.authorEmail || ''),
        authorName: String(d.authorName || 'User'),
        recipientUid: String(d.recipientUid || ''),
        recipientEmail: String(d.recipientEmail || ''),
        subject: String(d.subject || ''),
        body: String(d.body || ''),
        readByUids: Array.isArray(d.readByUids) ? (d.readByUids as string[]) : [],
        resolved: Boolean(d.resolved),
        createdAt: t?.toDate ? t.toDate().toLocaleString() : new Date().toLocaleString(),
      });
    };

    if (isAdminUser) {
      const snap = await getDocs(query(collection(db, path), limit(80)));
      snap.docs.forEach(mapDoc);
    } else {
      const [broadcastSnap, directSnap, sentSnap] = await Promise.all([
        getDocs(query(collection(db, path), where('recipientUid', '==', 'ALL'), limit(30))),
        getDocs(query(collection(db, path), where('recipientUid', '==', uid), limit(30))),
        getDocs(query(collection(db, path), where('authorUid', '==', uid), limit(30))),
      ]);
      broadcastSnap.docs.forEach(mapDoc);
      directSnap.docs.forEach(mapDoc);
      sentSnap.docs.forEach(mapDoc);
    }

    return Array.from(map.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markMailReadInFirestore(
  mailId: string,
  uid: string,
  currentReadByUids: string[]
): Promise<void> {
  if (!auth.currentUser) return;
  const safeId = sanitizeFirestoreId(mailId, 'mail');
  const next = Array.from(new Set([...currentReadByUids, uid])).slice(0, 50);
  try {
    await updateDoc(doc(db, 'mails', safeId), {
      readByUids: next,
    });
  } catch {
    // non-fatal for local fallback mails
  }
}

export async function resolveMailInFirestore(mailId: string, resolved: boolean): Promise<void> {
  if (!auth.currentUser) return;
  const safeId = sanitizeFirestoreId(mailId, 'mail');
  try {
    await updateDoc(doc(db, 'mails', safeId), {
      resolved,
    });
  } catch {
    // non-fatal
  }
}

export function subscribeMailReplies(
  mailId: string,
  onReplies: (replies: MailReplyItem[]) => void
): Unsubscribe {
  if (!auth.currentUser || !mailId) return () => {};
  const safeMailId = sanitizeFirestoreId(mailId, 'mail');
  const q = query(collection(db, 'mails', safeMailId, 'replies'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const t = data.createdAt as { toDate?: () => Date } | undefined;
        return {
          id: d.id,
          mailId: safeMailId,
          authorUid: String(data.authorUid || ''),
          authorName: String(data.authorName || 'User'),
          authorRole: data.authorRole === 'ADMIN' ? ('ADMIN' as const) : ('USER' as const),
          text: String(data.text || ''),
          createdAt: t?.toDate ? t.toDate().toLocaleString() : new Date().toLocaleString(),
        };
      });
      onReplies(rows);
    },
    () => {
      // Non-fatal fallback to local state
    }
  );
}

export async function addMailReplyToFirestore(
  mailId: string,
  reply: MailReplyItem
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const safeMailId = sanitizeFirestoreId(mailId, 'mail');
  const safeReplyId = sanitizeFirestoreId(reply.id, 'rep');
  const path = `mails/${safeMailId}/replies/${safeReplyId}`;
  try {
    await setDoc(doc(db, 'mails', safeMailId, 'replies', safeReplyId), {
      mailId: safeMailId,
      authorUid: uid,
      authorName: (reply.authorName || 'Creator').slice(0, 120),
      authorRole: reply.authorRole === 'ADMIN' ? 'ADMIN' : 'USER',
      text: (reply.text || '-').slice(0, 2000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminAddTransactionToFirestore(
  targetUid: string,
  tx: TransactionRecord
): Promise<void> {
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) return;
  const safeUid = sanitizeFirestoreId(targetUid, 'u');
  const safeTxId = sanitizeFirestoreId(tx.id, 'tx');
  const path = `users/${safeUid}/transactions/${safeTxId}`;
  try {
    await setDoc(doc(db, 'users', safeUid, 'transactions', safeTxId), {
      uid: safeUid,
      type: tx.type,
      amount: Math.max(0, Math.round(tx.amount)),
      balanceAfter: Math.max(0, Math.round(tx.balanceAfter)),
      note: (tx.note || 'Studio adjustment').slice(0, 300),
      createdBy: adminUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listUserTransactions(targetUid: string): Promise<TransactionRecord[]> {
  if (!auth.currentUser) return [];
  const safeUid = sanitizeFirestoreId(targetUid, 'u');
  const path = `users/${safeUid}/transactions`;
  try {
    const snap = await getDocs(query(collection(db, 'users', safeUid, 'transactions'), limit(40)));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const t = data.createdAt as { toDate?: () => Date } | undefined;
      return {
        id: d.id,
        uid: safeUid,
        type:
          data.type === 'debit' || data.type === 'pro_grant' || data.type === 'refund'
            ? data.type
            : 'credit',
        amount: Number(data.amount) || 0,
        balanceAfter: Number(data.balanceAfter) || 0,
        note: String(data.note || ''),
        createdBy: String(data.createdBy || ''),
        createdAt: t?.toDate ? t.toDate().toLocaleString() : new Date().toLocaleString(),
      };
    });
  } catch {
    return [];
  }
}

export function subscribeBannedDevice(
  deviceId: string,
  onStatus: (banned: boolean, reason?: string) => void
): Unsubscribe {
  if (!auth.currentUser || !deviceId) return () => {};
  const safeDev = sanitizeFirestoreId(deviceId, 'dev');
  return onSnapshot(
    doc(db, 'bannedDevices', safeDev),
    (snap) => {
      if (snap.exists()) {
        const d = snap.data() as { reason?: string };
        onStatus(true, d.reason || 'এই ডিভাইসটি অ্যাডমিন কর্তৃক নিষিদ্ধ করা হয়েছে।');
      } else {
        onStatus(false);
      }
    },
    () => {
      // Non-fatal
    }
  );
}

export async function adminListBannedDevices(): Promise<BannedDeviceRecord[]> {
  if (!auth.currentUser) return [];
  try {
    const snap = await getDocs(query(collection(db, 'bannedDevices'), limit(80)));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const t = data.createdAt as { toDate?: () => Date } | undefined;
      return {
        deviceId: String(data.deviceId || d.id),
        reason: String(data.reason || 'Policy violation'),
        targetUid: typeof data.targetUid === 'string' ? data.targetUid : undefined,
        bannedBy: String(data.bannedBy || ''),
        createdAt: t?.toDate ? t.toDate().toLocaleString() : new Date().toLocaleString(),
      };
    });
  } catch {
    return [];
  }
}

export async function adminBanDeviceInFirestore(rec: BannedDeviceRecord): Promise<void> {
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) return;
  const safeDev = sanitizeFirestoreId(rec.deviceId, 'dev');
  const path = `bannedDevices/${safeDev}`;
  try {
    await setDoc(doc(db, 'bannedDevices', safeDev), {
      deviceId: safeDev,
      reason: (rec.reason || 'Banned by Master Admin').slice(0, 300),
      ...(rec.targetUid ? { targetUid: rec.targetUid.slice(0, 128) } : {}),
      bannedBy: adminUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminUnbanDeviceInFirestore(deviceId: string): Promise<void> {
  if (!auth.currentUser) return;
  const safeDev = sanitizeFirestoreId(deviceId, 'dev');
  try {
    await deleteDoc(doc(db, 'bannedDevices', safeDev));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `bannedDevices/${safeDev}`);
  }
}

export function getFirebaseProjectInfo() {
  return {
    projectId: firebaseConfig.projectId,
    databaseId: firebaseConfig.firestoreDatabaseId,
    authDomain: firebaseConfig.authDomain,
  };
}
