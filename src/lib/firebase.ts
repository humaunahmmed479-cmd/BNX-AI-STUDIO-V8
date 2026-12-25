import { initializeApp } from 'firebase/app';
import {
  EmailAuthProvider,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithPopup,
  signOut,
  updatePassword,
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
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AdminTokensConfig,
  AiProviderId,
  BannedDeviceRecord,
  ConnectedRepoRecord,
  MailReplyItem,
  OtaUpdateConfig,
  PackagePricingConfig,
  PaymentGatewayConfig,
  PaymentRequestRecord,
  SavedProject,
  SmsTransactionRecord,
  SmsVerifyResult,
  SocialLinksConfig,
  StudioMailItem,
  StudioVisibilityConfig,
  TransactionRecord,
  UserFeatureAccess,
  UserRecord,
  VipTransactionRecord,
} from '../types';
import {
  DEFAULT_FEATURE_ACCESS,
  DEFAULT_OTA_UPDATE,
  DEFAULT_PACKAGE_PRICES,
  DEFAULT_PAYMENT_GATEWAY,
  DEFAULT_SOCIAL_LINKS,
  DEFAULT_VISIBILITY_CONFIG,
} from './storage';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function getCurrentIdToken(forceRefresh = false): Promise<string | null> {
  if (!auth.currentUser) return null;
  try {
    return await auth.currentUser.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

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
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    return cred.user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    const host = typeof window !== 'undefined' ? window.location.hostname : 'appassets.androidplatform.net';
    if (code === 'auth/unauthorized-domain') {
      throw new Error(
        `এই ডোমেইনটি (${host}) Firebase Authorized Domains-এ যুক্ত নেই। Firebase Console → Authentication → Settings → Authorized domains-এ "${host}" (এবং Android SHA-1 ফিঙ্গারপ্রিন্ট Project Settings-এ) যোগ করুন, অথবা আপাতত নিচে Email & Password দিয়ে লগইন করুন।`
      );
    }
    if (code === 'auth/popup-blocked') {
      throw new Error(
        'ব্রাউজার/WebView পপআপ ব্লক করেছে। পপআপ অনুমতি দিন অথবা Email & Password দিয়ে লগইন করুন।'
      );
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Google সাইন-ইন বাতিল করা হয়েছে। আবার চেষ্টা করুন।');
    }
    if (code === 'auth/network-request-failed') {
      throw new Error('ইন্টারনেট সংযোগ পাওয়া যায়নি। নেটওয়ার্ক চেক করে আবার চেষ্টা করুন।');
    }
    throw new Error(
      err instanceof Error ? err.message : 'Google সাইন-ইন সম্পন্ন করা যায়নি।'
    );
  }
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

export async function changeFirebasePasswordWithReauth(
  oldPassword: string,
  newPassword: string
): Promise<string> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('প্রথমে লগইন করুন।');
  }
  const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
  if (!hasPasswordProvider) {
    throw new Error(
      'আপনি Google Sign-In দিয়ে লগইন আছেন। পাসওয়ার্ড পরিবর্তন করতে Google অ্যাকাউন্ট সেটিংস অথবা Forgot Password রিসেট লিংক ব্যবহার করুন।'
    );
  }
  if (!oldPassword || oldPassword.length < 4) {
    throw new Error('প্রথমে আপনার বর্তমান (পুরনো) পাসওয়ার্ড লিখুন।');
  }
  if (!newPassword || newPassword.length < 8) {
    throw new Error('নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।');
  }
  try {
    const cred = EmailAuthProvider.credential(user.email, oldPassword);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, newPassword);
    return 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে!';
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
      throw new Error('বর্তমান পাসওয়ার্ডটি সঠিক নয়।');
    }
    if (code === 'auth/weak-password') {
      throw new Error('নতুন পাসওয়ার্ডটি খুব দুর্বল — আরও শক্তিশালী পাসওয়ার্ড দিন।');
    }
    if (code === 'auth/requires-recent-login') {
      throw new Error('নিরাপত্তার জন্য পুনরায় লগইন করে আবার চেষ্টা করুন।');
    }
    throw new Error(
      err instanceof Error ? err.message : 'পাসওয়ার্ড পরিবর্তন করা যায়নি।'
    );
  }
}

export async function sendCurrentEmailVerification(): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('প্রথমে লগইন করুন।');
  await sendEmailVerification(user);
  return 'ভেরিফিকেশন লিংক আপনার ইমেইলে পাঠানো হয়েছে।';
}

export async function verifyPasswordForCurrentUser(password: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('প্রথমে লগইন করুন।');
  }
  const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
  if (!hasPasswordProvider) {
    // Google OAuth users are already verified by active Firebase ID token session
    return;
  }
  if (!password || password.length < 4) {
    throw new Error('নিরাপত্তার জন্য আপনার বর্তমান পাসওয়ার্ড লিখুন।');
  }
  try {
    const cred = EmailAuthProvider.credential(user.email, password);
    await reauthenticateWithCredential(user, cred);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
      throw new Error('বর্তমান পাসওয়ার্ডটি সঠিক নয়।');
    }
    throw new Error(err instanceof Error ? err.message : 'পাসওয়ার্ড যাচাই ব্যর্থ হয়েছে।');
  }
}

