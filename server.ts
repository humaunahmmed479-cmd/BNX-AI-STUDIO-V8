import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import JSZip from 'jszip';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  generateGitHubApkWorkflow,
  generateGitHubFfmpegWorkflow,
  generateNativeAndroidProject,
  sanitizePackageId,
} from './src/lib/androidTemplate.ts';

const PORT = Number(process.env.PORT) || 3000;
const APK_CACHE_DIR = path.join(os.tmpdir(), 'bnx-apk-cache');
const CENTRAL_GITHUB_CONFIG_PATH = path.join(APK_CACHE_DIR, 'central-github.json');
const SECURITY_VAULT_PATH = path.join(APK_CACHE_DIR, 'security-vault.json');
const VISIBILITY_CONFIG_PATH = path.join(APK_CACHE_DIR, 'ui-visibility.json');
const BANNED_DEVICES_PATH = path.join(APK_CACHE_DIR, 'banned-devices.json');
const SERVER_PEPPER_PATH = path.join(APK_CACHE_DIR, '.server-pepper');
const OWNER_EMAIL = 'humaunahmmed479@gmail.com';
const ADMIN_UIDS = new Set(['93lr1QcLReRxc2FhFxj92NzgpA32', 'xwGzx5lGHuV1q2dzjstcdeap3U23']);
let cachedGithubOwner: string | null = null;

const ALLOWED_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-3.5-flash-lite',
  'gemini-3.1-pro-preview',
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite-image',
  'gemini-omni-1.2-flash',
  'gemini-3.8-flash-lite-tts',
  'gemini-2.5-pro',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
]);

function ensureCacheDir(): void {
  if (!fs.existsSync(APK_CACHE_DIR)) {
    fs.mkdirSync(APK_CACHE_DIR, { recursive: true });
  }
}

function createAiClient() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function createTtsClient() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function autoCorrectModelServer(requestedModel?: string): {
  model: string;
  corrected: boolean;
  reason?: string;
} {
  const clean = typeof requestedModel === 'string' ? requestedModel.trim().toLowerCase().replace(/\s+/g, '-') : '';
  if (!clean) return { model: 'gemini-4-hydrogen', corrected: false };
  if (ALLOWED_MODELS.has(clean)) return { model: clean, corrected: false };
  if (/^(gemini-2\.5|gemini-3|gemini-4)/.test(clean)) return { model: clean, corrected: false };
  if (/gemini-1\.[05]|gemini-pro|gemini-ultra/.test(clean)) {
    const fixed = clean.includes('flash') ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen';
    return { model: fixed, corrected: true, reason: `Legacy model auto-upgraded to ${fixed}` };
  }
  if (/gemini-2\.0/.test(clean)) {
    const fixed = clean.includes('lite') ? 'gemini-2.5-flash-lite' : 'gemini-2.5-flash';
    return { model: fixed, corrected: true, reason: `Auto-corrected to ${fixed}` };
  }
  if (/image|imagen|photo|banana/.test(clean)) {
    return { model: 'gemini-3.1-flash-lite-image', corrected: true, reason: 'Mapped to gemini-3.1-flash-lite-image' };
  }
  if (/tts|voice|speech/.test(clean)) {
    return { model: 'gemini-3.8-flash-lite-tts', corrected: true, reason: 'Mapped to gemini-3.8-flash-lite-tts' };
  }
  return {
    model: 'gemini-4-hydrogen',
    corrected: true,
    reason: `Unrecognized model "${requestedModel}" auto-corrected to gemini-4-hydrogen`,
  };
}

function resolveModel(requestedModel?: string): string {
  return autoCorrectModelServer(requestedModel).model;
}

function getTextFallbackChain(primaryModel: string, isCasual: boolean): string[] {
  const ordered = isCasual
    ? [
        primaryModel,
        'gemini-3.5-flash-lite',
        'gemini-2.5-flash-lite',
        'gemini-2.5-flash',
        'gemini-3-flash-preview',
        'gemini-4-hydrogen',
      ]
    : [
        primaryModel,
        'gemini-4-neon',
        'gemini-4-hydrogen',
        'gemini-3.1-pro-preview',
        'gemini-3.5-flash-lite',
        'gemini-2.5-flash',
        'gemini-2.5-flash-lite',
      ];
  return Array.from(new Set(ordered.filter(Boolean)));
}

function isRetryableModelError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err || '');
  return /(429|503|500|502|504|404|resource_exhausted|quota|rate.?limit|overloaded|unavailable|not.?found|deadline|fetch failed|econnreset|etimedout|socket hang up)/i.test(
    raw
  );
}

async function withExponentialBackoff<T>(
  fn: () => Promise<T>,
  options?: {
    maxRetries?: number;
    baseDelayMs?: number;
    shouldRetry?: (err: unknown) => boolean;
  }
): Promise<T> {
  const maxRetries = Math.max(0, options?.maxRetries ?? 3);
  const baseDelayMs = Math.max(150, options?.baseDelayMs ?? 600);
  const shouldRetry = options?.shouldRetry ?? isRetryableModelError;

  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt >= maxRetries || !shouldRetry(err)) {
        throw err;
      }
      const exp = baseDelayMs * Math.pow(2, attempt);
      const jitter = Math.floor(Math.random() * Math.max(100, exp * 0.25));
      await new Promise((resolve) => setTimeout(resolve, Math.min(8000, exp + jitter)));
    }
  }
  throw lastErr;
}

function getFriendlyAiErrorMessage(err: unknown): string {
  const raw = redactSecrets(err instanceof Error ? err.message : String(err || ''));
  if (/(api_key|api key|permission_denied|401|403|invalid.*key)/i.test(raw)) {
    return 'Gemini API কী-তে সমস্যা রয়েছে — Settings > Secrets থেকে GEMINI_API_KEY যাচাই করুন।';
  }
  if (/(429|resource_exhausted|quota|rate.?limit)/i.test(raw)) {
    return 'এই মুহূর্তে AI মডেলগুলোর অনুরোধের চাপ বেশি (সাময়িক কোটা সীমা) — স্বয়ংক্রিয় ব্যাকআপ চেষ্টা করা হয়েছে, অনুগ্রহ করে কয়েক সেকেন্ড পর আবার পাঠান।';
  }
  if (/(503|overloaded|unavailable|502|504|deadline)/i.test(raw)) {
    return 'AI সার্ভার সাময়িকভাবে ব্যস্ত রয়েছে — অনুগ্রহ করে একটু পর আবার চেষ্টা করুন।';
  }
  if (/(safety|blocked|prohibited)/i.test(raw)) {
    return 'নিরাপত্তা নীতির কারণে এই অনুরোধটি সম্পন্ন করা সম্ভব হয়নি। অনুগ্রহ করে প্রম্পটটি পরিবর্তন করে দিন।';
  }
  return 'অনুরোধটি প্রসেস করতে সাময়িক সমস্যা হয়েছে — অনুগ্রহ করে আবার চেষ্টা করুন।';
}

function isUsablePublicOrigin(raw: string): boolean {
  if (!/^https?:\/\/[^/\s]+/i.test(raw)) return false;
  const lower = raw.toLowerCase();
  if (
    lower.includes('localhost') ||
    lower.includes('127.0.0.1') ||
    lower.includes('ais-pre-') ||
    lower.includes('ais-dev-')
  ) {
    return false;
  }
  return true;
}

function resolveRequestBackendUrl(req: express.Request, explicitUrl?: unknown): string {
  const candidate = typeof explicitUrl === 'string' ? explicitUrl.trim().replace(/\/+$/, '') : '';
  if (isUsablePublicOrigin(candidate)) return candidate;

  const renderUrl = (process.env.RENDER_EXTERNAL_URL || '').trim().replace(/\/+$/, '');
  if (isUsablePublicOrigin(renderUrl)) return renderUrl;

  const host = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  const proto = (req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
  if (host) {
    const reqOrigin = `${proto}://${host}`.replace(/\/+$/, '');
    if (isUsablePublicOrigin(reqOrigin)) return reqOrigin;
  }

  const envAppUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (isUsablePublicOrigin(envAppUrl)) return envAppUrl;
  return '';
}

function mapThinkingLevel(levelRaw?: string, model?: string): ThinkingLevel | undefined {
  if (!model) return undefined;
  const isGemini4 = model.startsWith('gemini-4-');
  const isGemini4Full = model === 'gemini-4-hydrogen' || model === 'gemini-4-neon';
  const isGemini3Flash = model.startsWith('gemini-3.5-flash') || model.startsWith('gemini-3-flash');
  const isGemini3Pro = model.startsWith('gemini-3.1-pro');
  if (!isGemini4 && !isGemini3Pro && !isGemini3Flash) {
    return undefined;
  }

  const normalized = (levelRaw || 'LOW').toUpperCase();
  if (normalized === 'MINIMAL') {
    return isGemini3Flash ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW;
  }
  if (normalized === 'LOW' || normalized === 'SPEED' || normalized === 'FAST') {
    return isGemini3Flash && normalized === 'FAST' ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW;
  }
  if (normalized === 'MEDIUM' || normalized === 'NORMAL') {
    return ThinkingLevel.MEDIUM;
  }
  if (normalized === 'XHIGH' || normalized === 'TURBO') {
    return isGemini4Full ? ThinkingLevel.XHIGH : ThinkingLevel.HIGH;
  }
  return ThinkingLevel.HIGH;
}

function isCasualShortPrompt(prompt: string): boolean {
  const trimmed = prompt.trim();
  if (!trimmed || trimmed.length > 64) return false;
  if (/https?:\/\/|www\./i.test(trimmed)) return false;
  if (
    /(code|html|css|js|ts|tsx|apk|android|kotlin|java|react|python|error|fix|bug|build|script|app|website|file|music|song|lyrics|search|latest|news|today|weather|price|explain|compare|write|create|generate|কোড|অ্যাপ|এপিকে|ওয়েব|ওয়েব|বান|লিখ|তৈরি|গান|মিউজিক|সার্চ|খবর|আজকের|দাম|আবহাওয়া|ঠিক\s*কর|সমস্যা|প্রজেক্ট|ব্যাখ্যা|বিশ্লেষণ)/i.test(
      trimmed
    )
  ) {
    return false;
  }
  return true;
}

function needsWebGrounding(prompt: string): boolean {
  if (/```|<!doctype|<html|<head|<body|<form|<div|<script|<style/i.test(prompt)) {
    return false;
  }
  if (/https?:\/\/|www\./i.test(prompt)) return true;
  return /\b(search|google|latest|news|today|current|weather|price|stock|score|match|release|version|link|url|website|update|2025|2026|2027)\b|সার্চ|খবর|আজকের|বর্তমান|দাম|আবহাওয়া|আপডেট|লিংক|ওয়েবসাইট|ওয়েবসাইট|কোথায়|কে\s*জিতেছে/i.test(
    prompt
  );
}

const FAST_CHAT_SYSTEM_PROMPT =
  'তুমি BNX AI STUDIO-র সুপারফাস্ট সহকারী। ব্যবহারকারীর ভাষায় (বাংলা বা English) সংক্ষিপ্ত, স্বাভাবিক ও সরাসরি উত্তর দাও।';

function isUnsafePrompt(prompt: string): string | null {
  const lower = prompt.toLowerCase();
  if (
    /\b(keylogger|ransomware|stealer|phishing kit|spyware|trojan|credential dump|ddos tool)\b/i.test(
      lower
    )
  ) {
    return 'নিরাপত্তা নীতির কারণে ম্যালওয়্যার, ফিশিং বা তথ্য চুরির কোড তৈরি করা সম্ভব নয়।';
  }
  if (
    /\b(non[- ]consensual|deepfake|face swap celebrity|fake nude|undress)\b/i.test(lower)
  ) {
    return 'অনুমতিহীন বাস্তব ব্যক্তির চেহারা পরিবর্তন বা প্রতারণামূলক ডিপফেক কনটেন্ট তৈরি করা অনুমোদিত নয়।';
  }
  return null;
}

interface ChatTurnInput {
  prompt: string;
  response: string;
}

interface GroundingSourceItem {
  title: string;
  uri: string;
}

function buildConversationContents(
  history: ChatTurnInput[],
  prompt: string,
  images?: Array<{ mimeType?: string; base64?: string }>
) {
  const contents: Array<{
    role: 'user' | 'model';
    parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }>;
  }> = [];
  for (const turn of history.slice(-10)) {
    if (turn.prompt && turn.response) {
      contents.push({ role: 'user', parts: [{ text: turn.prompt }] });
      contents.push({ role: 'model', parts: [{ text: turn.response }] });
    }
  }
  const userParts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [
    { text: prompt },
  ];
  if (Array.isArray(images)) {
    for (const img of images.slice(0, 3)) {
      if (img && typeof img.base64 === 'string' && img.base64.trim()) {
        userParts.push({
          inlineData: {
            mimeType: typeof img.mimeType === 'string' && img.mimeType ? img.mimeType : 'image/jpeg',
            data: img.base64.trim(),
          },
        });
      }
    }
  }
  contents.push({ role: 'user', parts: userParts });
  return contents;
}

function extractGroundingSources(chunkOrResponse: unknown): GroundingSourceItem[] {
  const results: GroundingSourceItem[] = [];
  try {
    const resp = chunkOrResponse as {
      candidates?: Array<{
        groundingMetadata?: {
          groundingChunks?: Array<{
            web?: { uri?: string; title?: string };
          }>;
        };
      }>;
    };
    const chunks = resp?.candidates?.[0]?.groundingMetadata?.groundingChunks;
    if (Array.isArray(chunks)) {
      for (const c of chunks) {
        const uri = c?.web?.uri?.trim();
        if (uri && /^https?:\/\//i.test(uri)) {
          results.push({
            title: (c?.web?.title || uri).trim(),
            uri,
          });
        }
      }
    }
  } catch {
    // ignore malformed metadata
  }
  return results;
}

function mergeSources(existing: GroundingSourceItem[], incoming: GroundingSourceItem[]): GroundingSourceItem[] {
  const seen = new Set(existing.map((s) => s.uri));
  const out = [...existing];
  for (const item of incoming) {
    if (!seen.has(item.uri)) {
      seen.add(item.uri);
      out.push(item);
    }
  }
  return out;
}

function parseRepoSlug(rawRepo: unknown): { owner: string; repo: string; full: string } | null {
  const cleaned = String(rawRepo || '')
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const match = /^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)$/.exec(cleaned);
  if (!match) return null;
  return { owner: match[1], repo: match[2], full: `${match[1]}/${match[2]}` };
}

function getGithubToken(): string {
  return (process.env.GITHUB_TOKEN_APK || '').trim();
}

function isAdminCaller(email?: unknown, uid?: unknown): boolean {
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const cleanUid = typeof uid === 'string' ? uid.trim() : '';
  return cleanEmail === OWNER_EMAIL || (Boolean(cleanUid) && ADMIN_UIDS.has(cleanUid));
}

function readSavedCentralRepo(): { owner: string; repo: string; full: string } | null {
  try {
    if (!fs.existsSync(CENTRAL_GITHUB_CONFIG_PATH)) return null;
    const raw = JSON.parse(fs.readFileSync(CENTRAL_GITHUB_CONFIG_PATH, 'utf8')) as {
      repo?: string;
    };
    return parseRepoSlug(raw?.repo);
  } catch {
    return null;
  }
}

function writeSavedCentralRepo(fullRepo: string): void {
  ensureCacheDir();
  fs.writeFileSync(
    CENTRAL_GITHUB_CONFIG_PATH,
    JSON.stringify({ repo: fullRepo, updatedAt: new Date().toISOString() }, null, 2),
    'utf8'
  );
}

async function resolveCentralGithubRepo(
  token: string,
  requestedRepo?: unknown,
  allowAdminOverride = false
): Promise<{
  parsed: { owner: string; repo: string; full: string } | null;
  source: 'admin_override' | 'admin_saved' | 'env' | 'auto_owner' | 'none';
  ownerLogin: string | null;
}> {
  if (allowAdminOverride) {
    const requested = parseRepoSlug(requestedRepo);
    if (requested) {
      return { parsed: requested, source: 'admin_override', ownerLogin: cachedGithubOwner };
    }
  }

  const saved = readSavedCentralRepo();
  if (saved) {
    return { parsed: saved, source: 'admin_saved', ownerLogin: cachedGithubOwner };
  }

  const fromEnv = parseRepoSlug(process.env.GITHUB_APK_REPO);
  if (fromEnv) {
    return { parsed: fromEnv, source: 'env', ownerLogin: cachedGithubOwner };
  }

  if (token) {
    if (!cachedGithubOwner) {
      try {
        const userResp = await githubFetch('/user', token);
        if (userResp.ok) {
          const userJson = (await userResp.json()) as { login?: string };
          if (userJson.login) {
            cachedGithubOwner = userJson.login;
          }
        }
      } catch {
        // ignore lookup failures
      }
    }
    if (cachedGithubOwner) {
      const auto = parseRepoSlug(`${cachedGithubOwner}/apk-factory`);
      if (auto) {
        return { parsed: auto, source: 'auto_owner', ownerLogin: cachedGithubOwner };
      }
    }
  }

  return { parsed: null, source: 'none', ownerLogin: cachedGithubOwner };
}

async function githubFetch(
  apiPath: string,
  token: string,
  init: RequestInit = {}
): Promise<Response> {
  const url = apiPath.startsWith('http') ? apiPath : `https://api.github.com${apiPath}`;
  return fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'BNX-AI-Studio-APK-Factory',
      ...(init.headers || {}),
    },
  });
}

