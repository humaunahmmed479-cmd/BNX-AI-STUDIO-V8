import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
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
import type { SavedProject, StudioMailItem, UserFeatureAccess, UserRecord } from '../types';
import { DEFAULT_FEATURE_ACCESS } from './storage';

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

function extractUserFeatures(d: Record<string, unknown>): UserFeatureAccess {
  return {
    photo: typeof d.featPhoto === 'boolean' ? d.featPhoto : DEFAULT_FEATURE_ACCESS.photo,
    video: typeof d.featVideo === 'boolean' ? d.featVideo : DEFAULT_FEATURE_ACCESS.video,
    coding: typeof d.featCoding === 'boolean' ? d.featCoding : DEFAULT_FEATURE_ACCESS.coding,
    apkBuild: typeof d.featApkBuild === 'boolean' ? d.featApkBuild : DEFAULT_FEATURE_ACCESS.apkBuild,
  };
}

export async function ensureUserProfileDoc(
  user: User,
  todayStr: string,
  defaultDailyLimit = 100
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
        banned: false,
        dailyLimit: Math.min(100000, Math.max(1, defaultDailyLimit)),
        dailyCount: 0,
        lastDate: todayStr,
        balance: 500,
        featPhoto: true,
        featVideo: true,
        featCoding: true,
        featApkBuild: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        uid,
        displayName,
        email,
        role: 'USER',
        banned: false,
        dailyLimit: Math.min(100000, Math.max(1, defaultDailyLimit)),
        dailyCount: 0,
        lastDate: todayStr,
        balance: 500,
        features: { ...DEFAULT_FEATURE_ACCESS },
      };
    }
    const d = snap.data() as Record<string, unknown>;
    return {
      uid,
      displayName: String(d.displayName || user.displayName || 'Creator'),
      email: String(d.email || user.email || ''),
      role: d.role === 'ADMIN' || d.role === 'PRO' ? d.role : 'USER',
      banned: Boolean(d.banned),
      dailyLimit: typeof d.dailyLimit === 'number' ? d.dailyLimit : defaultDailyLimit,
      dailyCount: d.lastDate === todayStr && typeof d.dailyCount === 'number' ? d.dailyCount : 0,
      lastDate: typeof d.lastDate === 'string' ? d.lastDate : todayStr,
      balance: typeof d.balance === 'number' ? d.balance : 500,
      features: extractUserFeatures(d),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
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
      return {
        uid: docSnap.id,
        displayName: String(d.displayName || 'Creator'),
        email: String(d.email || ''),
        role: d.role === 'ADMIN' || d.role === 'PRO' ? d.role : 'USER',
        banned: Boolean(d.banned),
        dailyLimit: typeof d.dailyLimit === 'number' ? d.dailyLimit : 100,
        dailyCount: typeof d.dailyCount === 'number' ? d.dailyCount : 0,
        lastDate: String(d.lastDate || ''),
        balance: typeof d.balance === 'number' ? d.balance : 500,
        features: extractUserFeatures(d),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateUserAccess(
  targetUid: string,
  patch: Partial<Pick<UserRecord, 'role' | 'banned' | 'dailyLimit' | 'balance'>> & {
    features?: Partial<UserFeatureAccess>;
  }
): Promise<void> {
  const safeUid = sanitizeFirestoreId(targetUid, 'u');
  const path = `users/${safeUid}`;
  const firestorePatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.role) firestorePatch.role = patch.role;
  if (typeof patch.banned === 'boolean') firestorePatch.banned = patch.banned;
  if (typeof patch.dailyLimit === 'number') {
    firestorePatch.dailyLimit = Math.min(100000, Math.max(1, Math.round(patch.dailyLimit)));
  }
  if (typeof patch.balance === 'number') {
    firestorePatch.balance = Math.min(10000000, Math.max(0, Math.round(patch.balance)));
  }
  if (patch.features) {
    if (typeof patch.features.photo === 'boolean') firestorePatch.featPhoto = patch.features.photo;
    if (typeof patch.features.video === 'boolean') firestorePatch.featVideo = patch.features.video;
    if (typeof patch.features.coding === 'boolean') firestorePatch.featCoding = patch.features.coding;
    if (typeof patch.features.apkBuild === 'boolean') firestorePatch.featApkBuild = patch.features.apkBuild;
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

export function getFirebaseProjectInfo() {
  return {
    projectId: firebaseConfig.projectId,
    databaseId: firebaseConfig.firestoreDatabaseId,
    authDomain: firebaseConfig.authDomain,
  };
}