export async function updateUserSecuritySettings(
  uid: string,
  patch: {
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
  }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('অনুমোদিত সেশন পাওয়া যায়নি।');
  }
  const ref = doc(db, 'users', uid);
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (typeof patch.boundDeviceId === 'string') payload.boundDeviceId = patch.boundDeviceId.trim().slice(0, 128);
  if (typeof patch.deviceLockEnabled === 'boolean') payload.deviceLockEnabled = patch.deviceLockEnabled;
  if (typeof patch.apkSignatureHash === 'string') payload.apkSignatureHash = patch.apkSignatureHash.trim().slice(0, 128);
  if (typeof patch.recoveryEmail === 'string') payload.recoveryEmail = patch.recoveryEmail.trim().toLowerCase().slice(0, 180);
  if (typeof patch.recoveryEmailMasked === 'string') payload.recoveryEmailMasked = patch.recoveryEmailMasked.trim().slice(0, 180);
  if (typeof patch.recoveryEmailHash === 'string') payload.recoveryEmailHash = patch.recoveryEmailHash.trim().slice(0, 128);
  if (typeof patch.emailBindingLockedUntil === 'string') payload.emailBindingLockedUntil = patch.emailBindingLockedUntil.trim().slice(0, 64);
  if (typeof patch.recoveryPhone === 'string') payload.recoveryPhone = patch.recoveryPhone.trim().slice(0, 32);
  if (typeof patch.recoveryEmailVerified === 'boolean') payload.recoveryEmailVerified = patch.recoveryEmailVerified;
  if (typeof patch.recoveryPhoneVerified === 'boolean') payload.recoveryPhoneVerified = patch.recoveryPhoneVerified;
  try {
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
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
  packagePrices?: PackagePricingConfig;
  paymentGateway?: PaymentGatewayConfig;
  socialLinks?: SocialLinksConfig;
  otaUpdate?: OtaUpdateConfig;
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
          packagePrices:
            d.packagePrices && typeof d.packagePrices === 'object'
              ? {
                  ...DEFAULT_PACKAGE_PRICES,
                  ...(d.packagePrices as Partial<PackagePricingConfig>),
                }
              : undefined,
          paymentGateway:
            d.paymentGateway && typeof d.paymentGateway === 'object'
              ? {
                  ...DEFAULT_PAYMENT_GATEWAY,
                  ...(d.paymentGateway as Partial<PaymentGatewayConfig>),
                }
              : undefined,
          socialLinks:
            d.socialLinks && typeof d.socialLinks === 'object'
              ? {
                  ...DEFAULT_SOCIAL_LINKS,
                  ...(d.socialLinks as Partial<SocialLinksConfig>),
                }
              : undefined,
          otaUpdate:
            d.otaUpdate && typeof d.otaUpdate === 'object'
              ? {
                  ...DEFAULT_OTA_UPDATE,
                  ...(d.otaUpdate as Partial<OtaUpdateConfig>),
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
  const rawPrices = cfg.packagePrices || DEFAULT_PACKAGE_PRICES;
  const packagePrices: PackagePricingConfig = {
    starter7dBdt: Math.max(1, Number(rawPrices.starter7dBdt) || DEFAULT_PACKAGE_PRICES.starter7dBdt),
    starter7dUsd: Math.max(0.1, Number(rawPrices.starter7dUsd) || DEFAULT_PACKAGE_PRICES.starter7dUsd),
    pro30dBdt: Math.max(1, Number(rawPrices.pro30dBdt) || DEFAULT_PACKAGE_PRICES.pro30dBdt),
    pro30dUsd: Math.max(0.1, Number(rawPrices.pro30dUsd) || DEFAULT_PACKAGE_PRICES.pro30dUsd),
    lifetimeBdt: Math.max(1, Number(rawPrices.lifetimeBdt) || DEFAULT_PACKAGE_PRICES.lifetimeBdt),
    lifetimeUsd: Math.max(0.1, Number(rawPrices.lifetimeUsd) || DEFAULT_PACKAGE_PRICES.lifetimeUsd),
  };
  const rawPay = cfg.paymentGateway || DEFAULT_PAYMENT_GATEWAY;
  const paymentGateway: PaymentGatewayConfig = {
    bkash: String(rawPay.bkash || '').trim().slice(0, 120),
    nagad: String(rawPay.nagad || '').trim().slice(0, 120),
    rocket: String(rawPay.rocket || '').trim().slice(0, 120),
    binancePay: String(rawPay.binancePay || '').trim().slice(0, 120),
    instructions: String(rawPay.instructions || '').trim().slice(0, 300),
  };
  const rawSocial = cfg.socialLinks || DEFAULT_SOCIAL_LINKS;
  const socialLinks: SocialLinksConfig = {
    youtube: String(rawSocial.youtube || DEFAULT_SOCIAL_LINKS.youtube).trim().slice(0, 240),
    tiktok: String(rawSocial.tiktok || DEFAULT_SOCIAL_LINKS.tiktok).trim().slice(0, 240),
    telegram: String(rawSocial.telegram || DEFAULT_SOCIAL_LINKS.telegram).trim().slice(0, 240),
  };
  const rawOta = cfg.otaUpdate || DEFAULT_OTA_UPDATE;
  const otaUpdate: OtaUpdateConfig = {
    versionCode: Math.max(1, Math.round(Number(rawOta.versionCode) || DEFAULT_OTA_UPDATE.versionCode)),
    versionName: String(rawOta.versionName || DEFAULT_OTA_UPDATE.versionName).trim().slice(0, 48),
    apkUrl: String(rawOta.apkUrl || '').trim().slice(0, 512),
    releaseNotes: String(rawOta.releaseNotes || '').trim().slice(0, 500),
    forceUpdate: Boolean(rawOta.forceUpdate),
    enabled: Boolean(rawOta.enabled),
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
    packagePrices,
    paymentGateway,
    socialLinks,
    otaUpdate,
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
    linuxAi:
      typeof d.featLinuxAi === 'boolean' ? d.featLinuxAi : Boolean(DEFAULT_FEATURE_ACCESS.linuxAi),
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
      const photoURL = (user.photoURL || '').trim().slice(0, 512);
      await setDoc(ref, {
        uid,
        displayName,
        email,
        photoURL,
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
        featLinuxAi: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        uid,
        displayName,
        email,
        photoURL,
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
    const freshPhoto = (user.photoURL || '').trim().slice(0, 512);
    const patchOnBoot: Record<string, unknown> = {};
    if (deviceId && d.deviceId !== deviceId && !Boolean(d.banned || d.isBanned)) {
      patchOnBoot.deviceId = deviceId.slice(0, 128);
    }
    if (freshPhoto && d.photoURL !== freshPhoto) {
      patchOnBoot.photoURL = freshPhoto;
    }
    if (Object.keys(patchOnBoot).length > 0) {
      patchOnBoot.updatedAt = serverTimestamp();
      await updateDoc(ref, patchOnBoot).catch(() => {});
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
      photoURL: String(freshPhoto || d.photoURL || ''),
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
      boundDeviceId: typeof d.boundDeviceId === 'string' ? d.boundDeviceId : '',
      deviceLockEnabled: Boolean(d.deviceLockEnabled),
      apkSignatureHash: typeof d.apkSignatureHash === 'string' ? d.apkSignatureHash : '',
      recoveryEmail: typeof d.recoveryEmail === 'string' ? d.recoveryEmail : '',
      recoveryEmailMasked: typeof d.recoveryEmailMasked === 'string' ? d.recoveryEmailMasked : '',
      recoveryEmailHash: typeof d.recoveryEmailHash === 'string' ? d.recoveryEmailHash : '',
      emailBindingLockedUntil: typeof d.emailBindingLockedUntil === 'string' ? d.emailBindingLockedUntil : '',
      recoveryPhone: typeof d.recoveryPhone === 'string' ? d.recoveryPhone : '',
      recoveryEmailVerified: Boolean(d.recoveryEmailVerified),
      recoveryPhoneVerified: Boolean(d.recoveryPhoneVerified),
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
        photoURL: String(auth.currentUser?.photoURL || d.photoURL || ''),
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
        boundDeviceId: typeof d.boundDeviceId === 'string' ? d.boundDeviceId : '',
        deviceLockEnabled: Boolean(d.deviceLockEnabled),
        apkSignatureHash: typeof d.apkSignatureHash === 'string' ? d.apkSignatureHash : '',
        recoveryEmail: typeof d.recoveryEmail === 'string' ? d.recoveryEmail : '',
        recoveryEmailMasked: typeof d.recoveryEmailMasked === 'string' ? d.recoveryEmailMasked : '',
        recoveryEmailHash: typeof d.recoveryEmailHash === 'string' ? d.recoveryEmailHash : '',
        emailBindingLockedUntil: typeof d.emailBindingLockedUntil === 'string' ? d.emailBindingLockedUntil : '',
        recoveryPhone: typeof d.recoveryPhone === 'string' ? d.recoveryPhone : '',
        recoveryEmailVerified: Boolean(d.recoveryEmailVerified),
        recoveryPhoneVerified: Boolean(d.recoveryPhoneVerified),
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
          d.deployProvider === 'replit' ||
          d.deployProvider === 'render'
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
        boundDeviceId: typeof d.boundDeviceId === 'string' ? d.boundDeviceId : '',
        deviceLockEnabled: Boolean(d.deviceLockEnabled),
        apkSignatureHash: typeof d.apkSignatureHash === 'string' ? d.apkSignatureHash : '',
        recoveryEmail: typeof d.recoveryEmail === 'string' ? d.recoveryEmail : '',
        recoveryPhone: typeof d.recoveryPhone === 'string' ? d.recoveryPhone : '',
        recoveryEmailVerified: Boolean(d.recoveryEmailVerified),
        recoveryPhoneVerified: Boolean(d.recoveryPhoneVerified),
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
      | 'role'
      | 'isPro'
      | 'banned'
      | 'isBanned'
      | 'dailyLimit'
      | 'balance'
      | 'proExpiresAt'
      | 'proExpiryDate'
      | 'boundDeviceId'
      | 'deviceLockEnabled'
      | 'recoveryEmail'
      | 'recoveryPhone'
      | 'recoveryEmailVerified'
      | 'recoveryPhoneVerified'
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
  if (typeof patch.boundDeviceId === 'string') {
    firestorePatch.boundDeviceId = patch.boundDeviceId.trim().slice(0, 128);
  }
  if (typeof patch.deviceLockEnabled === 'boolean') {
    firestorePatch.deviceLockEnabled = patch.deviceLockEnabled;
  }
  if (typeof patch.recoveryEmail === 'string') {
    firestorePatch.recoveryEmail = patch.recoveryEmail.trim().toLowerCase().slice(0, 180);
  }
  if (typeof patch.recoveryPhone === 'string') {
    firestorePatch.recoveryPhone = patch.recoveryPhone.trim().slice(0, 32);
  }
  if (typeof patch.recoveryEmailVerified === 'boolean') {
    firestorePatch.recoveryEmailVerified = patch.recoveryEmailVerified;
  }
  if (typeof patch.recoveryPhoneVerified === 'boolean') {
    firestorePatch.recoveryPhoneVerified = patch.recoveryPhoneVerified;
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
    if (typeof patch.features.linuxAi === 'boolean') {
      firestorePatch.featLinuxAi = patch.features.linuxAi;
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

export function normalizeVipTxDocId(trxId: string): string {
  const cleaned = trxId
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_');
  return sanitizeFirestoreId(`tx_${cleaned}`, 'tx');
}

export async function saveAdminTokensVault(tokens: AdminTokensConfig): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Firebase Admin sign-in required.');
  const path = 'admin_config/tokens';
  const disabledProviders = Array.isArray(tokens.disabledProviders)
    ? tokens.disabledProviders
        .filter((p): p is AiProviderId =>
          p === 'gemini' ||
          p === 'ollama' ||
          p === 'agentrouter' ||
          p === 'groq' ||
          p === 'grok' ||
          p === 'openrouter' ||
          p === 'hf'
        )
        .slice(0, 10)
    : [];
  try {
    await setDoc(doc(db, 'admin_config', 'tokens'), {
      githubPat: (tokens.githubPat || '').trim().slice(0, 512),
      renderApiKey: (tokens.renderApiKey || '').trim().slice(0, 512),
      netlifyToken: (tokens.netlifyToken || '').trim().slice(0, 512),
      linuxAiApiKey: (tokens.linuxAiApiKey || '').trim().slice(0, 512),
      linuxAiBaseUrl: (tokens.linuxAiBaseUrl || '').trim().slice(0, 512),
      linuxAiModel: (tokens.linuxAiModel || '').trim().slice(0, 160),
      geminiApiKey: (tokens.geminiApiKey || '').trim().slice(0, 512),
      replicateToken: (tokens.replicateToken || '').trim().slice(0, 512),
      hfToken: (tokens.hfToken || '').trim().slice(0, 512),
      agentRouterToken: (tokens.agentRouterToken || '').trim().slice(0, 512),
      agentRouterBaseUrl: (tokens.agentRouterBaseUrl || '').trim().slice(0, 512),
      grokApiKey: (tokens.grokApiKey || '').trim().slice(0, 512),
      groqApiKey: (tokens.groqApiKey || '').trim().slice(0, 512),
      ollamaBaseUrl: (tokens.ollamaBaseUrl || '').trim().slice(0, 512),
      ollamaModel: (tokens.ollamaModel || '').trim().slice(0, 160),
      disabledProviders,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadAdminTokensVault(): Promise<AdminTokensConfig | null> {
  if (!auth.currentUser) return null;
  try {
    const snap = await getDoc(doc(db, 'admin_config', 'tokens'));
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    const t = d.updatedAt as { toDate?: () => Date } | undefined;
    const disabledProviders = Array.isArray(d.disabledProviders)
      ? d.disabledProviders.filter(
          (p): p is AiProviderId =>
            p === 'gemini' ||
            p === 'ollama' ||
            p === 'agentrouter' ||
            p === 'groq' ||
            p === 'grok' ||
            p === 'openrouter' ||
            p === 'hf'
        )
      : [];
    return {
      githubPat: String(d.githubPat || ''),
      renderApiKey: String(d.renderApiKey || ''),
      netlifyToken: String(d.netlifyToken || ''),
      linuxAiApiKey: String(d.linuxAiApiKey || ''),
      linuxAiBaseUrl: String(d.linuxAiBaseUrl || ''),
      linuxAiModel: String(d.linuxAiModel || ''),
      geminiApiKey: String(d.geminiApiKey || ''),
      replicateToken: String(d.replicateToken || ''),
      hfToken: String(d.hfToken || ''),
      agentRouterToken: String(d.agentRouterToken || ''),
      agentRouterBaseUrl: String(d.agentRouterBaseUrl || ''),
      grokApiKey: String(d.grokApiKey || ''),
      groqApiKey: String(d.groqApiKey || ''),
      ollamaBaseUrl: String(d.ollamaBaseUrl || ''),
      ollamaModel: String(d.ollamaModel || ''),
      disabledProviders,
      updatedBy: String(d.updatedBy || ''),
      updatedAt: t?.toDate ? t.toDate().toLocaleString() : undefined,
    };
  } catch {
    return null;
  }
}

export async function createVipTransactionInFirestore(params: {
  userEmail: string;
  trxId: string;
  planId: 'starter_7d' | 'pro_30d' | 'lifetime_elite';
}): Promise<VipTransactionRecord> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('অ্যাডমিন লগইন প্রয়োজন');
  const cleanEmail = params.userEmail.trim().toLowerCase();
  const cleanTrx = params.trxId.trim();
  const docId = normalizeVipTxDocId(cleanTrx);
  const proDays =
    params.planId === 'lifetime_elite' ? 36500 : params.planId === 'pro_30d' ? 30 : 7;
  const path = `vip_transactions/${docId}`;
  try {
    await setDoc(doc(db, 'vip_transactions', docId), {
      userEmail: cleanEmail.slice(0, 180),
      trxId: cleanTrx.slice(0, 80),
      planId: params.planId,
      proDays,
      createdBy: uid,
      createdAt: serverTimestamp(),
      redeemed: false,
    });
    return {
      id: docId,
      userEmail: cleanEmail,
      trxId: cleanTrx,
      planId: params.planId,
      proDays,
      createdBy: uid,
      createdAt: new Date().toLocaleString(),
      redeemed: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listVipTransactionsFromFirestore(): Promise<VipTransactionRecord[]> {
  if (!auth.currentUser) return [];
  try {
    const snap = await getDocs(query(collection(db, 'vip_transactions'), limit(120)));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const t = data.createdAt as { toDate?: () => Date } | undefined;
      const rt = data.redeemedAt as { toDate?: () => Date } | undefined;
      return {
        id: d.id,
        userEmail: String(data.userEmail || ''),
        trxId: String(data.trxId || ''),
        planId:
          data.planId === 'lifetime_elite' || data.planId === 'pro_30d'
            ? data.planId
            : 'starter_7d',
        proDays: Number(data.proDays) || 7,
        createdBy: String(data.createdBy || ''),
        createdAt: t?.toDate ? t.toDate().toLocaleString() : new Date().toLocaleString(),
        redeemed: Boolean(data.redeemed),
        redeemedByUid: typeof data.redeemedByUid === 'string' ? data.redeemedByUid : undefined,
        redeemedAt: rt?.toDate ? rt.toDate().toLocaleString() : undefined,
      };
    });
  } catch {
    return [];
  }
}

export async function deleteVipTransactionInFirestore(txDocId: string): Promise<void> {
  if (!auth.currentUser) return;
  const safeId = sanitizeFirestoreId(txDocId, 'tx');
  try {
    await deleteDoc(doc(db, 'vip_transactions', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `vip_transactions/${safeId}`);
  }
}

export async function redeemVipTransactionAtomic(params: {
  uid: string;
  userEmail: string;
  trxId: string;
}): Promise<{ ok: boolean; proExpiryDate?: string; planId?: string; reason?: string }> {
  const current = auth.currentUser;
  if (!current || current.uid !== params.uid) {
    return { ok: false, reason: 'লগইন সেশন পাওয়া যায়নি।' };
  }
  const cleanEmail = (current.email || params.userEmail || '').trim().toLowerCase();
  const docId = normalizeVipTxDocId(params.trxId);
  const txRef = doc(db, 'vip_transactions', docId);
  try {
    const snap = await getDoc(txRef);
    if (!snap.exists()) {
      return { ok: false, reason: 'এই TrxID এখনো Firebase-এ অনুমোদিত হয়নি।' };
    }
    const txData = snap.data() as Record<string, unknown>;
    if (String(txData.userEmail || '').toLowerCase() !== cleanEmail) {
      return { ok: false, reason: 'এই TrxID আপনার Gmail অ্যাকাউন্টের জন্য নয়।' };
    }
    if (txData.redeemed === true) {
      return { ok: false, reason: 'এই TrxID ইতিমধ্যে ব্যবহার করা হয়েছে।' };
    }
    const planId = String(txData.planId || 'starter_7d');
    const proDays = Number(txData.proDays) || 7;
    const expiryDate =
      planId === 'lifetime_elite' || proDays >= 36500
        ? '2099-12-31'
        : new Date(Date.now() + proDays * 86400_000).toISOString().slice(0, 10);

    const batch = writeBatch(db);
    batch.update(txRef, {
      redeemed: true,
      redeemedByUid: current.uid,
      redeemedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', current.uid), {
      role: 'PRO',
      isPro: true,
      dailyLimit: planId === 'lifetime_elite' ? 1000 : planId === 'pro_30d' ? 500 : 250,
      proExpiresAt: expiryDate,
      proExpiryDate: expiryDate,
      redeemedTxId: docId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { ok: true, proExpiryDate: expiryDate, planId };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `vip_transactions/${docId}`);
  }
}

export async function upsertConnectedRepoInFirestore(params: {
  ownerUid: string;
  ownerName: string;
  ownerEmail: string;
  repoFullName: string;
  defaultBranch?: string;
  privateRepo?: boolean;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !params.repoFullName.trim()) return;
  const repoId = sanitizeFirestoreId(
    `repo_${uid.slice(0, 10)}_${params.repoFullName.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
    'repo'
  );
  const path = `connectedRepos/${repoId}`;
  try {
    await setDoc(doc(db, 'connectedRepos', repoId), {
      ownerUid: uid,
      ownerName: (params.ownerName || 'Creator').slice(0, 120),
      ownerEmail: (params.ownerEmail || auth.currentUser?.email || 'user@bnx.ai').slice(0, 180),
      repoFullName: params.repoFullName.trim().slice(0, 160),
      defaultBranch: (params.defaultBranch || 'main').trim().slice(0, 64),
      privateRepo: Boolean(params.privateRepo),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listUserConnectedRepos(ownerUid: string): Promise<ConnectedRepoRecord[]> {
  if (!auth.currentUser) return [];
  try {
    const q = query(collection(db, 'connectedRepos'), where('ownerUid', '==', ownerUid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const t = data.updatedAt as { toDate?: () => Date } | undefined;
      return {
        id: d.id,
        ownerUid: String(data.ownerUid || ownerUid),
        ownerName: String(data.ownerName || 'Creator'),
        ownerEmail: String(data.ownerEmail || ''),
        repoFullName: String(data.repoFullName || ''),
        defaultBranch: String(data.defaultBranch || 'main'),
        privateRepo: Boolean(data.privateRepo),
        updatedAt: t?.toDate ? t.toDate().toLocaleString() : new Date().toLocaleString(),
      };
    });
  } catch {
    return [];
  }
}

export async function adminListAllConnectedRepos(): Promise<ConnectedRepoRecord[]> {
  if (!auth.currentUser) return [];
  try {
    const snap = await getDocs(query(collection(db, 'connectedRepos'), limit(200)));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const t = data.updatedAt as { toDate?: () => Date } | undefined;
      return {
        id: d.id,
        ownerUid: String(data.ownerUid || ''),
        ownerName: String(data.ownerName || 'Creator'),
        ownerEmail: String(data.ownerEmail || ''),
        repoFullName: String(data.repoFullName || ''),
        defaultBranch: String(data.defaultBranch || 'main'),
        privateRepo: Boolean(data.privateRepo),
        updatedAt: t?.toDate ? t.toDate().toLocaleString() : new Date().toLocaleString(),
      };
    });
  } catch {
    return [];
  }
}

export async function submitPaymentRequestToFirestore(params: {
  uid: string;
  userEmail: string;
  userName: string;
  planId: 'starter_7d' | 'pro_30d' | 'lifetime_elite';
  planLabel: string;
  amountLabel: string;
  method: 'bKash' | 'Nagad' | 'Rocket' | 'Binance/USDT' | 'PayPal';
  senderAccount: string;
  trxId: string;
}): Promise<PaymentRequestRecord> {
  const current = auth.currentUser;
  if (!current || current.uid !== params.uid) {
    throw new Error('পেমেন্ট রিকোয়েস্ট পাঠাতে Google দিয়ে সাইন-ইন করুন।');
  }
  const cleanTrx = params.trxId.trim();
  if (cleanTrx.length < 4) {
    throw new Error('সঠিক Transaction ID (TrxID) লিখুন।');
  }
  const reqId = sanitizeFirestoreId(
    `req_${cleanTrx.toUpperCase().replace(/[^A-Z0-9_-]/g, '_')}`,
    'req'
  );
  const path = `payment_requests/${reqId}`;
  const ref = doc(db, 'payment_requests', reqId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      throw new Error('এই TrxID ইতিমধ্যে জমা দেওয়া হয়েছে — অনুমোদনের জন্য অপেক্ষা করুন।');
    }
  } catch (checkErr) {
    if (checkErr instanceof Error && checkErr.message.includes('ইতিমধ্যে')) {
      throw checkErr;
    }
  }
  try {
    await setDoc(ref, {
      uid: current.uid,
      userEmail: (current.email || params.userEmail || 'user@bnx.ai').trim().toLowerCase().slice(0, 180),
      userName: (params.userName || 'Creator').trim().slice(0, 120),
      planId: params.planId,
      planLabel: params.planLabel.trim().slice(0, 80),
      amountLabel: params.amountLabel.trim().slice(0, 64),
      method: params.method,
      senderAccount: params.senderAccount.trim().slice(0, 120),
      trxId: cleanTrx.slice(0, 80),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const nowStr = new Date().toLocaleString();
    return {
      id: reqId,
      uid: current.uid,
      userEmail: (current.email || params.userEmail).trim().toLowerCase(),
      userName: params.userName,
      planId: params.planId,
      planLabel: params.planLabel,
      amountLabel: params.amountLabel,
      method: params.method,
      senderAccount: params.senderAccount.trim(),
      trxId: cleanTrx,
      status: 'pending',
      createdAt: nowStr,
      updatedAt: nowStr,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listPaymentRequestsFromFirestore(
  isAdminMode: boolean,
  uid?: string
): Promise<PaymentRequestRecord[]> {
  if (!auth.currentUser) return [];
  try {
    const col = collection(db, 'payment_requests');
    const q = isAdminMode
      ? query(col, limit(150))
      : query(col, where('uid', '==', uid || auth.currentUser.uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const ct = data.createdAt as { toDate?: () => Date } | undefined;
      const ut = data.updatedAt as { toDate?: () => Date } | undefined;
      const rt = data.reviewedAt as { toDate?: () => Date } | undefined;
      const rawPlan = String(data.planId || 'pro_30d');
      const planId: PaymentRequestRecord['planId'] =
        rawPlan === 'starter_7d' || rawPlan === 'lifetime_elite' ? rawPlan : 'pro_30d';
      const rawMethod = String(data.method || 'bKash');
      const method: PaymentRequestRecord['method'] =
        rawMethod === 'Nagad' ||
        rawMethod === 'Rocket' ||
        rawMethod === 'Binance/USDT' ||
        rawMethod === 'PayPal'
          ? rawMethod
          : 'bKash';
      const rawStatus = String(data.status || 'pending');
      const status: PaymentRequestRecord['status'] =
        rawStatus === 'approved' || rawStatus === 'rejected' ? rawStatus : 'pending';
      return {
        id: d.id,
        uid: String(data.uid || ''),
        userEmail: String(data.userEmail || ''),
        userName: String(data.userName || 'Creator'),
        planId,
        planLabel: String(data.planLabel || ''),
        amountLabel: String(data.amountLabel || ''),
        method,
        senderAccount: String(data.senderAccount || ''),
        trxId: String(data.trxId || ''),
        status,
        reviewedBy: typeof data.reviewedBy === 'string' ? data.reviewedBy : undefined,
        reviewedAt: rt?.toDate ? rt.toDate().toLocaleString() : undefined,
        adminNote: typeof data.adminNote === 'string' ? data.adminNote : undefined,
        createdAt: ct?.toDate ? ct.toDate().toLocaleString() : new Date().toLocaleString(),
        updatedAt: ut?.toDate ? ut.toDate().toLocaleString() : new Date().toLocaleString(),
      };
    });
  } catch {
    return [];
  }
}

export async function updatePaymentRequestStatusInFirestore(params: {
  reqId: string;
  status: 'approved' | 'rejected';
  adminNote?: string;
}): Promise<void> {
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) throw new Error('Admin sign-in required.');
  const safeId = sanitizeFirestoreId(params.reqId, 'req');
  const path = `payment_requests/${safeId}`;
  try {
    await updateDoc(doc(db, 'payment_requests', safeId), {
      status: params.status,
      reviewedBy: adminUid,
      reviewedAt: serverTimestamp(),
      adminNote: String(params.adminNote || '').trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserDisplayNameInFirestore(
  uid: string,
  displayName: string
): Promise<void> {
  const current = auth.currentUser;
  if (!current || current.uid !== uid) return;
  const cleanName = displayName.trim().slice(0, 120);
  if (!cleanName) return;
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: cleanName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function normalizeSmsTxDocId(trxId: string): string {
  const cleaned = trxId
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_');
  return sanitizeFirestoreId(`sms_${cleaned}`, 'sms');
}

const SMS_EXPIRY_WINDOW_MS = 24 * 60 * 60 * 1000;

export async function purgeExpiredSmsTransactionsInFirestore(): Promise<number> {
  if (!auth.currentUser) return 0;
  let purged = 0;
  try {
    const q = query(collection(db, 'sms_transactions'), where('used', '==', false), limit(80));
    const snap = await getDocs(q);
    const cutoff = Date.now() - SMS_EXPIRY_WINDOW_MS;
    const deletions: Promise<void>[] = [];
    for (const d of snap.docs) {
      const data = d.data() as Record<string, unknown>;
      const ct = data.createdAt as { toMillis?: () => number; toDate?: () => Date } | undefined;
      const createdMs = ct?.toMillis
        ? ct.toMillis()
        : ct?.toDate
          ? ct.toDate().getTime()
          : Number(data.receivedAtMs) || 0;
      if (createdMs > 0 && createdMs < cutoff && data.used !== true) {
        deletions.push(
          deleteDoc(doc(db, 'sms_transactions', d.id))
            .then(() => {
              purged += 1;
            })
            .catch(() => undefined)
        );
      }
    }
    await Promise.all(deletions);
  } catch {
    // ignore cleanup failures
  }
  return purged;
}

export async function verifySmsPaymentTransactionAtomic(params: {
  uid: string;
  trxId: string;
  packageId: 'starter_7d' | 'pro_30d' | 'lifetime_elite';
  expectedPriceBdt: number;
}): Promise<SmsVerifyResult> {
  const current = auth.currentUser;
  if (!current || current.uid !== params.uid) {
    return { ok: false, reason: 'ভেরিফিকেশনের জন্য Google অ্যাকাউন্টে সাইন-ইন করুন।' };
  }
  const cleanTrx = params.trxId.trim();
  if (cleanTrx.length < 3) {
    return { ok: false, reason: 'সঠিক Transaction ID (TrxID) লিখুন।' };
  }
  const normalizedUpper = cleanTrx.toUpperCase();
  const expectedPrice = Number(params.expectedPriceBdt);

  // Trigger background 24h auto-purge for expired unused SMS entries
  void purgeExpiredSmsTransactionsInFirestore();

  try {
    let matchedId: string | null = null;
    let matchedData: Record<string, unknown> | null = null;

    // 1. Direct lookup by deterministic IDs (`sms_<TRXID>` or exact ID)
    const candidateIds = Array.from(
      new Set([
        normalizeSmsTxDocId(cleanTrx),
        /^[a-zA-Z0-9_-]{3,128}$/.test(cleanTrx) ? cleanTrx : '',
        /^[a-zA-Z0-9_-]{3,128}$/.test(normalizedUpper) ? normalizedUpper : '',
      ].filter(Boolean))
    );

    for (const cid of candidateIds) {
      const snap = await getDoc(doc(db, 'sms_transactions', cid)).catch(() => null);
      if (snap && snap.exists()) {
        matchedId = snap.id;
        matchedData = snap.data() as Record<string, unknown>;
        break;
      }
    }

    // 2. Fallback query across unused SMS transactions (supports Android Reader auto-IDs)
    if (!matchedData) {
      const q = query(collection(db, 'sms_transactions'), where('used', '==', false), limit(100));
      const snap = await getDocs(q);
      for (const d of snap.docs) {
        const data = d.data() as Record<string, unknown>;
        if (String(data.trxId || '').trim().toUpperCase() === normalizedUpper) {
          matchedId = d.id;
          matchedData = data;
          break;
        }
      }
    }

    if (!matchedId || !matchedData) {
      return {
        ok: false,
        reason:
          'এই TrxID এখনো পেমেন্ট SMS ডাটাবেজে পাওয়া যায়নি। পেমেন্ট করার ৩০ সেকেন্ড পর আবার চেষ্টা করুন।',
      };
    }

    if (matchedData.used === true || matchedData.verified === true) {
      return {
        ok: false,
        reason: 'এই Transaction ID ইতিমধ্যে ব্যবহৃত ও ভেরিফাইড হয়ে গেছে।',
      };
    }

    const ct = matchedData.createdAt as { toMillis?: () => number; toDate?: () => Date } | undefined;
    const createdMs = ct?.toMillis
      ? ct.toMillis()
      : ct?.toDate
        ? ct.toDate().getTime()
        : Number(matchedData.receivedAtMs) || 0;

    if (createdMs > 0 && Date.now() - createdMs > SMS_EXPIRY_WINDOW_MS) {
      // Auto-purge expired unused SMS
      await deleteDoc(doc(db, 'sms_transactions', matchedId)).catch(() => undefined);
      return {
        ok: false,
        reason: 'এই পেমেন্ট SMS-টির ২৪ ঘণ্টা মেয়াদ শেষ হয়ে গেছে এবং স্বয়ংক্রিয়ভাবে বাতিল হয়েছে।',
      };
    }

    const smsAmount = Number(matchedData.amount);
    if (!Number.isFinite(smsAmount) || smsAmount !== expectedPrice) {
      return {
        ok: false,
        reason: `টাকার পরিমাণ মেলেনি! SMS-এ পাওয়া গেছে ${Number.isFinite(smsAmount) ? smsAmount : 0}৳, কিন্তু এই প্যাকেজের নির্ধারিত মূল্য ${expectedPrice}৳।`,
      };
    }

    const proDays =
      params.packageId === 'lifetime_elite' ? 36500 : params.packageId === 'pro_30d' ? 30 : 7;
    const dailyLimit =
      params.packageId === 'lifetime_elite' ? 1000 : params.packageId === 'pro_30d' ? 500 : 250;
    const expiryDate =
      params.packageId === 'lifetime_elite'
        ? '2099-12-31'
        : new Date(Date.now() + proDays * 86400_000).toISOString().slice(0, 10);

    const txRef = doc(db, 'sms_transactions', matchedId);
    const batch = writeBatch(db);
    batch.update(txRef, {
      used: true,
      verified: true,
      verifiedByUid: current.uid,
      verifiedAt: serverTimestamp(),
      packageId: params.packageId,
      packagePriceBdt: expectedPrice,
    });
    batch.update(doc(db, 'users', current.uid), {
      role: 'PRO',
      isPro: true,
      dailyLimit,
      proExpiresAt: expiryDate,
      proExpiryDate: expiryDate,
      redeemedTxId: matchedId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    const methodRaw = String(matchedData.method || 'bKash');
    const method: 'bKash' | 'Nagad' = methodRaw === 'Nagad' ? 'Nagad' : 'bKash';
    return {
      ok: true,
      proExpiryDate: expiryDate,
      planId: params.packageId,
      amount: smsAmount,
      method,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      reason: msg.includes('PERMISSION_DENIED')
        ? 'পেমেন্ট যাচাই ব্যর্থ: টাকার পরিমাণ বা ২৪ ঘণ্টার মেয়াদ প্যাকেজের সাথে মেলেনি।'
        : `ভেরিফিকেশন ত্রুটি: ${msg}`,
    };
  }
}

export async function createSmsTransactionInFirestore(params: {
  trxId: string;
  amount: number;
  method: 'bKash' | 'Nagad';
  sender?: string;
  rawMessage?: string;
}): Promise<SmsTransactionRecord> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin sign-in required.');
  const cleanTrx = params.trxId.trim().toUpperCase();
  const docId = normalizeSmsTxDocId(cleanTrx);
  const path = `sms_transactions/${docId}`;
  try {
    await setDoc(doc(db, 'sms_transactions', docId), {
      trxId: cleanTrx.slice(0, 80),
      amount: Math.max(1, Math.round(Number(params.amount) || 0)),
      method: params.method,
      sender: (params.sender || 'SMS-Reader').trim().slice(0, 80),
      rawMessage: (
        params.rawMessage ||
        `Received Tk ${params.amount} via ${params.method}. TrxID ${cleanTrx}`
      )
        .trim()
        .slice(0, 600),
      receivedAtMs: Date.now(),
      used: false,
      verified: false,
      createdAt: serverTimestamp(),
    });
    return {
      id: docId,
      trxId: cleanTrx,
      amount: Math.max(1, Math.round(Number(params.amount) || 0)),
      method: params.method,
      sender: (params.sender || 'SMS-Reader').trim(),
      rawMessage: params.rawMessage,
      receivedAtMs: Date.now(),
      createdAt: new Date().toLocaleString(),
      used: false,
      verified: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listSmsTransactionsFromFirestore(): Promise<SmsTransactionRecord[]> {
  if (!auth.currentUser) return [];
  try {
    const snap = await getDocs(query(collection(db, 'sms_transactions'), limit(120)));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const ct = data.createdAt as { toMillis?: () => number; toDate?: () => Date } | undefined;
      const vt = data.verifiedAt as { toDate?: () => Date } | undefined;
      const rawPlan = String(data.packageId || '');
      const packageId: SmsTransactionRecord['packageId'] =
        rawPlan === 'starter_7d' || rawPlan === 'pro_30d' || rawPlan === 'lifetime_elite'
          ? rawPlan
          : undefined;
      return {
        id: d.id,
        trxId: String(data.trxId || ''),
        amount: Number(data.amount) || 0,
        method: String(data.method || '') === 'Nagad' ? 'Nagad' : 'bKash',
        sender: typeof data.sender === 'string' ? data.sender : undefined,
        recipientNumber: typeof data.recipientNumber === 'string' ? data.recipientNumber : undefined,
        rawMessage:
          typeof data.rawMessage === 'string'
            ? data.rawMessage
            : typeof data.message === 'string'
              ? data.message
              : undefined,
        receivedAtMs: ct?.toMillis ? ct.toMillis() : Number(data.receivedAtMs) || Date.now(),
        createdAt: ct?.toDate ? ct.toDate().toLocaleString() : new Date().toLocaleString(),
        used: Boolean(data.used),
        verified: Boolean(data.verified),
        verifiedByUid: typeof data.verifiedByUid === 'string' ? data.verifiedByUid : undefined,
        verifiedAt: vt?.toDate ? vt.toDate().toLocaleString() : undefined,
        packageId,
        packagePriceBdt:
          typeof data.packagePriceBdt === 'number' ? data.packagePriceBdt : undefined,
      };
    });
  } catch {
    return [];
  }
}

export async function deleteSmsTransactionInFirestore(txDocId: string): Promise<void> {
  if (!auth.currentUser) return;
  const safeId = sanitizeFirestoreId(txDocId, 'sms');
  try {
    await deleteDoc(doc(db, 'sms_transactions', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `sms_transactions/${safeId}`);
  }
}

export function getFirebaseProjectInfo() {
  return {
    projectId: firebaseConfig.projectId,
    databaseId: firebaseConfig.firestoreDatabaseId,
    authDomain: firebaseConfig.authDomain,
  };
}