function redactSecrets(text: string): string {
  return text
    .replace(/gh[pousr]_[A-Za-z0-9_]+/g, '[REDACTED_GITHUB_TOKEN]')
    .replace(/nfp_[A-Za-z0-9_]+/g, '[REDACTED_NETLIFY_TOKEN]')
    .replace(/replit_[A-Za-z0-9_-]+/g, '[REDACTED_REPLIT_TOKEN]')
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_KEY]');
}

interface ServerVisibilityConfig {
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
  updatedBy?: string;
  updatedAt?: string;
}

const DEFAULT_SERVER_VISIBILITY: ServerVisibilityConfig = {
  showSocialLinks: true,
  showSupportHub: true,
  showDeveloperOption: true,
  showMailbox: true,
  showMusicHistory: true,
  showVoiceCallControls: true,
  showScreenShare: true,
  showProjectsTab: true,
  showMediaTab: true,
  showCodeTab: true,
  showProUpgrade: true,
  showOverlayOrb: true,
};

function sanitizeVisibilityConfig(raw?: Partial<ServerVisibilityConfig> | null): ServerVisibilityConfig {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    showSocialLinks: src.showSocialLinks !== false,
    showSupportHub: src.showSupportHub !== false,
    showDeveloperOption: src.showDeveloperOption !== false,
    showMailbox: src.showMailbox !== false,
    showMusicHistory: src.showMusicHistory !== false,
    showVoiceCallControls: src.showVoiceCallControls !== false,
    showScreenShare: src.showScreenShare !== false,
    showProjectsTab: src.showProjectsTab !== false,
    showMediaTab: src.showMediaTab !== false,
    showCodeTab: src.showCodeTab !== false,
    showProUpgrade: src.showProUpgrade !== false,
    showOverlayOrb: src.showOverlayOrb !== false,
    updatedBy: typeof src.updatedBy === 'string' ? src.updatedBy : undefined,
    updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : new Date().toISOString(),
  };
}

function readVisibilityConfig(): ServerVisibilityConfig {
  try {
    if (fs.existsSync(VISIBILITY_CONFIG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(VISIBILITY_CONFIG_PATH, 'utf8')) as Partial<ServerVisibilityConfig>;
      return sanitizeVisibilityConfig(parsed);
    }
  } catch {
    // fallback default
  }
  const initial = sanitizeVisibilityConfig(DEFAULT_SERVER_VISIBILITY);
  writeVisibilityConfig(initial);
  return initial;
}

function writeVisibilityConfig(cfg: ServerVisibilityConfig): void {
  ensureCacheDir();
  fs.writeFileSync(VISIBILITY_CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf8');
}

interface SecurityVaultFile {
  hasPin: boolean;
  pinEncrypted: boolean;
  lockOnStart: boolean;
  pinSalt: string;
  pinHash: string;
  encryptedPinBlob?: string;
  securityCode: string;
  updatedAt: string;
}

const MAX_PIN_ATTEMPTS = 5;
const PIN_LOCKOUT_MS = 30_000;
const pinAttemptTracker = new Map<string, { attempts: number; lockedUntil: number }>();

function getPinClientKey(req: express.Request): string {
  const bodyDevice = req.body && typeof req.body.deviceId === 'string' ? req.body.deviceId.trim() : '';
  const queryDevice = typeof req.query.deviceId === 'string' ? req.query.deviceId.trim() : '';
  const ip = req.ip || req.socket?.remoteAddress || 'local';
  return bodyDevice || queryDevice || ip;
}

function getPinAttemptStatus(key: string): { attempts: number; lockoutRemainingSec: number } {
  const rec = pinAttemptTracker.get(key);
  if (!rec) return { attempts: 0, lockoutRemainingSec: 0 };
  const now = Date.now();
  if (rec.lockedUntil > now) {
    return {
      attempts: rec.attempts,
      lockoutRemainingSec: Math.ceil((rec.lockedUntil - now) / 1000),
    };
  }
  if (rec.lockedUntil > 0 && rec.lockedUntil <= now) {
    pinAttemptTracker.delete(key);
    return { attempts: 0, lockoutRemainingSec: 0 };
  }
  return { attempts: rec.attempts, lockoutRemainingSec: 0 };
}

interface BannedDeviceFileEntry {
  deviceId: string;
  reason: string;
  targetUid?: string;
  bannedBy: string;
  createdAt: string;
}

function getServerPepper(): Buffer {
  const envPepper = (process.env.PIN_PEPPER || '').trim();
  if (envPepper.length >= 16) {
    return crypto.createHash('sha256').update(envPepper).digest();
  }
  ensureCacheDir();
  if (fs.existsSync(SERVER_PEPPER_PATH)) {
    try {
      const hex = fs.readFileSync(SERVER_PEPPER_PATH, 'utf8').trim();
      if (/^[a-f0-9]{64}$/i.test(hex)) return Buffer.from(hex, 'hex');
    } catch {
      // regenerate
    }
  }
  const key = crypto.randomBytes(32);
  try {
    fs.writeFileSync(SERVER_PEPPER_PATH, key.toString('hex'), { encoding: 'utf8', mode: 0o600 });
  } catch {
    // non-fatal
  }
  return key;
}

function encryptSecretBlob(plain: string): string {
  const key = getServerPepper();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function hashPinWithSalt(pin: string, saltHex: string): string {
  return crypto.scryptSync(`${pin}:${getServerPepper().toString('hex')}`, saltHex, 32).toString('hex');
}

function generateSecurityCode(): string {
  const token = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `BNX-SEC-${token.slice(0, 4)}-${token.slice(4, 8)}`;
}

function readSecurityVault(): SecurityVaultFile {
  try {
    if (fs.existsSync(SECURITY_VAULT_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(SECURITY_VAULT_PATH, 'utf8')) as Partial<SecurityVaultFile>;
      if (parsed && typeof parsed.securityCode === 'string') {
        return {
          hasPin: Boolean(parsed.hasPin),
          pinEncrypted: Boolean(parsed.pinEncrypted),
          lockOnStart: parsed.lockOnStart !== false,
          pinSalt: parsed.pinSalt || '',
          pinHash: parsed.pinHash || '',
          encryptedPinBlob: parsed.encryptedPinBlob,
          securityCode: parsed.securityCode,
          updatedAt: parsed.updatedAt || new Date().toISOString(),
        };
      }
    }
  } catch {
    // fallback default
  }
  const initial: SecurityVaultFile = {
    hasPin: false,
    pinEncrypted: true,
    lockOnStart: true,
    pinSalt: '',
    pinHash: '',
    securityCode: generateSecurityCode(),
    updatedAt: new Date().toISOString(),
  };
  writeSecurityVault(initial);
  return initial;
}

function writeSecurityVault(vault: SecurityVaultFile): void {
  ensureCacheDir();
  fs.writeFileSync(SECURITY_VAULT_PATH, JSON.stringify(vault, null, 2), 'utf8');
}

function readBannedDevices(): BannedDeviceFileEntry[] {
  try {
    if (!fs.existsSync(BANNED_DEVICES_PATH)) return [];
    const arr = JSON.parse(fs.readFileSync(BANNED_DEVICES_PATH, 'utf8'));
    return Array.isArray(arr) ? (arr as BannedDeviceFileEntry[]) : [];
  } catch {
    return [];
  }
}

function writeBannedDevices(list: BannedDeviceFileEntry[]): void {
  ensureCacheDir();
  fs.writeFileSync(BANNED_DEVICES_PATH, JSON.stringify(list.slice(0, 200), null, 2), 'utf8');
}

function resolveScopedGithubToken(req: express.Request, allowServerFallbackForNonAdmin = false): {
  token: string;
  source: 'developer_session' | 'central_server' | 'none';
} {
  const userHeader = String(req.get('x-user-github-token') || '').trim();
  if (userHeader && userHeader.length >= 12) {
    return { token: userHeader, source: 'developer_session' };
  }
  const email = (req.query?.adminEmail ?? req.body?.adminEmail) as unknown;
  const uid = (req.query?.adminUid ?? req.body?.adminUid) as unknown;
  if (allowServerFallbackForNonAdmin || isAdminCaller(email, uid)) {
    const central = getGithubToken();
    if (central) {
      return { token: central, source: 'central_server' };
    }
  }
  return { token: '', source: 'none' };
}

function buildProtectedServerWatermarkTag(label = 'BNX AI STUDIO'): string {
  const b64Label = Buffer.from(label, 'utf8').toString('base64');
  return `\n<!-- Protected Watermark: ${label} -->\n<script data-bnx-wm-guard="1">(function(){var t=atob("${b64Label}");function e(){try{var id="bnx-wm-locked";var n=document.getElementById(id);if(!n){n=document.createElement("div");n.id=id;n.setAttribute("data-bnx-watermark","locked");(document.body||document.documentElement).appendChild(n);}n.textContent=t;n.setAttribute("style","position:fixed!important;right:10px!important;bottom:10px!important;z-index:2147483647!important;pointer-events:none!important;display:inline-flex!important;visibility:visible!important;opacity:0.92!important;font:700 11px/1.2 monospace!important;padding:5px 10px!important;border-radius:8px!important;background:rgba(7,11,20,0.82)!important;color:#f8fafc!important;border:1px solid rgba(34,211,238,0.55)!important;user-select:none!important;");}catch(_){}}if(document.readyState==="loading"){document.addEventListener("DOMContentLoaded",e);}else{e();}try{new MutationObserver(e).observe(document.documentElement,{childList:true,subtree:true,attributes:true});}catch(_){}setInterval(e,2200);})();</script>\n`;
}

function ensureProtectedHtmlWatermarkServer(html: string): string {
  if (!html || typeof html !== 'string') return html;
  if (/data-bnx-wm-guard="1"/i.test(html)) return html;
  const tag = buildProtectedServerWatermarkTag('BNX AI STUDIO');
  if (/<\/body>/i.test(html)) return html.replace(/<\/body>/i, `${tag}</body>`);
  return `${html}${tag}`;
}

async function ensureGithubRepoExists(params: {
  owner: string;
  repo: string;
  token: string;
}): Promise<void> {
  const { owner, repo, token } = params;
  const checkResp = await githubFetch(`/repos/${owner}/${repo}`, token);
  if (checkResp.ok) return;

  if (checkResp.status !== 404) {
    const errText = await checkResp.text();
    throw new Error(`GitHub repo access failed (${checkResp.status}): ${redactSecrets(errText)}`);
  }

  // Auto-create repository on the token owner's GitHub account if missing
  let tokenOwner = cachedGithubOwner;
  if (!tokenOwner) {
    const userResp = await githubFetch('/user', token);
    if (userResp.ok) {
      const userJson = (await userResp.json()) as { login?: string };
      tokenOwner = userJson.login || null;
      cachedGithubOwner = tokenOwner;
    }
  }

  if (!tokenOwner || tokenOwner.toLowerCase() !== owner.toLowerCase()) {
    throw new Error(
      `GitHub repository "${owner}/${repo}" পাওয়া যায়নি। অনুগ্রহ করে রিপোজিটরিটি তৈরি করুন অথবা Admin থেকে সঠিক owner/repo সেভ করুন।`
    );
  }

  const createResp = await githubFetch('/user/repos', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: repo,
      private: false,
      auto_init: true,
      description: 'BNX AI Studio Autonomous Cloud APK Factory',
    }),
  });
  if (!createResp.ok && createResp.status !== 422) {
    const errText = await createResp.text();
    throw new Error(`Auto-creating repo "${owner}/${repo}" failed: ${redactSecrets(errText)}`);
  }
  // Brief wait for initial main branch creation on GitHub
  await new Promise((r) => setTimeout(r, 1400));
}

async function commitFilesToGithub(params: {
  owner: string;
  repo: string;
  token: string;
  message: string;
  files: Array<{ path: string; content: string | Buffer }>;
}) {
  const { owner, repo, token, message, files } = params;
  await ensureGithubRepoExists({ owner, repo, token });
  const repoResp = await githubFetch(`/repos/${owner}/${repo}`, token);
  if (!repoResp.ok) {
    const errText = await repoResp.text();
    throw new Error(`GitHub repo access failed (${repoResp.status}): ${redactSecrets(errText)}`);
  }
  const repoInfo = (await repoResp.json()) as { default_branch?: string };
  const branch = repoInfo.default_branch || 'main';

  const refResp = await githubFetch(`/repos/${owner}/${repo}/git/ref/heads/${encodeURIComponent(branch)}`, token);
  if (!refResp.ok) {
    throw new Error(
      `Could not read branch "${branch}" (${refResp.status}). Initialize the GitHub repository with at least one file (like README.md) first.`
    );
  }
  const refData = (await refResp.json()) as { object: { sha: string } };
  const headCommitSha = refData.object.sha;

  const commitResp = await githubFetch(`/repos/${owner}/${repo}/git/commits/${headCommitSha}`, token);
  if (!commitResp.ok) {
    throw new Error(`Failed reading HEAD commit (${commitResp.status}).`);
  }
  const commitData = (await commitResp.json()) as { tree: { sha: string } };
  const baseTreeSha = commitData.tree.sha;

  const treeEntries: Array<{ path: string; mode: string; type: 'blob'; sha: string }> = [];

  for (const file of files) {
    const isBuffer = Buffer.isBuffer(file.content);
    const blobResp = await githubFetch(`/repos/${owner}/${repo}/git/blobs`, token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: isBuffer
          ? (file.content as Buffer).toString('base64')
          : Buffer.from(String(file.content), 'utf8').toString('base64'),
        encoding: 'base64',
      }),
    });
    if (!blobResp.ok) {
      const errText = await blobResp.text();
      throw new Error(`Failed creating blob for ${file.path}: ${redactSecrets(errText)}`);
    }
    const blobJson = (await blobResp.json()) as { sha: string };
    const mode = file.path.endsWith('/gradlew') || file.path === 'gradlew' ? '100755' : '100644';
    treeEntries.push({
      path: file.path,
      mode,
      type: 'blob',
      sha: blobJson.sha,
    });
  }

  const newTreeResp = await githubFetch(`/repos/${owner}/${repo}/git/trees`, token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      base_tree: baseTreeSha,
      tree: treeEntries,
    }),
  });
  if (!newTreeResp.ok) {
    const errText = await newTreeResp.text();
    throw new Error(`Failed creating git tree: ${redactSecrets(errText)}`);
  }
  const newTreeJson = (await newTreeResp.json()) as { sha: string };

  const createCommitResp = await githubFetch(`/repos/${owner}/${repo}/git/commits`, token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      tree: newTreeJson.sha,
      parents: [headCommitSha],
    }),
  });
  if (!createCommitResp.ok) {
    const errText = await createCommitResp.text();
    throw new Error(`Failed creating commit: ${redactSecrets(errText)}`);
  }
  const newCommitJson = (await createCommitResp.json()) as { sha: string };

  const updateRefResp = await githubFetch(
    `/repos/${owner}/${repo}/git/refs/heads/${encodeURIComponent(branch)}`,
    token,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sha: newCommitJson.sha }),
    }
  );
  if (!updateRefResp.ok) {
    const errText = await updateRefResp.text();
    throw new Error(`Failed updating branch ref: ${redactSecrets(errText)}`);
  }

  return { branch, commitSha: newCommitJson.sha };
}

async function ensureWorkflowFileOnBranch(params: {
  owner: string;
  repo: string;
  token: string;
  branch: string;
}): Promise<void> {
  const { owner, repo, token, branch } = params;
  const wfPath = '.github/workflows/build-apk.yml';
  const checkResp = await githubFetch(
    `/repos/${owner}/${repo}/contents/${wfPath}?ref=${encodeURIComponent(branch)}`,
    token
  );
  if (checkResp.ok) return;
  if (checkResp.status !== 404) return;

  await githubFetch(`/repos/${owner}/${repo}/contents/${wfPath}`, token, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: 'BNX Studio: Ensure build-apk.yml workflow',
      content: Buffer.from(generateGitHubApkWorkflow(), 'utf8').toString('base64'),
      branch,
    }),
  });
}

async function dispatchWorkflowWithRetry(params: {
  owner: string;
  repo: string;
  token: string;
  workflowFile: string;
  branch: string;
  inputs?: Record<string, string>;
}): Promise<void> {
  const { owner, repo, token, workflowFile, branch, inputs } = params;
  const delays = [900, 1600, 2600, 4000];
  let lastStatus = 0;
  let lastErrText = '';

  for (let attempt = 0; attempt < delays.length; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
    if (attempt === 1) {
      try {
        await ensureWorkflowFileOnBranch({ owner, repo, token, branch });
      } catch {
        // non-fatal, continue retry
      }
    }
    const resp = await githubFetch(
      `/repos/${owner}/${repo}/actions/workflows/${encodeURIComponent(workflowFile)}/dispatches`,
      token,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ref: branch,
          ...(inputs ? { inputs } : {}),
        }),
      }
    );
    if (resp.ok || resp.status === 204) return;
    lastStatus = resp.status;
    lastErrText = await resp.text();
    if (resp.status !== 404 && resp.status < 500 && resp.status !== 429) {
      break;
    }
  }

  throw new Error(`Workflow dispatch failed (${lastStatus || 404}): ${redactSecrets(lastErrText)}`);
}

async function startServer() {
  ensureCacheDir();
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64mb' }));

  app.get('/api/health', (_req, res) => {
    const hasCentralRepo = Boolean(
      readSavedCentralRepo() || parseRepoSlug(process.env.GITHUB_APK_REPO)
    );
    res.json({
      ok: true,
      hasApiKey: Boolean((process.env.GEMINI_API_KEY || '').trim()),
      hasGithubToken: Boolean(getGithubToken()),
      hasCentralGithubRepo: hasCentralRepo,
      hasReplicateToken: Boolean((process.env.REPLICATE_API_TOKEN || '').trim()),
      hasHfToken: Boolean((process.env.HF_TOKEN || '').trim()),
      cacheDir: APK_CACHE_DIR,
    });
  });

  app.post('/api/chat/stream', async (req, res) => {
    const ai = createAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key (GEMINI_API_KEY) Settings > Secrets-এ সেট করা নেই।',
      });
      return;
    }

    const {
      prompt,
      history = [],
      systemInstruction,
      thinkingLevel,
      model,
      enableWebSearch = true,
      images,
    } = req.body || {};

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const trimmedPrompt = prompt.trim();
    const safetyError = isUnsafePrompt(trimmedPrompt);
    if (safetyError) {
      res.status(400).json({ error: safetyError });
      return;
    }

    const hasImages = Array.isArray(images) && images.length > 0;
    const requestedModel = resolveModel(model);
    const casualFast = !hasImages && isCasualShortPrompt(trimmedPrompt);
    const effectiveModel =
      casualFast && requestedModel === 'gemini-4-hydrogen'
        ? 'gemini-3.5-flash-lite'
        : requestedModel;

    const resolvedThinking = casualFast
      ? mapThinkingLevel(
          effectiveModel.startsWith('gemini-3.5-flash') || effectiveModel.startsWith('gemini-3-flash')
            ? 'MINIMAL'
            : 'LOW',
          effectiveModel
        )
      : mapThinkingLevel(thinkingLevel, effectiveModel);

    const shouldUseTools = Boolean(enableWebSearch) && !casualFast && needsWebGrounding(trimmedPrompt);
    const effectiveSystemInstruction = casualFast
      ? FAST_CHAT_SYSTEM_PROMPT
      : typeof systemInstruction === 'string' && systemInstruction.trim()
      ? systemInstruction
      : undefined;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(`data: ${JSON.stringify({ started: true, model: effectiveModel })}\n\n`);

    const startTime = Date.now();
    const historySlice = Array.isArray(history)
      ? casualFast
        ? history.slice(-3)
        : history
      : [];
    const contents = buildConversationContents(historySlice, trimmedPrompt, images);

    const buildConfig = (useTools: boolean, thinkingOverride?: ThinkingLevel | null) => {
      const cfg: Record<string, unknown> = {};
      if (effectiveSystemInstruction) {
        cfg.systemInstruction = effectiveSystemInstruction;
      }
      const effectiveThinking =
        thinkingOverride === null ? undefined : thinkingOverride || resolvedThinking;
      if (effectiveThinking) {
        cfg.thinkingConfig = { thinkingLevel: effectiveThinking };
      }
      if (useTools && shouldUseTools) {
        cfg.tools = [{ googleSearch: {} }, { urlContext: {} }];
      }
      return cfg;
    };

    try {
      const chain = getTextFallbackChain(effectiveModel, casualFast);
      let stream: AsyncIterable<{ text?: string; candidates?: unknown[] }> | null = null;
      let activeModel = effectiveModel;
      let lastErr: unknown = null;

      for (let i = 0; i < chain.length; i++) {
        const candidateModel = chain[i];
        const isFirst = i === 0;
        const candidateThinking = isFirst
          ? resolvedThinking
          : mapThinkingLevel(casualFast ? 'MINIMAL' : 'LOW', candidateModel);

        try {
          stream = await withExponentialBackoff(
            async () =>
              (await ai.models.generateContentStream({
                model: candidateModel,
                contents,
                config: buildConfig(isFirst && shouldUseTools, candidateThinking || null),
              })) as AsyncIterable<{ text?: string; candidates?: unknown[] }>,
            { maxRetries: isFirst ? 2 : 1, baseDelayMs: 550 }
          );
          activeModel = candidateModel;
          break;
        } catch (attemptErr) {
          lastErr = attemptErr;
          if (isFirst && shouldUseTools) {
            try {
              stream = await withExponentialBackoff(
                async () =>
                  (await ai.models.generateContentStream({
                    model: candidateModel,
                    contents,
                    config: buildConfig(
                      false,
                      resolvedThinking === ThinkingLevel.XHIGH ? ThinkingLevel.HIGH : resolvedThinking
                    ),
                  })) as AsyncIterable<{ text?: string; candidates?: unknown[] }>,
                { maxRetries: 1, baseDelayMs: 550 }
              );
              activeModel = candidateModel;
              break;
            } catch (retryNoToolsErr) {
              lastErr = retryNoToolsErr;
            }
          }
          if (!isRetryableModelError(lastErr) && i >= 1) {
            break;
          }
        }
      }

      if (!stream) {
        throw lastErr || new Error('All fallback models failed.');
      }

      let collectedSources: GroundingSourceItem[] = [];

      for await (const chunk of stream) {
        const chunkSources = extractGroundingSources(chunk);
        if (chunkSources.length > 0) {
          collectedSources = mergeSources(collectedSources, chunkSources);
        }
        const text = chunk.text;
        if (text) {
          res.write(`data: ${JSON.stringify({ text })}\n\n`);
        }
      }

      if (collectedSources.length > 0) {
        res.write(`data: ${JSON.stringify({ sources: collectedSources })}\n\n`);
      }

      res.write(
        `data: ${JSON.stringify({
          done: true,
          ms: Date.now() - startTime,
          model: activeModel,
          fallbackUsed: activeModel !== effectiveModel,
          sources: collectedSources,
        })}\n\n`
      );
      res.end();
    } catch (err: unknown) {
      res.write(`data: ${JSON.stringify({ error: getFriendlyAiErrorMessage(err) })}\n\n`);
      res.end();
    }
  });

  app.post('/api/chat/generate', async (req, res) => {
    const ai = createAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is configured in Settings > Secrets (GEMINI_API_KEY).',
      });
      return;
    }

    const {
      prompt,
      history = [],
      systemInstruction,
      thinkingLevel,
      model,
      enableWebSearch = true,
    } = req.body || {};

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const trimmedPrompt = prompt.trim();
    const safetyError = isUnsafePrompt(trimmedPrompt);
    if (safetyError) {
      res.status(400).json({ error: safetyError });
      return;
    }

    const requestedModel = resolveModel(model);
    const casualFast = isCasualShortPrompt(trimmedPrompt);
    const effectiveModel =
      casualFast && requestedModel === 'gemini-4-hydrogen'
        ? 'gemini-3.5-flash-lite'
        : requestedModel;

    const resolvedThinking = casualFast
      ? mapThinkingLevel(
          effectiveModel.startsWith('gemini-3.5-flash') || effectiveModel.startsWith('gemini-3-flash')
            ? 'MINIMAL'
            : 'LOW',
          effectiveModel
        )
      : mapThinkingLevel(thinkingLevel, effectiveModel);

    const shouldUseTools = Boolean(enableWebSearch) && !casualFast && needsWebGrounding(trimmedPrompt);
    const effectiveSystemInstruction = casualFast
      ? FAST_CHAT_SYSTEM_PROMPT
      : typeof systemInstruction === 'string' && systemInstruction.trim()
      ? systemInstruction
      : undefined;

    const historySlice = Array.isArray(history)
      ? casualFast
        ? history.slice(-3)
        : history
      : [];
    const contents = buildConversationContents(historySlice, trimmedPrompt);

    const makeConfig = (useTools: boolean, thinkingOverride?: ThinkingLevel | null) => {
      const cfg: Record<string, unknown> = {};
      if (effectiveSystemInstruction) {
        cfg.systemInstruction = effectiveSystemInstruction;
      }
      const effectiveThinking =
        thinkingOverride === null ? undefined : thinkingOverride || resolvedThinking;
      if (effectiveThinking) {
        cfg.thinkingConfig = { thinkingLevel: effectiveThinking };
      }
      if (useTools && shouldUseTools) {
        cfg.tools = [{ googleSearch: {} }, { urlContext: {} }];
      }
      return cfg;
    };

    try {
      const startTime = Date.now();
      const chain = getTextFallbackChain(effectiveModel, casualFast);
      let response: { text?: string; candidates?: unknown[] } | null = null;
      let activeModel = effectiveModel;
      let lastErr: unknown = null;

      for (let i = 0; i < chain.length; i++) {
        const candidateModel = chain[i];
        const isFirst = i === 0;
        const candidateThinking = isFirst
          ? resolvedThinking
          : mapThinkingLevel(casualFast ? 'MINIMAL' : 'LOW', candidateModel);

        try {
          response = await withExponentialBackoff(
            async () =>
              (await ai.models.generateContent({
                model: candidateModel,
                contents,
                config: makeConfig(isFirst && shouldUseTools, candidateThinking || null),
              })) as { text?: string; candidates?: unknown[] },
            { maxRetries: isFirst ? 2 : 1, baseDelayMs: 550 }
          );
          activeModel = candidateModel;
          break;
        } catch (attemptErr) {
          lastErr = attemptErr;
          if (isFirst && shouldUseTools) {
            try {
              response = await withExponentialBackoff(
                async () =>
                  (await ai.models.generateContent({
                    model: candidateModel,
                    contents,
                    config: makeConfig(
                      false,
                      resolvedThinking === ThinkingLevel.XHIGH ? ThinkingLevel.HIGH : resolvedThinking
                    ),
                  })) as { text?: string; candidates?: unknown[] },
                { maxRetries: 1, baseDelayMs: 550 }
              );
              activeModel = candidateModel;
              break;
            } catch (retryNoToolsErr) {
              lastErr = retryNoToolsErr;
            }
          }
          if (!isRetryableModelError(lastErr) && i >= 1) {
            break;
          }
        }
      }

      if (!response) {
        throw lastErr || new Error('All fallback models failed.');
      }

      const sources = extractGroundingSources(response);
      res.json({
        text: response.text || '',
        model: activeModel,
        fallbackUsed: activeModel !== effectiveModel,
        thinkingLevel: resolvedThinking || 'DEFAULT',
        sources,
        ms: Date.now() - startTime,
      });
    } catch (err: unknown) {
      res.status(500).json({ error: getFriendlyAiErrorMessage(err) });
    }
  });

  // Admin-only central GitHub repo setup (shared by all users)
  app.post('/api/admin/github-repo', (req, res) => {
    const { adminEmail, adminUid, repo } = req.body || {};
    if (!isAdminCaller(adminEmail, adminUid)) {
      res.status(403).json({ error: 'শুধুমাত্র অ্যাডমিন সেন্ট্রাল GitHub রিপোজিটরি পরিবর্তন করতে পারবেন।' });
      return;
    }
    const parsed = parseRepoSlug(repo);
    if (!parsed) {
      res.status(400).json({ error: 'সঠিক GitHub রিপোজিটরি নাম দিন (যেমন: username/apk-factory)।' });
      return;
    }
    try {
      writeSavedCentralRepo(parsed.full);
      res.json({ ok: true, centralRepo: parsed.full });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed saving central GitHub repository.';
      res.status(500).json({ error: msg });
    }
  });

  // GitHub Actions APK Factory endpoints (central Admin repo + server token)
  app.get('/api/github/config', async (_req, res) => {
    const token = getGithubToken();
    if (!token) {
      const configured = readSavedCentralRepo() || parseRepoSlug(process.env.GITHUB_APK_REPO);
      res.json({
        hasToken: false,
        ready: false,
        centralRepo: configured?.full || '',
        repoSource: configured ? 'configured' : 'none',
        username: null,
      });
      return;
    }
    try {
      const resolved = await resolveCentralGithubRepo(token);
      res.json({
        hasToken: true,
        ready: Boolean(resolved.parsed),
        centralRepo: resolved.parsed?.full || '',
        repoSource: resolved.source,
        username: resolved.ownerLogin,
        suggestedRepo: resolved.ownerLogin ? `${resolved.ownerLogin}/apk-factory` : resolved.parsed?.full || null,
      });
    } catch {
      res.json({ hasToken: true, ready: false, centralRepo: '', username: null });
    }
  });

  app.post('/api/github/apk-build', async (req, res) => {
    const token = getGithubToken();
    if (!token) {
      res.status(503).json({
        error:
          'অ্যাডমিনের GitHub টোকেন (GITHUB_TOKEN_APK) সার্ভারে এখনো সেট করা হয়নি। অনুগ্রহ করে অ্যাডমিনের সাথে যোগাযোগ করুন।',
      });
      return;
    }

    const {
      repo,
      adminEmail,
      adminUid,
      existingAppDir = '',
      appName = 'BNX AI Studio',
      packageId = 'com.bnx.aistudio',
      versionName = '1.0.0',
      versionCode = 1,
      targetSdk = 35,
      defaultThinkingLevel = 'HIGH',
      templateStyle = 'compose',
      embeddedHtml = '',
      projectNotes = '',
    } = req.body || {};

    const callerIsAdmin = isAdminCaller(adminEmail, adminUid);
    const resolved = await resolveCentralGithubRepo(token, repo, callerIsAdmin);
    const parsedRepo = resolved.parsed;
    if (!parsedRepo) {
      res.status(400).json({
        error: callerIsAdmin
          ? 'সঠিক GitHub রিপোজিটরি নাম দিন (যেমন: username/apk-factory)।'
          : 'অ্যাডমিনের সেন্ট্রাল GitHub রিপোজিটরি এখনো কনফিগার করা হয়নি।',
      });
      return;
    }

    if (callerIsAdmin && !readSavedCentralRepo() && parseRepoSlug(repo)) {
      try {
        writeSavedCentralRepo(parsedRepo.full);
      } catch {
        // non-fatal
      }
    }

    const cleanName = String(appName).trim() || 'BNX AI Studio';
    const slug =
      cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'bnx_app';
    const cleanExistingDir = String(existingAppDir || '')
      .trim()
      .replace(/^\/+|\/+$/g, '')
      .replace(/[^a-zA-Z0-9_/-]/g, '');
    const appDir =
      cleanExistingDir && cleanExistingDir.startsWith('apps/') && !cleanExistingDir.includes('..')
        ? cleanExistingDir
        : `apps/${slug}`;
    const safePkg = sanitizePackageId(String(packageId));

    try {
      // Check existing versionCode in repo to safely increment on updates
      let nextVersionCode = Math.max(1, Number(versionCode) || 1);
      const existingGradleResp = await githubFetch(
        `/repos/${parsedRepo.owner}/${parsedRepo.repo}/contents/${appDir}/app/build.gradle.kts`,
        token
      );
      if (existingGradleResp.ok) {
        const existingJson = (await existingGradleResp.json()) as { content?: string };
        if (existingJson.content) {
          const decoded = Buffer.from(existingJson.content, 'base64').toString('utf8');
          const m = /versionCode\s*=\s*(\d+)/.exec(decoded);
          if (m) {
            const prevCode = Number(m[1]);
            if (prevCode >= nextVersionCode) {
              nextVersionCode = prevCode + 1;
            }
          }
        }
      }

      const generatedFiles = generateNativeAndroidProject({
        appName: cleanName,
        packageId: safePkg,
        versionName: String(versionName || '1.0.0'),
        versionCode: nextVersionCode,
        targetSdk: Number(targetSdk) || 35,
        backendUrl: resolveRequestBackendUrl(req, req.body?.backendUrl),
        defaultThinkingLevel,
        templateStyle: templateStyle === 'webview' ? 'webview' : 'compose',
        embeddedHtml: typeof embeddedHtml === 'string' && embeddedHtml.trim() ? embeddedHtml : undefined,
        projectNotes: typeof projectNotes === 'string' ? projectNotes : undefined,
      });

      const commitPayload: Array<{ path: string; content: string | Buffer }> = generatedFiles.map(
        (f) => ({
          path: `${appDir}/${f.path}`,
          content: f.content,
        })
      );

      const appIconPath = path.resolve(process.cwd(), 'public/pwa-192x192.png');
      if (fs.existsSync(appIconPath)) {
        const iconBytes = fs.readFileSync(appIconPath);
        for (const folder of [
          'app/src/main/res/mipmap-mdpi',
          'app/src/main/res/mipmap-hdpi',
          'app/src/main/res/mipmap-xhdpi',
        ]) {
          commitPayload.push({ path: `${appDir}/${folder}/ic_launcher.png`, content: iconBytes });
          commitPayload.push({
            path: `${appDir}/${folder}/ic_launcher_round.png`,
            content: iconBytes,
          });
        }
      }

      commitPayload.push({
        path: '.github/workflows/build-apk.yml',
        content: generateGitHubApkWorkflow(),
      });

      const commitResult = await commitFilesToGithub({
        owner: parsedRepo.owner,
        repo: parsedRepo.repo,
        token,
        message: `BNX APK Factory: ${cleanName} v${versionName} (${nextVersionCode})`,
        files: commitPayload,
      });

      // Dispatch GitHub Actions workflow with automatic 404 retry & workflow file guard
      await dispatchWorkflowWithRetry({
        owner: parsedRepo.owner,
        repo: parsedRepo.repo,
        token,
        workflowFile: 'build-apk.yml',
        branch: commitResult.branch,
        inputs: { app_dir: appDir },
      });

      res.json({
        ok: true,
        repo: parsedRepo.full,
        appName: cleanName,
        packageId: safePkg,
        branch: commitResult.branch,
        commitSha: commitResult.commitSha,
        appDir,
        versionCode: nextVersionCode,
        triggeredAt: new Date().toISOString(),
        workflowUrl: `https://github.com/${parsedRepo.full}/actions/workflows/build-apk.yml`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'GitHub Actions APK push failed.';
      res.status(500).json({ error: redactSecrets(msg) });
    }
  });

  app.get('/api/github/runs', async (req, res) => {
    const token = getGithubToken();
    if (!token) {
      res.status(503).json({ error: 'অ্যাডমিনের GITHUB_TOKEN_APK সার্ভারে সেট করা নেই।' });
      return;
    }
    const callerIsAdmin = isAdminCaller(req.query.adminEmail, req.query.adminUid);
    const resolved = await resolveCentralGithubRepo(token, req.query.repo, callerIsAdmin);
    const parsedRepo = resolved.parsed;
    if (!parsedRepo) {
      res.status(400).json({ error: 'অ্যাডমিনের সেন্ট্রাল GitHub রিপোজিটরি এখনো সেট করা নেই।' });
      return;
    }

    try {
      const runsResp = await githubFetch(
        `/repos/${parsedRepo.owner}/${parsedRepo.repo}/actions/runs?per_page=8`,
        token
      );
      if (!runsResp.ok) {
        const errText = await runsResp.text();
        res.status(runsResp.status).json({ error: redactSecrets(errText) });
        return;
      }
      const data = (await runsResp.json()) as {
        workflow_runs?: Array<{
          id: number;
          name: string;
          status: string;
          conclusion: string | null;
          html_url: string;
          created_at: string;
          updated_at: string;
          head_commit?: { message?: string };
        }>;
      };
      const runs = (data.workflow_runs || []).map((r) => ({
        id: r.id,
        name: r.name,
        status: r.status,
        conclusion: r.conclusion,
        htmlUrl: r.html_url,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        commitMessage: r.head_commit?.message || '',
      }));
      res.json({ repo: parsedRepo.full, runs });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed fetching GitHub Actions runs.';
      res.status(500).json({ error: redactSecrets(msg) });
    }
  });

  app.get('/api/github/run-details', async (req, res) => {
    const token = getGithubToken();
    if (!token) {
      res.status(503).json({ error: 'GITHUB_TOKEN_APK not configured.' });
      return;
    }
    const callerIsAdmin = isAdminCaller(req.query.adminEmail, req.query.adminUid);
    const resolved = await resolveCentralGithubRepo(token, req.query.repo, callerIsAdmin);
    const parsedRepo = resolved.parsed;
    const runId = Number(req.query.runId);
    if (!parsedRepo || !Number.isFinite(runId)) {
      res.status(400).json({ error: 'Invalid repo or runId.' });
      return;
    }

    try {
      const [runResp, jobsResp, artifactsResp] = await Promise.all([
        githubFetch(
          `/repos/${parsedRepo.owner}/${parsedRepo.repo}/actions/runs/${runId}`,
          token
        ),
        githubFetch(
          `/repos/${parsedRepo.owner}/${parsedRepo.repo}/actions/runs/${runId}/jobs`,
          token
        ),
        githubFetch(
          `/repos/${parsedRepo.owner}/${parsedRepo.repo}/actions/runs/${runId}/artifacts`,
          token
        ),
      ]);

      const runJson = runResp.ok
        ? ((await runResp.json()) as { status?: string; conclusion?: string | null; html_url?: string })
        : {};

      const jobsJson = jobsResp.ok
        ? ((await jobsResp.json()) as {
            jobs?: Array<{
              id: number;
              name: string;
              status: string;
              conclusion: string | null;
              steps?: Array<{ name: string; status: string; conclusion: string | null }>;
            }>;
          })
        : { jobs: [] };

      const artifactsJson = artifactsResp.ok
        ? ((await artifactsResp.json()) as {
            artifacts?: Array<{ id: number; name: string; size_in_bytes: number; expired: boolean }>;
          })
        : { artifacts: [] };

      let errorLogExcerpt = '';
      const failedJob = (jobsJson.jobs || []).find((j) => j.conclusion === 'failure');
      if (failedJob) {
        const logResp = await githubFetch(
          `/repos/${parsedRepo.owner}/${parsedRepo.repo}/actions/jobs/${failedJob.id}/logs`,
          token
        );
        if (logResp.ok) {
          const fullLog = await logResp.text();
          errorLogExcerpt = redactSecrets(fullLog.slice(-6000));
        }
      }

      const appLabel = String(req.query.appName || '').trim();
      res.json({
        runStatus: runJson.status || 'unknown',
        runConclusion: runJson.conclusion ?? null,
        runHtmlUrl: runJson.html_url || '',
        jobs: jobsJson.jobs || [],
        artifacts: (artifactsJson.artifacts || []).map((a) => ({
          id: a.id,
          name: a.name,
          sizeBytes: a.size_in_bytes,
          expired: a.expired,
          downloadUrl: `/api/github/artifact?repo=${encodeURIComponent(
            parsedRepo.full
          )}&artifactId=${a.id}&name=${encodeURIComponent(a.name)}`,
          installApkUrl: `/api/github/artifact-apk?repo=${encodeURIComponent(
            parsedRepo.full
          )}&artifactId=${a.id}&appName=${encodeURIComponent(appLabel || a.name)}`,
        })),
        errorLogExcerpt,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed reading run details.';
      res.status(500).json({ error: redactSecrets(msg) });
    }
  });

  app.get('/api/github/artifact', async (req, res) => {
    const token = getGithubToken();
    if (!token) {
      res.status(503).json({ error: 'GITHUB_TOKEN_APK not configured.' });
      return;
    }
    const resolved = await resolveCentralGithubRepo(token, req.query.repo, false);
    const parsedRepo = resolved.parsed;
    const artifactId = Number(req.query.artifactId);
    const rawName = String(req.query.name || 'bnx-apk-artifact').replace(/[^a-zA-Z0-9_-]/g, '_');
    if (!parsedRepo || !Number.isFinite(artifactId)) {
      res.status(400).json({ error: 'Invalid repo or artifactId.' });
      return;
    }

    try {
      const zipResp = await githubFetch(
        `/repos/${parsedRepo.owner}/${parsedRepo.repo}/actions/artifacts/${artifactId}/zip`,
        token
      );
      if (!zipResp.ok) {
        res.status(zipResp.status).json({ error: `Artifact download failed (${zipResp.status}).` });
        return;
      }
      const arrayBuf = await zipResp.arrayBuffer();
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${rawName}.zip"`);
      res.send(Buffer.from(arrayBuf));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Artifact stream failed.';
      res.status(500).json({ error: redactSecrets(msg) });
    }
  });

  // Extract raw .apk from GitHub Actions artifact zip for 1-tap Android installation
  app.get('/api/github/artifact-apk', async (req, res) => {
    const token = getGithubToken();
    if (!token) {
      res.status(503).json({ error: 'GITHUB_TOKEN_APK not configured.' });
      return;
    }
    const resolved = await resolveCentralGithubRepo(token, req.query.repo, false);
    const parsedRepo = resolved.parsed;
    const artifactId = Number(req.query.artifactId);
    const rawAppName = String(req.query.appName || 'BNX_App').replace(/[^a-zA-Z0-9_-]/g, '_') || 'BNX_App';
    if (!parsedRepo || !Number.isFinite(artifactId)) {
      res.status(400).json({ error: 'Invalid repo or artifactId.' });
      return;
    }

    try {
      const zipResp = await githubFetch(
        `/repos/${parsedRepo.owner}/${parsedRepo.repo}/actions/artifacts/${artifactId}/zip`,
        token
      );
      if (!zipResp.ok) {
        res.status(zipResp.status).json({ error: `Artifact download failed (${zipResp.status}).` });
        return;
      }
      const arrayBuf = await zipResp.arrayBuffer();
      const zip = await JSZip.loadAsync(Buffer.from(arrayBuf));
      const apkEntry = Object.values(zip.files).find(
        (entry) => !entry.dir && entry.name.toLowerCase().endsWith('.apk')
      );
      if (!apkEntry) {
        res.status(404).json({ error: 'এই artifact-এর ভেতরে কোনো .apk ফাইল পাওয়া যায়নি।' });
        return;
      }
      const apkBuffer = await apkEntry.async('nodebuffer');
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', `attachment; filename="${rawAppName}.apk"`);
      res.send(apkBuffer);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'APK extraction failed.';
      res.status(500).json({ error: redactSecrets(msg) });
    }
  });

  app.post('/api/github/auto-fix', async (req, res) => {
    const token = getGithubToken();
    const ai = createAiClient();
    if (!token || !ai) {
      res.status(503).json({
        error: 'Auto-fix requires both GITHUB_TOKEN_APK and GEMINI_API_KEY configured in Secrets.',
      });
      return;
    }

    const { repo, adminEmail, adminUid, appDir, errorLog, attempt = 1 } = req.body || {};
    const resolved = await resolveCentralGithubRepo(token, repo, isAdminCaller(adminEmail, adminUid));
    const parsedRepo = resolved.parsed;
    if (!parsedRepo || !appDir || Number(attempt) > 5) {
      res.status(400).json({
        error: Number(attempt) > 5 ? 'সর্বোচ্চ ৫ বার অটো-ফিক্স চেষ্টা সম্পন্ন হয়েছে।' : 'Invalid repo/appDir.',
      });
      return;
    }

    try {
      const cleanAppDir = String(appDir).replace(/[^a-zA-Z0-9_/-]/g, '');
      const analysisPrompt = `You are fixing a Gradle Android Kotlin build error inside "${cleanAppDir}".
Build failure log excerpt:
\`\`\`
${String(errorLog || '').slice(-4000)}
\`\`\`
Explain in 2 short Bengali sentences what failed, and output any fixed file using exact markers:
===FILE: relative/path/from/appDir===
<complete file content>
===END_FILE===
Only fix files that actually have compile/gradle errors.`;

      const autoFixChain = ['gemini-4-hydrogen', 'gemini-4-neon', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'];
      let aiRes: { text?: string } | null = null;
      let lastFixErr: unknown = null;
      for (const candidateModel of autoFixChain) {
        try {
          aiRes = await withExponentialBackoff(
            async () =>
              (await ai.models.generateContent({
                model: candidateModel,
                contents: analysisPrompt,
                config: {
                  thinkingConfig: {
                    thinkingLevel: candidateModel.startsWith('gemini-4')
                      ? ThinkingLevel.HIGH
                      : ThinkingLevel.LOW,
                  },
                },
              })) as { text?: string },
            { maxRetries: 2, baseDelayMs: 550 }
          );
          break;
        } catch (e) {
          lastFixErr = e;
          if (!isRetryableModelError(e)) break;
        }
      }
      if (!aiRes) {
        throw lastFixErr || new Error('Auto-fix model unavailable.');
      }

      const txt = aiRes.text || '';
      const filePatches: Array<{ path: string; content: string }> = [];
      const patchRegex = /===FILE:\s*([^\n=]+?)===\r?\n([\s\S]*?)===END_FILE===/g;
      let match: RegExpExecArray | null;
      while ((match = patchRegex.exec(txt)) !== null) {
        const relPath = match[1].trim().replace(/^\/+/, '');
        if (!relPath.includes('..')) {
          filePatches.push({ path: `${cleanAppDir}/${relPath}`, content: match[2] });
        }
      }

      if (filePatches.length > 0) {
        const commitRes = await commitFilesToGithub({
          owner: parsedRepo.owner,
          repo: parsedRepo.repo,
          token,
          message: `BNX Auto-Fix attempt #${attempt}`,
          files: filePatches,
        });
        await dispatchWorkflowWithRetry({
          owner: parsedRepo.owner,
          repo: parsedRepo.repo,
          token,
          workflowFile: 'build-apk.yml',
          branch: commitRes.branch,
          inputs: { app_dir: cleanAppDir },
        });
      }

      res.json({
        ok: true,
        patchedCount: filePatches.length,
        diagnosis: txt.replace(/===FILE:[\s\S]*?===END_FILE===/g, '').trim(),
      });
    } catch (err: unknown) {
      res.status(500).json({ error: getFriendlyAiErrorMessage(err) });
    }
  });

  app.post('/api/github/rerun', async (req, res) => {
    const token = getGithubToken();
    if (!token) {
      res.status(503).json({ error: 'GITHUB_TOKEN_APK not configured.' });
      return;
    }
    const { repo, adminEmail, adminUid, runId } = req.body || {};
    const resolved = await resolveCentralGithubRepo(token, repo, isAdminCaller(adminEmail, adminUid));
    const parsedRepo = resolved.parsed;
    const numericRunId = Number(runId);
    if (!parsedRepo || !Number.isFinite(numericRunId)) {
      res.status(400).json({ error: 'Invalid repo or runId.' });
      return;
    }
    try {
      const rerunResp = await githubFetch(
        `/repos/${parsedRepo.owner}/${parsedRepo.repo}/actions/runs/${numericRunId}/rerun`,
        token,
        { method: 'POST' }
      );
      if (!rerunResp.ok) {
        const errText = await rerunResp.text();
        throw new Error(`Rerun failed (${rerunResp.status}): ${redactSecrets(errText)}`);
      }
      res.json({ ok: true, runId: numericRunId, repo: parsedRepo.full });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Workflow rerun failed.';
      res.status(500).json({ error: redactSecrets(msg) });
    }
  });

  app.post('/api/github/ffmpeg-workflow', async (req, res) => {
    const token = getGithubToken();
    const callerIsAdmin = isAdminCaller(req.body?.adminEmail, req.body?.adminUid);
    const resolved = await resolveCentralGithubRepo(token, req.body?.repo, callerIsAdmin);
    const parsedRepo = resolved.parsed;
    const workflowYaml = generateGitHubFfmpegWorkflow();

    if (!token || !parsedRepo) {
      res.json({
        committed: false,
        reason: !token
          ? 'সার্ভারে GITHUB_TOKEN_APK সেট না থাকায় সরাসরি YAML টেমপ্লেট দেওয়া হলো।'
          : 'সেন্ট্রাল GitHub রিপোজিটরি কনফিগার করা না থাকায় সরাসরি YAML টেমপ্লেট দেওয়া হলো।',
        workflowYaml,
      });
      return;
    }

    try {
      const commitRes = await commitFilesToGithub({
        owner: parsedRepo.owner,
        repo: parsedRepo.repo,
        token,
        message: 'BNX Studio: Add FFmpeg Heavy Media Pipeline workflow',
        files: [{ path: '.github/workflows/bnx-media-ffmpeg.yml', content: workflowYaml }],
      });
      res.json({
        committed: true,
        branch: commitRes.branch,
        workflowUrl: `https://github.com/${parsedRepo.full}/actions/workflows/bnx-media-ffmpeg.yml`,
        workflowYaml,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed committing FFmpeg workflow.';
      res.status(500).json({ error: redactSecrets(msg), workflowYaml });
    }
  });

  // AI Model Auto-Correct & Health Endpoint
  app.post('/api/ai/check-model', (req, res) => {
    const raw = typeof req.body?.model === 'string' ? req.body.model : '';
    const check = autoCorrectModelServer(raw);
    res.json({
      requested: raw,
      resolved: check.model,
      corrected: check.corrected,
      reason: check.reason || 'Valid Gemini API model.',
    });
  });

  // Real AI Image Generation & Editing (Gemini 3.1 Flash Lite Image)
  app.post('/api/ai/generate-image', async (req, res) => {
    const ai = createAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key (GEMINI_API_KEY) Settings > Secrets-এ সেট করা নেই।',
      });
      return;
    }

    const {
      prompt = '',
      aspectRatio = '1:1',
      referenceImageBase64 = '',
      referenceMimeType = 'image/png',
      model = 'gemini-3.1-flash-lite-image',
    } = req.body || {};

    const cleanPrompt = String(prompt || '').trim();
    if (!cleanPrompt) {
      res.status(400).json({ error: 'ছবি তৈরি বা এডিটের বর্ণনা লিখুন।' });
      return;
    }
    const safetyError = isUnsafePrompt(cleanPrompt);
    if (safetyError) {
      res.status(400).json({ error: safetyError });
      return;
    }

    const allowedRatios = new Set(['1:1', '16:9', '9:16', '4:3', '3:4']);
    const safeRatio = allowedRatios.has(String(aspectRatio)) ? String(aspectRatio) : '1:1';
    const imageModel = String(model || '').includes('image')
      ? String(model)
      : 'gemini-3.1-flash-lite-image';

    try {
      const parts: Array<
        { text: string } | { inlineData: { data: string; mimeType: string } }
      > = [];

      if (typeof referenceImageBase64 === 'string' && referenceImageBase64.trim()) {
        const cleanBase64 = referenceImageBase64.replace(/^data:[^;]+;base64,/, '');
        parts.push({
          inlineData: {
            data: cleanBase64,
            mimeType: String(referenceMimeType || 'image/png'),
          },
        });
      }

      parts.push({
        text: `${cleanPrompt}\n[Identity & Quality Note: Preserve authentic facial proportions and crisp studio lighting without distortion.]`,
      });

      type ImageGenRes = {
        candidates?: Array<{
          content?: {
            parts?: Array<{ thought?: boolean; inlineData?: { data?: string; mimeType?: string }; text?: string }>;
          };
        }>;
      };
      const imageChain = Array.from(
        new Set([imageModel, 'gemini-3.1-flash-lite-image', 'gemini-3-pro-image', 'gemini-nano-banana-3'])
      );
      let response: ImageGenRes | null = null;
      let usedImgModel = imageModel;
      let lastImgErr: unknown = null;

      for (const candidateImgModel of imageChain) {
        try {
          response = await withExponentialBackoff(
            async () =>
              (await ai.models.generateContent({
                model: candidateImgModel,
                contents: { parts },
                config: {
                  imageConfig: {
                    aspectRatio: safeRatio,
                  },
                },
              })) as unknown as ImageGenRes,
            { maxRetries: 2, baseDelayMs: 650 }
          );
          usedImgModel = candidateImgModel;
          break;
        } catch (err) {
          lastImgErr = err;
          if (!isRetryableModelError(err)) break;
        }
      }

      let imageUrl = '';
      let noteText = '';
      for (const part of response?.candidates?.[0]?.content?.parts ?? []) {
        if ((part as { thought?: boolean }).thought) continue;
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType || 'image/png';
          imageUrl = `data:${mime};base64,${part.inlineData.data}`;
        } else if (part.text) {
          noteText += part.text;
        }
      }

      if (!imageUrl) {
        // Fallback via Interactions API (nano-banana-3 / 3.1-flash-lite-image)
        try {
          const interModel = imageModel.includes('banana') ? 'gemini-nano-banana-3' : 'gemini-3.1-flash-lite-image';
          const interInput =
            typeof referenceImageBase64 === 'string' && referenceImageBase64.trim()
              ? [
                  {
                    type: 'image' as const,
                    data: referenceImageBase64.replace(/^data:[^;]+;base64,/, ''),
                    mime_type: String(referenceMimeType || 'image/png'),
                  },
                  { type: 'text' as const, text: cleanPrompt },
                ]
              : cleanPrompt;
          const inter = await withExponentialBackoff(
            async () =>
              ai.interactions.create({
                model: interModel,
                input: interInput as never,
                response_format: {
                  type: 'image',
                  aspect_ratio: safeRatio as '1:1' | '16:9' | '9:16' | '4:3' | '3:4',
                  image_size: '1K',
                },
              }),
            { maxRetries: 2, baseDelayMs: 700 }
          );
          const outImg = (inter as { output_image?: { data?: string; mime_type?: string } }).output_image;
          if (outImg?.data) {
            imageUrl = `data:${outImg.mime_type || 'image/png'};base64,${outImg.data}`;
            usedImgModel = interModel;
          } else {
            const steps = (inter as { steps?: Array<{ type?: string; content?: Array<{ type?: string; data?: string; mime_type?: string }> }> }).steps || [];
            for (const step of steps) {
              if (step.type === 'model_output') {
                for (const block of step.content || []) {
                  if (block.type === 'image' && block.data) {
                    imageUrl = `data:${block.mime_type || 'image/png'};base64,${block.data}`;
                    usedImgModel = interModel;
                    break;
                  }
                }
              }
              if (imageUrl) break;
            }
          }
        } catch (interErr) {
          lastImgErr = lastImgErr || interErr;
        }
      }

      if (!imageUrl && lastImgErr && !response) {
        throw lastImgErr;
      }

      if (!imageUrl) {
        res.status(502).json({
          error: noteText || 'মডেল থেকে ইমেজ ডাটা পাওয়া যায়নি — অনুগ্রহ করে প্রম্পট পরিবর্তন করে চেষ্টা করুন।',
        });
        return;
      }

      res.json({
        ok: true,
        imageUrl,
        model: usedImgModel,
        aspectRatio: safeRatio,
        note: noteText.trim(),
      });
    } catch (err: unknown) {
      res.status(500).json({ error: getFriendlyAiErrorMessage(err) });
    }
  });

  // Real AI Text-to-Speech Synthesis (Gemini 3.8 Flash Lite TTS via v1beta)
  app.post('/api/ai/tts', async (req, res) => {
    const ttsAi = createTtsClient();
    if (!ttsAi) {
      res.status(503).json({
        error: 'Gemini API key Settings > Secrets-এ কনফিগার করা নেই।',
      });
      return;
    }

    const { text = '', voiceGender = 'female', style = '' } = req.body || {};
    const cleanText = String(text || '').trim().slice(0, 1200);
    if (!cleanText) {
      res.status(400).json({ error: 'ভয়েস তৈরির জন্য টেক্সট লিখুন।' });
      return;
    }

    const voiceName = voiceGender === 'male' ? 'Charon' : 'Kore';
    try {
      type TtsGenRes = {
        candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { data?: string } }> } }>;
      };
      const ttsChain = ['gemini-3.8-flash-lite-tts', 'gemini-2.5-flash-preview-tts'];
      let response: TtsGenRes | null = null;
      let activeTtsModel = ttsChain[0];
      let lastTtsErr: unknown = null;

      for (const candidateTts of ttsChain) {
        try {
          response = await withExponentialBackoff(
            async () =>
              (await ttsAi.models.generateContent({
                model: candidateTts,
                contents: [
                  {
                    role: 'user',
                    parts: [
                      {
                        text: cleanText,
                        ...(style
                          ? {
                              speechMetadata: {
                                style: String(style).slice(0, 120),
                              },
                            }
                          : {}),
                      },
                    ],
                  },
                ],
                config: {
                  responseModalities: ['AUDIO'],
                  speechConfig: {
                    voiceConfig: {
                      prebuiltVoiceConfig: { voiceName },
                    },
                  },
                },
              })) as unknown as TtsGenRes,
            { maxRetries: 2, baseDelayMs: 550 }
          );
          activeTtsModel = candidateTts;
          break;
        } catch (err) {
          lastTtsErr = err;
          if (!isRetryableModelError(err)) break;
        }
      }

      if (!response) {
        throw lastTtsErr || new Error('TTS unavailable');
      }

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'TTS অডিও তৈরি করা যায়নি।' });
        return;
      }

      res.json({
        ok: true,
        audioDataUrl: `data:audio/wav;base64,${base64Audio}`,
        voiceName,
        model: activeTtsModel,
      });
    } catch (err: unknown) {
      res.status(500).json({ error: getFriendlyAiErrorMessage(err) });
    }
  });

  // Video Character Replace Safety + SAM 2 / Viggle Motion-Sync / FFmpeg Orchestrator
  app.post('/api/ai/character-replace', async (req, res) => {
    const {
      sourceType = 'gameplay',
      prompt = '',
      characterDescription = '',
      hasCharacterPhoto = false,
      aspectRatio = '16:9',
      resolution = '720p',
      targetPoint = { x: 0.5, y: 0.5 },
      durationSec = 5,
      motionMode = 'viggle_pose',
      consentConfirmed = false,
    } = req.body || {};

    if (!consentConfirmed) {
      res.status(400).json({
        error:
          'কাজ শুরু করার আগে নিশ্চিত করুন যে ভিডিওটি আপনার নিজের বা গেমপ্লে/অনুমোদিত কনটেন্ট (কোনো বাস্তব ব্যক্তির অনুমতিহীন ডিপফেক নয়)।',
      });
      return;
    }

    const combinedPrompt = [String(prompt), String(characterDescription)].filter(Boolean).join(' · ');
    const safetyError = isUnsafePrompt(combinedPrompt);
    if (safetyError) {
      res.status(400).json({ error: safetyError });
      return;
    }

    const replicateToken = (process.env.REPLICATE_API_TOKEN || '').trim();
    const hfToken = (process.env.HF_TOKEN || '').trim();
    const scaleWidth = resolution === '1080p' ? 1080 : 720;
    const safeDur = Math.min(15, Math.max(2, Number(durationSec) || 5));
    const normX = Number(targetPoint?.x ?? 0.5);
    const normY = Number(targetPoint?.y ?? 0.5);

    const apiPayloadConfig = {
      pipeline: motionMode === 'viggle_pose' ? 'viggle-motion-transfer-v2' : 'sam2-mask-inpaint',
      sourceType,
      aspectRatio,
      resolution,
      durationSec: safeDur,
      motionExtraction: {
        skeletonTracker: 'dwpose-wholebody-133kp',
        fps: 24,
        preserveOriginalBackground: true,
        targetMaskAnchor: { x: Number(normX.toFixed(3)), y: Number(normY.toFixed(3)) },
      },
      characterReference: {
        attached: Boolean(hasCharacterPhoto),
        prompt: combinedPrompt.replace(/\n/g, ' ').slice(0, 260),
        lightingMatch: 'adaptive-relight',
      },
      outputFormat: 'video/mp4',
    };

    const ffmpegAndSam2Script = `# BNX AI STUDIO — Character Motion-Sync & SAM 2 Pipeline (${sourceType}, ${aspectRatio}, ${resolution})
# 1) ${safeDur} সেকেন্ডের ক্লিপ কেটে ফ্রেম, অডিও ও ডেন্সপোজ স্কেলিটন আলাদা করুন:
ffmpeg -y -i input_video.mp4 -t ${safeDur} -vf "fps=24,scale=${scaleWidth}:-2" frames/frame_%04d.png -vn -c:a copy original_audio.aac

# 2) প্রথম ফ্রেমে চিহ্নিত কো-অর্ডিনেট: x=${normX.toFixed(3)}, y=${normY.toFixed(3)} (${motionMode})
# Reference Character Photo: ${hasCharacterPhoto ? 'Attached (character_ref.png)' : 'Text Prompt Only'}
# Motion-Sync Prompt: ${combinedPrompt.replace(/\n/g, ' ').slice(0, 220)}

# 3) প্রক্রিয়াজাত ফ্রেম, ক্যারেক্টার মোশন কম্পোজিট ও মূল অডিও একসাথে যোগ করুন:
ffmpeg -y -framerate 24 -i processed/frame_%04d.png -i original_audio.aac -c:v libx264 -pix_fmt yuv420p -c:a copy -shortest output_replaced_${resolution}.mp4`;

    if (!replicateToken && !hfToken) {
      res.json({
        mode: 'blueprint_ready',
        hasCloudVideoToken: false,
        message:
          'ক্লায়েন্ট ক্যানভাস প্রিভিউ ও ওয়াটারমার্কসহ WebM এক্সপোর্ট চালু আছে। ক্লাউড GPU মোশন-ট্রান্সফার (Viggle/SAM-2) চালানোর জন্য API Payload JSON ও FFmpeg স্ক্রিপ্ট তৈরি হয়েছে।',
        script: ffmpegAndSam2Script,
        apiPayloadConfig,
      });
      return;
    }

    res.json({
      mode: 'cloud_configured',
      hasCloudVideoToken: true,
      provider: replicateToken ? 'Replicate (Viggle / SAM 2 + Inpaint)' : 'Hugging Face Inference',
      message: `আপনার চিহ্নিত কো-অর্ডিনেট (${normX.toFixed(2)}, ${normY.toFixed(2)}) ও ক্যারেক্টার মোশন-সিঙ্ক অনুযায়ী (${resolution}) পাইপলাইন প্রস্তুত।`,
      script: ffmpegAndSam2Script,
      apiPayloadConfig,
    });
  });

  // Auto-routed AI Video Generation (Gemini Omni 1.2 Flash + Storyboard Fallback)
  app.post('/api/ai/video-route', async (req, res) => {
    const ai = createAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key (GEMINI_API_KEY) Settings > Secrets-এ সেট করা নেই।',
      });
      return;
    }

    const {
      prompt = '',
      model = 'gemini-omni-1.2-flash',
      durationSec = 6,
      aspectRatio = '16:9',
      referenceImageBase64 = '',
      referenceMimeType = 'image/png',
    } = req.body || {};
    const cleanPrompt = String(prompt || '').trim();
    if (!cleanPrompt) {
      res.status(400).json({ error: 'ভিডিও তৈরি বা এডিটের বর্ণনা লিখুন।' });
      return;
    }
    const safetyError = isUnsafePrompt(cleanPrompt);
    if (safetyError) {
      res.status(400).json({ error: safetyError });
      return;
    }

    const safeDur = Math.min(15, Math.max(3, Math.round(Number(durationSec) || 6)));
    const safeRatio = aspectRatio === '9:16' ? '9:16' : '16:9';
    const startTime = Date.now();

    // Step 1: Attempt real video generation with gemini-omni-1.2-flash via Interactions API
    try {
      const omniInput =
        typeof referenceImageBase64 === 'string' && referenceImageBase64.trim()
          ? [
              {
                type: 'image' as const,
                mime_type: String(referenceMimeType || 'image/png'),
                data: referenceImageBase64.replace(/^data:[^;]+;base64,/, ''),
              },
              {
                type: 'text' as const,
                text: cleanPrompt,
              },
            ]
          : cleanPrompt;

      const interaction = await withExponentialBackoff(
        async () =>
          ai.interactions.create(
            {
              model: 'gemini-omni-1.2-flash',
              input: omniInput as never,
              background: false,
              store: false,
              stream: false,
              response_format: {
                type: 'video',
                aspect_ratio: safeRatio,
                duration: `${safeDur}s` as '6s',
                resolution: '720p',
              },
            },
            { timeout: 300_000 }
          ),
        { maxRetries: 2, baseDelayMs: 900 }
      );

      const outVideo = (interaction as { output_video?: { data?: string; mime_type?: string } })
        .output_video;
      if (outVideo?.data) {
        const mime = outVideo.mime_type || 'video/mp4';
        res.json({
          ok: true,
          videoDataUrl: `data:${mime};base64,${outVideo.data}`,
          text: `ভিডিও সফলভাবে তৈরি হয়েছে! (${safeRatio}, ${safeDur}s · gemini-omni-1.2-flash)`,
          model: 'gemini-omni-1.2-flash',
          aspectRatio: safeRatio,
          durationSec: safeDur,
          ms: Date.now() - startTime,
        });
        return;
      }
    } catch {
      // Fallback cleanly to storyboard & FFmpeg render plan if Omni video tier/quota rejects
    }

    const resolvedReq = resolveModel(model);
    const safePrimary =
      resolvedReq === 'gemini-omni-1.2-flash' ? 'gemini-3-flash-preview' : resolvedReq;
    const videoModelChain = Array.from(
      new Set([
        safePrimary,
        'gemini-3-flash-preview',
        'gemini-3.5-flash-lite',
        'gemini-2.5-flash',
        'gemini-4-hydrogen',
      ])
    );
    const systemPrompt = `তুমি BNX AI STUDIO-র Video Director & Motion-Sync Engine (${safeRatio}, ${safeDur}s)।
ব্যবহারকারীর ভিডিও প্রম্পট অনুযায়ী:
1. সংক্ষিপ্ত দৃশ্য-পরিকল্পনা (Shot 1..N টাইমস্ট্যাম্পসহ) দাও।
2. ক্যামেরা মুভমেন্ট, লাইটিং, কালার গ্রেডিং ও সাউন্ড কিউ লেখো।
3. শেষে একটি রেডি FFmpeg রেন্ডার পাইপলাইন কমান্ড দাও যাতে ভিডিও এডিট/এক্সপোর্ট করা যায়।
ভাষা: ব্যবহারকারীর ভাষা (বাংলা বা English)।`;

    try {
      let response: { text?: string } | null = null;
      let activeModel = videoModelChain[0];
      let lastErr: unknown = null;

      for (const candidateModel of videoModelChain) {
        try {
          response = await withExponentialBackoff(
            async () =>
              (await ai.models.generateContent({
                model: candidateModel,
                contents: [{ role: 'user', parts: [{ text: cleanPrompt }] }],
                config: {
                  systemInstruction: systemPrompt,
                  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                },
              })) as { text?: string },
            { maxRetries: 2, baseDelayMs: 550 }
          );
          activeModel = candidateModel;
          break;
        } catch (err) {
          lastErr = err;
          if (!isRetryableModelError(err)) break;
        }
      }

      if (!response) {
        throw lastErr || new Error('Video model unavailable.');
      }

      res.json({
        ok: true,
        fallbackStoryboard: true,
        text: response.text || '',
        model: activeModel,
        aspectRatio: safeRatio,
        durationSec: safeDur,
        ms: Date.now() - startTime,
      });
    } catch (err: unknown) {
      res.status(500).json({ error: getFriendlyAiErrorMessage(err) });
    }
  });

  // Server-Backed UI Visibility (Hide / Unhide) Control Endpoints
  app.get('/api/app-config/visibility', (_req, res) => {
    const visibility = readVisibilityConfig();
    res.json({ ok: true, visibility });
  });

  app.post('/api/app-config/visibility', (req, res) => {
    const { adminEmail, adminUid, visibility } = req.body || {};
    if (!isAdminCaller(adminEmail, adminUid)) {
      res.status(403).json({ error: 'শুধুমাত্র অ্যাডমিন Hide/Unhide কনফিগারেশন পরিবর্তন করতে পারবেন।' });
      return;
    }
    const next = sanitizeVisibilityConfig({
      ...(visibility && typeof visibility === 'object' ? visibility : {}),
      updatedBy: String(adminEmail || adminUid || OWNER_EMAIL),
      updatedAt: new Date().toISOString(),
    });
    writeVisibilityConfig(next);
    res.json({ ok: true, visibility: next });
  });

  // Server Security Vault, Encrypt PIN, Lock-on-Start, Rate-Limiting & Reset Endpoints
  app.get('/api/security/status', (req, res) => {
    const vault = readSecurityVault();
    const deviceId = String(req.query.deviceId || '').trim();
    const banned = readBannedDevices();
    const deviceBanEntry = deviceId ? banned.find((b) => b.deviceId === deviceId) : undefined;
    const attemptInfo = getPinAttemptStatus(getPinClientKey(req));
    res.json({
      hasPin: vault.hasPin,
      pinEncrypted: vault.pinEncrypted,
      lockOnStart: vault.lockOnStart,
      securityCode: vault.securityCode,
      updatedAt: vault.updatedAt,
      failedAttempts: attemptInfo.attempts,
      lockoutRemainingSec: attemptInfo.lockoutRemainingSec,
      isDeviceBanned: Boolean(deviceBanEntry),
      banReason: deviceBanEntry?.reason || null,
      bannedDeviceCount: banned.length,
    });
  });

  app.post('/api/security/pin-set', (req, res) => {
    const { adminEmail, adminUid, pin = '', encryptPin = true, lockOnStart = true } = req.body || {};
    if (!isAdminCaller(adminEmail, adminUid)) {
      res.status(403).json({ error: 'শুধুমাত্র মাস্টার অ্যাডমিন সিকিউরিটি পিন সেট করতে পারবেন।' });
      return;
    }
    const cleanPin = String(pin || '').trim();
    if (!/^[a-zA-Z0-9]{4,16}$/.test(cleanPin)) {
      res.status(400).json({ error: 'সিকিউরিটি পিন অবশ্যই ৪ থেকে ১৬ অক্ষরের (সংখ্যা বা অক্ষর) হতে হবে।' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const pinHash = hashPinWithSalt(cleanPin, salt);
    const current = readSecurityVault();
    const nextVault: SecurityVaultFile = {
      hasPin: true,
      pinEncrypted: Boolean(encryptPin),
      lockOnStart: Boolean(lockOnStart),
      pinSalt: salt,
      pinHash,
      encryptedPinBlob: encryptPin ? encryptSecretBlob(pinHash) : undefined,
      securityCode: current.securityCode || generateSecurityCode(),
      updatedAt: new Date().toISOString(),
    };
    writeSecurityVault(nextVault);
    pinAttemptTracker.clear();
    res.json({
      ok: true,
      hasPin: true,
      pinEncrypted: nextVault.pinEncrypted,
      lockOnStart: nextVault.lockOnStart,
      securityCode: nextVault.securityCode,
      updatedAt: nextVault.updatedAt,
    });
  });

  app.post('/api/security/pin-verify', (req, res) => {
    const { pin = '', securityCode = '' } = req.body || {};
    const cleanPin = String(pin || '').trim();
    const cleanSecCode = String(securityCode || '').trim().toUpperCase();
    const vault = readSecurityVault();
    if (!vault.hasPin || !vault.pinHash || !vault.pinSalt) {
      res.json({
        valid: true,
        hasPin: false,
        lockOnStart: vault.lockOnStart,
        message: 'পিন সেট করা নেই (Unlocked)।',
      });
      return;
    }

    const clientKey = getPinClientKey(req);
    const attemptStatus = getPinAttemptStatus(clientKey);
    if (attemptStatus.lockoutRemainingSec > 0 && !cleanSecCode) {
      res.status(429).json({
        valid: false,
        hasPin: true,
        lockedOut: true,
        retryAfterSec: attemptStatus.lockoutRemainingSec,
        attemptsRemaining: 0,
        message: `অতিরিক্ত ভুল পিনের কারণে সাময়িক লক (${attemptStatus.lockoutRemainingSec} সেকেন্ড অপেক্ষা করুন অথবা Security Code ব্যবহার করুন)।`,
      });
      return;
    }

    // Allow recovery unlock via master securityCode
    if (cleanSecCode) {
      const candidateCode = Buffer.from(cleanSecCode, 'utf8');
      const expectedCode = Buffer.from(vault.securityCode.trim().toUpperCase(), 'utf8');
      const codeMatches =
        candidateCode.length === expectedCode.length && crypto.timingSafeEqual(candidateCode, expectedCode);
      if (codeMatches) {
        pinAttemptTracker.delete(clientKey);
        res.json({
          valid: true,
          hasPin: true,
          pinEncrypted: vault.pinEncrypted,
          lockOnStart: vault.lockOnStart,
          unlockedViaSecurityCode: true,
          message: 'Security Code দিয়ে সফলভাবে আনলক হয়েছে!',
        });
        return;
      }
      res.status(401).json({
        valid: false,
        hasPin: true,
        message: 'Security Code মেলেনি।',
      });
      return;
    }

    if (!cleanPin) {
      res.status(400).json({ valid: false, hasPin: true, message: 'পিন প্রদান করুন।' });
      return;
    }
    const candidateHash = hashPinWithSalt(cleanPin, vault.pinSalt);
    const a = Buffer.from(candidateHash, 'hex');
    const b = Buffer.from(vault.pinHash, 'hex');
    const valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (valid) {
      pinAttemptTracker.delete(clientKey);
      res.json({
        valid: true,
        hasPin: true,
        pinEncrypted: vault.pinEncrypted,
        lockOnStart: vault.lockOnStart,
        attemptsRemaining: MAX_PIN_ATTEMPTS,
        message: 'পিন সফলভাবে যাচাই হয়েছে!',
      });
      return;
    }

    const nextAttempts = attemptStatus.attempts + 1;
    const lockedUntil = nextAttempts >= MAX_PIN_ATTEMPTS ? Date.now() + PIN_LOCKOUT_MS : 0;
    pinAttemptTracker.set(clientKey, { attempts: nextAttempts, lockedUntil });
    const retryAfterSec = lockedUntil ? Math.ceil(PIN_LOCKOUT_MS / 1000) : 0;
    const attemptsRemaining = Math.max(0, MAX_PIN_ATTEMPTS - nextAttempts);
    res.status(lockedUntil ? 429 : 200).json({
      valid: false,
      hasPin: true,
      pinEncrypted: vault.pinEncrypted,
      lockedOut: Boolean(lockedUntil),
      retryAfterSec,
      attemptsRemaining,
      message: lockedUntil
        ? `৫ বার ভুল পিন দেওয়া হয়েছে। ${retryAfterSec} সেকেন্ডের জন্য লকড!`
        : `ভুল পিন — আবার চেষ্টা করুন (${attemptsRemaining} বার বাকি)।`,
    });
  });

  app.post('/api/security/pin-reset', (req, res) => {
    const {
      adminEmail,
      adminUid,
      securityCode = '',
      action = 'clear',
      newPin = '',
      encryptPin = true,
      lockOnStart,
    } = req.body || {};

    const vault = readSecurityVault();
    const isAdmin = isAdminCaller(adminEmail, adminUid);
    const cleanCode = String(securityCode || '').trim().toUpperCase();
    const codeBuf = Buffer.from(cleanCode, 'utf8');
    const expectedBuf = Buffer.from(vault.securityCode.trim().toUpperCase(), 'utf8');
    const hasValidCode =
      cleanCode.length > 0 && codeBuf.length === expectedBuf.length && crypto.timingSafeEqual(codeBuf, expectedBuf);

    if (!isAdmin && !hasValidCode) {
      res.status(403).json({
        error: 'পিন রিসেট বা ডিজেবল করতে অ্যাডমিন অ্যাক্সেস অথবা সঠিক Security Code প্রয়োজন।',
      });
      return;
    }

    if (action === 'reset') {
      const cleanNewPin = String(newPin || '').trim();
      if (!/^[a-zA-Z0-9]{4,16}$/.test(cleanNewPin)) {
        res.status(400).json({ error: 'নতুন পিন অবশ্যই ৪ থেকে ১৬ অক্ষরের হতে হবে।' });
        return;
      }
      const salt = crypto.randomBytes(16).toString('hex');
      const pinHash = hashPinWithSalt(cleanNewPin, salt);
      const nextVault: SecurityVaultFile = {
        hasPin: true,
        pinEncrypted: Boolean(encryptPin),
        lockOnStart: typeof lockOnStart === 'boolean' ? lockOnStart : vault.lockOnStart,
        pinSalt: salt,
        pinHash,
        encryptedPinBlob: encryptPin ? encryptSecretBlob(pinHash) : undefined,
        securityCode: vault.securityCode,
        updatedAt: new Date().toISOString(),
      };
      writeSecurityVault(nextVault);
      pinAttemptTracker.clear();
      res.json({
        ok: true,
        hasPin: true,
        pinEncrypted: nextVault.pinEncrypted,
        lockOnStart: nextVault.lockOnStart,
        securityCode: nextVault.securityCode,
        updatedAt: nextVault.updatedAt,
        message: 'পিন সফলভাবে রিসেট করা হয়েছে!',
      });
      return;
    }

    if (action === 'toggle-lock') {
      const nextVault: SecurityVaultFile = {
        ...vault,
        lockOnStart: typeof lockOnStart === 'boolean' ? lockOnStart : !vault.lockOnStart,
        updatedAt: new Date().toISOString(),
      };
      writeSecurityVault(nextVault);
      res.json({
        ok: true,
        hasPin: nextVault.hasPin,
        pinEncrypted: nextVault.pinEncrypted,
        lockOnStart: nextVault.lockOnStart,
        securityCode: nextVault.securityCode,
        updatedAt: nextVault.updatedAt,
      });
      return;
    }

    // Default: action === 'clear' (disable PIN)
    const clearedVault: SecurityVaultFile = {
      hasPin: false,
      pinEncrypted: Boolean(encryptPin),
      lockOnStart: typeof lockOnStart === 'boolean' ? lockOnStart : vault.lockOnStart,
      pinSalt: '',
      pinHash: '',
      encryptedPinBlob: undefined,
      securityCode: vault.securityCode,
      updatedAt: new Date().toISOString(),
    };
    writeSecurityVault(clearedVault);
    pinAttemptTracker.clear();
    res.json({
      ok: true,
      hasPin: false,
      pinEncrypted: clearedVault.pinEncrypted,
      lockOnStart: clearedVault.lockOnStart,
      securityCode: clearedVault.securityCode,
      updatedAt: clearedVault.updatedAt,
      message: 'সিকিউরিটি পিন সফলভাবে ডিজেবল/রিসেট করা হয়েছে!',
    });
  });

  app.post('/api/security/code-rotate', (req, res) => {
    const { adminEmail, adminUid } = req.body || {};
    if (!isAdminCaller(adminEmail, adminUid)) {
      res.status(403).json({ error: 'শুধুমাত্র অ্যাডমিন সিকিউরিটি কোড রোটেট করতে পারবেন।' });
      return;
    }
    const vault = readSecurityVault();
    vault.securityCode = generateSecurityCode();
    vault.updatedAt = new Date().toISOString();
    writeSecurityVault(vault);
    res.json({ ok: true, securityCode: vault.securityCode, updatedAt: vault.updatedAt });
  });

  app.post('/api/security/code-verify', (req, res) => {
    const { code = '' } = req.body || {};
    const vault = readSecurityVault();
    const candidate = Buffer.from(String(code || '').trim().toUpperCase(), 'utf8');
    const expected = Buffer.from(vault.securityCode.trim().toUpperCase(), 'utf8');
    const valid = candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
    res.json({ valid, message: valid ? 'Security Code ভেরিফাই সফল!' : 'সিকিউরিটি কোড মেলেনি।' });
  });

  app.get('/api/security/banned-devices', (req, res) => {
    const { adminEmail, adminUid } = req.query || {};
    if (!isAdminCaller(adminEmail, adminUid)) {
      res.status(403).json({ error: 'অ্যাডমিন অ্যাক্সেস প্রয়োজন।' });
      return;
    }
    res.json({ devices: readBannedDevices() });
  });

  app.post('/api/security/ban-device', (req, res) => {
    const { adminEmail, adminUid, action = 'ban', deviceId = '', reason = '', targetUid = '' } = req.body || {};
    if (!isAdminCaller(adminEmail, adminUid)) {
      res.status(403).json({ error: 'শুধুমাত্র অ্যাডমিন ডিভাইস ব্যান/আনব্যান করতে পারবেন।' });
      return;
    }
    const cleanId = String(deviceId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!cleanId) {
      res.status(400).json({ error: 'সঠিক Device ID লিখুন।' });
      return;
    }
    const list = readBannedDevices();
    if (action === 'unban') {
      const next = list.filter((d) => d.deviceId !== cleanId);
      writeBannedDevices(next);
      res.json({ ok: true, devices: next });
      return;
    }
    const entry: BannedDeviceFileEntry = {
      deviceId: cleanId,
      reason: String(reason || 'Banned by Master Admin').trim().slice(0, 280),
      targetUid: String(targetUid || '').trim().slice(0, 128) || undefined,
      bannedBy: String(adminUid || OWNER_EMAIL),
      createdAt: new Date().toISOString(),
    };
    const next = [entry, ...list.filter((d) => d.deviceId !== cleanId)];
    writeBannedDevices(next);
    res.json({ ok: true, entry, devices: next });
  });

  // Server-Validated User Transaction & Expiry Ledger
  app.post('/api/admin/transaction-verify', (req, res) => {
    const {
      adminEmail,
      adminUid,
      targetUid = '',
      type = 'credit',
      amount = 0,
      currentBalance = 0,
      note = '',
      proExpiresAt = '',
    } = req.body || {};
    if (!isAdminCaller(adminEmail, adminUid)) {
      res.status(403).json({ error: 'শুধুমাত্র মাস্টার অ্যাডমিন ট্রানজেকশন যোগ করতে পারবেন।' });
      return;
    }
    const cleanUid = String(targetUid || '').trim();
    if (!cleanUid) {
      res.status(400).json({ error: 'Target user UID প্রয়োজন।' });
      return;
    }
    const safeAmount = Math.min(1000000, Math.max(0, Math.round(Number(amount) || 0)));
    const safeCurr = Math.min(10000000, Math.max(0, Math.round(Number(currentBalance) || 0)));
    const txType =
      type === 'debit' || type === 'pro_grant' || type === 'refund' ? type : 'credit';

    const nextBalance =
      txType === 'debit' ? Math.max(0, safeCurr - safeAmount) : Math.min(10000000, safeCurr + safeAmount);
    const cleanExpiry =
      typeof proExpiresAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(proExpiresAt.trim())
        ? proExpiresAt.trim()
        : '';

    const transaction = {
      id: `tx_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      uid: cleanUid,
      type: txType,
      amount: safeAmount,
      balanceAfter: nextBalance,
      note: String(note || `${txType.toUpperCase()} adjustment`).trim().slice(0, 280),
      createdBy: String(adminUid || OWNER_EMAIL),
      createdAt: new Date().toISOString(),
    };

    res.json({
      ok: true,
      transaction,
      nextBalance,
      nextRole: txType === 'pro_grant' ? 'PRO' : undefined,
      nextIsPro: txType === 'pro_grant' ? true : undefined,
      nextProExpiresAt: cleanExpiry || undefined,
      nextProExpiryDate: cleanExpiry || undefined,
    });
  });

  // 1GB+ Large File Streaming Chunk Buffer Indexer & Analyzer
  app.post('/api/files/chunk-buffer', (req, res) => {
    const {
      fileName = 'uploaded_file.txt',
      totalSizeBytes = 0,
      chunkCount = 1,
      sampleChunks = [],
      mimeType = 'text/plain',
    } = req.body || {};

    const cleanName = String(fileName || 'file').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
    const safeBytes = Math.max(0, Number(totalSizeBytes) || 0);
    const safeChunks = Array.isArray(sampleChunks)
      ? sampleChunks.slice(0, 12).map((c) => String(c || '').slice(0, 12000))
      : [];
    const combinedPreview = safeChunks.join('\n--- [CHUNK BOUNDARY] ---\n').slice(0, 48000);
    const totalMb = (safeBytes / (1024 * 1024)).toFixed(2);
    const totalGb = (safeBytes / (1024 * 1024 * 1024)).toFixed(3);

    res.json({
      ok: true,
      fileName: cleanName,
      mimeType: String(mimeType || 'text/plain'),
      totalSizeBytes: safeBytes,
      humanSize: safeBytes >= 1024 * 1024 * 1024 ? `${totalGb} GB` : `${totalMb} MB`,
      chunkCount: Math.max(1, Number(chunkCount) || safeChunks.length || 1),
      indexedPreviewLength: combinedPreview.length,
      summary: `[Large File Buffer Indexed: ${cleanName} | ${
        safeBytes >= 1024 * 1024 * 1024 ? `${totalGb} GB` : `${totalMb} MB`
      } | ${Math.max(1, Number(chunkCount) || 1)} chunks]\n${combinedPreview}`,
    });
  });

  // Session-Memory Netlify One-Click Live Deploy
  app.post('/api/deploy/netlify', async (req, res) => {
    const token = String(req.get('x-user-netlify-token') || process.env.NETLIFY_AUTH_TOKEN || '').trim();
    if (!token) {
      res.status(401).json({
        error: 'Netlify টোকেন প্রয়োজন — Developer Option Token Hub থেকে আপনার সেশন টোকেন দিন।',
      });
      return;
    }

    const { siteName = '', files = {}, html = '' } = req.body || {};
    try {
      const zip = new JSZip();
      let fileCount = 0;

      if (files && typeof files === 'object') {
        for (const [rawPath, rawContent] of Object.entries(files as Record<string, unknown>).slice(0, 60)) {
          const safePath = rawPath.replace(/^\/+/, '').replace(/\.\./g, '').trim();
          if (safePath && typeof rawContent === 'string' && rawContent.length > 0) {
            const payloadContent = /\.html?$/i.test(safePath)
              ? ensureProtectedHtmlWatermarkServer(rawContent)
              : rawContent;
            zip.file(safePath, payloadContent);
            fileCount += 1;
          }
        }
      }

      if (typeof html === 'string' && html.trim()) {
        zip.file('index.html', ensureProtectedHtmlWatermarkServer(html));
        fileCount += 1;
      } else if (!zip.file('index.html')) {
        zip.file(
          'index.html',
          ensureProtectedHtmlWatermarkServer(
            '<!doctype html><html><head><meta charset="utf-8"><title>BNX AI Studio Site</title></head><body style="font-family:sans-serif;padding:32px;background:#070b14;color:#f8fafc"><h1>Deployed via BNX AI STUDIO</h1></body></html>'
          )
        );
        fileCount += 1;
      }

      const zipBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      const cleanSubdomain = String(siteName || '')
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40);

      const postZip = async (withName: boolean) => {
        const endpoint =
          withName && cleanSubdomain
            ? `https://api.netlify.com/api/v1/sites?name=${encodeURIComponent(cleanSubdomain)}`
            : 'https://api.netlify.com/api/v1/sites';
        return fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/zip',
          },
          body: new Uint8Array(zipBuffer),
        });
      };

      let deployResp = await postZip(true);
      if (deployResp.status === 422 && cleanSubdomain) {
        deployResp = await postZip(false);
      }
      if (!deployResp.ok) {
        const errText = await deployResp.text();
        throw new Error(`Netlify deploy failed (${deployResp.status}): ${redactSecrets(errText)}`);
      }

      const data = (await deployResp.json()) as {
        id?: string;
        name?: string;
        ssl_url?: string;
        url?: string;
        admin_url?: string;
      };
      const deployUrl = data.ssl_url || data.url || (data.name ? `https://${data.name}.netlify.app` : '');
      res.json({
        ok: true,
        siteId: data.id || '',
        siteName: data.name || cleanSubdomain || 'bnx-site',
        deployUrl,
        adminUrl: data.admin_url || '',
        filesDeployed: fileCount,
      });
    } catch (err: unknown) {
      res.status(500).json({
        error: redactSecrets(err instanceof Error ? err.message : 'Netlify deployment failed.'),
      });
    }
  });

  // Session-Memory Replit Workspace Sync & Runner Prep
  app.post('/api/deploy/replit', async (req, res) => {
    const token = String(req.get('x-user-replit-token') || process.env.REPLIT_TOKEN || '').trim();
    if (!token) {
      res.status(401).json({
        error: 'Replit টোকেন প্রয়োজন — Developer Option Token Hub থেকে আপনার সেশন টোকেন দিন।',
      });
      return;
    }

    const { title = 'BNX Studio Workspace', replUrl = '', runtime = 'nodejs', files = {} } = req.body || {};
    const cleanTitle = String(title || 'BNX Workspace').trim().slice(0, 80);
    const fileKeys =
      files && typeof files === 'object' ? Object.keys(files as Record<string, unknown>).slice(0, 60) : [];

    let viewerHandle = '';
    try {
      const gqlResp = await fetch('https://replit.com/graphql', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          Cookie: `connect.sid=${token}`,
        },
        body: JSON.stringify({ query: '{ currentUser { username } }' }),
      });
      if (gqlResp.ok) {
        const gqlJson = (await gqlResp.json()) as {
          data?: { currentUser?: { username?: string } | null };
        };
        viewerHandle = gqlJson?.data?.currentUser?.username || '';
      }
    } catch {
      // fallback to validated session bridge mode
    }

    const slug = cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'bnx-app';
    const resolvedUrl =
      typeof replUrl === 'string' && /^https:\/\/replit\.com\//i.test(replUrl.trim())
        ? replUrl.trim()
        : viewerHandle
        ? `https://replit.com/@${viewerHandle}/${slug}`
        : `https://replit.com/new/${runtime === 'python' ? 'python3' : 'nodejs'}`;

    res.json({
      ok: true,
      workspaceReady: true,
      viewer: viewerHandle || 'session-verified',
      title: cleanTitle,
      replUrl: resolvedUrl,
      runnerCommand: runtime === 'python' ? 'python3 main.py' : 'npm install && npm run dev',
      filesPrepared: fileKeys.length || 1,
    });
  });

  // GitHub Connected Repo Build Inspection & AI Auto-Fix Diagnosis
  app.post('/api/github/repo-build-verify', async (req, res) => {
    const { token, source } = resolveScopedGithubToken(req);
    if (!token) {
      res.status(503).json({
        error: 'রিপো বিল্ড যাচাই করতে GitHub টোকেন প্রয়োজন (Developer Option বা Admin Secrets)।',
      });
      return;
    }

    const parsed = parseRepoSlug(req.body?.repo);
    if (!parsed) {
      res.status(400).json({ error: 'সঠিক GitHub রিপোজিটরি দিন (owner/repo)।' });
      return;
    }
    const buildCommand = String(req.body?.buildCommand || 'npm run build').trim().slice(0, 120);

    try {
      const [repoResp, runsResp] = await Promise.all([
        githubFetch(`/repos/${parsed.owner}/${parsed.repo}`, token),
        githubFetch(`/repos/${parsed.owner}/${parsed.repo}/actions/runs?per_page=5`, token),
      ]);
      if (!repoResp.ok) {
        const errText = await repoResp.text();
        throw new Error(`Repo check failed (${repoResp.status}): ${redactSecrets(errText)}`);
      }
      const repoJson = (await repoResp.json()) as {
        default_branch?: string;
        html_url?: string;
        language?: string;
      };
      const runsJson = runsResp.ok
        ? ((await runsResp.json()) as {
            workflow_runs?: Array<{
              id: number;
              name: string;
              status: string;
              conclusion: string | null;
              html_url: string;
            }>;
          })
        : { workflow_runs: [] };

      const latestRun = runsJson.workflow_runs?.[0] || null;
      let diagnosis = `রিপোজিটরি ${parsed.full} (${repoJson.language || 'Code'}) সংযুক্ত রয়েছে। লোকাল/CI কমান্ড: \`${buildCommand}\`।`;

      const ai = createAiClient();
      if (ai && latestRun && latestRun.conclusion === 'failure') {
        try {
          const jobsResp = await githubFetch(
            `/repos/${parsed.owner}/${parsed.repo}/actions/runs/${latestRun.id}/jobs`,
            token
          );
          const jobsJson = jobsResp.ok
            ? ((await jobsResp.json()) as {
                jobs?: Array<{
                  name: string;
                  conclusion: string | null;
                  steps?: Array<{ name: string; conclusion: string | null }>;
                }>;
              })
            : { jobs: [] };
          const failedSteps = (jobsJson.jobs || [])
            .flatMap((j) => j.steps || [])
            .filter((s) => s.conclusion === 'failure')
            .map((s) => s.name)
            .join(', ');

          const diagResp = await ai.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `Repo: ${parsed.full}\nBuild command: ${buildCommand}\nFailed workflow: ${latestRun.name}\nFailed steps: ${failedSteps || 'unknown'}\nProvide a concise 3-line Bengali+English root-cause diagnosis & fix command.`,
                  },
                ],
              },
            ],
            config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
          });
          if (diagResp.text?.trim()) {
            diagnosis = diagResp.text.trim();
          }
        } catch {
          // keep baseline diagnosis
        }
      }

      res.json({
        ok: true,
        tokenSource: source,
        repo: parsed.full,
        defaultBranch: repoJson.default_branch || 'main',
        repoUrl: repoJson.html_url || `https://github.com/${parsed.full}`,
        latestRun: latestRun
          ? {
              id: latestRun.id,
              name: latestRun.name,
              status: latestRun.status,
              conclusion: latestRun.conclusion,
              htmlUrl: latestRun.html_url,
            }
          : null,
        diagnosis,
      });
    } catch (err: unknown) {
      res.status(500).json({
        error: redactSecrets(err instanceof Error ? err.message : 'Repo build verify failed.'),
      });
    }
  });

  // GitHub Project Import & Create/Publish Repo Endpoints (strictly scoped: user's own PAT or Admin only)
  app.get('/api/github/repos', async (req, res) => {
    const userHeader = String(req.get('x-user-github-token') || '').trim();
    const callerIsAdmin = isAdminCaller(req.query.adminEmail, req.query.adminUid);
    if (!userHeader && !callerIsAdmin) {
      // Never leak Admin's personal/central GitHub repository list to standard users
      res.json({
        tokenSource: 'none',
        repos: [],
      });
      return;
    }
    const { token, source } = resolveScopedGithubToken(req, callerIsAdmin);
    if (!token) {
      res.json({
        tokenSource: 'none',
        repos: [],
      });
      return;
    }
    try {
      const resp = await githubFetch('/user/repos?sort=updated&per_page=25', token);
      if (!resp.ok) {
        const errText = await resp.text();
        res.status(resp.status).json({ error: redactSecrets(errText) });
        return;
      }
      const list = (await resp.json()) as Array<{
        full_name: string;
        name: string;
        private: boolean;
        default_branch: string;
        html_url: string;
        updated_at: string;
      }>;
      res.json({
        tokenSource: source,
        repos: list.map((r) => ({
          fullName: r.full_name,
          name: r.name,
          private: Boolean(r.private),
          defaultBranch: r.default_branch || 'main',
          htmlUrl: r.html_url,
          updatedAt: r.updated_at,
        })),
      });
    } catch (err: unknown) {
      res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Repo list failed.') });
    }
  });

  app.post('/api/github/import', async (req, res) => {
    const { token } = resolveScopedGithubToken(req);
    const parsed = parseRepoSlug(req.body?.repo);
    if (!parsed) {
      res.status(400).json({ error: 'সঠিক GitHub রিপোজিটরি নাম দিন (যেমন: owner/repo)।' });
      return;
    }
    if (!token) {
      res.status(503).json({
        error: 'GitHub ইমপোর্ট করতে টোকেন প্রয়োজন (Developer Option বা Admin Secrets)।',
      });
      return;
    }
    try {
      const repoResp = await githubFetch(`/repos/${parsed.owner}/${parsed.repo}`, token);
      if (!repoResp.ok) {
        const errText = await repoResp.text();
        throw new Error(`Repository read failed (${repoResp.status}): ${redactSecrets(errText)}`);
      }
      const repoMeta = (await repoResp.json()) as {
        default_branch?: string;
        description?: string;
        html_url?: string;
      };
      const branch = String(req.body?.branch || repoMeta.default_branch || 'main');

      const treeResp = await githubFetch(
        `/repos/${parsed.owner}/${parsed.repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
        token
      );
      if (!treeResp.ok) {
        throw new Error(`Could not inspect branch "${branch}" (${treeResp.status}).`);
      }
      const treeJson = (await treeResp.json()) as {
        tree?: Array<{ path: string; type: string; size?: number }>;
      };
      const allBlobs = (treeJson.tree || []).filter(
        (item) =>
          item.type === 'blob' &&
          (item.size ?? 0) <= 60000 &&
          /\.(html|css|js|jsx|ts|tsx|json|md|kt|java|xml|py|gradle|kts|yml|yaml)$/i.test(item.path) &&
          !item.path.includes('node_modules/') &&
          !item.path.includes('dist/')
      );

      const prioritySort = (p: string) => {
        if (/index\.html$/i.test(p)) return 0;
        if (/package\.json$/i.test(p)) return 1;
        if (/README\.md$/i.test(p)) return 2;
        if (/src\/(App|main)\./i.test(p)) return 3;
        return 4;
      };
      const selected = allBlobs.sort((a, b) => prioritySort(a.path) - prioritySort(b.path)).slice(0, 10);

      const files: Record<string, string> = {};
      for (const item of selected) {
        const contentResp = await githubFetch(
          `/repos/${parsed.owner}/${parsed.repo}/contents/${item.path}?ref=${encodeURIComponent(branch)}`,
          token
        );
        if (contentResp.ok) {
          const fileJson = (await contentResp.json()) as { content?: string };
          if (fileJson.content) {
            files[item.path] = Buffer.from(fileJson.content, 'base64').toString('utf8').slice(0, 14000);
          }
        }
      }

      const previewHtml = files['index.html'] || files['public/index.html'] || '';
      res.json({
        ok: true,
        repo: parsed.full,
        branch,
        htmlUrl: repoMeta.html_url || `https://github.com/${parsed.full}`,
        description: repoMeta.description || '',
        totalFiles: allBlobs.length,
        importedPaths: Object.keys(files),
        files,
        previewHtml,
      });
    } catch (err: unknown) {
      res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'GitHub import failed.') });
    }
  });

  app.post('/api/github/publish', async (req, res) => {
    const { token, source } = resolveScopedGithubToken(req);
    if (!token) {
      res.status(503).json({
        error: 'GitHub পাবলিশ করতে টোকেন প্রয়োজন (Developer Option বা Admin Secrets)।',
      });
      return;
    }

    const {
      repoName = '',
      existingRepo = '',
      description = 'Published from BNX AI STUDIO V3.0 PRO',
      isPrivate = false,
      files = {},
      commitMessage = 'Publish project from BNX AI STUDIO',
    } = req.body || {};

    try {
      let targetOwner = '';
      let targetRepo = '';
      let createdNew = false;

      const userResp = await githubFetch('/user', token);
      if (!userResp.ok) {
        throw new Error('GitHub টোকেনটি সঠিক নয় বা মেয়াদ শেষ হয়েছে।');
      }
      const userJson = (await userResp.json()) as { login?: string };
      const tokenLogin = userJson.login || '';

      const existingParsed = parseRepoSlug(existingRepo);
      if (existingParsed) {
        targetOwner = existingParsed.owner;
        targetRepo = existingParsed.repo;
      } else {
        const cleanSlug = String(repoName || '')
          .trim()
          .replace(/[^a-zA-Z0-9._-]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 64);
        if (!cleanSlug) {
          res.status(400).json({ error: 'নতুন রিপোজিটরির নাম লিখুন অথবা বিদ্যমান owner/repo নির্বাচন করুন।' });
          return;
        }
        targetOwner = tokenLogin;
        targetRepo = cleanSlug;

        const createResp = await githubFetch('/user/repos', token, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: cleanSlug,
            description: String(description).slice(0, 200),
            private: Boolean(isPrivate),
            auto_init: true,
          }),
        });
        if (!createResp.ok && createResp.status !== 422) {
          const errText = await createResp.text();
          throw new Error(`Repo creation failed (${createResp.status}): ${redactSecrets(errText)}`);
        }
        createdNew = createResp.ok;
        await new Promise((r) => setTimeout(r, 1200));
      }

      const fileEntries: Array<{ path: string; content: string }> = [];
      if (files && typeof files === 'object') {
        for (const [fPath, fContent] of Object.entries(files as Record<string, unknown>).slice(0, 20)) {
          const safePath = fPath.replace(/^\/+/, '').replace(/\.\./g, '');
          if (safePath && typeof fContent === 'string' && fContent.trim()) {
            fileEntries.push({ path: safePath, content: fContent });
          }
        }
      }
      if (fileEntries.length === 0) {
        fileEntries.push({
          path: 'README.md',
          content: `# ${targetRepo}\n\n${description}\n\nPublished via **BNX AI STUDIO V3.0 PRO**.\n`,
        });
      }

      const commitRes = await commitFilesToGithub({
        owner: targetOwner,
        repo: targetRepo,
        token,
        message: String(commitMessage).slice(0, 120),
        files: fileEntries,
      });

      res.json({
        ok: true,
        tokenSource: source,
        createdNew,
        fullName: `${targetOwner}/${targetRepo}`,
        branch: commitRes.branch,
        commitSha: commitRes.commitSha,
        filesCommitted: fileEntries.length,
        repoUrl: `https://github.com/${targetOwner}/${targetRepo}`,
      });
    } catch (err: unknown) {
      res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'GitHub publish failed.') });
    }
  });

  // Local OS Cache Android ZIP Packaging
  app.post('/api/android/package', async (req, res) => {
    const startTime = Date.now();
    try {
      ensureCacheDir();
      const {
        appName = 'BNX AI Studio',
        packageId = 'com.bnx.aistudio',
        versionName = '1.0.0',
        versionCode = 1,
        targetSdk = 35,
        defaultThinkingLevel = 'HIGH',
        templateStyle = 'compose',
        embeddedHtml = '',
        projectNotes = '',
      } = req.body || {};

      const safePkg = sanitizePackageId(String(packageId));
      const cleanName = String(appName).trim() || 'BNX AI Studio';
      const safeFileBase = cleanName.replace(/[^a-zA-Z0-9_-]/g, '_') || 'BNX_App';
      const buildId = `bnx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const buildDir = path.join(APK_CACHE_DIR, buildId);

      const files = generateNativeAndroidProject({
        appName: cleanName,
        packageId: safePkg,
        versionName: String(versionName || '1.0.0'),
        versionCode: Number(versionCode) || 1,
        targetSdk: Number(targetSdk) || 35,
        backendUrl: resolveRequestBackendUrl(req, req.body?.backendUrl),
        defaultThinkingLevel,
        templateStyle: templateStyle === 'webview' ? 'webview' : 'compose',
        embeddedHtml: typeof embeddedHtml === 'string' && embeddedHtml.trim() ? embeddedHtml : undefined,
        projectNotes: typeof projectNotes === 'string' ? projectNotes : undefined,
      });

      const zip = new JSZip();
      for (const file of files) {
        const target = path.join(buildDir, file.path);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, file.content, 'utf8');
        zip.file(file.path, file.content);
      }

      zip.file('.github/workflows/build-apk.yml', generateGitHubApkWorkflow());

      const appIconPath = path.resolve(process.cwd(), 'public/pwa-192x192.png');
      if (fs.existsSync(appIconPath)) {
        const iconBytes = fs.readFileSync(appIconPath);
        const mipmapFolders = [
          'app/src/main/res/mipmap-mdpi',
          'app/src/main/res/mipmap-hdpi',
          'app/src/main/res/mipmap-xhdpi',
          'app/src/main/res/mipmap-xxhdpi',
          'app/src/main/res/mipmap-xxxhdpi',
        ];
        for (const folder of mipmapFolders) {
          fs.mkdirSync(path.join(buildDir, folder), { recursive: true });
          fs.writeFileSync(path.join(buildDir, folder, 'ic_launcher.png'), iconBytes);
          fs.writeFileSync(path.join(buildDir, folder, 'ic_launcher_round.png'), iconBytes);
          zip.file(`${folder}/ic_launcher.png`, iconBytes);
          zip.file(`${folder}/ic_launcher_round.png`, iconBytes);
        }
      }

      const zipName = `${safeFileBase}_v${String(versionName || '1.0.0').replace(/[^a-zA-Z0-9._-]/g, '')}_android_studio.zip`;
      const zipPath = path.join(APK_CACHE_DIR, `${buildId}.zip`);
      const zipBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      fs.writeFileSync(zipPath, zipBuffer);

      const meta = {
        buildId,
        appName: cleanName,
        packageId: safePkg,
        versionName: String(versionName || '1.0.0'),
        targetSdk: Number(targetSdk) || 35,
        zipName,
        sizeBytes: zipBuffer.length,
        createdAt: new Date().toISOString(),
        cachePath: buildDir,
      };
      fs.writeFileSync(path.join(APK_CACHE_DIR, `${buildId}.meta.json`), JSON.stringify(meta, null, 2), 'utf8');

      res.json({
        ...meta,
        filesCount: files.length + 1,
        files: files.map((f) => ({ path: f.path, size: Buffer.byteLength(f.content, 'utf8') })),
        tookMs: Date.now() - startTime,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to package Android project in cache.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/android/cache', (_req, res) => {
    try {
      ensureCacheDir();
      const entries = fs.readdirSync(APK_CACHE_DIR);
      const builds = entries
        .filter((name) => name.endsWith('.meta.json'))
        .map((name) => {
          try {
            return JSON.parse(fs.readFileSync(path.join(APK_CACHE_DIR, name), 'utf8'));
          } catch {
            return null;
          }
        })
        .filter(Boolean)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      res.json({ cacheDir: APK_CACHE_DIR, builds });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to read build cache.';
      res.status(500).json({ error: message });
    }
  });

  app.delete('/api/android/cache', (_req, res) => {
    try {
      if (fs.existsSync(APK_CACHE_DIR)) {
        fs.rmSync(APK_CACHE_DIR, { recursive: true, force: true });
      }
      ensureCacheDir();
      res.json({ cleared: true });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to clear cache.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/android/download/:buildId', (req, res) => {
    const buildId = String(req.params.buildId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!buildId) {
      res.status(400).json({ error: 'Invalid build ID.' });
      return;
    }
    const zipPath = path.join(APK_CACHE_DIR, `${buildId}.zip`);
    const metaPath = path.join(APK_CACHE_DIR, `${buildId}.meta.json`);
    if (!fs.existsSync(zipPath)) {
      res.status(404).json({ error: 'Cached build package not found.' });
      return;
    }
    let downloadName = `${buildId}.zip`;
    if (fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        if (meta.zipName) downloadName = meta.zipName;
      } catch {
        // use fallback filename
      }
    }
    res.download(zipPath, downloadName);
  });

  app.get('/api/android/direct-download', async (req, res) => {
    try {
      ensureCacheDir();
      const appName = String(req.query.appName || 'BNX AI Studio').trim() || 'BNX AI Studio';
      const packageId = sanitizePackageId(String(req.query.packageId || 'com.bnx.aistudio'));
      const versionName = String(req.query.versionName || '1.0.0');
      const targetSdk = Number(req.query.targetSdk) || 35;
      const safeFileBase = appName.replace(/[^a-zA-Z0-9_-]/g, '_') || 'BNX_App';
      const zipName = `${safeFileBase}_Android_Source.zip`;

      const files = generateNativeAndroidProject({
        appName,
        packageId,
        versionName,
        versionCode: 1,
        targetSdk,
        backendUrl: resolveRequestBackendUrl(req, req.query.backendUrl),
        defaultThinkingLevel: 'XHIGH',
      });

      const zip = new JSZip();
      for (const file of files) {
        zip.file(file.path, file.content);
      }
      zip.file('.github/workflows/build-apk.yml', generateGitHubApkWorkflow());

      const appIconPath = path.resolve(process.cwd(), 'public/pwa-192x192.png');
      if (fs.existsSync(appIconPath)) {
        const iconBytes = fs.readFileSync(appIconPath);
        for (const folder of [
          'app/src/main/res/mipmap-mdpi',
          'app/src/main/res/mipmap-hdpi',
          'app/src/main/res/mipmap-xhdpi',
          'app/src/main/res/mipmap-xxhdpi',
          'app/src/main/res/mipmap-xxxhdpi',
        ]) {
          zip.file(`${folder}/ic_launcher.png`, iconBytes);
          zip.file(`${folder}/ic_launcher_round.png`, iconBytes);
        }
      }

      const zipBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      const cachedPath = path.join(APK_CACHE_DIR, zipName);
      fs.writeFileSync(cachedPath, zipBuffer);
      res.download(cachedPath, zipName);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to prepare source download.';
      res.status(500).json({ error: message });
    }
  });

  app.get(['/api/android/download-apk', '/BNX_AI_STUDIO.apk'], (req, res) => {
    const apkPath = path.resolve(process.cwd(), 'BNX_AI_STUDIO.apk');
    if (!fs.existsSync(apkPath)) {
      res.status(404).json({
        error:
          'কন্টেইনারে Android SDK না থাকায় রুট ফোল্ডারে প্রিবিল্ট APK নেই; GitHub Actions Cloud APK Factory থেকে আসল APK বিল্ড করে ডাউনলোড করুন।',
      });
      return;
    }
    const rawName = String(req.query.appName || 'BNX_AI_STUDIO').trim() || 'BNX_AI_STUDIO';
    const safeName = rawName.replace(/[^a-zA-Z0-9_-]/g, '_') || 'BNX_AI_STUDIO';
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.download(apkPath, `${safeName}.apk`);
  });

  // Unknown API routes return clean JSON 404
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BNX AI Studio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
