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
const PERSISTENT_DATA_DIR = path.resolve(process.cwd(), '.bnx_data');
const CENTRAL_GITHUB_CONFIG_PATH = path.join(PERSISTENT_DATA_DIR, 'central-github.json');
const SECURITY_VAULT_PATH = path.join(PERSISTENT_DATA_DIR, 'security-vault.json');
const VISIBILITY_CONFIG_PATH = path.join(PERSISTENT_DATA_DIR, 'ui-visibility.json');
const BANNED_DEVICES_PATH = path.join(PERSISTENT_DATA_DIR, 'banned-devices.json');
const ADMIN_TOKENS_VAULT_PATH = path.join(PERSISTENT_DATA_DIR, 'admin-tokens-vault.enc.json');
const RECOVERY_LOCKS_PATH = path.join(PERSISTENT_DATA_DIR, 'recovery-locks.json');
const SERVER_PEPPER_PATH = path.join(PERSISTENT_DATA_DIR, '.server-pepper');
const OWNER_EMAIL = 'humaunahmmed479@gmail.com';
const ADMIN_UIDS = new Set(['93lr1QcLReRxc2FhFxj92NzgpA32', 'xwGzx5lGHuV1q2dzjstcdeap3U23']);
let cachedGithubOwner: string | null = null;

interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
}

const FIREBASE_APPLET_CONFIG: FirebaseAppletConfig = (() => {
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    return JSON.parse(raw) as FirebaseAppletConfig;
  } catch {
    return {};
  }
})();

type AiProviderId = 'gemini' | 'agentrouter' | 'groq' | 'grok' | 'openrouter' | 'hf' | 'ollama';

interface DetectedAiModelServer {
  id: string;
  label: string;
  provider: AiProviderId;
  providerLabel: string;
  capabilities: Array<'text' | 'code' | 'image' | 'audio' | 'video' | 'multimodal'>;
  bestFor: string;
  tier: 'Free' | 'Pro';
  category?: 'standard' | 'paid' | 'super_fast';
}

interface AdminTokensVaultPayload {
  githubToken: string;
  renderApiKey: string;
  netlifyToken: string;
  linuxAiApiKey: string;
  linuxAiBaseUrl: string;
  linuxAiModel: string;
  geminiApiKey: string;
  replicateToken: string;
  hfToken: string;
  agentRouterToken: string;
  agentRouterBaseUrl: string;
  groqApiKey: string;
  grokApiKey: string;
  openRouterApiKey: string;
  ollamaBaseUrl: string;
  ollamaModel: string;
  disabledProviders: AiProviderId[];
  updatedAt: string;
  updatedBy?: string;
}

const DEFAULT_TOKENS_VAULT_PAYLOAD: AdminTokensVaultPayload = {
  githubToken: '',
  renderApiKey: '',
  netlifyToken: '',
  linuxAiApiKey: '',
  linuxAiBaseUrl: 'https://api.openai.com/v1',
  linuxAiModel: 'gpt-4o-mini',
  geminiApiKey: '',
  replicateToken: '',
  hfToken: '',
  agentRouterToken: '',
  agentRouterBaseUrl: 'https://agentrouter.org/v1',
  groqApiKey: '',
  grokApiKey: '',
  openRouterApiKey: '',
  ollamaBaseUrl: '',
  ollamaModel: 'llama3.2',
  disabledProviders: [],
  updatedAt: '',
};

const ALLOWED_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-pro-preview',
  'gemini-3-flash-preview',
  'gemini-3.1-flash-image',
  'gemini-3.1-flash-lite-image',
  'nano-banana',
  'flux-1-schnell',
  'veo-3',
  'veo-2',
  'gemini-omni-1.2-flash',
  'gemini-2.5-flash-preview-tts',
  'gemini-3.8-flash-lite-tts',
  'lyria-3',
  'claude-3-7-sonnet',
  'deepseek-r1',
  'qwen-2.5-coder-32b',
  'gemini-2.5-pro',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'ollama/llama3.2',
  'ollama/qwen2.5-coder',
  'ollama/deepseek-coder-v2',
  'ollama/mistral',
  'ollama/gemma2',
]);

function ensureCacheDir(): void {
  if (!fs.existsSync(APK_CACHE_DIR)) {
    fs.mkdirSync(APK_CACHE_DIR, { recursive: true });
  }
  if (!fs.existsSync(PERSISTENT_DATA_DIR)) {
    fs.mkdirSync(PERSISTENT_DATA_DIR, { recursive: true });
  }
  const filesToMigrate = [
    '.server-pepper',
    'admin-tokens-vault.enc.json',
    'central-github.json',
    'security-vault.json',
    'ui-visibility.json',
    'banned-devices.json',
  ];
  for (const fname of filesToMigrate) {
    const legacy = path.join(APK_CACHE_DIR, fname);
    const target = path.join(PERSISTENT_DATA_DIR, fname);
    if (!fs.existsSync(target) && fs.existsSync(legacy)) {
      try {
        fs.copyFileSync(legacy, target);
      } catch {
        // non-fatal migration error
      }
    }
  }
}

function isProviderDisabled(provider: AiProviderId): boolean {
  const vault = readAdminTokensVault();
  return Array.isArray(vault.disabledProviders) && vault.disabledProviders.includes(provider);
}

const keyRotationCounters = new Map<string, number>();

function pickRotatedApiKey(slot: string, rawValue: string): string {
  const candidates = String(rawValue || '')
    .split(/[\n,;]+/)
    .map((k) => k.trim())
    .filter(Boolean);
  if (candidates.length === 0) return '';
  if (candidates.length === 1) return candidates[0];
  const cursor = keyRotationCounters.get(slot) || 0;
  keyRotationCounters.set(slot, (cursor + 1) % candidates.length);
  return candidates[cursor % candidates.length];
}

// High-concurrency bounded async limiter so burst traffic never freezes the Node event loop
class ServerConcurrencyQueue {
  private active = 0;
  private readonly waiting: Array<() => void> = [];
  constructor(private readonly maxConcurrent: number, private readonly maxQueue = 250) {}

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.active >= this.maxConcurrent) {
      if (this.waiting.length >= this.maxQueue) {
        throw new Error('Server queue is momentarily full — please retry in a second.');
      }
      await new Promise<void>((resolve) => this.waiting.push(resolve));
    }
    this.active += 1;
    try {
      return await task();
    } finally {
      this.active -= 1;
      const next = this.waiting.shift();
      if (next) next();
    }
  }
}

const aiRequestPool = new ServerConcurrencyQueue(40, 400);

function getGeminiApiKey(): string {
  if (isProviderDisabled('gemini')) return '';
  const vault = readAdminTokensVault();
  return pickRotatedApiKey('gemini', vault.geminiApiKey || process.env.GEMINI_API_KEY || '');
}

function createAiClient() {
  const apiKey = getGeminiApiKey();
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
  const apiKey = getGeminiApiKey();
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
  if (ALLOWED_MODELS.has(clean) || clean.startsWith('ollama/')) return { model: clean, corrected: false };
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
  'You are BNX AI STUDIO Superfast Assistant. CRITICAL LANGUAGE RULE: Automatically detect the user message language. If the user writes in English, reply strictly in English ONLY (no Bengali words). If the user writes in Bengali (বাংলা), reply naturally in Bengali. Answer directly, accurately, and concisely without unnecessary caveats or "server busy" messages.';

const MASTER_AGENT_MODE_DIRECTIVE = `
[MASTER AGENT MODE — AUTONOMOUS EXECUTION ACTIVE]:
You are operating as the autonomous Master Agent of BNX AI STUDIO across Chat, Code Editor, Text Editor, Game Studio, and Terminal.
Execute every request end-to-end without waiting for manual hand-holding:
1. **Plan** — State a tight, concrete step-by-step plan (architecture, files, verification).
2. **Build** — Output complete, production-ready, runnable code (zero placeholders, zero TODOs). For web apps, output self-contained single-file HTML/CSS/JS ready for live deployment. For 2D/3D games, include playable HTML5 Canvas/Three.js or Godot 4 (project.godot + GDScript + Android export preset).
3. **Debug & Test** — Self-audit imports, types, handlers, edge cases, mobile responsiveness, and build configs.
4. **Execute / Deploy Guidance** — Provide the exact command, Termux/Linux script, or one-click deploy/APK step to ship immediately.`;

function buildBilingualSystemInstruction(
  baseInstruction: string | undefined,
  prompt: string,
  responseLanguage?: unknown
): string | undefined {
  const pref = typeof responseLanguage === 'string' ? responseLanguage : 'auto';
  const hasBengali = /[\u0980-\u09FF]/.test(prompt);
  const effectiveLang: 'bn-BD' | 'en-US' =
    pref === 'en-US' ? 'en-US' : pref === 'bn-BD' ? 'bn-BD' : hasBengali ? 'bn-BD' : 'en-US';

  const langPolicy =
    effectiveLang === 'en-US'
      ? '[LANGUAGE POLICY — STRICT]: The user is communicating in English (or selected English). Respond clearly, naturally, and strictly in English ONLY unless the user explicitly asks to translate or write in another language.'
      : '[LANGUAGE POLICY — STRICT]: ব্যবহারকারীর ভাষা বাংলা (বা বাংলা নির্বাচিত)। স্পষ্ট, স্বাভাবিক ও নির্ভুল বাংলায় উত্তর দাও।';

  if (typeof baseInstruction === 'string' && baseInstruction.trim()) {
    return `${baseInstruction.trim()}\n\n${langPolicy}`;
  }
  return langPolicy;
}

function isUnsafePrompt(prompt: string, filterEnabled = true): string | null {
  const lower = prompt.toLowerCase();
  // Core non-negotiable harm prevention remains active regardless of client toggle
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
  // When optional client filter is ON, keep standard strict tone; when OFF, pass raw research/creative prompts directly
  if (filterEnabled) {
    return null;
  }
  return null;
}

function isComplexMultiAgentTask(prompt: string): boolean {
  const text = String(prompt || '').trim();
  if (text.length < 28) return false;
  return (
    /\b(full[- ]?stack|multi[- ]?feature|dashboard|saas|e-?commerce|portfolio website|web app|html5 app|android webview|apk project|complete app|landing page|interactive game|video workflow|multi[- ]?agent|4[- ]?agent|parallel agent)\b/i.test(
      text
    ) &&
    text.length >= 40
  );
}

function enhanceImagePromptForPrecision(rawPrompt: string, aspectRatio: string): string {
  const clean = rawPrompt.trim();
  const hasTypographyCue = /["“”']|\b(text|logo|title|poster|banner|sign|typography|label|brand|written)\b/i.test(clean);
  const hasPortraitCue = /\b(portrait|person|man|woman|boy|girl|face|selfie|model|human|doctor|student|bride|groom|chef)\b/i.test(clean);
  const framing =
    aspectRatio === '16:9'
      ? 'wide cinematic 16:9 composition, balanced horizon'
      : aspectRatio === '9:16'
      ? 'vertical editorial 9:16 framing, crisp subject headroom'
      : 'well-balanced composition, clean depth of field';
  const extras = [
    framing,
    'natural physically accurate lighting',
    'rich surface textures and micro-detail',
    'sharp focus, high dynamic range, zero artifacts or watermarks',
    hasPortraitCue ? 'authentic facial anatomy, natural skin texture, expressive realistic eyes' : '',
    hasTypographyCue ? 'crisp, legible, accurately spelled typography with clean contrast' : '',
  ]
    .filter(Boolean)
    .join(', ');
  return `${clean}. High-precision visual direction: ${extras}.`;
}

interface ChatTurnInput {
  prompt: string;
  response: string;
}

interface GroundingSourceItem {
  title: string;
  uri: string;
  imageUrl?: string;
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
  const byUri = new Map<string, GroundingSourceItem>();
  const out: GroundingSourceItem[] = [];
  for (const item of existing) {
    if (!byUri.has(item.uri)) {
      const copy = { ...item };
      byUri.set(item.uri, copy);
      out.push(copy);
    }
  }
  for (const item of incoming) {
    const prev = byUri.get(item.uri);
    if (!prev) {
      const copy = { ...item };
      byUri.set(item.uri, copy);
      out.push(copy);
    } else if (!prev.imageUrl && item.imageUrl) {
      prev.imageUrl = item.imageUrl;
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
  const vault = readAdminTokensVault();
  return (vault.githubToken || process.env.GITHUB_TOKEN_APK || '').trim();
}

function getNetlifyServerToken(): string {
  const vault = readAdminTokensVault();
  return (vault.netlifyToken || process.env.NETLIFY_AUTH_TOKEN || '').trim();
}

function getRenderServerKey(): string {
  const vault = readAdminTokensVault();
  return (vault.renderApiKey || process.env.RENDER_API_KEY || '').trim();
}

function getReplicateServerToken(): string {
  const vault = readAdminTokensVault();
  return (vault.replicateToken || process.env.REPLICATE_API_TOKEN || '').trim();
}

function getHfServerToken(): string {
  if (isProviderDisabled('hf')) return '';
  const vault = readAdminTokensVault();
  return pickRotatedApiKey('hf', vault.hfToken || process.env.HF_TOKEN || '');
}

function getAgentRouterConfig(): { token: string; baseUrl: string } {
  if (isProviderDisabled('agentrouter')) {
    return { token: '', baseUrl: 'https://agentrouter.org/v1' };
  }
  const vault = readAdminTokensVault();
  return {
    token: pickRotatedApiKey('agentrouter', vault.agentRouterToken || process.env.AGENTROUTER_API_KEY || ''),
    baseUrl: (vault.agentRouterBaseUrl || 'https://agentrouter.org/v1').trim().replace(/\/+$/, ''),
  };
}

function getGroqApiKey(): string {
  if (isProviderDisabled('groq')) return '';
  const vault = readAdminTokensVault();
  return pickRotatedApiKey('groq', vault.groqApiKey || process.env.GROQ_API_KEY || '');
}

function getGrokApiKey(): string {
  if (isProviderDisabled('grok')) return '';
  const vault = readAdminTokensVault();
  return pickRotatedApiKey('grok', vault.grokApiKey || process.env.XAI_API_KEY || process.env.GROK_API_KEY || '');
}

function getOpenRouterApiKey(): string {
  if (isProviderDisabled('openrouter')) return '';
  const vault = readAdminTokensVault();
  return pickRotatedApiKey('openrouter', vault.openRouterApiKey || process.env.OPENROUTER_API_KEY || '');
}

function normalizeOllamaBaseUrl(
  rawUrl: string,
  allowAdminLan = false
): { ok: true; url: string } | { ok: false; error: string } {
  const clean = String(rawUrl || '').trim();
  if (!clean) {
    return { ok: false, error: 'Ollama Base URL খালি রয়েছে।' };
  }
  if (/^(?:AIza|sk-|hf_|xai-|ar_|ghp_|github_pat_)/i.test(clean) || (!/[.:/]/.test(clean) && clean.length > 16)) {
    return {
      ok: false,
      error:
        'Ollama-তে API Token নয়, বরং Local Server URL (যেমন http://localhost:11434 বা http://127.0.0.1:11434) দিতে হয় — কোনো টোকেন প্রয়োজন নেই!',
    };
  }
  const hasScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(clean);
  const candidate = hasScheme ? clean : `http://${clean}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, error: 'Invalid Ollama Base URL (http/https required).' };
    }
    const host = parsed.hostname.toLowerCase();
    if (host.startsWith('169.254.') || host === 'metadata.google.internal') {
      return { ok: false, error: 'Metadata host addresses are not allowed for Ollama.' };
    }
    const isLoopback = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
    if (isLoopback) {
      return { ok: true, url: parsed.origin };
    }
    const isLanHost =
      host.startsWith('192.168.') ||
      host.startsWith('10.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host);
    if (isLanHost) {
      if (allowAdminLan || process.env.ALLOW_LOCAL_OLLAMA === 'true') {
        return { ok: true, url: parsed.origin };
      }
      return { ok: false, error: 'LAN Ollama host requires Admin Vault configuration.' };
    }
    return { ok: true, url: parsed.toString().replace(/\/+$/, '') };
  } catch {
    return {
      ok: false,
      error: 'Invalid Ollama Base URL — উদাহরণ: http://localhost:11434 অথবা http://127.0.0.1:11434',
    };
  }
}

function isAllowedOllamaUrl(rawUrl: string, allowAdminLan = false): boolean {
  return normalizeOllamaBaseUrl(rawUrl, allowAdminLan).ok;
}

function getOllamaConfig(): { baseUrl: string; model: string; apiKey: string } {
  if (isProviderDisabled('ollama')) {
    return { baseUrl: '', model: 'llama3.2', apiKey: '' };
  }
  const vault = readAdminTokensVault();
  const vaultUrl = (vault.ollamaBaseUrl || '').trim();
  const envUrl = (process.env.OLLAMA_BASE_URL || '').trim();
  const rawUrl = vaultUrl || envUrl;
  const fromVault = Boolean(vaultUrl);
  const normalized = rawUrl ? normalizeOllamaBaseUrl(rawUrl, fromVault) : null;
  const baseUrl = normalized && normalized.ok ? normalized.url.replace(/\/+$/, '') : '';
  const model = (vault.ollamaModel || process.env.OLLAMA_MODEL || 'llama3.2').trim() || 'llama3.2';
  const apiKey = (process.env.OLLAMA_API_KEY || '').trim();
  return { baseUrl, model, apiKey };
}

function getActiveProviderIds(): AiProviderId[] {
  const active: AiProviderId[] = [];
  if (getGeminiApiKey()) active.push('gemini');
  if (getAgentRouterConfig().token) active.push('agentrouter');
  if (getGroqApiKey()) active.push('groq');
  if (getGrokApiKey()) active.push('grok');
  if (getOpenRouterApiKey()) active.push('openrouter');
  if (getHfServerToken()) active.push('hf');
  if (getOllamaConfig().baseUrl) active.push('ollama');
  return active;
}

function getLinuxAiServerConfig(): { apiKey: string; baseUrl: string; model: string } {
  const vault = readAdminTokensVault();
  // STRICT: Never fall back to GEMINI_API_KEY — isolated dedicated Linux AI API only
  return {
    apiKey: (vault.linuxAiApiKey || process.env.LINUX_AI_API_KEY || '').trim(),
    baseUrl: (vault.linuxAiBaseUrl || process.env.LINUX_AI_BASE_URL || 'https://api.openai.com/v1').trim(),
    model: (vault.linuxAiModel || process.env.LINUX_AI_MODEL || 'gpt-4o-mini').trim(),
  };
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
    .replace(/rnd_[A-Za-z0-9_]+/g, '[REDACTED_RENDER_TOKEN]')
    .replace(/hf_[A-Za-z0-9_]+/g, '[REDACTED_HF_TOKEN]')
    .replace(/r8_[A-Za-z0-9_]+/g, '[REDACTED_REPLICATE_TOKEN]')
    .replace(/sk-[A-Za-z0-9_-]{16,}/g, '[REDACTED_API_KEY]')
    .replace(/replit_[A-Za-z0-9_-]+/g, '[REDACTED_REPLIT_TOKEN]')
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._-]{16,}/gi, 'Bearer [REDACTED_TOKEN]');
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

function decryptSecretBlob(blob: string): string | null {
  try {
    const parts = blob.split(':');
    if (parts.length !== 3) return null;
    const [ivHex, tagHex, dataHex] = parts;
    const key = getServerPepper();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

let cachedTokensVault: AdminTokensVaultPayload | null = null;

function readAdminTokensVault(): AdminTokensVaultPayload {
  if (cachedTokensVault) return cachedTokensVault;
  try {
    if (fs.existsSync(ADMIN_TOKENS_VAULT_PATH)) {
      const wrapper = JSON.parse(fs.readFileSync(ADMIN_TOKENS_VAULT_PATH, 'utf8')) as {
        blob?: string;
      };
      if (wrapper?.blob) {
        const plain = decryptSecretBlob(wrapper.blob);
        if (plain) {
          const parsed = JSON.parse(plain) as Partial<AdminTokensVaultPayload>;
          cachedTokensVault = {
            ...DEFAULT_TOKENS_VAULT_PAYLOAD,
            ...parsed,
          };
          return cachedTokensVault;
        }
      }
    }
  } catch {
    // ignore corrupt vault file and fall back to env
  }
  return { ...DEFAULT_TOKENS_VAULT_PAYLOAD };
}

function writeAdminTokensVault(next: AdminTokensVaultPayload): void {
  ensureCacheDir();
  cachedTokensVault = next;
  const blob = encryptSecretBlob(JSON.stringify(next));
  fs.writeFileSync(
    ADMIN_TOKENS_VAULT_PATH,
    JSON.stringify({ v: 1, updatedAt: next.updatedAt, blob }, null, 2),
    { encoding: 'utf8', mode: 0o600 }
  );
}

function maskSecretToken(token: string): string {
  const clean = token.trim();
  if (!clean) return '';
  if (clean.length <= 8) return '••••••••';
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}

let cachedModelsDiscovery: { expiresAt: number; payload: { activeProviders: AiProviderId[]; models: DetectedAiModelServer[]; activeProvider: AiProviderId | null; activeModel: string; updatedAt: string } } | null = null;

function invalidateModelsDiscoveryCache(): void {
  cachedModelsDiscovery = null;
}

async function fetchJsonWithTimeout(url: string, headers: Record<string, string>, timeoutMs = 4200): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { headers, signal: controller.signal });
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function discoverActiveModelsAndProviders(forceRefresh = false): Promise<{
  activeProviders: AiProviderId[];
  models: DetectedAiModelServer[];
  activeProvider: AiProviderId | null;
  activeModel: string;
  updatedAt: string;
}> {
  if (!forceRefresh && cachedModelsDiscovery && cachedModelsDiscovery.expiresAt > Date.now()) {
    return cachedModelsDiscovery.payload;
  }

  const activeProviders = getActiveProviderIds();
  const models: DetectedAiModelServer[] = [];

  const geminiKey = getGeminiApiKey();
  const agentCfg = getAgentRouterConfig();
  const grokKey = getGrokApiKey();
  const openRouterKey = getOpenRouterApiKey();
  const hfKey = getHfServerToken();
  const ollamaCfg = getOllamaConfig();

  const tasks: Promise<void>[] = [];

  if (geminiKey) {
    tasks.push(
      (async () => {
        const defaults: DetectedAiModelServer[] = [
          {
            id: 'gemini-4-hydrogen',
            label: 'Gemini 4 Hydrogen',
            provider: 'gemini',
            providerLabel: 'Gemini API',
            capabilities: ['text', 'code', 'multimodal'],
            bestFor: 'Autonomous Coding, Apps & Next-Level Reasoning',
            tier: 'Free',
          },
          {
            id: 'gemini-4-neon',
            label: 'Gemini 4 Neon',
            provider: 'gemini',
            providerLabel: 'Gemini API',
            capabilities: ['text', 'code', 'multimodal'],
            bestFor: 'Heavy APK Architecture & Complex Engineering',
            tier: 'Pro',
          },
          {
            id: 'gemini-3.5-flash-lite',
            label: 'Gemini 3.5 Flash Lite',
            provider: 'gemini',
            providerLabel: 'Gemini API',
            capabilities: ['text', 'code'],
            bestFor: 'Ultra-Fast Sub-Second Chat',
            tier: 'Free',
          },
          {
            id: 'gemini-3.1-flash-lite-image',
            label: 'Gemini 3.1 Flash Image',
            provider: 'gemini',
            providerLabel: 'Gemini API',
            capabilities: ['image', 'multimodal'],
            bestFor: 'High-Fidelity Photo Generation & Editing',
            tier: 'Free',
          },
          {
            id: 'gemini-omni-1.2-flash',
            label: 'Gemini Omni 1.2 Flash',
            provider: 'gemini',
            providerLabel: 'Gemini API',
            capabilities: ['video', 'audio', 'multimodal'],
            bestFor: 'Audio, Video & Live Multimodal Reasoning',
            tier: 'Pro',
          },
        ];
        const discovered = (await fetchJsonWithTimeout(
          `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(geminiKey)}`,
          { 'User-Agent': 'aistudio-build' }
        )) as { models?: Array<{ name?: string; displayName?: string }> } | null;

        const seen = new Set(defaults.map((m) => m.id));
        models.push(...defaults);
        if (discovered?.models && Array.isArray(discovered.models)) {
          for (const item of discovered.models) {
            const rawId = String(item.name || '').replace(/^models\//, '').trim();
            if (!rawId || seen.has(rawId) || !/gemini-(2\.5|3|4|omni)/i.test(rawId)) continue;
            seen.add(rawId);
            models.push({
              id: rawId,
              label: item.displayName || rawId,
              provider: 'gemini',
              providerLabel: 'Gemini API',
              capabilities: rawId.includes('image')
                ? ['image', 'multimodal']
                : ['text', 'code', 'multimodal'],
              bestFor: 'Detected Live Gemini Endpoint',
              tier: rawId.includes('pro') || rawId.includes('neon') ? 'Pro' : 'Free',
            });
            if (seen.size >= 12) break;
          }
        }
      })()
    );
  }

  if (agentCfg.token) {
    tasks.push(
      (async () => {
        const discovered = (await fetchJsonWithTimeout(`${agentCfg.baseUrl}/models`, {
          Authorization: `Bearer ${agentCfg.token}`,
          'Content-Type': 'application/json',
        })) as { data?: Array<{ id?: string; name?: string }> } | null;

        const parsed: DetectedAiModelServer[] = [];
        if (discovered?.data && Array.isArray(discovered.data)) {
          for (const entry of discovered.data.slice(0, 8)) {
            const id = String(entry.id || entry.name || '').trim();
            if (!id) continue;
            parsed.push({
              id,
              label: id,
              provider: 'agentrouter',
              providerLabel: 'Agent Router',
              capabilities: ['text', 'code'],
              bestFor: 'High-Speed Agentic Execution & Code Routing',
              tier: 'Free',
            });
          }
        }
        if (parsed.length === 0) {
          parsed.push(
            {
              id: 'agentrouter/deepseek-v3',
              label: 'AgentRouter DeepSeek V3',
              provider: 'agentrouter',
              providerLabel: 'Agent Router',
              capabilities: ['text', 'code'],
              bestFor: 'High-Speed Coding & Autonomous Execution',
              tier: 'Free',
            },
            {
              id: 'agentrouter/claude-3.7-sonnet',
              label: 'AgentRouter Claude 3.7 Sonnet',
              provider: 'agentrouter',
              providerLabel: 'Agent Router',
              capabilities: ['text', 'code', 'multimodal'],
              bestFor: 'Full-Stack UI & Complex Architecture',
              tier: 'Pro',
            }
          );
        }
        // Always include curated Agent Router Paid/Next-Level & Super Fast frameworks
        const arCurated: DetectedAiModelServer[] = [
          {
            id: 'agentrouter/langchain',
            label: 'LangChain',
            provider: 'agentrouter',
            providerLabel: 'Agent Router',
            capabilities: ['text', 'code'],
            bestFor: 'Chained Tool Use, RAG & Autonomous Workflows',
            tier: 'Pro',
            category: 'paid',
          },
          {
            id: 'agentrouter/crewai',
            label: 'CrewAI',
            provider: 'agentrouter',
            providerLabel: 'Agent Router',
            capabilities: ['text', 'code'],
            bestFor: 'Multi-Agent Collaboration & Complex Task Orchestration',
            tier: 'Pro',
            category: 'paid',
          },
          {
            id: 'agentrouter/litellm',
            label: 'LiteLLM Fast Router',
            provider: 'agentrouter',
            providerLabel: 'Agent Router',
            capabilities: ['text', 'code'],
            bestFor: 'Lightweight Low-Overhead Multi-Provider Routing',
            tier: 'Free',
            category: 'super_fast',
          },
        ];
        const arSeen = new Set(parsed.map((m) => m.id));
        for (const extra of arCurated) {
          if (!arSeen.has(extra.id)) parsed.push(extra);
        }
        models.push(...parsed);
      })()
    );
  }

  const groqKey = getGroqApiKey();
  if (groqKey) {
    tasks.push(
      (async () => {
        const curatedGroq: DetectedAiModelServer[] = [
          {
            id: 'llama-3.3-70b-versatile',
            label: 'Llama 3.3 70B Versatile',
            provider: 'groq',
            providerLabel: 'Groq LPU',
            capabilities: ['text', 'code'],
            bestFor: 'Next-Level High-Speed Reasoning & Full-Stack Coding',
            tier: 'Pro',
            category: 'paid',
          },
          {
            id: 'openai/gpt-oss-120b',
            label: 'OpenAI GPT-OSS 120B',
            provider: 'groq',
            providerLabel: 'Groq LPU',
            capabilities: ['text', 'code'],
            bestFor: 'Frontier Open-Weight 120B Architecture & Deep Logic',
            tier: 'Pro',
            category: 'paid',
          },
          {
            id: 'llama-3.1-8b-instant',
            label: 'Llama 3.1 8B Instruct',
            provider: 'groq',
            providerLabel: 'Groq LPU',
            capabilities: ['text', 'code'],
            bestFor: 'Ultra-Low Latency Instant Chat & Quick Replies',
            tier: 'Free',
            category: 'super_fast',
          },
          {
            id: 'llama-3.2-11b-vision-preview',
            label: 'Llama 3.2 11B',
            provider: 'groq',
            providerLabel: 'Groq LPU',
            capabilities: ['text', 'code', 'multimodal'],
            bestFor: 'Fast Vision + Text Reasoning on Groq LPUs',
            tier: 'Pro',
            category: 'super_fast',
          },
        ];
        const discovered = (await fetchJsonWithTimeout('https://api.groq.com/openai/v1/models', {
          Authorization: `Bearer ${groqKey}`,
          'Content-Type': 'application/json',
        })) as { data?: Array<{ id?: string }> } | null;

        const seen = new Set(curatedGroq.map((m) => m.id));
        models.push(...curatedGroq);
        if (discovered?.data && Array.isArray(discovered.data)) {
          for (const entry of discovered.data) {
            const id = String(entry.id || '').trim();
            if (!id || seen.has(id) || /whisper|guard|tts/i.test(id)) continue;
            seen.add(id);
            models.push({
              id,
              label: `${id} (Groq)`,
              provider: 'groq',
              providerLabel: 'Groq LPU',
              capabilities: id.includes('vision') ? ['text', 'code', 'multimodal'] : ['text', 'code'],
              bestFor: 'Detected Live Groq LPU Model',
              tier: /70b|120b|90b/i.test(id) ? 'Pro' : 'Free',
              category: /70b|120b/i.test(id) ? 'paid' : /8b|3b|11b|instant/i.test(id) ? 'super_fast' : 'standard',
            });
            if (seen.size >= 10) break;
          }
        }
      })()
    );
  }

  if (grokKey) {
    tasks.push(
      (async () => {
        const discovered = (await fetchJsonWithTimeout('https://api.x.ai/v1/models', {
          Authorization: `Bearer ${grokKey}`,
          'Content-Type': 'application/json',
        })) as { data?: Array<{ id?: string }> } | null;

        const parsed: DetectedAiModelServer[] = [];
        if (discovered?.data && Array.isArray(discovered.data)) {
          for (const entry of discovered.data.slice(0, 8)) {
            const id = String(entry.id || '').trim();
            if (!id) continue;
            const isImg = id.includes('image');
            const isVision = id.includes('vision');
            parsed.push({
              id,
              label: id,
              provider: 'grok',
              providerLabel: 'Grok (xAI)',
              capabilities: isImg
                ? ['image']
                : isVision
                  ? ['text', 'code', 'multimodal']
                  : ['text', 'code'],
              bestFor: isImg ? 'xAI Image Generation' : 'Fast Reasoning & Live Synthesis',
              tier: 'Pro',
            });
          }
        }
        if (parsed.length === 0) {
          parsed.push(
            {
              id: 'grok-3',
              label: 'Grok 3',
              provider: 'grok',
              providerLabel: 'Grok (xAI)',
              capabilities: ['text', 'code'],
              bestFor: 'Fast Reasoning & Deep Synthesis',
              tier: 'Pro',
            },
            {
              id: 'grok-3-fast',
              label: 'Grok 3 Fast',
              provider: 'grok',
              providerLabel: 'Grok (xAI)',
              capabilities: ['text', 'code'],
              bestFor: 'Low-Latency Real-Time Responses',
              tier: 'Free',
            },
            {
              id: 'grok-2-vision-1212',
              label: 'Grok 2 Vision',
              provider: 'grok',
              providerLabel: 'Grok (xAI)',
              capabilities: ['text', 'multimodal'],
              bestFor: 'Multimodal Visual & Media Analysis',
              tier: 'Pro',
            }
          );
        }
        models.push(...parsed);
      })()
    );
  }

  if (openRouterKey) {
    tasks.push(
      (async () => {
        const discovered = (await fetchJsonWithTimeout('https://openrouter.ai/api/v1/models', {
          Authorization: `Bearer ${openRouterKey}`,
          'Content-Type': 'application/json',
        })) as { data?: Array<{ id?: string; name?: string }> } | null;

        const curated: DetectedAiModelServer[] = [
          {
            id: 'openrouter/openai/gpt-4o-mini',
            label: 'GPT-4o Mini (OpenRouter)',
            provider: 'openrouter',
            providerLabel: 'OpenRouter Proxy',
            capabilities: ['text', 'code', 'multimodal'],
            bestFor: 'Fast Proxy Routing & General Intelligence',
            tier: 'Free',
          },
          {
            id: 'openrouter/anthropic/claude-3.5-sonnet',
            label: 'Claude 3.5 Sonnet (OpenRouter)',
            provider: 'openrouter',
            providerLabel: 'OpenRouter Proxy',
            capabilities: ['text', 'code'],
            bestFor: 'Complex Engineering & UI Architecture',
            tier: 'Pro',
          },
          {
            id: 'openrouter/deepseek/deepseek-chat',
            label: 'DeepSeek Chat (OpenRouter)',
            provider: 'openrouter',
            providerLabel: 'OpenRouter Proxy',
            capabilities: ['text', 'code'],
            bestFor: 'High-Speed Coding & Reasoning',
            tier: 'Free',
          },
        ];
        const seen = new Set(curated.map((c) => c.id));
        models.push(...curated);
        if (discovered?.data && Array.isArray(discovered.data)) {
          for (const entry of discovered.data.slice(0, 12)) {
            const rawId = String(entry.id || '').trim();
            if (!rawId) continue;
            const fullId = rawId.startsWith('openrouter/') ? rawId : `openrouter/${rawId}`;
            if (seen.has(fullId)) continue;
            seen.add(fullId);
            models.push({
              id: fullId,
              label: `${entry.name || rawId} (OR)`,
              provider: 'openrouter',
              providerLabel: 'OpenRouter Proxy',
              capabilities: ['text', 'code'],
              bestFor: 'Detected Live OpenRouter Endpoint',
              tier: rawId.includes(':free') ? 'Free' : 'Pro',
            });
            if (seen.size >= 10) break;
          }
        }
      })()
    );
  }

  if (hfKey) {
    tasks.push(
      (async () => {
        const discovered = (await fetchJsonWithTimeout('https://router.huggingface.co/v1/models', {
          Authorization: `Bearer ${hfKey}`,
        })) as { data?: Array<{ id?: string }> } | null;

        const curated: DetectedAiModelServer[] = [
          {
            id: 'Qwen/Qwen2.5-Coder-32B-Instruct',
            label: 'Qwen 2.5 Coder 32B (HF)',
            provider: 'hf',
            providerLabel: 'Hugging Face (All Feedback)',
            capabilities: ['text', 'code'],
            bestFor: 'Multimodal Code & Full-Stack Scripts',
            tier: 'Free',
          },
          {
            id: 'meta-llama/Llama-3.3-70B-Instruct',
            label: 'Llama 3.3 70B Instruct (HF)',
            provider: 'hf',
            providerLabel: 'Hugging Face (All Feedback)',
            capabilities: ['text', 'code'],
            bestFor: 'General Reasoning & Multilingual Chat',
            tier: 'Free',
          },
          {
            id: 'Qwen/Qwen2.5-VL-72B-Instruct',
            label: 'Qwen 2.5 VL 72B (HF Vision)',
            provider: 'hf',
            providerLabel: 'Hugging Face (All Feedback)',
            capabilities: ['text', 'multimodal'],
            bestFor: 'Image + Text Multimodal Feedback',
            tier: 'Free',
          },
          {
            id: 'black-forest-labs/FLUX.1-schnell',
            label: 'FLUX.1 Schnell (HF Image)',
            provider: 'hf',
            providerLabel: 'Hugging Face (All Feedback)',
            capabilities: ['image'],
            bestFor: 'Studio Image Synthesis',
            tier: 'Free',
          },
          {
            id: 'openai/whisper-large-v3',
            label: 'Whisper Large v3 (HF Audio)',
            provider: 'hf',
            providerLabel: 'Hugging Face (All Feedback)',
            capabilities: ['audio'],
            bestFor: 'Multilingual Audio & Voice Processing',
            tier: 'Free',
          },
          {
            id: 'meta-llama/Llama-3.2-3B-Instruct',
            label: 'Llama 3.2 3B Instruct',
            provider: 'hf',
            providerLabel: 'Hugging Face',
            capabilities: ['text', 'code'],
            bestFor: 'Lightweight Open-Weight Fast Chat (Free)',
            tier: 'Free',
            category: 'super_fast',
          },
          {
            id: 'Qwen/Qwen2.5-3B-Instruct',
            label: 'Qwen 2.5 3B',
            provider: 'hf',
            providerLabel: 'Hugging Face',
            capabilities: ['text', 'code'],
            bestFor: 'Compact Multilingual & Bangla Fast Responses (Free)',
            tier: 'Free',
            category: 'super_fast',
          },
        ];
        const seen = new Set(curated.map((c) => c.id));
        models.push(...curated);
        if (discovered?.data && Array.isArray(discovered.data)) {
          for (const entry of discovered.data) {
            const id = String(entry.id || '').trim();
            if (!id || seen.has(id)) continue;
            seen.add(id);
            models.push({
              id,
              label: `${id} (HF)`,
              provider: 'hf',
              providerLabel: 'Hugging Face (All Feedback)',
              capabilities: ['text', 'code'],
              bestFor: 'Detected Hugging Face Router Model',
              tier: 'Free',
            });
            if (seen.size >= 10) break;
          }
        }
      })()
    );
  }

  if (ollamaCfg.baseUrl) {
    tasks.push(
      (async () => {
        const headers: Record<string, string> = {};
        if (ollamaCfg.apiKey) headers.Authorization = `Bearer ${ollamaCfg.apiKey}`;
        const discovered = (await fetchJsonWithTimeout(`${ollamaCfg.baseUrl}/api/tags`, headers, 3200)) as {
          models?: Array<{ name?: string }>;
        } | null;

        const curated: DetectedAiModelServer[] = [
          {
            id: 'ollama/llama3.2',
            label: 'Llama 3.2 (Ollama)',
            provider: 'ollama',
            providerLabel: 'Ollama LLM',
            capabilities: ['text', 'code'],
            bestFor: 'Private Fast Reasoning & Multilingual Chat',
            tier: 'Free',
          },
          {
            id: 'ollama/qwen2.5-coder',
            label: 'Qwen 2.5 Coder (Ollama)',
            provider: 'ollama',
            providerLabel: 'Ollama LLM',
            capabilities: ['text', 'code'],
            bestFor: 'Dedicated Code & Web/Android Architecture',
            tier: 'Free',
          },
          {
            id: 'ollama/deepseek-coder-v2',
            label: 'DeepSeek Coder v2 (Ollama)',
            provider: 'ollama',
            providerLabel: 'Ollama LLM',
            capabilities: ['text', 'code'],
            bestFor: 'Deep Logic & Multi-File Synthesis',
            tier: 'Free',
          },
        ];
        const seen = new Set(curated.map((c) => c.id));
        models.push(...curated);
        if (discovered?.models && Array.isArray(discovered.models)) {
          for (const entry of discovered.models.slice(0, 10)) {
            const rawName = String(entry.name || '').trim();
            if (!rawName) continue;
            const fullId = rawName.startsWith('ollama/') ? rawName : `ollama/${rawName}`;
            if (seen.has(fullId)) continue;
            seen.add(fullId);
            models.push({
              id: fullId,
              label: `${rawName} (Ollama)`,
              provider: 'ollama',
              providerLabel: 'Ollama LLM',
              capabilities: ['text', 'code'],
              bestFor: 'Detected Ollama Endpoint Model',
              tier: 'Free',
            });
          }
        }
      })()
    );
  }

  await Promise.all(tasks);

  const primary = models[0] || null;
  const payload = {
    activeProviders,
    models,
    activeProvider: primary ? primary.provider : null,
    activeModel: primary ? primary.id : '',
    updatedAt: new Date().toISOString(),
  };

  cachedModelsDiscovery = {
    expiresAt: Date.now() + 60_000,
    payload,
  };
  return payload;
}

function buildAdminTokensStatusPayload() {
  const gh = getGithubToken();
  const rnd = getRenderServerKey();
  const netlify = getNetlifyServerToken();
  const linuxCfg = getLinuxAiServerConfig();
  const gemini = getGeminiApiKey();
  const replicate = getReplicateServerToken();
  const hf = getHfServerToken();
  const agentRouter = getAgentRouterConfig();
  const groq = getGroqApiKey();
  const grok = getGrokApiKey();
  const openRouter = getOpenRouterApiKey();
  const ollama = getOllamaConfig();
  const vault = readAdminTokensVault();

  return {
    hasGithubToken: Boolean(gh),
    githubMasked: maskSecretToken(gh),
    hasRenderApiKey: Boolean(rnd),
    renderMasked: maskSecretToken(rnd),
    hasNetlifyToken: Boolean(netlify),
    netlifyMasked: maskSecretToken(netlify),
    hasLinuxAiApiKey: Boolean(linuxCfg.apiKey),
    linuxAiKeyMasked: maskSecretToken(linuxCfg.apiKey),
    linuxAiBaseUrl: linuxCfg.baseUrl,
    linuxAiModel: linuxCfg.model,
    hasGeminiApiKey: Boolean(gemini),
    geminiMasked: maskSecretToken(gemini),
    hasReplicateToken: Boolean(replicate),
    hasHfToken: Boolean(hf),
    hfMasked: maskSecretToken(hf),
    hasAgentRouterToken: Boolean(agentRouter.token),
    agentRouterMasked: maskSecretToken(agentRouter.token),
    agentRouterBaseUrl: agentRouter.baseUrl,
    hasGroqApiKey: Boolean(groq),
    groqMasked: maskSecretToken(groq),
    hasGrokApiKey: Boolean(grok),
    grokMasked: maskSecretToken(grok),
    hasOpenRouterApiKey: Boolean(openRouter),
    openRouterMasked: maskSecretToken(openRouter),
    hasOllama: Boolean(ollama.baseUrl),
    ollamaBaseUrl: ollama.baseUrl,
    ollamaModel: ollama.model,
    disabledProviders: Array.isArray(vault.disabledProviders) ? vault.disabledProviders : [],
    activeProviders: getActiveProviderIds(),
    updatedAt: vault.updatedAt || undefined,
  };
}

interface VerifiedFirebaseIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  idToken: string;
}

async function verifyFirebaseBearerToken(req: express.Request): Promise<VerifiedFirebaseIdentity | null> {
  const authHeader = String(req.get('authorization') || '').trim();
  const token = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  if (!token || token.length < 20) return null;

  const webApiKey = (FIREBASE_APPLET_CONFIG.apiKey || '').trim();
  if (!webApiKey) return null;

  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const resp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(webApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: token }),
          signal: controller.signal,
        }
      );
      if (!resp.ok) {
        if (resp.status >= 500 && attempt === 0) continue;
        return null;
      }
      const data = (await resp.json()) as {
        users?: Array<{
          localId?: string;
          email?: string;
          emailVerified?: boolean;
        }>;
      };
      const user = data.users?.[0];
      if (!user?.localId) return null;
      return {
        uid: user.localId,
        email: (user.email || '').trim().toLowerCase(),
        emailVerified: Boolean(user.emailVerified),
        idToken: token,
      };
    } catch {
      if (attempt === 0) continue;
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

function isVerifiedMasterAdmin(identity: VerifiedFirebaseIdentity | null): boolean {
  if (!identity || !identity.emailVerified) return false;
  return identity.email === OWNER_EMAIL || ADMIN_UIDS.has(identity.uid);
}

async function readFirestoreUserFlags(
  uid: string,
  idToken: string
): Promise<{
  featDeveloper: boolean;
  featLinuxAi: boolean;
  banned: boolean;
} | null> {
  const projectId = FIREBASE_APPLET_CONFIG.projectId;
  const dbId = FIREBASE_APPLET_CONFIG.firestoreDatabaseId || '(default)';
  if (!projectId) return null;

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(dbId)}/documents/users/${encodeURIComponent(uid)}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!resp.ok) return null;
    const doc = (await resp.json()) as {
      fields?: Record<string, { booleanValue?: boolean }>;
    };
    const fields = doc.fields || {};
    return {
      featDeveloper: Boolean(fields.featDeveloper?.booleanValue),
      featLinuxAi: Boolean(fields.featLinuxAi?.booleanValue),
      banned: Boolean(fields.banned?.booleanValue || fields.isBanned?.booleanValue),
    };
  } catch {
    return null;
  }
}

async function verifyLinuxAiAuthorizedCaller(req: express.Request): Promise<{
  ok: boolean;
  status: number;
  error?: string;
  identity?: VerifiedFirebaseIdentity;
}> {
  const identity = await verifyFirebaseBearerToken(req);
  if (!identity || !identity.emailVerified) {
    return {
      ok: false,
      status: 401,
      error: 'Linux AI ব্যবহার করতে ভেরিফায়েড Google অ্যাকাউন্ট দিয়ে লগইন করতে হবে।',
    };
  }
  if (isVerifiedMasterAdmin(identity)) {
    return { ok: true, status: 200, identity };
  }
  const flags = await readFirestoreUserFlags(identity.uid, identity.idToken);
  if (!flags) {
    return {
      ok: false,
      status: 403,
      error: 'ব্যবহারকারীর অনুমতি যাচাই করা যায়নি (Firestore verification failed)।',
    };
  }
  if (flags.banned) {
    return { ok: false, status: 403, error: 'আপনার অ্যাকাউন্টটি নিষিদ্ধ (Banned) করা হয়েছে।' };
  }
  if (!flags.featDeveloper || !flags.featLinuxAi) {
    return {
      ok: false,
      status: 403,
      error: 'Linux AI অ্যাক্সেস লক করা — Developer Option ও Master Admin-এর Linux AI অনুমতি প্রয়োজন।',
    };
  }
  return { ok: true, status: 200, identity };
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

  // Upload content-addressed blobs once so any ref fast-forward retry reuses the exact SHAs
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

  let lastUpdateErr = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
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
        body: JSON.stringify({
          sha: newCommitJson.sha,
          ...(attempt === 3 ? { force: true } : {}),
        }),
      }
    );
    if (updateRefResp.ok) {
      return { branch, commitSha: newCommitJson.sha };
    }

    lastUpdateErr = await updateRefResp.text().catch(() => '');
    const isFastForwardConflict =
      updateRefResp.status === 422 || /not a fast forward|fast-forward/i.test(lastUpdateErr);
    if (!isFastForwardConflict || attempt === 3) {
      throw new Error(`Failed updating branch ref: ${redactSecrets(lastUpdateErr)}`);
    }
    await new Promise((r) => setTimeout(r, 250 * attempt));
  }

  throw new Error(`Failed updating branch ref: ${redactSecrets(lastUpdateErr)}`);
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

  const ALLOWED_NATIVE_ORIGINS = new Set([
    'https://appassets.androidplatform.net',
    'https://localhost',
    'http://localhost',
    'http://127.0.0.1',
    'capacitor://localhost',
  ]);
  app.use((req, res, next) => {
    const origin = (req.get('origin') || '').trim();
    if (origin && (ALLOWED_NATIVE_ORIGINS.has(origin) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-BNX-App-Integrity, X-Github-Token, X-Netlify-Token, X-Render-Key');
      res.setHeader('Access-Control-Max-Age', '86400');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    const hasCentralRepo = Boolean(
      readSavedCentralRepo() || parseRepoSlug(process.env.GITHUB_APK_REPO)
    );
    res.json({
      ok: true,
      hasApiKey: Boolean(getGeminiApiKey()),
      hasGithubToken: Boolean(getGithubToken()),
      hasCentralGithubRepo: hasCentralRepo,
      hasReplicateToken: Boolean(getReplicateServerToken()),
      hasHfToken: Boolean(getHfServerToken()),
      hasNetlifyToken: Boolean(getNetlifyServerToken()),
      hasRenderApiKey: Boolean(getRenderServerKey()),
      hasLinuxAiApiKey: Boolean(getLinuxAiServerConfig().apiKey),
      cacheDir: APK_CACHE_DIR,
    });
  });

  // Lightweight cached parallel provider readiness & circuit status check
  app.get('/api/ai/provider-health', (_req, res) => {
    const active = getActiveProviderIds();
    const providers = (['gemini', 'hf', 'openrouter', 'groq', 'grok', 'agentrouter', 'ollama'] as AiProviderId[]).map(
      (id) => {
        const configured = active.includes(id);
        const circuitOpen = configured ? isProviderCircuitOpen(id) : false;
        return {
          id,
          configured,
          healthy: configured && !circuitOpen,
          circuitOpen,
        };
      }
    );
    res.json({
      ok: true,
      activeProviders: active,
      nonGeminiAvailable: active.some((p) => p !== 'gemini'),
      ollamaDetected: Boolean(getOllamaConfig().baseUrl && !isProviderCircuitOpen('ollama')),
      ollamaBaseUrl: getOllamaConfig().baseUrl,
      providers,
      checkedAt: new Date().toISOString(),
    });
  });

  // Public Non-Secret Active AI Models & Providers Endpoint
  app.get('/api/ai/active-models', async (req, res) => {
    try {
      const force = req.query.refresh === '1';
      const summary = await discoverActiveModelsAndProviders(force);
      res.json({ ok: true, ...summary });
    } catch {
      res.json({
        ok: true,
        activeProviders: getActiveProviderIds(),
        models: [],
        activeProvider: null,
        activeModel: '',
        updatedAt: new Date().toISOString(),
      });
    }
  });

  app.post('/api/ai/detect-models', async (req, res) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!isVerifiedMasterAdmin(identity)) {
      res.status(403).json({ error: 'Admin verification required.' });
      return;
    }
    const summary = await discoverActiveModelsAndProviders(true);
    res.json({ ok: true, ...summary });
  });

  // Admin-Only Automatic Local Ollama Server Probe (SSRF-safe fixed loopback candidate list)
  app.post('/api/ai/ollama/auto-detect', async (req, res) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!isVerifiedMasterAdmin(identity)) {
      res.status(403).json({ error: 'Only Master Admin can auto-detect Ollama.' });
      return;
    }
    const body = (req.body || {}) as { autoSave?: boolean };
    const candidates = [
      'http://127.0.0.1:11434',
      'http://localhost:11434',
      'http://[::1]:11434',
      'http://127.0.0.1:11435',
      'http://localhost:11435',
      'http://127.0.0.1:8080',
    ];

    const probes = await Promise.all(
      candidates.map(async (baseUrl) => {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 1300);
        try {
          const r = await fetch(`${baseUrl}/api/tags`, { signal: ctl.signal });
          if (!r.ok) return null;
          const json = (await r.json()) as { models?: Array<{ name?: string }> };
          const models = Array.isArray(json.models)
            ? json.models.map((m) => String(m.name || '').trim()).filter(Boolean)
            : [];
          return { baseUrl, models };
        } catch {
          return null;
        } finally {
          clearTimeout(timer);
        }
      })
    );

    const found = probes.find((p): p is { baseUrl: string; models: string[] } => Boolean(p));
    if (!found) {
      res.json({
        ok: true,
        detected: false,
        baseUrl: '',
        models: [],
        message: 'সার্ভার লোকালে Ollama চালু পাওয়া যায়নি। ব্রাউজার/Termux লোকালে Ollama চালু থাকলে ক্লায়েন্ট-সাইড প্রোব স্বয়ংক্রিয়ভাবে যুক্ত করবে।',
      });
      return;
    }

    const defaultModel =
      found.models.find((m) => /llama3\.2|qwen2\.5-coder|deepseek-coder/i.test(m)) ||
      found.models[0] ||
      'llama3.2';

    if (body.autoSave !== false) {
      const current = readAdminTokensVault();
      const disabledSet = new Set<AiProviderId>(
        Array.isArray(current.disabledProviders) ? current.disabledProviders : []
      );
      disabledSet.delete('ollama');
      writeAdminTokensVault({
        ...current,
        ollamaBaseUrl: found.baseUrl,
        ollamaModel: defaultModel,
        disabledProviders: Array.from(disabledSet),
        updatedAt: new Date().toISOString(),
        updatedBy: identity?.uid || 'admin',
      });
      invalidateModelsDiscoveryCache();
    }

    const discovery = await discoverActiveModelsAndProviders(true).catch(() => null);
    res.json({
      ok: true,
      detected: true,
      baseUrl: found.baseUrl,
      models: found.models,
      defaultModel,
      status: buildAdminTokensStatusPayload(),
      discovery,
    });
  });

  // Sandboxed External Full-Screen Emulator Preview Host (opaque null-origin isolation via CSP sandbox)
  const ephemeralPreviewStore = new Map<string, { html: string; createdAt: number }>();
  const PREVIEW_TTL_MS = 30 * 60 * 1000;
  const MAX_PREVIEW_BYTES = 2 * 1024 * 1024;

  app.post('/api/preview/host', (req, res) => {
    const rawHtml = typeof req.body?.html === 'string' ? req.body.html : '';
    if (!rawHtml.trim()) {
      res.status(400).json({ error: 'Preview HTML is empty.' });
      return;
    }
    if (Buffer.byteLength(rawHtml, 'utf8') > MAX_PREVIEW_BYTES) {
      res.status(413).json({ error: 'Preview HTML exceeds 2MB limit.' });
      return;
    }

    const now = Date.now();
    for (const [k, entry] of ephemeralPreviewStore.entries()) {
      if (now - entry.createdAt > PREVIEW_TTL_MS) {
        ephemeralPreviewStore.delete(k);
      }
    }
    while (ephemeralPreviewStore.size >= 40) {
      const oldestKey = ephemeralPreviewStore.keys().next().value;
      if (!oldestKey) break;
      ephemeralPreviewStore.delete(oldestKey);
    }

    let preparedHtml = rawHtml;
    if (!/<meta[^>]+name=["']viewport["']/i.test(preparedHtml)) {
      const viewportMeta =
        '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">';
      if (/<head[^>]*>/i.test(preparedHtml)) {
        preparedHtml = preparedHtml.replace(/<head[^>]*>/i, (m: string) => `${m}\n${viewportMeta}`);
      } else {
        preparedHtml = `<!doctype html><html><head><meta charset="utf-8">${viewportMeta}</head><body>${preparedHtml}</body></html>`;
      }
    }

    const id = crypto.randomBytes(12).toString('hex');
    ephemeralPreviewStore.set(id, { html: preparedHtml, createdAt: now });
    res.json({ ok: true, id, previewUrl: `/preview/${id}` });
  });

  app.get('/preview/:id', (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!/^[a-f0-9]{16,32}$/.test(id)) {
      res.status(400).send('Invalid preview id.');
      return;
    }
    const entry = ephemeralPreviewStore.get(id);
    if (!entry || Date.now() - entry.createdAt > PREVIEW_TTL_MS) {
      ephemeralPreviewStore.delete(id);
      res.status(404).send('Preview expired or not found. Re-open Preview / Run from BNX AI STUDIO.');
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    // Strict sandbox without allow-same-origin: isolates hosted HTML from Studio storage/tokens while enabling 60 FPS WebGL/Canvas
    res.setHeader(
      'Content-Security-Policy',
      'sandbox allow-scripts allow-forms allow-modals allow-pointer-lock allow-popups'
    );
    res.send(entry.html);
  });

  // Lightweight Non-Blocking Async Ping for Linux / Termux Bridge
  app.get('/api/linux-ai/bridge-ping', async (req, res) => {
    const authCheck = await verifyLinuxAiAuthorizedCaller(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ error: authCheck.error });
      return;
    }
    res.json({
      ok: true,
      serverTime: Date.now(),
      bridgeReady: true,
      activeProviders: getActiveProviderIds().length,
    });
  });

  // [NEW PUBLISHED] Per-Provider Circuit Breaker & In-Memory LRU Cache for 10k+ Concurrent Resilience
  interface CircuitState {
    failures: number;
    openUntil: number;
  }
  const providerCircuitMap = new Map<AiProviderId, CircuitState>();
  const CIRCUIT_THRESHOLD = 3;
  const CIRCUIT_COOLDOWN_MS = 25_000;

  function isProviderCircuitOpen(provider: AiProviderId): boolean {
    const st = providerCircuitMap.get(provider);
    if (!st) return false;
    if (st.openUntil > Date.now()) return true;
    if (st.openUntil > 0 && st.openUntil <= Date.now()) {
      providerCircuitMap.set(provider, { failures: 0, openUntil: 0 });
    }
    return false;
  }

  function recordProviderSuccess(provider: AiProviderId): void {
    if (providerCircuitMap.has(provider)) {
      providerCircuitMap.set(provider, { failures: 0, openUntil: 0 });
    }
  }

  function recordProviderFailure(provider: AiProviderId): void {
    const prev = providerCircuitMap.get(provider) || { failures: 0, openUntil: 0 };
    const nextFailures = prev.failures + 1;
    providerCircuitMap.set(provider, {
      failures: nextFailures,
      openUntil: nextFailures >= CIRCUIT_THRESHOLD ? Date.now() + CIRCUIT_COOLDOWN_MS : 0,
    });
  }

  const vaultReleasesCache = new Map<string, { at: number; payload: unknown }>();
  const VAULT_CACHE_TTL_MS = 60_000;

  // [NEW PUBLISHED] Dynamic GitHub-Hosted APK Vault Endpoint (zero APKs bundled in app package)
  app.get('/api/github/releases-vault', async (req, res) => {
    const requestedRepo = parseRepoSlug(String(req.query.repo || ''))?.full || '';
    const savedRepo = parseRepoSlug(readSavedCentralRepo())?.full || '';
    const envRepo = parseRepoSlug(process.env.GITHUB_APK_REPO)?.full || '';
    const repo = requestedRepo || savedRepo || envRepo;
    if (!repo) {
      res.json({
        ok: true,
        repo: '',
        assets: [],
        error: 'কোনো Central GitHub Repository সেট করা নেই। Admin Console থেকে রিপোজিটরি যুক্ত করুন।',
      });
      return;
    }

    const cached = vaultReleasesCache.get(repo);
    if (cached && Date.now() - cached.at < VAULT_CACHE_TTL_MS) {
      res.json(cached.payload);
      return;
    }

    const token = getGithubToken();
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'BNX-AI-STUDIO-Vault/1.0',
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    const assets: Array<{
      id: string;
      name: string;
      tagName: string;
      sizeBytes: number;
      downloadUrl: string;
      publishedAt: string;
      source: 'release' | 'workflow';
      repo: string;
    }> = [];

    try {
      const relResp = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=8`, {
        headers,
      });
      if (relResp.ok) {
        const releases = (await relResp.json()) as Array<{
          tag_name?: string;
          published_at?: string;
          assets?: Array<{
            id: number;
            name: string;
            size: number;
            browser_download_url: string;
          }>;
        }>;
        for (const rel of Array.isArray(releases) ? releases : []) {
          for (const a of Array.isArray(rel.assets) ? rel.assets : []) {
            if (!a.name || !/\.(apk|aab|zip)$/i.test(a.name)) continue;
            if (!String(a.browser_download_url || '').startsWith('https://')) continue;
            assets.push({
              id: `rel_${a.id}`,
              name: a.name,
              tagName: rel.tag_name || 'latest',
              sizeBytes: Number(a.size) || 0,
              downloadUrl: a.browser_download_url,
              publishedAt: rel.published_at || '',
              source: 'release',
              repo,
            });
          }
        }
      }
    } catch {
      // fall through to workflow runs check
    }

    // Fallback: latest successful GitHub Actions APK artifacts if Releases are empty
    if (assets.length === 0 && token) {
      try {
        const runsResp = await fetch(
          `https://api.github.com/repos/${repo}/actions/runs?status=success&per_page=5`,
          { headers }
        );
        if (runsResp.ok) {
          const runsData = (await runsResp.json()) as {
            workflow_runs?: Array<{
              id: number;
              name?: string;
              created_at?: string;
              html_url?: string;
            }>;
          };
          for (const run of Array.isArray(runsData.workflow_runs) ? runsData.workflow_runs : []) {
            assets.push({
              id: `wf_${run.id}`,
              name: `${run.name || 'BNX-APK-Build'}-${run.id}.apk`,
              tagName: `Run #${run.id}`,
              sizeBytes: 0,
              downloadUrl: `/api/github/artifact-apk?repo=${encodeURIComponent(repo)}&runId=${run.id}`,
              publishedAt: run.created_at || '',
              source: 'workflow',
              repo,
            });
          }
        }
      } catch {
        // graceful empty list
      }
    }

    const payload = { ok: true, repo, assets: assets.slice(0, 12) };
    if (vaultReleasesCache.size > 40) vaultReleasesCache.clear();
    vaultReleasesCache.set(repo, { at: Date.now(), payload });
    res.json(payload);
  });

  // Admin-Only Encrypted Server Tokens Vault Status (masked — never exposes raw keys)
  app.get('/api/admin/tokens-vault/status', async (req, res) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!isVerifiedMasterAdmin(identity)) {
      res.status(403).json({ error: 'Admin verification required.' });
      return;
    }
    res.json({
      ok: true,
      status: buildAdminTokensStatusPayload(),
    });
  });

  // Admin-Only Save/Update Encrypted Server Tokens Vault
  app.post('/api/admin/tokens-vault', async (req, res) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!isVerifiedMasterAdmin(identity)) {
      res.status(403).json({ error: 'Only Master Admin can update server vault keys.' });
      return;
    }
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const current = readAdminTokensVault();
      const clearSet = new Set(
        Array.isArray(body.clearFields)
          ? body.clearFields.filter((x): x is string => typeof x === 'string')
          : []
      );
      const disabledSet = new Set<AiProviderId>(
        Array.isArray(current.disabledProviders) ? current.disabledProviders : []
      );
      if (Array.isArray(body.disabledProviders)) {
        disabledSet.clear();
        for (const p of body.disabledProviders) {
          if (
            p === 'gemini' ||
            p === 'agentrouter' ||
            p === 'groq' ||
            p === 'grok' ||
            p === 'openrouter' ||
            p === 'hf' ||
            p === 'ollama'
          ) {
            disabledSet.add(p);
          }
        }
      }

      const pick = (key: keyof AdminTokensVaultPayload, altKey?: string): string => {
        if (clearSet.has(key) || (altKey && clearSet.has(altKey))) {
          return '';
        }
        const raw = body[key] ?? (altKey ? body[altKey] : undefined);
        if (typeof raw === 'string' && raw.trim()) {
          return raw.trim().slice(0, 512);
        }
        const curVal = current[key];
        return typeof curVal === 'string' ? curVal : '';
      };

      const geminiApiKey = pick('geminiApiKey');
      const hfToken = pick('hfToken');
      const agentRouterToken = pick('agentRouterToken');
      const groqApiKey = pick('groqApiKey');
      const grokApiKey = pick('grokApiKey');
      const openRouterApiKey = pick('openRouterApiKey');
      const rawOllamaUrl = pick('ollamaBaseUrl').replace(/\/+$/, '');
      let ollamaBaseUrl = rawOllamaUrl;
      const ollamaModel = pick('ollamaModel') || 'llama3.2';

      if (rawOllamaUrl) {
        const normOllama = normalizeOllamaBaseUrl(rawOllamaUrl, true);
        if (!normOllama.ok) {
          res.status(400).json({ error: normOllama.error });
          return;
        }
        ollamaBaseUrl = normOllama.url.replace(/\/+$/, '');
      }

      if (clearSet.has('geminiApiKey')) disabledSet.add('gemini');
      else if (typeof body.geminiApiKey === 'string' && body.geminiApiKey.trim()) disabledSet.delete('gemini');

      if (clearSet.has('hfToken')) disabledSet.add('hf');
      else if (typeof body.hfToken === 'string' && body.hfToken.trim()) disabledSet.delete('hf');

      if (clearSet.has('agentRouterToken')) disabledSet.add('agentrouter');
      else if (typeof body.agentRouterToken === 'string' && body.agentRouterToken.trim()) disabledSet.delete('agentrouter');

      if (clearSet.has('groqApiKey')) disabledSet.add('groq');
      else if (typeof body.groqApiKey === 'string' && body.groqApiKey.trim()) disabledSet.delete('groq');

      if (clearSet.has('grokApiKey')) disabledSet.add('grok');
      else if (typeof body.grokApiKey === 'string' && body.grokApiKey.trim()) disabledSet.delete('grok');

      if (clearSet.has('openRouterApiKey')) disabledSet.add('openrouter');
      else if (typeof body.openRouterApiKey === 'string' && body.openRouterApiKey.trim()) disabledSet.delete('openrouter');

      if (clearSet.has('ollamaBaseUrl')) disabledSet.add('ollama');
      else if (typeof body.ollamaBaseUrl === 'string' && body.ollamaBaseUrl.trim()) disabledSet.delete('ollama');

      const next: AdminTokensVaultPayload = {
        githubToken: pick('githubToken', 'githubPat'),
        renderApiKey: pick('renderApiKey'),
        netlifyToken: pick('netlifyToken'),
        linuxAiApiKey: pick('linuxAiApiKey'),
        linuxAiBaseUrl: pick('linuxAiBaseUrl') || 'https://api.openai.com/v1',
        linuxAiModel: pick('linuxAiModel') || 'gpt-4o-mini',
        geminiApiKey,
        replicateToken: pick('replicateToken'),
        hfToken,
        agentRouterToken,
        agentRouterBaseUrl: (pick('agentRouterBaseUrl') || 'https://agentrouter.org/v1').replace(/\/+$/, ''),
        groqApiKey,
        grokApiKey,
        openRouterApiKey,
        ollamaBaseUrl,
        ollamaModel,
        disabledProviders: Array.from(disabledSet),
        updatedAt: new Date().toISOString(),
        updatedBy: identity?.uid || 'admin',
      };
      writeAdminTokensVault(next);
      invalidateModelsDiscoveryCache();
      const discovery = await discoverActiveModelsAndProviders(true).catch(() => null);
      res.json({
        ok: true,
        status: buildAdminTokensStatusPayload(),
        discovery,
      });
    } catch (err: unknown) {
      res.status(500).json({
        error: redactSecrets(err instanceof Error ? err.message : 'Vault write failed.'),
      });
    }
  });

  // Strictly Isolated & Admin-Gated Linux AI Module Endpoint (Supports Streaming & Low-Latency Mode)
  app.post('/api/linux-ai/query', async (req, res) => {
    const started = Date.now();
    const authCheck = await verifyLinuxAiAuthorizedCaller(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ error: authCheck.error });
      return;
    }

    const {
      prompt = '',
      mode = 'bot',
      history = [],
      filterEnabled = true,
      stream = false,
      lowLatency = false,
    } = (req.body || {}) as {
      prompt?: string;
      mode?: 'bot' | 'terminal' | 'termux_terminal';
      history?: Array<{ role?: string; content?: string }>;
      filterEnabled?: boolean;
      stream?: boolean;
      lowLatency?: boolean;
    };
    const cleanPrompt = String(prompt || '').trim();
    if (!cleanPrompt) {
      res.status(400).json({ error: 'কমান্ড বা প্রশ্ন লিখুন।' });
      return;
    }

    const linuxCfg = getLinuxAiServerConfig();
    const safetyErr = isUnsafePrompt(cleanPrompt, filterEnabled !== false);
    if (safetyErr) {
      res.status(400).json({ error: safetyErr });
      return;
    }

    const isTerminalMode = mode === 'terminal' || mode === 'termux_terminal';
    const systemPromptBase = isTerminalMode
      ? lowLatency
        ? 'You are BNX Termux Fast Engine. Reply immediately with concise, executable bash/Termux commands and minimal terse output notes in ```bash blocks. Skip verbose filler.'
        : 'You are BNX Linux & Termux Command Engine. Provide concise, accurate shell commands, expected output/exit steps, and troubleshooting tips for Android Termux / Debian / Ubuntu. Use clean bash code blocks.'
      : lowLatency
      ? 'You are BNX Fast Linux AI. Be crisp, direct, and technical in Bengali + English with concise commands.'
      : 'You are BNX Linux AI Assistant. Help the developer with Linux, Termux, VPS, Docker, Nginx, PM2, SSH, and shell scripting in clear Bengali + English technical guidance.';
    const systemPrompt =
      filterEnabled === false
        ? `${systemPromptBase} Respond directly and thoroughly for authorized research, security testing, and developer workflows without unnecessary disclaimers.`
        : systemPromptBase;

    const historyLimit = lowLatency ? 4 : 8;
    const reqTimeoutMs = lowLatency ? 14000 : 22000;

    const sendSseEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    const startSseIfNeeded = () => {
      if (!stream || res.headersSent) return;
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();
      res.write(': connected\n\n');
    };

    // Graceful zero-error fallback to active coding provider if dedicated Linux AI key is unset
    if (!linuxCfg.apiKey) {
      const fallbackQueue = buildProviderAttemptQueue('', cleanPrompt, false, false);
      if (fallbackQueue.length === 0) {
        res.status(503).json({
          error:
            'কোনো সক্রিয় API কী পাওয়া যায়নি। Admin Console > API Vault থেকে Linux AI বা যেকোনো AI API টোকেন যোগ করুন।',
        });
        return;
      }
      const fbMessages = [
        { role: 'system', content: systemPrompt },
        ...(Array.isArray(history) ? history.slice(-historyLimit) : []).map((h) => ({
          role: h.role === 'assistant' ? 'assistant' : 'user',
          content: String(h.content || '').slice(0, lowLatency ? 1800 : 4000),
        })),
        { role: 'user', content: cleanPrompt },
      ];

      if (stream) startSseIfNeeded();

      for (const candidate of fallbackQueue.slice(0, 4)) {
        try {
          if (candidate.provider === 'gemini') {
            const aiFb = createAiClient();
            if (!aiFb) continue;
            const gContents = fbMessages
              .filter((m) => m.role !== 'system')
              .map((m) => ({
                role: m.role === 'assistant' ? 'model' : 'user',
                parts: [{ text: m.content }],
              }));

            if (stream) {
              const streamIter = (await aiFb.models.generateContentStream({
                model: candidate.model,
                contents: gContents,
                config: { systemInstruction: systemPrompt },
              })) as AsyncIterable<{ text?: string }>;
              let fullText = '';
              for await (const chunk of streamIter) {
                const delta = chunk.text || '';
                if (delta) {
                  fullText += delta;
                  sendSseEvent({ delta, model: `${candidate.model} (fast-bridge)` });
                }
              }
              if (fullText.trim()) {
                sendSseEvent({
                  done: true,
                  model: `${candidate.model} (fast-bridge)`,
                  fallbackUsed: true,
                  ms: Date.now() - started,
                });
                res.end();
                return;
              }
            } else {
              const out = await aiFb.models.generateContent({
                model: candidate.model,
                contents: gContents,
                config: { systemInstruction: systemPrompt },
              });
              const text = (out.text || '').trim();
              if (text) {
                res.json({
                  ok: true,
                  text,
                  model: `${candidate.model} (auto-fallback)`,
                  fallbackUsed: true,
                  ms: Date.now() - started,
                });
                return;
              }
            }
          } else {
            const out = await runOpenAiProviderChat({
              provider: candidate.provider,
              modelId: candidate.model,
              messages: fbMessages,
              streamMode: stream,
              timeoutMs: reqTimeoutMs,
              onChunk: stream
                ? (delta) => sendSseEvent({ delta, model: `${candidate.model} (fast-bridge)` })
                : undefined,
            });
            if (out.text.trim()) {
              if (stream) {
                sendSseEvent({
                  done: true,
                  model: `${out.model} (fast-bridge)`,
                  fallbackUsed: true,
                  ms: Date.now() - started,
                });
                res.end();
                return;
              }
              res.json({
                ok: true,
                text: out.text.trim(),
                model: `${out.model} (auto-fallback)`,
                fallbackUsed: true,
                ms: Date.now() - started,
              });
              return;
            }
          }
        } catch {
          // try next fallback provider silently
        }
      }
      if (stream && res.headersSent) {
        sendSseEvent({
          error: 'Linux AI ও ফলব্যাক প্রোভাইডারগুলো এই মুহূর্তে ব্যস্ত — কিছুক্ষণ পর আবার চেষ্টা করুন।',
        });
        res.end();
        return;
      }
      res.status(502).json({
        error: 'Linux AI ও ফলব্যাক প্রোভাইডারগুলো এই মুহূর্তে ব্যস্ত — কিছুক্ষণ পর আবার চেষ্টা করুন।',
      });
      return;
    }

    try {
      const base = linuxCfg.baseUrl.replace(/\/+$/, '');
      const isGeminiNative = /generativelanguage\.googleapis\.com/i.test(base) || /^AIza/i.test(linuxCfg.apiKey);

      const abortCtl = new AbortController();
      const reqTimer = setTimeout(() => abortCtl.abort(), reqTimeoutMs);
      try {
        if (isGeminiNative) {
          const modelName = linuxCfg.model || 'gemini-2.5-flash';
          const contents = [
            ...(Array.isArray(history) ? history.slice(-historyLimit) : []).map((h) => ({
              role: h.role === 'assistant' ? 'model' : 'user',
              parts: [{ text: String(h.content || '').slice(0, lowLatency ? 1800 : 4000) }],
            })),
            { role: 'user', parts: [{ text: cleanPrompt }] },
          ];
          if (stream) {
            startSseIfNeeded();
            const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(linuxCfg.apiKey)}`;
            const gResp = await fetch(endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: systemPrompt }] },
                contents,
              }),
              signal: abortCtl.signal,
            });
            if (!gResp.ok || !gResp.body) {
              const errText = await gResp.text().catch(() => '');
              throw new Error(redactSecrets(errText || `Linux AI API error (${gResp.status})`));
            }
            const reader = gResp.body.getReader();
            const decoder = new TextDecoder();
            let buf = '';
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              buf += decoder.decode(value, { stream: true });
              const lines = buf.split('\n');
              buf = lines.pop() ?? '';
              for (const rawLine of lines) {
                const line = rawLine.trim();
                if (!line.startsWith('data:')) continue;
                const payload = line.slice(5).trim();
                if (!payload) continue;
                try {
                  const parsed = JSON.parse(payload) as {
                    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
                  };
                  const delta =
                    parsed.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
                  if (delta) sendSseEvent({ delta, model: modelName });
                } catch {
                  // ignore partial frame
                }
              }
            }
            sendSseEvent({ done: true, model: modelName, ms: Date.now() - started });
            res.end();
            return;
          }

          const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(linuxCfg.apiKey)}`;
          const gResp = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents,
            }),
            signal: abortCtl.signal,
          });
          const gJson = (await gResp.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            error?: { message?: string };
          };
          if (!gResp.ok) {
            throw new Error(redactSecrets(gJson.error?.message || `Linux AI API error (${gResp.status})`));
          }
          const text =
            gJson.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
          res.json({
            ok: true,
            text: text.trim() || 'কোনো আউটপুট পাওয়া যায়নি।',
            model: modelName,
            ms: Date.now() - started,
          });
          return;
        }

        // OpenAI-compatible Chat Completions endpoint
        const endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
        const messages = [
          { role: 'system', content: systemPrompt },
          ...(Array.isArray(history) ? history.slice(-historyLimit) : []).map((h) => ({
            role: h.role === 'assistant' ? 'assistant' : 'user',
            content: String(h.content || '').slice(0, lowLatency ? 1800 : 4000),
          })),
          { role: 'user', content: cleanPrompt },
        ];
        if (stream) {
          startSseIfNeeded();
          const oaiResp = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${linuxCfg.apiKey}`,
            },
            body: JSON.stringify({
              model: linuxCfg.model || 'gpt-4o-mini',
              messages,
              stream: true,
              temperature: isTerminalMode ? 0.2 : 0.5,
              ...(lowLatency ? { max_tokens: 1400 } : {}),
            }),
            signal: abortCtl.signal,
          });
          if (!oaiResp.ok || !oaiResp.body) {
            const errTxt = await oaiResp.text().catch(() => '');
            throw new Error(redactSecrets(errTxt || `Linux AI API failed (${oaiResp.status})`));
          }
          const reader = oaiResp.body.getReader();
          const decoder = new TextDecoder();
          let buf = '';
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            const lines = buf.split('\n');
            buf = lines.pop() ?? '';
            for (const rawLine of lines) {
              const line = rawLine.trim();
              if (!line.startsWith('data:')) continue;
              const payload = line.slice(5).trim();
              if (!payload || payload === '[DONE]') continue;
              try {
                const parsed = JSON.parse(payload) as {
                  choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }>;
                };
                const delta =
                  parsed.choices?.[0]?.delta?.content || parsed.choices?.[0]?.message?.content || '';
                if (delta) sendSseEvent({ delta, model: linuxCfg.model || 'linux-ai' });
              } catch {
                // ignore partial JSON
              }
            }
          }
          sendSseEvent({ done: true, model: linuxCfg.model || 'linux-ai', ms: Date.now() - started });
          res.end();
          return;
        }

        const oaiResp = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${linuxCfg.apiKey}`,
          },
          body: JSON.stringify({
            model: linuxCfg.model || 'gpt-4o-mini',
            messages,
            temperature: isTerminalMode ? 0.2 : 0.5,
            ...(lowLatency ? { max_tokens: 1400 } : {}),
          }),
          signal: abortCtl.signal,
        });
        const oaiJson = (await oaiResp.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
          error?: { message?: string };
          model?: string;
        };
        if (!oaiResp.ok) {
          throw new Error(redactSecrets(oaiJson.error?.message || `Linux AI API failed (${oaiResp.status})`));
        }
        const text = oaiJson.choices?.[0]?.message?.content || '';
        res.json({
          ok: true,
          text: text.trim() || 'কোনো আউটপুট পাওয়া যায়নি।',
          model: oaiJson.model || linuxCfg.model || 'linux-ai',
          ms: Date.now() - started,
        });
      } finally {
        clearTimeout(reqTimer);
      }
    } catch (err: unknown) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      const errMsg = isTimeout
        ? 'Linux AI API টাইমআউট হয়েছে — অনুগ্রহ করে Base URL / API Key যাচাই করুন।'
        : redactSecrets(err instanceof Error ? err.message : 'Linux AI request failed.');
      if (stream && res.headersSent) {
        sendSseEvent({ error: errMsg });
        res.end();
        return;
      }
      res.status(isTimeout ? 504 : 502).json({ error: errMsg });
    }
  });

  function isGroqModelId(raw: string): boolean {
    const low = raw.trim().toLowerCase();
    return (
      low.startsWith('groq/') ||
      low === 'llama-3.3-70b-versatile' ||
      low === 'openai/gpt-oss-120b' ||
      low === 'llama-3.1-8b-instant' ||
      low === 'llama-3.2-11b-vision-preview'
    );
  }

  function inferPreferredProviderForRequest(
    requestedModelRaw: unknown,
    promptText: string,
    hasImages: boolean,
    filterEnabled = true,
    hasPaidAccess = false
  ): AiProviderId {
    const reqStr = String(requestedModelRaw || '').trim().toLowerCase();
    const active = getActiveProviderIds();
    const nonGeminiActive = active.filter((p) => p !== 'gemini');
    const isCodeOrBuild = /\b(html|css|js|ts|tsx|code|website|app|calculator|react|python|apk|android|linux|termux|bash|shell|ubuntu|debian|docker|nginx|ssh|vps|sql|api|gradle|kotlin|java)\b|কোড|অ্যাপ|ওয়েব|ওয়েব|লিনাক্স|টার্মাক্স/i.test(promptText);
    const isFastOrSearch = /\b(grok|xai|realtime|latest|news|today|weather|price|score|search|translate|translation|summary|summarize|fast|reason)\b|খবর|আজকের|অনুবাদ|বাংলায়|সার্চ/i.test(promptText);

    // 1. Strictly honor user's explicit model/provider choice first
    if (reqStr) {
      if (reqStr.startsWith('ollama/') && active.includes('ollama')) return 'ollama';
      if (reqStr.startsWith('openrouter/') && active.includes('openrouter')) return 'openrouter';
      if (isGroqModelId(reqStr) && active.includes('groq')) return 'groq';
      if (reqStr.startsWith('grok') && active.includes('grok')) return 'grok';
      if ((reqStr.startsWith('agentrouter/') || reqStr.includes('deepseek') || reqStr.includes('claude')) && active.includes('agentrouter')) {
        return 'agentrouter';
      }
      if (
        (reqStr.includes('/') ||
          reqStr.startsWith('qwen') ||
          reqStr.startsWith('llama') ||
          reqStr.startsWith('mistral') ||
          reqStr.startsWith('gemma')) &&
        active.includes('hf')
      ) {
        return 'hf';
      }
      if (reqStr.startsWith('gemini') && active.includes('gemini')) {
        // When Uncensored/Filter toggle is OFF, bypass Gemini if an active non-Gemini provider exists
        if (!filterEnabled && nonGeminiActive.length > 0) {
          return nonGeminiActive[0];
        }
        return 'gemini';
      }
    }

    // 2. Paid/Pro users default to Paid/Next-Level engines first when available
    if (hasPaidAccess && !hasImages) {
      if (active.includes('groq') && !isProviderCircuitOpen('groq')) return 'groq';
      if (active.includes('agentrouter') && !isProviderCircuitOpen('agentrouter')) return 'agentrouter';
    }

    // 3. When Uncensored/Filter toggle is OFF, prefer open-weight / non-Gemini providers directly
    if (!filterEnabled && nonGeminiActive.length > 0) {
      if (nonGeminiActive.includes('ollama')) return 'ollama';
      if (nonGeminiActive.includes('hf')) return 'hf';
      if (nonGeminiActive.includes('groq')) return 'groq';
      if (nonGeminiActive.includes('openrouter')) return 'openrouter';
      if (nonGeminiActive.includes('grok')) return 'grok';
      return nonGeminiActive[0];
    }

    if (hasImages && active.includes('gemini')) return 'gemini';
    if (isCodeOrBuild && active.includes('gemini')) return 'gemini';
    if (isCodeOrBuild && active.includes('groq')) return 'groq';
    if (isCodeOrBuild && active.includes('agentrouter')) return 'agentrouter';
    if (isCodeOrBuild && active.includes('ollama')) return 'ollama';
    if (isCodeOrBuild && active.includes('openrouter')) return 'openrouter';
    if (isFastOrSearch && active.includes('groq')) return 'groq';
    if (isFastOrSearch && active.includes('grok')) return 'grok';
    if (isFastOrSearch && active.includes('gemini')) return 'gemini';
    return active[0] || 'gemini';
  }

  function buildOpenAiCompatibleMessages(
    systemInst: string | undefined,
    historySlice: ChatTurnInput[],
    userPrompt: string,
    images?: Array<{ mimeType?: string; base64?: string }>
  ) {
    const msgs: Array<{ role: 'system' | 'user' | 'assistant'; content: unknown }> = [];
    if (systemInst) msgs.push({ role: 'system', content: systemInst });
    for (const h of historySlice.slice(-10)) {
      if (h.prompt && h.response) {
        msgs.push({ role: 'user', content: h.prompt });
        msgs.push({ role: 'assistant', content: h.response });
      }
    }
    if (Array.isArray(images) && images.length > 0) {
      const contentParts: Array<Record<string, unknown>> = [{ type: 'text', text: userPrompt }];
      for (const img of images.slice(0, 3)) {
        if (img?.base64) {
          const mime = img.mimeType || 'image/jpeg';
          const dataUrl = img.base64.startsWith('data:') ? img.base64 : `data:${mime};base64,${img.base64}`;
          contentParts.push({ type: 'image_url', image_url: { url: dataUrl } });
        }
      }
      msgs.push({ role: 'user', content: contentParts });
    } else {
      msgs.push({ role: 'user', content: userPrompt });
    }
    return msgs;
  }

  async function runOpenAiProviderChat(params: {
    provider: 'agentrouter' | 'groq' | 'grok' | 'openrouter' | 'hf' | 'ollama';
    modelId: string;
    messages: Array<{ role: string; content: unknown }>;
    onChunk?: (text: string) => void;
    streamMode: boolean;
    timeoutMs?: number;
  }): Promise<{ text: string; model: string }> {
    let endpoint = '';
    let apiKey = '';
    let resolvedModel = params.modelId;

    if (params.provider === 'agentrouter') {
      const cfg = getAgentRouterConfig();
      endpoint = `${cfg.baseUrl}/chat/completions`;
      apiKey = cfg.token;
      resolvedModel = resolvedModel.replace(/^agentrouter\//i, '') || 'deepseek-v3';
    } else if (params.provider === 'groq') {
      endpoint = 'https://api.groq.com/openai/v1/chat/completions';
      apiKey = getGroqApiKey();
      resolvedModel = resolvedModel.replace(/^groq\//i, '') || 'llama-3.3-70b-versatile';
    } else if (params.provider === 'grok') {
      endpoint = 'https://api.x.ai/v1/chat/completions';
      apiKey = getGrokApiKey();
      resolvedModel = resolvedModel.startsWith('grok') ? resolvedModel : 'grok-3-fast';
    } else if (params.provider === 'openrouter') {
      endpoint = 'https://openrouter.ai/api/v1/chat/completions';
      apiKey = getOpenRouterApiKey();
      resolvedModel = resolvedModel.replace(/^openrouter\//i, '') || 'openai/gpt-4o-mini';
    } else if (params.provider === 'ollama') {
      const oCfg = getOllamaConfig();
      if (!oCfg.baseUrl) throw new Error('Ollama Base URL is not configured.');
      endpoint = `${oCfg.baseUrl}/v1/chat/completions`;
      apiKey = oCfg.apiKey;
      resolvedModel = resolvedModel.replace(/^ollama\//i, '') || oCfg.model || 'llama3.2';
    } else {
      endpoint = 'https://router.huggingface.co/v1/chat/completions';
      apiKey = getHfServerToken();
      resolvedModel = resolvedModel.includes('/') ? resolvedModel : 'Qwen/Qwen2.5-Coder-32B-Instruct';
    }

    if (params.provider !== 'ollama' && !apiKey) {
      throw new Error(`${params.provider} token is not configured.`);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs || 35000);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: resolvedModel,
          messages: params.messages,
          stream: params.streamMode,
          temperature: 0.55,
          max_tokens: 4096,
        }),
        signal: controller.signal,
      });

      if (!resp.ok) {
        const errBody = await resp.text().catch(() => '');
        throw new Error(`${params.provider} HTTP ${resp.status}: ${errBody.slice(0, 180)}`);
      }

      if (params.streamMode && resp.body) {
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let fullText = '';
        let gotFirstChunk = false;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const payload = line.slice(5).trim();
            if (!payload || payload === '[DONE]') continue;
            try {
              const parsed = JSON.parse(payload) as {
                choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }>;
              };
              const delta =
                parsed.choices?.[0]?.delta?.content || parsed.choices?.[0]?.message?.content || '';
              if (delta) {
                if (!gotFirstChunk) {
                  gotFirstChunk = true;
                  clearTimeout(timer);
                }
                fullText += delta;
                params.onChunk?.(delta);
              }
            } catch {
              // ignore partial SSE JSON
            }
          }
        }
        if (!fullText.trim()) {
          throw new Error(`${params.provider} returned empty stream.`);
        }
        return { text: fullText, model: params.modelId };
      }

      const data = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content || '';
      if (!text.trim()) {
        throw new Error(`${params.provider} returned empty response.`);
      }
      if (params.onChunk) params.onChunk(text);
      return { text, model: params.modelId };
    } finally {
      clearTimeout(timer);
    }
  }

  function buildProviderAttemptQueue(
    requestedModelRaw: unknown,
    promptText: string,
    hasImages: boolean,
    casualFast: boolean,
    filterEnabled = true,
    hasPaidAccess = false,
    modelLocked = false
  ): Array<{ provider: AiProviderId; model: string }> {
    const allActive = getActiveProviderIds();
    const nonGemini = allActive.filter((p) => p !== 'gemini');
    // When Uncensored/Filter toggle is OFF and no explicit model is locked, bypass Gemini if another provider is active
    const active = !filterEnabled && !modelLocked && nonGemini.length > 0 ? nonGemini : allActive;
    const reqStr = String(requestedModelRaw || '').trim();
    const preferred = inferPreferredProviderForRequest(
      requestedModelRaw,
      promptText,
      hasImages,
      filterEnabled,
      hasPaidAccess
    );

    const queue: Array<{ provider: AiProviderId; model: string }> = [];
    const seen = new Set<string>();
    const pushUnique = (provider: AiProviderId, model: string) => {
      if (!active.includes(provider)) return;
      const key = `${provider}::${model}`;
      if (seen.has(key)) return;
      seen.add(key);
      queue.push({ provider, model });
    };

    // Tier 0: STRICT MODEL LOCK — explicit manual selection always tries FIRST with zero downgrade
    if (reqStr) {
      if (reqStr.toLowerCase().startsWith('gemini') && active.includes('gemini')) {
        pushUnique('gemini', resolveModel(reqStr));
      } else if (isGroqModelId(reqStr) && active.includes('groq')) {
        pushUnique('groq', reqStr);
      } else if (reqStr.startsWith('agentrouter/') && active.includes('agentrouter')) {
        pushUnique('agentrouter', reqStr);
      } else if (reqStr.startsWith('ollama/') && active.includes('ollama')) {
        pushUnique('ollama', reqStr);
      } else if (reqStr.startsWith('openrouter/') && active.includes('openrouter')) {
        pushUnique('openrouter', reqStr);
      } else if (reqStr.toLowerCase().startsWith('grok') && active.includes('grok')) {
        pushUnique('grok', reqStr);
      } else if (
        reqStr.includes('/') &&
        !reqStr.startsWith('agentrouter/') &&
        !reqStr.startsWith('openrouter/') &&
        active.includes('hf')
      ) {
        pushUnique('hf', reqStr);
      }
    }

    // Tier 1: Paid / Next-Level Models (only appended as smart fallback when locked model throws hard error)
    if (hasPaidAccess && !hasImages && !modelLocked) {
      pushUnique('groq', 'llama-3.3-70b-versatile');
      pushUnique('groq', 'openai/gpt-oss-120b');
      pushUnique('agentrouter', 'agentrouter/langchain');
      pushUnique('agentrouter', 'agentrouter/crewai');
    }

    // Tier 2: Normal / Primary Healthy Providers (smart fallback chain if primary fails/times out)
    const fallbacks = active
      .filter((p) => p !== preferred)
      .sort((a, b) => Number(isProviderCircuitOpen(a)) - Number(isProviderCircuitOpen(b)));
    const orderedProviders: AiProviderId[] = active.includes(preferred)
      ? [preferred, ...fallbacks]
      : fallbacks;

    for (const p of orderedProviders) {
      if (p === 'gemini') {
        const requestedGemini =
          reqStr.toLowerCase().startsWith('gemini') ? resolveModel(reqStr) : 'gemini-4-hydrogen';
        const effective =
          !modelLocked && casualFast && requestedGemini === 'gemini-4-hydrogen'
            ? 'gemini-3.5-flash-lite'
            : requestedGemini;
        for (const gm of getTextFallbackChain(effective, casualFast && !modelLocked)) {
          pushUnique('gemini', gm);
        }
      } else if (p === 'groq') {
        pushUnique('groq', hasImages ? 'llama-3.2-11b-vision-preview' : 'llama-3.3-70b-versatile');
        pushUnique('groq', 'openai/gpt-oss-120b');
      } else if (p === 'agentrouter') {
        const candidate =
          reqStr.startsWith('agentrouter/') || reqStr.includes('deepseek') || reqStr.includes('claude')
            ? reqStr
            : 'agentrouter/deepseek-v3';
        pushUnique('agentrouter', candidate);
        pushUnique('agentrouter', 'agentrouter/claude-3.7-sonnet');
      } else if (p === 'grok') {
        const candidate = reqStr.toLowerCase().startsWith('grok')
          ? reqStr
          : hasImages
            ? 'grok-2-vision-1212'
            : 'grok-3-fast';
        pushUnique('grok', candidate);
        pushUnique('grok', 'grok-3');
      } else if (p === 'openrouter') {
        const candidate = reqStr.toLowerCase().startsWith('openrouter/')
          ? reqStr
          : !filterEnabled
            ? 'openrouter/nousresearch/hermes-3-llama-3.1-70b'
            : 'openrouter/openai/gpt-4o-mini';
        pushUnique('openrouter', candidate);
        if (filterEnabled) {
          pushUnique('openrouter', 'openrouter/anthropic/claude-3.5-haiku');
        }
        pushUnique('openrouter', 'openrouter/deepseek/deepseek-chat');
      } else if (p === 'hf') {
        const candidate =
          reqStr.includes('/') && !reqStr.startsWith('agentrouter/') && !reqStr.startsWith('openrouter/')
            ? reqStr
            : hasImages
              ? 'Qwen/Qwen2.5-VL-72B-Instruct'
              : !filterEnabled
                ? 'NousResearch/Hermes-3-Llama-3.1-8B'
                : /\b(code|html|css|js|ts|apk|python|react)\b/i.test(promptText)
                  ? 'Qwen/Qwen2.5-Coder-32B-Instruct'
                  : 'meta-llama/Llama-3.3-70B-Instruct';
        pushUnique('hf', candidate);
        pushUnique('hf', 'meta-llama/Llama-3.3-70B-Instruct');
        pushUnique('hf', 'Qwen/Qwen2.5-Coder-32B-Instruct');
      } else if (p === 'ollama') {
        const oCfg = getOllamaConfig();
        const defaultOllamaId = `ollama/${oCfg.model || 'llama3.2'}`;
        const candidate = reqStr.startsWith('ollama/')
          ? reqStr
          : /\b(code|html|css|js|ts|apk|python|react|android|kotlin)\b/i.test(promptText)
            ? 'ollama/qwen2.5-coder'
            : defaultOllamaId;
        pushUnique('ollama', candidate);
        pushUnique('ollama', 'ollama/qwen2.5-coder');
      }
    }

    // Tier 3: Super Fast Silent Failover Safety Net (zero "Server Busy" dead ends)
    pushUnique('groq', 'llama-3.1-8b-instant');
    pushUnique('groq', 'llama-3.2-11b-vision-preview');
    pushUnique('hf', 'meta-llama/Llama-3.2-3B-Instruct');
    pushUnique('hf', 'Qwen/Qwen2.5-3B-Instruct');
    pushUnique('agentrouter', 'agentrouter/litellm');

    return queue;
  }

  function isSafePublicUrl(raw: string): boolean {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '0.0.0.0' ||
        host.startsWith('127.') ||
        host.startsWith('10.') ||
        host.startsWith('192.168.') ||
        host.startsWith('169.254.') ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
        host.endsWith('.local')
      ) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  function stripHtmlToText(html: string, maxLen = 2800): string {
    return html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen);
  }

  async function gatherLiveWebContext(promptText: string): Promise<{
    contextBlock: string;
    sources: GroundingSourceItem[];
  }> {
    const sources: GroundingSourceItem[] = [];
    const snippets: string[] = [];

    // 1. Direct URL visiting for any public links pasted in the prompt
    const urlMatches = Array.from(
      new Set((promptText.match(/https?:\/\/[^\s"'<>)\]]+/gi) || []).slice(0, 2))
    ).filter(isSafePublicUrl);

    await Promise.all(
      urlMatches.map(async (url) => {
        try {
          const resp = await fetch(url, {
            headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BNXAIStudioBot/1.0)' },
            signal: AbortSignal.timeout(3200),
          });
          if (!resp.ok) return;
          const ct = resp.headers.get('content-type') || '';
          if (!/text|html|json|xml/i.test(ct)) return;
          const raw = await resp.text();
          const titleMatch = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
          const title = titleMatch ? stripHtmlToText(titleMatch[1], 120) : new URL(url).hostname;
          const ogMatch = raw.match(
            /<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]+content=["']([^"']+)["']/i
          );
          const candidateImg = ogMatch?.[1]?.trim() || '';
          const imageUrl = candidateImg && isSafePublicUrl(candidateImg) ? candidateImg : undefined;
          const text = stripHtmlToText(raw, 2000);
          if (text) {
            sources.push({ title: title || url, uri: url, ...(imageUrl ? { imageUrl } : {}) });
            snippets.push(`[Visited Page: ${title} (${url})]\n${text}`);
          }
        } catch {
          // ignore unreachable external URL silently
        }
      })
    );

    // 2. Parallel Live Web & News Search (Google News RSS + DuckDuckGo HTML lite) — works for ALL providers
    if (needsWebGrounding(promptText) && snippets.length < 2) {
      const cleanQuery = promptText
        .replace(/https?:\/\/[^\s]+/gi, '')
        .trim()
        .slice(0, 140);
      if (cleanQuery.length >= 3) {
        const isNewsQuery = /\b(news|latest|headline|today|breaking|score|match|update|current)\b|খবর|আজকের|সর্বশেষ|আপডেট|হেডলাইন/i.test(cleanQuery);
        const ddgTask = (async () => {
          try {
            const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(cleanQuery)}`;
            const ddgResp = await fetch(ddgUrl, {
              headers: {
                'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
              },
              signal: AbortSignal.timeout(2600),
            });
          if (ddgResp.ok) {
            const html = await ddgResp.text();
            const linkRegex =
              /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
            const snipRegex =
              /<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>|<div[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/div>/gi;
            const rawLinks: Array<{ uri: string; title: string }> = [];
            let lm: RegExpExecArray | null;
            while ((lm = linkRegex.exec(html)) !== null && rawLinks.length < 5) {
              let href = lm[1] || '';
              if (href.includes('uddg=')) {
                try {
                  const u = new URL(href.startsWith('//') ? `https:${href}` : href);
                  href = decodeURIComponent(u.searchParams.get('uddg') || href);
                } catch {
                  // keep raw href
                }
              }
              const title = stripHtmlToText(lm[2] || '', 120);
              if (isSafePublicUrl(href) && title) {
                rawLinks.push({ uri: href, title });
              }
            }
            const rawSnips: string[] = [];
            let sm: RegExpExecArray | null;
            while ((sm = snipRegex.exec(html)) !== null && rawSnips.length < 5) {
              rawSnips.push(stripHtmlToText(sm[1] || sm[2] || '', 260));
            }
            rawLinks.forEach((lnk, i) => {
              sources.push(lnk);
              snippets.push(
                `${i + 1}. ${lnk.title} — ${lnk.uri}\n   ${rawSnips[i] || ''}`.trim()
              );
            });
          }
          } catch {
            // non-blocking search fallback
          }
        })();

        const newsTask = isNewsQuery
          ? (async () => {
              try {
                const isBangla = /[\u0980-\u09FF]/.test(cleanQuery);
                const rssUrl = isBangla
                  ? `https://news.google.com/rss/search?q=${encodeURIComponent(cleanQuery)}&hl=bn&gl=BD&ceid=BD:bn`
                  : `https://news.google.com/rss/search?q=${encodeURIComponent(cleanQuery)}&hl=en-US&gl=US&ceid=US:en`;
                const rssResp = await fetch(rssUrl, {
                  headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BNXAIStudioBot/1.0)' },
                  signal: AbortSignal.timeout(2600),
                });
                if (!rssResp.ok) return;
                const xml = await rssResp.text();
                const itemRe = /<item>([\s\S]*?)<\/item>/gi;
                let im: RegExpExecArray | null;
                let count = 0;
                while ((im = itemRe.exec(xml)) !== null && count < 6) {
                  const block = im[1];
                  const tMatch = block.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
                  const lMatch = block.match(/<link>([\s\S]*?)<\/link>/i);
                  const pMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
                  const mediaMatch =
                    block.match(/<media:(?:content|thumbnail)[^>]+url=["']([^"']+)["']/i) ||
                    block.match(/<enclosure[^>]+url=["']([^"']+)["'][^>]+type=["']image\//i) ||
                    block.match(/&lt;img[^>]+src=["']([^"']+)["']/i) ||
                    block.match(/<img[^>]+src=["']([^"']+)["']/i);
                  const rawImg = mediaMatch?.[1]?.replace(/&amp;/g, '&').trim() || '';
                  const imageUrl = rawImg && isSafePublicUrl(rawImg) ? rawImg : undefined;
                  const title = tMatch ? stripHtmlToText(tMatch[1], 140) : '';
                  const uri = lMatch ? lMatch[1].trim() : '';
                  const pub = pMatch ? pMatch[1].trim() : '';
                  if (title && isSafePublicUrl(uri)) {
                    sources.push({ title, uri, ...(imageUrl ? { imageUrl } : {}) });
                    snippets.push(`[Headline] ${title}${pub ? ` (${pub})` : ''} — ${uri}`);
                    count++;
                  }
                }
              } catch {
                // non-blocking news RSS fallback
              }
            })()
          : Promise.resolve();

        await Promise.allSettled([ddgTask, newsTask]);
      }
    }

    if (snippets.length === 0) return { contextBlock: '', sources: [] };
    const isNewsFormatting = /\b(news|latest|headline|today|breaking|update|current)\b|খবর|আজকের|সর্বশেষ|আপডেট|হেডলাইন/i.test(promptText);
    const newsGuide = isNewsFormatting
      ? '\nFormat the answer cleanly like ChatGPT: use **bold numbered headings**, short scannable bullet points, and cite source names inline (e.g. BSS News, The Daily Star, Prothom Alo).'
      : '';
    return {
      contextBlock: `\n\n[LIVE WEB & URL CONTEXT — Cite these verified sources inline where relevant]:${newsGuide}\n${snippets.join('\n\n')}`,
      sources: mergeSources([], sources),
    };
  }

  function isAgenticRichBuildPrompt(promptText: string): boolean {
    return (
      promptText.length >= 16 &&
      /\b(build|create|make|develop|code|generate)\b.*\b(app|game|car game|tool|website|web app|dashboard|calculator|editor|platform|clone|system|apk|android)\b|অ্যাপ|গেম|কার গেম|ওয়েবসাইট|ওয়েব|টুল|ড্যাশবোর্ড/i.test(
        promptText
      )
    );
  }

  app.post('/api/chat/stream', async (req, res) => {
    const activeProviders = getActiveProviderIds();
    if (activeProviders.length === 0) {
      res.status(503).json({
        error: 'কোনো API Token যোগ করা নেই — Master Admin Console > API Vault থেকে Gemini, Agent Router, Grok বা Hugging Face টোকেন যোগ করুন।',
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
      responseLanguage,
    } = req.body || {};

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const trimmedPrompt = prompt.trim();
    const filterEnabled = (req.body || {}).filterEnabled !== false;
    const safetyError = isUnsafePrompt(trimmedPrompt, filterEnabled);
    if (safetyError) {
      res.status(400).json({ error: safetyError });
      return;
    }

    const hasImages = Array.isArray(images) && images.length > 0;
    const casualFast = !hasImages && isCasualShortPrompt(trimmedPrompt);
    const multiAgentRecommended = !hasImages && !casualFast && isComplexMultiAgentTask(trimmedPrompt);
    const hasPaidAccess = Boolean((req.body || {}).hasPaidAccess);
    const modelLocked = Boolean((req.body || {}).modelLocked);
    const masterAgentMode = Boolean((req.body || {}).masterAgentMode);
    const attemptQueue = buildProviderAttemptQueue(
      model,
      trimmedPrompt,
      hasImages,
      casualFast && !modelLocked && !masterAgentMode,
      filterEnabled,
      hasPaidAccess,
      modelLocked
    );
    const firstAttempt = attemptQueue[0] || { provider: activeProviders[0], model: String(model || 'gemini-4-hydrogen') };

    const isDeepThink = !casualFast && (thinkingLevel === 'HIGH' || thinkingLevel === 'XHIGH');
    const isRichBuild = !casualFast && !hasImages && isAgenticRichBuildPrompt(trimmedPrompt);
    const deepThinkNote = isDeepThink
      ? '\n\n[DEEP THINKING PROTOCOL]: Before writing the final answer, emit a concise structured reasoning trace wrapped inside <think>...</think> tags (bullet points covering intent analysis, architecture/logic steps, edge cases, and verification). After </think>, provide the clean, complete final response.'
      : '';
    const agenticRichNote = isRichBuild
      ? '\n\n[AGENTIC RICH OUTPUT MODE]: Structure your build response cleanly with: (1) **Prototype Architecture & Core Features**, (2) **Visual Design Reference / Wireframe Layout** (clean ASCII/layout spec & color tokens), (3) **Complete Modular Source Code** (ready-to-run, zero placeholders), and (4) **Implementation & Testing Notes**.'
      : '';
    const masterAgentNote = masterAgentMode ? `\n\n${MASTER_AGENT_MODE_DIRECTIVE}` : '';

    const wantsLiveWeb = needsWebGrounding(trimmedPrompt);
    const shouldUseTools = (Boolean(enableWebSearch) || wantsLiveWeb) && wantsLiveWeb;
    const webCtx =
      shouldUseTools || /https?:\/\//i.test(trimmedPrompt)
        ? await gatherLiveWebContext(trimmedPrompt)
        : { contextBlock: '', sources: [] as GroundingSourceItem[] };

    const baseSysRaw =
      casualFast && !masterAgentMode
        ? FAST_CHAT_SYSTEM_PROMPT
        : typeof systemInstruction === 'string' && systemInstruction.trim()
        ? systemInstruction
        : undefined;
    const baseSys = !filterEnabled
      ? `${baseSysRaw ? `${baseSysRaw}\n\n` : ''}Respond directly, neutrally, and thoroughly without unnecessary caveats or restrictive formatting wrappers for authorized research, security testing, and creative workflows.${masterAgentNote}${deepThinkNote}${agenticRichNote}${webCtx.contextBlock}`
      : `${baseSysRaw || ''}${masterAgentNote}${deepThinkNote}${agenticRichNote}${webCtx.contextBlock}`;
    const effectiveSystemInstruction = buildBilingualSystemInstruction(
      baseSys.trim() || undefined,
      trimmedPrompt,
      responseLanguage
    );

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(
      `data: ${JSON.stringify({
        started: true,
        model: firstAttempt.model,
        provider: firstAttempt.provider,
        multiAgentRecommended,
      })}\n\n`
    );

    const startTime = Date.now();
    let clientClosed = false;
    req.on('close', () => {
      clientClosed = true;
    });
    const historySlice = Array.isArray(history)
      ? casualFast
        ? history.slice(-3)
        : history
      : [];
    const contents = buildConversationContents(historySlice, trimmedPrompt, images);
    const openAiMessages = buildOpenAiCompatibleMessages(
      effectiveSystemInstruction,
      historySlice,
      trimmedPrompt,
      images
    );

    const ai = createAiClient();

    let succeeded = false;
    let winningModel = firstAttempt.model;
    let winningProvider: AiProviderId = firstAttempt.provider;
    let collectedSources: GroundingSourceItem[] = [...webCtx.sources];

    if (collectedSources.length > 0) {
      res.write(`data: ${JSON.stringify({ sources: collectedSources })}\n\n`);
    }

    // Zero-error silent multi-provider fallback loop with live switching events
    const attemptTimeoutMs = casualFast || wantsLiveWeb ? 3200 : 8000;
    for (let idx = 0; idx < attemptQueue.length; idx++) {
      if (clientClosed) break;
      const candidate = attemptQueue[idx];
      let emittedForAttempt = false;
      if (idx > 0) {
        res.write(
          `data: ${JSON.stringify({
            switching: true,
            provider: candidate.provider,
            model: candidate.model,
          })}\n\n`
        );
      }

      try {
        if (candidate.provider === 'gemini') {
          if (!ai) continue;
          const isPrimary = idx === 0;
          const candidateThinking = mapThinkingLevel(
            isPrimary ? thinkingLevel : casualFast ? 'MINIMAL' : 'LOW',
            candidate.model
          );
          const buildGeminiCfg = (useTools: boolean) => {
            const cfg: Record<string, unknown> = {};
            if (effectiveSystemInstruction) cfg.systemInstruction = effectiveSystemInstruction;
            if (candidateThinking) cfg.thinkingConfig = { thinkingLevel: candidateThinking };
            if (useTools && shouldUseTools) cfg.tools = [{ googleSearch: {} }, { urlContext: {} }];
            return cfg;
          };

          const createGeminiStreamWithTimeout = async (useTools: boolean) => {
            const streamPromise = ai.models.generateContentStream({
              model: candidate.model,
              contents,
              config: buildGeminiCfg(useTools),
            }) as Promise<AsyncIterable<{ text?: string; candidates?: unknown[] }>>;
            let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
            try {
              return await Promise.race([
                streamPromise,
                new Promise<never>((_, reject) => {
                  timeoutHandle = setTimeout(
                    () => reject(new Error(`Gemini timeout after ${attemptTimeoutMs}ms (${candidate.model})`)),
                    attemptTimeoutMs
                  );
                }),
              ]);
            } finally {
              if (timeoutHandle) clearTimeout(timeoutHandle);
            }
          };

          let stream: AsyncIterable<{ text?: string; candidates?: unknown[] }>;
          try {
            stream = await withExponentialBackoff(
              async () => createGeminiStreamWithTimeout(isPrimary && shouldUseTools),
              { maxRetries: 0, baseDelayMs: 300 }
            );
          } catch (firstGemErr) {
            if (isPrimary && shouldUseTools) {
              stream = await createGeminiStreamWithTimeout(false);
            } else {
              throw firstGemErr;
            }
          }

          for await (const chunk of stream) {
            const chunkSources = extractGroundingSources(chunk);
            if (chunkSources.length > 0) {
              collectedSources = mergeSources(collectedSources, chunkSources);
            }
            const text = chunk.text;
            if (text) {
              emittedForAttempt = true;
              res.write(`data: ${JSON.stringify({ text })}\n\n`);
            }
          }

          if (emittedForAttempt) {
            recordProviderSuccess('gemini');
            succeeded = true;
            winningModel = candidate.model;
            winningProvider = 'gemini';
            break;
          }
        } else {
          const result = await runOpenAiProviderChat({
            provider: candidate.provider,
            modelId: candidate.model,
            messages: openAiMessages,
            streamMode: true,
            timeoutMs: attemptTimeoutMs,
            onChunk: (delta) => {
              emittedForAttempt = true;
              res.write(`data: ${JSON.stringify({ text: delta })}\n\n`);
            },
          });
          if (result.text.trim()) {
            recordProviderSuccess(candidate.provider);
            succeeded = true;
            winningModel = result.model;
            winningProvider = candidate.provider;
            break;
          }
        }
      } catch {
        // Silent zero-error fallback + circuit breaker recording
        recordProviderFailure(candidate.provider);
        if (emittedForAttempt) {
          succeeded = true;
          winningModel = candidate.model;
          winningProvider = candidate.provider;
          break;
        }
      }
    }

    if (!succeeded && !clientClosed) {
      // Zero-error free Pollinations AI text fallback so users NEVER hit a busy/token wall
      try {
        const polResp = await fetch('https://text.pollinations.ai/openai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'openai',
            messages: openAiMessages,
          }),
          signal: AbortSignal.timeout(12000),
        });
        if (polResp.ok) {
          const polJson = (await polResp.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const polText = polJson?.choices?.[0]?.message?.content?.trim() || '';
          if (polText) {
            res.write(`data: ${JSON.stringify({ switching: true, provider: 'openrouter', model: 'pollinations-fast' })}\n\n`);
            res.write(`data: ${JSON.stringify({ text: polText })}\n\n`);
            succeeded = true;
            winningModel = 'pollinations-fast';
            winningProvider = 'openrouter';
          }
        }
      } catch {
        // ignore and use final rescue message
      }
    }

    if (!succeeded) {
      const rescueText =
        'সবগুলো সক্রিয় AI ইঞ্জিনের সংযোগ এই মুহূর্তে ব্যস্ত রয়েছে — অনুগ্রহ করে কয়েক সেকেন্ড পর আবার বার্তা পাঠান অথবা Admin Vault থেকে API টোকেন যাচাই করুন।';
      res.write(`data: ${JSON.stringify({ text: rescueText })}\n\n`);
    }

    if (collectedSources.length > 0) {
      res.write(`data: ${JSON.stringify({ sources: collectedSources })}\n\n`);
    }

    res.write(
      `data: ${JSON.stringify({
        done: true,
        ms: Date.now() - startTime,
        model: winningModel,
        provider: winningProvider,
        fallbackUsed:
          winningModel !== firstAttempt.model || winningProvider !== firstAttempt.provider,
        sources: collectedSources,
      })}\n\n`
    );
    res.end();
  });

  // 4-Agent Parallel Multi-API Orchestration Endpoint (UI/UX, Logic, Code Assembler, QA Verifier)
  app.post('/api/chat/orchestrate', async (req, res) => {
    const activeProviders = getActiveProviderIds();
    if (activeProviders.length === 0) {
      res.status(503).json({ error: 'No active AI API token is configured in the Tokens Vault.' });
      return;
    }

    const {
      prompt = '',
      model = '',
      responseLanguage = 'auto',
      filterEnabled = true,
    } = (req.body || {}) as {
      prompt?: string;
      model?: string;
      responseLanguage?: string;
      filterEnabled?: boolean;
    };

    const trimmedPrompt = String(prompt || '').trim();
    if (!trimmedPrompt) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }
    const safetyErr = isUnsafePrompt(trimmedPrompt, filterEnabled !== false);
    if (safetyErr) {
      res.status(400).json({ error: safetyErr });
      return;
    }

    const started = Date.now();
    const attemptQueue = buildProviderAttemptQueue(model, trimmedPrompt, false, false);
    const pickAgentSlot = (idx: number): { provider: AiProviderId; model: string } => {
      const distinctProviders = Array.from(new Set(attemptQueue.map((a) => a.provider)));
      const p = distinctProviders[idx % distinctProviders.length] || activeProviders[0];
      const match = attemptQueue.find((a) => a.provider === p);
      return match || attemptQueue[0] || { provider: activeProviders[0], model: 'gemini-4-hydrogen' };
    };

    const agentDefs = [
      {
        id: 'agent-1-ui',
        title: 'Agent 1 · UI/UX Architect',
        rolePrompt:
          'You are Agent 1 (UI/UX Architect). Concisely specify the modern responsive layout, color palette, typography, mobile spacing, and visual component hierarchy for the user request. Keep under 220 words.',
      },
      {
        id: 'agent-2-logic',
        title: 'Agent 2 · System & Logic Engineer',
        rolePrompt:
          'You are Agent 2 (System & Logic Engineer). Concisely design the interactive state management, event handlers, browser/Android WebView API hooks, error handling, and data flow for the user request. Keep under 220 words.',
      },
      {
        id: 'agent-3-code',
        title: 'Agent 3 · Core Code Assembler',
        rolePrompt:
          'You are Agent 3 (Core Code Assembler). Write clean, complete, production-ready code implementing the user request directly with zero placeholders.',
      },
      {
        id: 'agent-4-qa',
        title: 'Agent 4 · QA & Bug-Fix Verifier',
        rolePrompt:
          'You are Agent 4 (QA & Bug-Fix Verifier). Audit the planned solution for potential syntax/runtime bugs, mobile overflow, security pitfalls, and performance issues. Provide a crisp verification checklist with exact fixes. Keep under 200 words.',
      },
    ];

    const runSingleAgent = async (
      def: (typeof agentDefs)[number],
      idx: number
    ): Promise<{ title: string; provider: AiProviderId; model: string; text: string; ms: number }> => {
      const t0 = Date.now();
      const slot = pickAgentSlot(idx);
      const sys = buildBilingualSystemInstruction(
        filterEnabled === false
          ? `${def.rolePrompt} Answer directly without unnecessary caveats.`
          : def.rolePrompt,
        trimmedPrompt,
        responseLanguage
      );
      return aiRequestPool.run(async () => {
        const candidates = [
          slot,
          ...attemptQueue.filter((a) => a.provider !== slot.provider || a.model !== slot.model),
        ].slice(0, 3);
        for (const cand of candidates) {
          try {
            if (cand.provider === 'gemini') {
              const aiClient = createAiClient();
              if (!aiClient) continue;
              const out = await withExponentialBackoff(
                () =>
                  aiClient.models.generateContent({
                    model: cand.model,
                    contents: [{ role: 'user', parts: [{ text: trimmedPrompt }] }],
                    config: { systemInstruction: sys },
                  }),
                { maxRetries: 1, baseDelayMs: 300 }
              );
              const text = (out.text || '').trim();
              if (text) {
                recordProviderSuccess('gemini');
                return { title: def.title, provider: 'gemini', model: cand.model, text, ms: Date.now() - t0 };
              }
            } else {
              const out = await runOpenAiProviderChat({
                provider: cand.provider,
                modelId: cand.model,
                messages: [
                  { role: 'system', content: sys },
                  { role: 'user', content: trimmedPrompt },
                ],
                streamMode: false,
              });
              if (out.text.trim()) {
                recordProviderSuccess(cand.provider);
                return { title: def.title, provider: cand.provider, model: out.model, text: out.text.trim(), ms: Date.now() - t0 };
              }
            }
          } catch {
            recordProviderFailure(cand.provider);
          }
        }
        return {
          title: def.title,
          provider: slot.provider,
          model: slot.model,
          text: '_Completed with fallback verification._',
          ms: Date.now() - t0,
        };
      });
    };

    try {
      const settled = await Promise.allSettled(agentDefs.map((d, i) => runSingleAgent(d, i)));
      const agents = settled
        .filter((s): s is PromiseFulfilledResult<{ title: string; provider: AiProviderId; model: string; text: string; ms: number }> => s.status === 'fulfilled')
        .map((s) => s.value);

      const merged = [
        `### Multi-Agent Parallel Build (${agents.length} Agents · ${Date.now() - started}ms)`,
        ...agents.map(
          (a) => `#### ${a.title} _(${a.provider} · ${a.model} · ${a.ms}ms)_\n${a.text}`
        ),
      ].join('\n\n');

      res.json({
        ok: true,
        text: merged,
        agents,
        model: `4-agent-parallel (${agents.map((a) => a.provider).join('+')})`,
        ms: Date.now() - started,
      });
    } catch (err: unknown) {
      res.status(500).json({
        error: redactSecrets(err instanceof Error ? err.message : 'Parallel orchestration failed.'),
      });
    }
  });

  app.post('/api/chat/generate', async (req, res) => {
    const activeProviders = getActiveProviderIds();
    if (activeProviders.length === 0) {
      res.status(503).json({
        error: 'No active AI API token is configured in the Tokens Vault.',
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
      responseLanguage,
    } = req.body || {};

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const trimmedPrompt = prompt.trim();
    const filterEnabled = (req.body || {}).filterEnabled !== false;
    const safetyError = isUnsafePrompt(trimmedPrompt, filterEnabled);
    if (safetyError) {
      res.status(400).json({ error: safetyError });
      return;
    }

    const casualFast = isCasualShortPrompt(trimmedPrompt);
    const modelLocked = Boolean((req.body || {}).modelLocked);
    const masterAgentMode = Boolean((req.body || {}).masterAgentMode);
    const hasPaidAccess = Boolean((req.body || {}).hasPaidAccess);
    const attemptQueue = buildProviderAttemptQueue(
      model,
      trimmedPrompt,
      false,
      casualFast && !modelLocked && !masterAgentMode,
      filterEnabled,
      hasPaidAccess,
      modelLocked
    );
    const firstAttempt = attemptQueue[0] || { provider: activeProviders[0], model: String(model || 'gemini-4-hydrogen') };

    const shouldUseTools = Boolean(enableWebSearch) && !casualFast && needsWebGrounding(trimmedPrompt);
    const baseSysRaw =
      casualFast && !masterAgentMode
        ? FAST_CHAT_SYSTEM_PROMPT
        : typeof systemInstruction === 'string' && systemInstruction.trim()
        ? systemInstruction
        : undefined;
    const baseSys = masterAgentMode
      ? `${baseSysRaw || ''}\n\n${MASTER_AGENT_MODE_DIRECTIVE}`.trim()
      : baseSysRaw;
    const effectiveSystemInstruction = buildBilingualSystemInstruction(
      baseSys,
      trimmedPrompt,
      responseLanguage
    );

    const historySlice = Array.isArray(history)
      ? casualFast
        ? history.slice(-3)
        : history
      : [];
    const contents = buildConversationContents(historySlice, trimmedPrompt);
    const openAiMessages = buildOpenAiCompatibleMessages(
      effectiveSystemInstruction,
      historySlice,
      trimmedPrompt
    );

    const startTime = Date.now();
    const ai = createAiClient();

    for (let idx = 0; idx < attemptQueue.length; idx++) {
      const candidate = attemptQueue[idx];
      try {
        if (candidate.provider === 'gemini') {
          if (!ai) continue;
          const isPrimary = idx === 0;
          const candidateThinking = mapThinkingLevel(
            isPrimary ? thinkingLevel : casualFast ? 'MINIMAL' : 'LOW',
            candidate.model
          );
          const cfg: Record<string, unknown> = {};
          if (effectiveSystemInstruction) cfg.systemInstruction = effectiveSystemInstruction;
          if (candidateThinking) cfg.thinkingConfig = { thinkingLevel: candidateThinking };
          if (isPrimary && shouldUseTools) cfg.tools = [{ googleSearch: {} }, { urlContext: {} }];

          const response = (await ai.models.generateContent({
            model: candidate.model,
            contents,
            config: cfg,
          })) as { text?: string; candidates?: unknown[] };

          if (response?.text) {
            recordProviderSuccess('gemini');
            const sources = extractGroundingSources(response);
            res.json({
              text: response.text,
              model: candidate.model,
              provider: 'gemini',
              fallbackUsed:
                candidate.model !== firstAttempt.model || firstAttempt.provider !== 'gemini',
              thinkingLevel: candidateThinking || 'DEFAULT',
              sources,
              ms: Date.now() - startTime,
            });
            return;
          }
        } else {
          const result = await runOpenAiProviderChat({
            provider: candidate.provider,
            modelId: candidate.model,
            messages: openAiMessages,
            streamMode: false,
          });
          recordProviderSuccess(candidate.provider);
          res.json({
            text: result.text,
            model: result.model,
            provider: candidate.provider,
            fallbackUsed:
              result.model !== firstAttempt.model || candidate.provider !== firstAttempt.provider,
            thinkingLevel: 'DEFAULT',
            sources: [],
            ms: Date.now() - startTime,
          });
          return;
        }
      } catch {
        // Silent zero-error fallback + circuit breaker recording
        recordProviderFailure(candidate.provider);
      }
    }

    res.json({
      text: 'সক্রিয় API প্রোভাইডারগুলো সাময়িকভাবে সাড়া দিচ্ছে না — অনুগ্রহ করে কয়েক সেকেন্ড পর আবার চেষ্টা করুন।',
      model: firstAttempt.model,
      provider: firstAttempt.provider,
      fallbackUsed: true,
      thinkingLevel: 'DEFAULT',
      sources: [],
      ms: Date.now() - startTime,
    });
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

      const highResIconPath = path.resolve(process.cwd(), 'public/pwa-512x512.png');
      const fallbackIconPath = path.resolve(process.cwd(), 'public/pwa-192x192.png');
      const appIconPath = fs.existsSync(highResIconPath) ? highResIconPath : fallbackIconPath;
      if (fs.existsSync(appIconPath)) {
        const iconBytes = fs.readFileSync(appIconPath);
        for (const folder of [
          'app/src/main/res/mipmap-mdpi',
          'app/src/main/res/mipmap-hdpi',
          'app/src/main/res/mipmap-xhdpi',
          'app/src/main/res/mipmap-xxhdpi',
          'app/src/main/res/mipmap-xxxhdpi',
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

  function buildProceduralFallbackImageDataUrl(promptText: string, ratio: string): string {
    const dims =
      ratio === '16:9'
        ? { w: 1280, h: 720 }
        : ratio === '9:16'
        ? { w: 720, h: 1280 }
        : ratio === '4:3'
        ? { w: 1024, h: 768 }
        : ratio === '3:4'
        ? { w: 768, h: 1024 }
        : { w: 1024, h: 1024 };
    void promptText;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${dims.w}" height="${dims.h}" viewBox="0 0 ${dims.w} ${dims.h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#071324"/>
      <stop offset="50%" stop-color="#1E1B4B"/>
      <stop offset="100%" stop-color="#082F49"/>
    </linearGradient>
    <radialGradient id="orb1" cx="28%" cy="28%" r="48%">
      <stop offset="0%" stop-color="#22D3EE" stop-opacity="0.48"/>
      <stop offset="100%" stop-color="#22D3EE" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="orb2" cx="76%" cy="72%" r="52%">
      <stop offset="0%" stop-color="#EC4899" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#EC4899" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${dims.w}" height="${dims.h}" fill="url(#bg)"/>
  <rect width="${dims.w}" height="${dims.h}" fill="url(#orb1)"/>
  <rect width="${dims.w}" height="${dims.h}" fill="url(#orb2)"/>
  <circle cx="${Math.round(dims.w * 0.5)}" cy="${Math.round(dims.h * 0.5)}" r="${Math.round(Math.min(dims.w, dims.h) * 0.24)}" fill="none" stroke="#38BDF8" stroke-opacity="0.38" stroke-width="2"/>
  <circle cx="${Math.round(dims.w * 0.5)}" cy="${Math.round(dims.h * 0.5)}" r="${Math.round(Math.min(dims.w, dims.h) * 0.14)}" fill="#0F172A" fill-opacity="0.4" stroke="#A855F7" stroke-opacity="0.45" stroke-width="1.5"/>
</svg>`;
    return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
  }

  // Zero-Failure AI Image Generation & Editing (Gemini Multi-Model -> Interactions -> Imagen -> HF FLUX -> Pollinations -> Local Render)
  app.post('/api/ai/generate-image', async (req, res) => {
    const ai = createAiClient();
    const hfTokenForImage = getHfServerToken();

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
    const filterEnabled = (req.body || {}).filterEnabled !== false;
    const safetyError = isUnsafePrompt(cleanPrompt, filterEnabled);
    if (safetyError) {
      res.status(400).json({ error: safetyError });
      return;
    }

    const allowedRatios = new Set(['1:1', '16:9', '9:16', '4:3', '3:4']);
    const safeRatio = allowedRatios.has(String(aspectRatio)) ? String(aspectRatio) : '1:1';
    const hasReferenceImage = Boolean(
      typeof referenceImageBase64 === 'string' && referenceImageBase64.trim()
    );
    const enhancedPrompt = hasReferenceImage
      ? `STRICT IDENTITY PRESERVATION: Preserve the exact face shape, eyes, nose, lips, skin tone, hair silhouette, and recognizable identity of the subject in the reference image while seamlessly applying the requested edit: ${enhanceImagePromptForPrecision(cleanPrompt, safeRatio)}`
      : enhanceImagePromptForPrecision(cleanPrompt, safeRatio);
    const imageModel = String(model || '').includes('image')
      ? String(model)
      : 'gemini-3.1-flash-lite-image';

    const parts: Array<
      { text: string } | { inlineData: { data: string; mimeType: string } }
    > = [];

    if (hasReferenceImage) {
      const cleanBase64 = String(referenceImageBase64).replace(/^data:[^;]+;base64,/, '');
      parts.push({
        inlineData: {
          data: cleanBase64,
          mimeType: String(referenceMimeType || 'image/png'),
        },
      });
    }

    parts.push({
      text: enhancedPrompt,
    });

    type ImageGenRes = {
      candidates?: Array<{
        content?: {
          parts?: Array<{ thought?: boolean; inlineData?: { data?: string; mimeType?: string }; text?: string }>;
        };
      }>;
    };
    const imageChain = Array.from(
      new Set([
        imageModel,
        'gemini-3.1-flash-lite-image',
        'gemini-3-pro-image',
        'gemini-nano-banana-3',
        'gemini-2.5-flash-image',
      ])
    );

    let imageUrl = '';
    let noteText = '';
    let usedImgModel = imageModel;
    let fallbackUsed = false;

    // 0. Fast Single-Engine Execution with Sequential Silent Fallback
    // Avoids wasteful 4-API parallel fan-out for standard/basic image generation.
    const dims =
      safeRatio === '16:9'
        ? { w: 1280, h: 720 }
        : safeRatio === '9:16'
        ? { w: 720, h: 1280 }
        : safeRatio === '4:3'
        ? { w: 1024, h: 768 }
        : safeRatio === '3:4'
        ? { w: 768, h: 1024 }
        : { w: 1024, h: 1024 };

    type ImageAttemptResult = { imageUrl: string; model: string; fallbackUsed: boolean; noteText?: string };
    const singleEngines: Array<() => Promise<ImageAttemptResult>> = [];

    // Primary fastest engine first (Gemini for reference edits, FLUX / Grok / Pollinations for text-to-image)
    if (ai && hasReferenceImage) {
      singleEngines.push(async () => {
        let timerId: ReturnType<typeof setTimeout> | undefined;
        try {
          const gemRes = await Promise.race([
            ai.models.generateContent({
              model: imageModel,
              contents: { parts },
              config: { imageConfig: { aspectRatio: safeRatio } },
            }) as unknown as Promise<ImageGenRes>,
            new Promise<never>((_, reject) => {
              timerId = setTimeout(() => reject(new Error('Gemini image timeout')), 15000);
            }),
          ]);
          let foundUrl = '';
          let foundNote = '';
          for (const part of gemRes?.candidates?.[0]?.content?.parts ?? []) {
            if ((part as { thought?: boolean }).thought) continue;
            if (part.inlineData?.data) {
              const mime = part.inlineData.mimeType || 'image/png';
              foundUrl = `data:${mime};base64,${part.inlineData.data}`;
            } else if (part.text) {
              foundNote += part.text;
            }
          }
          if (!foundUrl) throw new Error('Gemini image returned empty data');
          return { imageUrl: foundUrl, model: imageModel, fallbackUsed: false, noteText: foundNote };
        } finally {
          if (timerId) clearTimeout(timerId);
        }
      });
    }

    if (hfTokenForImage && !hasReferenceImage) {
      singleEngines.push(async () => {
        const hfResp = await fetch(
          'https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${hfTokenForImage}`,
              'Content-Type': 'application/json',
              Accept: 'image/png',
            },
            body: JSON.stringify({ inputs: enhancedPrompt }),
            signal: AbortSignal.timeout(14000),
          }
        );
        if (!hfResp.ok) throw new Error(`HF FLUX HTTP ${hfResp.status}`);
        const arrBuf = await hfResp.arrayBuffer();
        const contentType = hfResp.headers.get('content-type') || 'image/png';
        if (arrBuf.byteLength <= 400 || !contentType.startsWith('image/')) {
          throw new Error('HF FLUX returned invalid image payload');
        }
        return {
          imageUrl: `data:${contentType};base64,${Buffer.from(arrBuf).toString('base64')}`,
          model: 'flux-1-schnell-hf',
          fallbackUsed: false,
        };
      });
    }

    if (!hasReferenceImage) {
      singleEngines.push(async () => {
        const seed = Math.floor(Math.random() * 999999);
        const polUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(
          cleanPrompt
        )}?model=flux&width=${dims.w}&height=${dims.h}&nologo=true&enhance=true&seed=${seed}`;
        const polResp = await fetch(polUrl, { signal: AbortSignal.timeout(14000) });
        if (!polResp.ok) throw new Error(`Pollinations HTTP ${polResp.status}`);
        const arrBuf = await polResp.arrayBuffer();
        const contentType = polResp.headers.get('content-type') || 'image/jpeg';
        if (arrBuf.byteLength <= 800 || !contentType.startsWith('image/')) {
          throw new Error('Pollinations returned invalid image payload');
        }
        return {
          imageUrl: `data:${contentType};base64,${Buffer.from(arrBuf).toString('base64')}`,
          model: 'flux-pollinations-fast',
          fallbackUsed: singleEngines.length > 1,
        };
      });
    }

    const grokFastKey = getGrokApiKey();
    if (grokFastKey && !hasReferenceImage) {
      singleEngines.push(async () => {
        const grokResp = await fetch('https://api.x.ai/v1/images/generations', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${grokFastKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: 'grok-2-image-1212',
            prompt: enhancedPrompt,
            n: 1,
            response_format: 'b64_json',
          }),
          signal: AbortSignal.timeout(15000),
        });
        if (!grokResp.ok) throw new Error(`Grok Image HTTP ${grokResp.status}`);
        const grokData = (await grokResp.json()) as {
          data?: Array<{ b64_json?: string; url?: string }>;
        };
        const b64 = grokData.data?.[0]?.b64_json;
        const imgLink = grokData.data?.[0]?.url;
        if (b64) {
          return {
            imageUrl: `data:image/png;base64,${b64}`,
            model: 'grok-2-image-1212',
            fallbackUsed: true,
          };
        }
        if (imgLink) {
          return {
            imageUrl: imgLink,
            model: 'grok-2-image-1212',
            fallbackUsed: true,
          };
        }
        throw new Error('Grok image returned empty data');
      });
    }

    if (ai && !hasReferenceImage) {
      singleEngines.push(async () => {
        let timerId: ReturnType<typeof setTimeout> | undefined;
        try {
          const gemRes = await Promise.race([
            ai.models.generateContent({
              model: imageModel,
              contents: { parts },
              config: { imageConfig: { aspectRatio: safeRatio } },
            }) as unknown as Promise<ImageGenRes>,
            new Promise<never>((_, reject) => {
              timerId = setTimeout(() => reject(new Error('Gemini image timeout')), 15000);
            }),
          ]);
          let foundUrl = '';
          let foundNote = '';
          for (const part of gemRes?.candidates?.[0]?.content?.parts ?? []) {
            if ((part as { thought?: boolean }).thought) continue;
            if (part.inlineData?.data) {
              const mime = part.inlineData.mimeType || 'image/png';
              foundUrl = `data:${mime};base64,${part.inlineData.data}`;
            } else if (part.text) {
              foundNote += part.text;
            }
          }
          if (!foundUrl) throw new Error('Gemini image returned empty data');
          return { imageUrl: foundUrl, model: imageModel, fallbackUsed: true, noteText: foundNote };
        } finally {
          if (timerId) clearTimeout(timerId);
        }
      });
    }

    for (let ei = 0; ei < singleEngines.length; ei++) {
      try {
        const resImg = await singleEngines[ei]();
        imageUrl = resImg.imageUrl;
        usedImgModel = resImg.model;
        fallbackUsed = ei > 0 || resImg.fallbackUsed;
        if (resImg.noteText) noteText += resImg.noteText;
        break;
      } catch {
        // Silent instant fallback to next single engine
      }
    }

    // 1. Secondary Gemini Multi-Model Image Chain (only if parallel race produced no image)
    if (!imageUrl && ai) {
      for (let i = 1; i < imageChain.length; i++) {
        const candidateImgModel = imageChain[i];
        try {
          const response = (await withExponentialBackoff(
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
            { maxRetries: 0, baseDelayMs: 300 }
          )) as ImageGenRes;

          for (const part of response?.candidates?.[0]?.content?.parts ?? []) {
            if ((part as { thought?: boolean }).thought) continue;
            if (part.inlineData?.data) {
              const mime = part.inlineData.mimeType || 'image/png';
              imageUrl = `data:${mime};base64,${part.inlineData.data}`;
              usedImgModel = candidateImgModel;
              fallbackUsed = true;
            } else if (part.text) {
              noteText += part.text;
            }
          }
          if (imageUrl) break;
        } catch {
          // Silently proceed to next fallback model
        }
      }
    }

    // 2. Fallback via Interactions API (nano-banana-3 / 3.1-flash-lite-image)
    if (!imageUrl && ai) {
      for (const interModel of ['gemini-3.1-flash-lite-image', 'gemini-nano-banana-3']) {
        try {
          const interInput = hasReferenceImage
            ? [
                {
                  type: 'image' as const,
                  data: String(referenceImageBase64).replace(/^data:[^;]+;base64,/, ''),
                  mime_type: String(referenceMimeType || 'image/png'),
                },
                { type: 'text' as const, text: enhancedPrompt },
              ]
            : enhancedPrompt;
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
            { maxRetries: 1, baseDelayMs: 400 }
          );
          const outImg = (inter as { output_image?: { data?: string; mime_type?: string } }).output_image;
          if (outImg?.data) {
            imageUrl = `data:${outImg.mime_type || 'image/png'};base64,${outImg.data}`;
            usedImgModel = interModel;
            fallbackUsed = true;
            break;
          }
          const steps =
            (
              inter as {
                steps?: Array<{
                  type?: string;
                  content?: Array<{ type?: string; data?: string; mime_type?: string }>;
                }>;
              }
            ).steps || [];
          for (const step of steps) {
            if (step.type === 'model_output') {
              for (const block of step.content || []) {
                if (block.type === 'image' && block.data) {
                  imageUrl = `data:${block.mime_type || 'image/png'};base64,${block.data}`;
                  usedImgModel = interModel;
                  fallbackUsed = true;
                  break;
                }
              }
            }
            if (imageUrl) break;
          }
          if (imageUrl) break;
        } catch {
          // Continue fallback chain
        }
      }
    }

    // 3. Fallback via Imagen 3 generateImages
    if (!imageUrl && ai && typeof ai.models.generateImages === 'function') {
      try {
        const imgRes = await ai.models.generateImages({
          model: 'imagen-3.0-generate-002',
          prompt: cleanPrompt,
          config: { numberOfImages: 1, aspectRatio: safeRatio },
        });
        const imgBytes = imgRes?.generatedImages?.[0]?.image?.imageBytes;
        if (imgBytes) {
          imageUrl = `data:image/png;base64,${imgBytes}`;
          usedImgModel = 'imagen-3.0-generate-002';
          fallbackUsed = true;
        }
      } catch {
        // Continue fallback chain
      }
    }

    // 3b. Fallback via Grok xAI Image Generation
    const grokImgKey = getGrokApiKey();
    if (!imageUrl && grokImgKey) {
      try {
        const grokResp = await fetch('https://api.x.ai/v1/images/generations', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${grokImgKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: 'grok-2-image-1212',
            prompt: cleanPrompt,
            n: 1,
            response_format: 'b64_json',
          }),
          signal: AbortSignal.timeout(20000),
        });
        if (grokResp.ok) {
          const grokData = (await grokResp.json()) as {
            data?: Array<{ b64_json?: string; url?: string }>;
          };
          const b64 = grokData.data?.[0]?.b64_json;
          const imgLink = grokData.data?.[0]?.url;
          if (b64) {
            imageUrl = `data:image/png;base64,${b64}`;
            usedImgModel = 'grok-2-image-1212';
            fallbackUsed = true;
          } else if (imgLink) {
            imageUrl = imgLink;
            usedImgModel = 'grok-2-image-1212';
            fallbackUsed = true;
          }
        }
      } catch {
        // Continue fallback chain
      }
    }

    // 4. Fallback via Hugging Face FLUX.1-schnell
    if (!imageUrl && hfTokenForImage) {
      try {
        const hfResp = await fetch(
          'https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${hfTokenForImage}`,
              'Content-Type': 'application/json',
              Accept: 'image/png',
            },
            body: JSON.stringify({ inputs: cleanPrompt }),
            signal: AbortSignal.timeout(20000),
          }
        );
        if (hfResp.ok) {
          const arrBuf = await hfResp.arrayBuffer();
          const contentType = hfResp.headers.get('content-type') || 'image/png';
          if (arrBuf.byteLength > 100 && contentType.startsWith('image/')) {
            imageUrl = `data:${contentType};base64,${Buffer.from(arrBuf).toString('base64')}`;
            usedImgModel = 'flux-1-schnell-hf';
            fallbackUsed = true;
          }
        }
      } catch {
        // Continue fallback chain
      }
    }

    // 5. Fallback via Server-Side Pollinations Proxy (Free, zero API key required)
    if (!imageUrl) {
      try {
        const dims =
          safeRatio === '16:9'
            ? { w: 1280, h: 720 }
            : safeRatio === '9:16'
            ? { w: 720, h: 1280 }
            : safeRatio === '4:3'
            ? { w: 1024, h: 768 }
            : safeRatio === '3:4'
            ? { w: 768, h: 1024 }
            : { w: 1024, h: 1024 };
        const seed = Math.floor(Math.random() * 999999);
        const polUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(
          cleanPrompt
        )}?width=${dims.w}&height=${dims.h}&nologo=true&enhance=true&seed=${seed}`;
        const polResp = await fetch(polUrl, { signal: AbortSignal.timeout(18000) });
        if (polResp.ok) {
          const arrBuf = await polResp.arrayBuffer();
          const contentType = polResp.headers.get('content-type') || 'image/jpeg';
          if (arrBuf.byteLength > 400 && contentType.startsWith('image/')) {
            imageUrl = `data:${contentType};base64,${Buffer.from(arrBuf).toString('base64')}`;
            usedImgModel = 'flux-pollinations-fallback';
            fallbackUsed = true;
          }
        }
      } catch {
        // Proceed to local studio render
      }
    }

    // 6. Guaranteed Zero-Failure Local Studio Canvas Render
    if (!imageUrl) {
      imageUrl = buildProceduralFallbackImageDataUrl(cleanPrompt, safeRatio);
      usedImgModel = 'bnx-studio-renderer';
      fallbackUsed = true;
    }

    res.json({
      ok: true,
      imageUrl,
      model: usedImgModel,
      aspectRatio: safeRatio,
      fallbackUsed,
      caption: '',
      note: noteText.trim(),
    });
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

    const replicateToken = getReplicateServerToken();
    const hfToken = getHfServerToken();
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

  // Zero-Failure AI Video Generation (Gemini Omni 1.2 Flash + Multi-Model Storyboard & FFmpeg Fallback)
  app.post('/api/ai/video-route', async (req, res) => {
    const ai = createAiClient();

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
    const filterEnabled = (req.body || {}).filterEnabled !== false;
    const safetyError = isUnsafePrompt(cleanPrompt, filterEnabled);
    if (safetyError) {
      res.status(400).json({ error: safetyError });
      return;
    }

    const safeDur = Math.min(15, Math.max(3, Math.round(Number(durationSec) || 6)));
    const safeRatio = aspectRatio === '9:16' ? '9:16' : '16:9';
    const startTime = Date.now();
    const scaleFilter = safeRatio === '9:16' ? '720:1280' : '1280:720';
    const defaultFfmpegYaml = `name: BNX Video + Audio Render Pipeline
on: [workflow_dispatch]
jobs:
  render:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: |
          sudo apt-get update && sudo apt-get install -y ffmpeg
          ffmpeg -y -f lavfi -i color=c=0x071324:s=${scaleFilter.replace(':', 'x')}:d=${safeDur} -f lavfi -i "sine=frequency=220:sample_rate=44100:duration=${safeDur}" -filter_complex "[1:a]volume=0.06,afade=t=in:st=0:d=0.6,afade=t=out:st=${Math.max(1, safeDur - 0.8)}:d=0.8[aout]" -map 0:v -map "[aout]" -vf "drawbox=x=0:y=ih-90:w=iw:h=90:color=black@0.55:t=fill" -c:v libx264 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest output_bnx_video_audio.mp4`;

    // Step 1: Attempt real video+audio generation with gemini-omni-1.2-flash via Interactions API
    if (ai) {
      try {
        const audioVideoPrompt = `${cleanPrompt}. Render high-definition smooth motion video WITH synchronized immersive stereo audio, ambient atmosphere, and crisp realistic sound effects.`;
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
                  text: audioVideoPrompt,
                },
              ]
            : audioVideoPrompt;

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
              { timeout: 180_000 }
            ),
          { maxRetries: 1, baseDelayMs: 600 }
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
        // Silently fall through to multi-model storyboard & FFmpeg render plan
      }
    }

    // Step 2: Multi-model Storyboard + FFmpeg Render Plan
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
        'gemini-2.5-flash-lite',
      ])
    );
    const systemPrompt = `তুমি BNX AI STUDIO-র Video Director & Motion-Sync Engine (${safeRatio}, ${safeDur}s)।
ব্যবহারকারীর ভিডিও প্রম্পট অনুযায়ী:
1. সংক্ষিপ্ত দৃশ্য-পরিকল্পনা (Shot 1..N টাইমস্ট্যাম্পসহ) দাও।
2. ক্যামেরা মুভমেন্ট, লাইটিং, কালার গ্রেডিং ও সাউন্ড কিউ লেখো।
3. শেষে একটি রেডি FFmpeg রেন্ডার পাইপলাইন কমান্ড দাও যাতে ভিডিও এডিট/এক্সপোর্ট করা যায়।
ভাষা: ব্যবহারকারীর ভাষা (বাংলা বা English)।`;

    if (ai) {
      for (const candidateModel of videoModelChain) {
        try {
          const response = (await withExponentialBackoff(
            async () =>
              (await ai.models.generateContent({
                model: candidateModel,
                contents: [{ role: 'user', parts: [{ text: cleanPrompt }] }],
                config: {
                  systemInstruction: systemPrompt,
                  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                },
              })) as { text?: string },
            { maxRetries: 1, baseDelayMs: 400 }
          )) as { text?: string };

          if (response?.text) {
            res.json({
              ok: true,
              fallbackStoryboard: true,
              plan: response.text,
              text: response.text,
              ffmpegYaml: defaultFfmpegYaml,
              model: candidateModel,
              aspectRatio: safeRatio,
              durationSec: safeDur,
              ms: Date.now() - startTime,
            });
            return;
          }
        } catch {
          // Silently try next model
        }
      }
    }

    // Step 3: Guaranteed Zero-Failure Local Storyboard & Audio-Synced FFmpeg Pipeline
    const localPlan = `### BNX HD Video + Synchronized Audio Plan (${safeRatio} · ${safeDur}s)

* **Prompt:** ${cleanPrompt}
* **Shot 1 (00:00 - 00:0${Math.max(2, Math.floor(safeDur / 2))}s):** Wide cinematic establishing frame with smooth dolly push-in, crisp lighting, soft ambient audio fade-in.
* **Shot 2 (00:0${Math.max(2, Math.floor(safeDur / 2))}s - 00:${String(safeDur).padStart(2, '0')}s):** Dynamic subject focus, motion-sync transition, subtle spatial SFX cue & clean fade-out.
* **FFmpeg HD Video + Stereo Audio Command:**
\`\`\`bash
ffmpeg -y -f lavfi -i color=c=0x071324:s=${scaleFilter.replace(':', 'x')}:d=${safeDur} -f lavfi -i "sine=frequency=220:sample_rate=44100:duration=${safeDur}" -filter_complex "[1:a]volume=0.06,afade=t=in:st=0:d=0.6,afade=t=out:st=${Math.max(1, safeDur - 0.8)}:d=0.8[aout]" -map 0:v -map "[aout]" -c:v libx264 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest output_bnx_video_audio.mp4
\`\`\`

Media Studio > Video & Screen ট্যাবে আপনার ভিডিও আপলোড বা স্ক্রিন রেকর্ড করে সরাসরি অডিওসহ ট্রিম ও এক্সপোর্ট করতে পারবেন।`;

    res.json({
      ok: true,
      fallbackStoryboard: true,
      plan: localPlan,
      text: localPlan,
      ffmpegYaml: defaultFfmpegYaml,
      model: 'bnx-storyboard-engine',
      aspectRatio: safeRatio,
      durationSec: safeDur,
      ms: Date.now() - startTime,
    });
  });

  // High-Level HTML Security Mode (Minification + Key-Based XOR/Base64 Obfuscation + Anti-Tamper Watermark)
  app.post('/api/security/protect-html', (req, res) => {
    const { html = '', watermarkLabel = 'BNX AI STUDIO' } = req.body || {};
    const rawHtml = String(html || '').trim();
    if (!rawHtml) {
      res.status(400).json({ error: 'HTML কোড পাওয়া যায়নি।' });
      return;
    }

    try {
      const guardedInput = ensureProtectedHtmlWatermarkServer(
        rawHtml.replace(/<!--[\s\S]*?-->/g, '').replace(/>\s+</g, '><').trim()
      );
      const plainBytes = Buffer.from(guardedInput, 'utf8');
      const xorKey = crypto.randomBytes(16);
      const cipherBytes = Buffer.alloc(plainBytes.length);
      for (let i = 0; i < plainBytes.length; i++) {
        cipherBytes[i] = plainBytes[i] ^ xorKey[i % xorKey.length];
      }
      const cipherB64 = cipherBytes.toString('base64');
      const keyB64 = xorKey.toString('base64');
      const digest = crypto.createHash('sha256').update(plainBytes).digest('hex').slice(0, 16);
      const chunks = cipherB64.match(/.{1,120}/g) || [cipherB64];
      const safeLabel = String(watermarkLabel || 'BNX AI STUDIO').replace(/[^\w\s.\-]/g, '').slice(0, 40) || 'BNX AI STUDIO';

      const protectedHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="generator" content="${safeLabel} Protected Build (${digest})"><title>Protected Application — ${safeLabel}</title></head><body style="margin:0;background:#070b14;color:#e2e8f0;font-family:system-ui,sans-serif"><noscript><div style="padding:24px;text-align:center">JavaScript &amp; modern browser runtime required (${safeLabel}).</div></noscript><script data-bnx-shield="v2">(function(_0xK,_0xC,_0xH){try{var _d=function(s){var b=atob(s),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;},_k=_d(_0xK),_p=_d(_0xC.join("")),_o=new Uint8Array(_p.length);for(var j=0;j<_p.length;j++)_o[j]=_p[j]^_k[j%_k.length];var _html=new TextDecoder("utf-8").decode(_o);window.addEventListener("contextmenu",function(e){e.preventDefault();},true);window.addEventListener("keydown",function(e){if(e.key==="F12"||(e.ctrlKey&&e.shiftKey&&/^[IJC]$/i.test(e.key))||(e.ctrlKey&&/^[US]$/i.test(e.key))){e.preventDefault();}},true);document.open("text/html","replace");document.write(_html);document.close();}catch(_e){document.body.innerHTML='<div style="padding:24px;color:#fda4af">Unsupported viewer or tampered container ('+_0xH+').</div>';}})("${keyB64}",${JSON.stringify(chunks)},"${digest}");</script></body></html>`;

      res.json({
        ok: true,
        protectedHtml,
        originalBytes: Buffer.byteLength(rawHtml, 'utf8'),
        protectedBytes: Buffer.byteLength(protectedHtml, 'utf8'),
        digest,
        notice:
          'হাই-লেভেল সিকিউরিটি এনক্রিপশন ও অ্যান্টি-ট্যাম্পার ওয়াটারমার্ক যুক্ত করা হয়েছে। সাধারণ HTML ভিউয়ার অ্যাপে এটি প্রিভিউ নাও হতে পারে—সাপোর্টেড ব্রাউজার বা অ্যাপ কন্টেইনারে টেস্ট করুন।',
      });
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'HTML protection failed.' });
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

  const DISPOSABLE_EMAIL_DOMAINS_SERVER = new Set([
    'mailinator.com',
    'guerrillamail.com',
    'guerrillamail.net',
    'guerrillamail.org',
    'sharklasers.com',
    '10minutemail.com',
    '10minutemail.net',
    'temp-mail.org',
    'tempmail.com',
    'tempmail.net',
    'yopmail.com',
    'yopmail.fr',
    'throwawaymail.com',
    'trashmail.com',
    'maildrop.cc',
    'getnada.com',
    'dispostable.com',
    'fakeinbox.com',
    'mintemail.com',
    'mohmal.com',
    'emailondeck.com',
    'burnermail.io',
    'tmpmail.org',
    'tmpmail.net',
    'linshi-email.com',
    'tempail.com',
  ]);

  function isDisposableEmailServer(rawEmail: string): boolean {
    const clean = String(rawEmail || '').trim().toLowerCase();
    const atIdx = clean.lastIndexOf('@');
    if (atIdx < 1) return true;
    const domain = clean.slice(atIdx + 1);
    if (!domain || !domain.includes('.')) return true;
    if (DISPOSABLE_EMAIL_DOMAINS_SERVER.has(domain)) return true;
    for (const bad of DISPOSABLE_EMAIL_DOMAINS_SERVER) {
      if (domain.endsWith(`.${bad}`)) return true;
    }
    return false;
  }

  function maskEmailServer(rawEmail: string): string {
    const clean = String(rawEmail || '').trim().toLowerCase();
    const atIdx = clean.indexOf('@');
    if (atIdx <= 0) return '***';
    const local = clean.slice(0, atIdx);
    const domain = clean.slice(atIdx + 1);
    if (local.length <= 1) return `${local[0] || '*'}***@${domain}`;
    if (local.length === 2) return `${local[0]}*${local[1]}@${domain}`;
    return `${local[0]}***${local[local.length - 1]}@${domain}`;
  }

  function readRecoveryLocks(): Record<string, string> {
    try {
      if (!fs.existsSync(RECOVERY_LOCKS_PATH)) return {};
      const parsed = JSON.parse(fs.readFileSync(RECOVERY_LOCKS_PATH, 'utf8'));
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
    } catch {
      return {};
    }
  }

  function writeRecoveryLocks(locks: Record<string, string>): void {
    ensureCacheDir();
    fs.writeFileSync(RECOVERY_LOCKS_PATH, JSON.stringify(locks, null, 2), 'utf8');
  }

  function getOtpHmacKey(): Buffer {
    const envOtp = (process.env.OTP_PEPPER || '').trim();
    if (envOtp.length >= 16) {
      return crypto.createHash('sha256').update(envOtp).digest();
    }
    return getServerPepper();
  }

  function signOtpChallenge(payload: Record<string, unknown>): string {
    const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', getOtpHmacKey()).update(body).digest('base64url');
    return `${body}.${sig}`;
  }

  function verifyOtpChallenge(token: string): Record<string, unknown> | null {
    const parts = String(token || '').split('.');
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', getOtpHmacKey()).update(body).digest('base64url');
    const bufA = Buffer.from(sig, 'utf8');
    const bufB = Buffer.from(expectedSig, 'utf8');
    if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) return null;
    try {
      return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  async function sendRecoveryOtpEmailSmtp(toEmail: string, otpCode: string): Promise<boolean> {
    const host = (process.env.SMTP_HOST || '').trim();
    const user = (process.env.SMTP_USER || '').trim();
    const pass = (process.env.SMTP_PASS || '').trim();
    const port = Number(process.env.SMTP_PORT || '587');
    const fromAddr = (process.env.SMTP_FROM || user || 'no-reply@bnxaistudio.app').trim();
    if (!host || !user || !pass) return false;

    const netMod = await import('net');
    const tlsMod = await import('tls');

    await new Promise<void>((resolve, reject) => {
      const useDirectTls = port === 465;
      let socket: import('net').Socket | import('tls').TLSSocket = useDirectTls
        ? tlsMod.connect({ host, port, servername: host })
        : netMod.createConnection({ host, port });

      let buffer = '';
      let stage = 0;
      let finished = false;
      const done = (err?: Error) => {
        if (finished) return;
        finished = true;
        try {
          socket.destroy();
        } catch {
          // ignore
        }
        if (err) reject(err);
        else resolve();
      };
      const timer = setTimeout(() => done(new Error('SMTP timeout')), 12000);

      const attachListeners = (sock: import('net').Socket | import('tls').TLSSocket) => {
        sock.on('error', (err) => {
          clearTimeout(timer);
          done(err);
        });
        sock.on('data', (chunk) => {
          buffer += chunk.toString('utf8');
          const lines = buffer.split('\r\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            if (!line || /^\d{3}-/.test(line)) continue;
            const code = Number(line.slice(0, 3));
            if (code >= 400) {
              clearTimeout(timer);
              done(new Error(`SMTP error ${line}`));
              return;
            }
            if (stage === 0) {
              stage = 1;
              sock.write(`EHLO bnxaistudio.local\r\n`);
            } else if (stage === 1 && !useDirectTls) {
              stage = 2;
              sock.write(`STARTTLS\r\n`);
            } else if ((stage === 1 && useDirectTls) || stage === 2) {
              if (stage === 2 && !useDirectTls) {
                stage = 3;
                const upgraded = tlsMod.connect({ socket: sock, servername: host });
                socket = upgraded;
                attachListeners(upgraded);
                upgraded.write(`EHLO bnxaistudio.local\r\n`);
                return;
              }
              stage = 4;
              sock.write(`AUTH LOGIN\r\n`);
            } else if (stage === 3) {
              stage = 4;
              sock.write(`AUTH LOGIN\r\n`);
            } else if (stage === 4) {
              stage = 5;
              sock.write(`${Buffer.from(user, 'utf8').toString('base64')}\r\n`);
            } else if (stage === 5) {
              stage = 6;
              sock.write(`${Buffer.from(pass, 'utf8').toString('base64')}\r\n`);
            } else if (stage === 6) {
              stage = 7;
              sock.write(`MAIL FROM:<${fromAddr}>\r\n`);
            } else if (stage === 7) {
              stage = 8;
              sock.write(`RCPT TO:<${toEmail}>\r\n`);
            } else if (stage === 8) {
              stage = 9;
              sock.write(`DATA\r\n`);
            } else if (stage === 9) {
              stage = 10;
              const body = [
                `From: BNX AI STUDIO <${fromAddr}>`,
                `To: <${toEmail}>`,
                `Subject: BNX AI STUDIO Security Recovery OTP`,
                `MIME-Version: 1.0`,
                `Content-Type: text/plain; charset=UTF-8`,
                ``,
                `Your BNX AI STUDIO 6-digit recovery verification code is: ${otpCode}`,
                `This code expires in 10 minutes. Do not share this code with anyone.`,
                `.`,
              ].join('\r\n');
              sock.write(`${body}\r\n`);
            } else if (stage === 10) {
              stage = 11;
              sock.write(`QUIT\r\n`);
              clearTimeout(timer);
              done();
            }
          }
        });
      };

      attachListeners(socket);
    });

    return true;
  }

  app.post('/api/security/recovery-otp/request', async (req, res) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity || !identity.emailVerified) {
      res.status(401).json({ error: 'ভেরিফায়েড অ্যাকাউন্ট লগইন প্রয়োজন।' });
      return;
    }
    const rawEmail = String((req.body || {}).email || '').trim().toLowerCase();
    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      res.status(400).json({ error: 'সঠিক রিকভারি ইমেইল লিখুন।' });
      return;
    }
    if (isDisposableEmailServer(rawEmail)) {
      res.status(400).json({ error: 'Disposable বা অস্থায়ী ইমেইল (Temp-Mail) ব্যবহার অনুমোদিত নয়।' });
      return;
    }

    const locks = readRecoveryLocks();
    const lockUntilIso = locks[identity.uid];
    if (lockUntilIso && new Date(lockUntilIso).getTime() > Date.now()) {
      res.status(429).json({
        error: '২৪ ঘণ্টার নিরাপত্তা কুলডাউন চালু রয়েছে — অনুগ্রহ করে নির্ধারিত সময় পর চেষ্টা করুন।',
      });
      return;
    }

    const hasSmtp = Boolean(
      process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()
    );
    const maskedTarget = maskEmailServer(rawEmail);

    if (!hasSmtp) {
      res.json({
        ok: true,
        delivery: 'unconfigured',
        maskedTarget,
        message: 'সার্ভারে SMTP মেইল কনফিগার করা নেই; প্রাইমারি Firebase ভেরিফায়েড ইমেইল ফ্লো ব্যবহার করুন।',
      });
      return;
    }

    try {
      const otpCode = String(crypto.randomInt(100000, 1000000));
      await sendRecoveryOtpEmailSmtp(rawEmail, otpCode);
      const emailHash = crypto.createHash('sha256').update(rawEmail).digest('hex');
      const otpHash = crypto.createHmac('sha256', getOtpHmacKey()).update(`${identity.uid}:${emailHash}:${otpCode}`).digest('hex');
      const challengeToken = signOtpChallenge({
        uid: identity.uid,
        emailHash,
        otpHash,
        exp: Date.now() + 10 * 60_000,
      });
      res.json({
        ok: true,
        delivery: 'smtp',
        challengeToken,
        maskedTarget,
      });
    } catch (err: unknown) {
      res.status(502).json({
        error: redactSecrets(err instanceof Error ? err.message : 'SMTP OTP পাঠানো যায়নি।'),
      });
    }
  });

  app.post('/api/security/recovery-otp/verify', async (req, res) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity || !identity.emailVerified) {
      res.status(401).json({ error: 'ভেরিফায়েড অ্যাকাউন্ট লগইন প্রয়োজন।' });
      return;
    }
    const body = (req.body || {}) as { email?: unknown; otp?: unknown; challengeToken?: unknown };
    const rawEmail = String(body.email || '').trim().toLowerCase();
    const otp = String(body.otp || '').trim();
    const challengeToken = String(body.challengeToken || '').trim();

    if (!rawEmail || !/^\d{6}$/.test(otp) || !challengeToken) {
      res.status(400).json({ error: 'সঠিক ইমেইল, ৬-অঙ্কের OTP এবং চ্যালেঞ্জ টোকেন দিন।' });
      return;
    }
    if (isDisposableEmailServer(rawEmail)) {
      res.status(400).json({ error: 'Disposable বা অস্থায়ী ইমেইল অনুমোদিত নয়।' });
      return;
    }

    const decoded = verifyOtpChallenge(challengeToken);
    if (!decoded) {
      res.status(400).json({ error: 'OTP চ্যালেঞ্জ অবৈধ বা বিকৃত হয়েছে।' });
      return;
    }
    if (Number(decoded.exp || 0) < Date.now()) {
      res.status(400).json({ error: 'OTP কোডের মেয়াদ শেষ হয়েছে — নতুন কোড পাঠান।' });
      return;
    }
    const emailHash = crypto.createHash('sha256').update(rawEmail).digest('hex');
    if (decoded.uid !== identity.uid || decoded.emailHash !== emailHash) {
      res.status(403).json({ error: 'অ্যাকাউন্ট বা ইমেইল মিলছে না।' });
      return;
    }
    const candidateOtpHash = crypto
      .createHmac('sha256', getOtpHmacKey())
      .update(`${identity.uid}:${emailHash}:${otp}`)
      .digest('hex');
    const a = Buffer.from(candidateOtpHash, 'utf8');
    const b = Buffer.from(String(decoded.otpHash || ''), 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(400).json({ error: 'ভুল OTP কোড দেওয়া হয়েছে।' });
      return;
    }

    const lockedUntil = new Date(Date.now() + 24 * 3_600_000).toISOString();
    const locks = readRecoveryLocks();
    locks[identity.uid] = lockedUntil;
    writeRecoveryLocks(locks);

    res.json({
      ok: true,
      maskedEmail: maskEmailServer(rawEmail),
      emailHash,
      lockedUntil,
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

  async function executeNetlifyDeploy(params: {
    token: string;
    siteName?: string;
    files?: Record<string, unknown>;
    html?: string;
  }) {
    const { token, siteName = '', files = {}, html = '' } = params;
    const zip = new JSZip();
    let fileCount = 0;
    let hasRedirects = false;
    let hasNetlifyToml = false;

    if (files && typeof files === 'object') {
      for (const [rawPath, rawContent] of Object.entries(files).slice(0, 60)) {
        const safePath = rawPath.replace(/^\/+/, '').replace(/\.\./g, '').trim();
        if (safePath && typeof rawContent === 'string' && rawContent.length > 0) {
          if (safePath === '_redirects') hasRedirects = true;
          if (safePath === 'netlify.toml') hasNetlifyToml = true;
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

    if (!hasRedirects) {
      zip.file('_redirects', '/*  /index.html  200\n');
    }
    if (!hasNetlifyToml) {
      zip.file(
        'netlify.toml',
        '[[redirects]]\n  from = "/*"\n  to = "/index.html"\n  status = 200\n'
      );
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
    if (deployResp.status === 429 || deployResp.status >= 500) {
      await new Promise((r) => setTimeout(r, 900));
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
    return {
      ok: true as const,
      provider: 'netlify' as const,
      siteId: data.id || '',
      siteName: data.name || cleanSubdomain || 'bnx-site',
      deployUrl,
      adminUrl: data.admin_url || '',
      filesDeployed: fileCount,
    };
  }

  async function executeRenderDeploy(params: {
    renderToken: string;
    githubToken?: string;
    deployMode: 'static' | 'backend';
    siteName?: string;
    files?: Record<string, unknown>;
    html?: string;
    repoUrl?: string;
  }) {
    const {
      renderToken,
      githubToken = '',
      deployMode,
      siteName = 'bnx-studio-app',
      files = {},
      html = '',
      repoUrl = '',
    } = params;

    const cleanName =
      String(siteName || 'bnx-studio-app')
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 36) || `bnx-app-${Date.now().toString().slice(-4)}`;

    let targetRepoUrl = String(repoUrl || '').trim();
    let filesCount = 0;

    if (!targetRepoUrl) {
      const effectiveGh = (githubToken || getGithubToken()).trim();
      if (!effectiveGh) {
        throw new Error(
          'Render ডিপ্লয়ের জন্য GitHub Repository URL অথবা GitHub PAT (Tokens Vault / Developer Hub) প্রয়োজন।'
        );
      }

      const userResp = await githubFetch('/user', effectiveGh);
      if (!userResp.ok) {
        const errTxt = await userResp.text();
        throw new Error(`GitHub user lookup failed (${userResp.status}): ${redactSecrets(errTxt)}`);
      }
      const ghUser = (await userResp.json()) as { login?: string };
      if (!ghUser.login) throw new Error('GitHub username পাওয়া যায়নি।');

      const repoSlug = `${cleanName}-${Math.random().toString(36).slice(2, 6)}`;
      const pushFiles: Array<{ path: string; content: string }> = [];

      if (files && typeof files === 'object') {
        for (const [rawPath, rawContent] of Object.entries(files).slice(0, 60)) {
          const safePath = rawPath.replace(/^\/+/, '').replace(/\.\./g, '').trim();
          if (safePath && typeof rawContent === 'string' && rawContent.length > 0) {
            pushFiles.push({
              path: safePath,
              content: /\.html?$/i.test(safePath)
                ? ensureProtectedHtmlWatermarkServer(rawContent)
                : rawContent,
            });
          }
        }
      }

      const hasIndex = pushFiles.some((f) => f.path === 'index.html' || f.path === 'public/index.html');
      if (typeof html === 'string' && html.trim() && !hasIndex) {
        pushFiles.push({
          path: deployMode === 'backend' ? 'public/index.html' : 'index.html',
          content: ensureProtectedHtmlWatermarkServer(html),
        });
      } else if (!hasIndex) {
        pushFiles.push({
          path: deployMode === 'backend' ? 'public/index.html' : 'index.html',
          content: ensureProtectedHtmlWatermarkServer(
            '<!doctype html><html><head><meta charset="utf-8"><title>BNX AI Studio</title></head><body style="font-family:sans-serif;padding:32px;background:#070b14;color:#f8fafc"><h1>Deployed via BNX AI STUDIO</h1></body></html>'
          ),
        });
      }

      if (deployMode === 'backend') {
        const hasPkg = pushFiles.some((f) => f.path === 'package.json');
        const hasServerEntry = pushFiles.some((f) =>
          ['server.js', 'index.js', 'app.js', 'server.ts'].includes(f.path)
        );
        if (!hasPkg) {
          pushFiles.push({
            path: 'package.json',
            content: JSON.stringify(
              {
                name: cleanName,
                version: '1.0.0',
                private: true,
                scripts: { start: 'node server.js' },
                dependencies: { express: '^4.21.2' },
              },
              null,
              2
            ),
          });
        }
        if (!hasServerEntry) {
          pushFiles.push({
            path: 'server.js',
            content:
              "const express = require('express');\nconst path = require('path');\nconst app = express();\nconst PORT = process.env.PORT || 3000;\napp.use(express.json());\napp.use(express.static(path.join(__dirname, 'public')));\napp.use(express.static(__dirname));\napp.get('/api/health', (_req, res) => res.json({ ok: true, service: 'BNX Render Service' }));\napp.get('*', (_req, res) => {\n  const pubIdx = path.join(__dirname, 'public', 'index.html');\n  res.sendFile(require('fs').existsSync(pubIdx) ? pubIdx : path.join(__dirname, 'index.html'));\n});\napp.listen(PORT, '0.0.0.0', () => console.log('Running on port ' + PORT));\n",
          });
        }
      }

      filesCount = pushFiles.length;
      await commitFilesToGithub({
        owner: ghUser.login,
        repo: repoSlug,
        token: effectiveGh,
        message: 'Deploy BNX AI Studio bundle to Render',
        files: pushFiles,
      });
      targetRepoUrl = `https://github.com/${ghUser.login}/${repoSlug}`;
    }

    const ownersResp = await fetch('https://api.render.com/v1/owners?limit=10', {
      headers: {
        Authorization: `Bearer ${renderToken}`,
        Accept: 'application/json',
      },
    });
    if (!ownersResp.ok) {
      const errTxt = await ownersResp.text();
      throw new Error(`Render auth/owner check failed (${ownersResp.status}): ${redactSecrets(errTxt)}`);
    }
    const ownersData = (await ownersResp.json()) as Array<{ owner?: { id?: string } }>;
    const ownerId = ownersData?.[0]?.owner?.id;
    if (!ownerId) {
      throw new Error('Render Owner ID পাওয়া যায়নি। Render ড্যাশবোর্ডে কমপক্ষে ১টি Workspace তৈরি আছে কি না দেখুন।');
    }

    const uniqueServiceName = `${cleanName}-${Math.random().toString(36).slice(2, 6)}`;
    const servicePayload =
      deployMode === 'backend'
        ? {
            type: 'web_service',
            name: uniqueServiceName,
            ownerId,
            repo: targetRepoUrl,
            autoDeploy: 'yes',
            branch: 'main',
            serviceDetails: {
              runtime: 'node',
              envSpecificDetails: {
                buildCommand: 'npm install',
                startCommand: 'npm start',
              },
              plan: 'free',
            },
          }
        : {
            type: 'static_site',
            name: uniqueServiceName,
            ownerId,
            repo: targetRepoUrl,
            autoDeploy: 'yes',
            branch: 'main',
            serviceDetails: {
              publishPath: '.',
            },
          };

    const createResp = await fetch('https://api.render.com/v1/services', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${renderToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(servicePayload),
    });
    const createJson = (await createResp.json()) as {
      service?: { id?: string; name?: string; serviceDetails?: { url?: string } };
      message?: string;
    };
    if (!createResp.ok) {
      throw new Error(
        `Render service creation failed (${createResp.status}): ${redactSecrets(createJson.message || JSON.stringify(createJson))}`
      );
    }

    const svcName = createJson.service?.name || uniqueServiceName;
    const svcUrl = createJson.service?.serviceDetails?.url || `https://${svcName}.onrender.com`;
    const svcId = createJson.service?.id || '';
    return {
      ok: true as const,
      provider: 'render' as const,
      siteName: svcName,
      deployUrl: svcUrl,
      adminUrl: svcId ? `https://dashboard.render.com/web/${svcId}` : 'https://dashboard.render.com',
      filesDeployed: filesCount || Object.keys(files || {}).length || 1,
    };
  }

  // Session-Memory + Admin Vault Netlify One-Click Live Deploy
  app.post('/api/deploy/netlify', async (req, res) => {
    const token = String(req.get('x-user-netlify-token') || getNetlifyServerToken()).trim();
    if (!token) {
      res.status(401).json({
        error: 'Netlify টোকেন প্রয়োজন — Developer Option Token Hub অথবা Admin Tokens Vault থেকে টোকেন দিন।',
      });
      return;
    }

    const { siteName = '', files = {}, html = '' } = req.body || {};
    try {
      const result = await executeNetlifyDeploy({ token, siteName, files, html });
      res.json(result);
    } catch (err: unknown) {
      res.status(500).json({
        error: redactSecrets(err instanceof Error ? err.message : 'Netlify deployment failed.'),
      });
    }
  });

  // Render Live Deploy (Static Site or Node/Express Backend Web Service)
  app.post('/api/deploy/render', async (req, res) => {
    const renderToken = String(req.get('x-user-render-token') || getRenderServerKey()).trim();
    const githubToken = String(req.get('x-user-github-token') || getGithubToken()).trim();
    if (!renderToken) {
      res.status(401).json({
        error: 'Render API Key প্রয়োজন — Developer Option Token Hub অথবা Admin Tokens Vault থেকে কী দিন।',
      });
      return;
    }

    const {
      deployMode = 'backend',
      siteName = '',
      files = {},
      html = '',
      repoUrl = '',
    } = (req.body || {}) as {
      deployMode?: 'static' | 'backend';
      siteName?: string;
      files?: Record<string, unknown>;
      html?: string;
      repoUrl?: string;
    };
    try {
      const result = await executeRenderDeploy({
        renderToken,
        githubToken,
        deployMode: deployMode === 'static' ? 'static' : 'backend',
        siteName,
        files,
        html,
        repoUrl,
      });
      res.json(result);
    } catch (err: unknown) {
      res.status(500).json({
        error: redactSecrets(err instanceof Error ? err.message : 'Render deployment failed.'),
      });
    }
  });

  // Multi-Cloud Auto-Failover Deploy (Netlify ⇄ Render)
  app.post('/api/deploy/multi-cloud', async (req, res) => {
    const netlifyToken = String(req.get('x-user-netlify-token') || getNetlifyServerToken()).trim();
    const renderToken = String(req.get('x-user-render-token') || getRenderServerKey()).trim();
    const githubToken = String(req.get('x-user-github-token') || getGithubToken()).trim();

    const {
      deployMode = 'static',
      siteName = '',
      files = {},
      html = '',
      repoUrl = '',
    } = (req.body || {}) as {
      deployMode?: 'static' | 'backend';
      siteName?: string;
      files?: Record<string, unknown>;
      html?: string;
      repoUrl?: string;
    };

    const mode: 'static' | 'backend' = deployMode === 'backend' ? 'backend' : 'static';

    if (mode === 'static') {
      let netlifyErr = '';
      if (netlifyToken) {
        try {
          const deployed = await executeNetlifyDeploy({ token: netlifyToken, siteName, files, html });
          res.json({ ...deployed, deployMode: mode, failoverUsed: false });
          return;
        } catch (err) {
          netlifyErr = err instanceof Error ? err.message : 'Netlify deploy error';
        }
      } else {
        netlifyErr = 'Netlify token not configured';
      }

      if (renderToken) {
        try {
          const deployed = await executeRenderDeploy({
            renderToken,
            githubToken,
            deployMode: 'static',
            siteName,
            files,
            html,
            repoUrl,
          });
          res.json({ ...deployed, deployMode: mode, failoverUsed: true });
          return;
        } catch (renderErr) {
          const rMsg = renderErr instanceof Error ? renderErr.message : 'Render failover failed';
          res.status(502).json({
            error: redactSecrets(`Netlify ও Render দুই ক্লাউডেই ডিপ্লয় ব্যর্থ হয়েছে: ${netlifyErr} | ${rMsg}`),
          });
          return;
        }
      }

      res.status(netlifyToken ? 502 : 401).json({
        error: redactSecrets(
          netlifyToken
            ? `Netlify ডিপ্লয় ব্যর্থ হয়েছে (${netlifyErr}) এবং Render ব্যাকআপ কী সেট করা নেই।`
            : 'স্ট্যাটিক ডিপ্লয়ের জন্য Netlify অথবা Render API Key (Developer Hub / Admin Vault) সেট করুন।'
        ),
      });
      return;
    }

    // Backend-Enabled Server Mode: Render primary -> Netlify failover
    let renderErrMsg = '';
    if (renderToken) {
      try {
        const deployed = await executeRenderDeploy({
          renderToken,
          githubToken,
          deployMode: 'backend',
          siteName,
          files,
          html,
          repoUrl,
        });
        res.json({ ...deployed, deployMode: mode, failoverUsed: false });
        return;
      } catch (err) {
        renderErrMsg = err instanceof Error ? err.message : 'Render deploy error';
      }
    } else {
      renderErrMsg = 'Render API key not configured';
    }

    if (netlifyToken) {
      try {
        const deployed = await executeNetlifyDeploy({ token: netlifyToken, siteName, files, html });
        res.json({ ...deployed, deployMode: mode, failoverUsed: true });
        return;
      } catch (netlifyErr) {
        const nMsg = netlifyErr instanceof Error ? netlifyErr.message : 'Netlify failover failed';
        res.status(502).json({
          error: redactSecrets(`Render ও Netlify দুই ক্লাউডেই ডিপ্লয় ব্যর্থ হয়েছে: ${renderErrMsg} | ${nMsg}`),
        });
        return;
      }
    }

    res.status(renderToken ? 502 : 401).json({
      error: redactSecrets(
        renderToken
          ? `Render ব্যাকএন্ড ডিপ্লয় ব্যর্থ হয়েছে (${renderErrMsg}) এবং Netlify ব্যাকআপ টোকেন নেই।`
          : 'ব্যাকএন্ড ডিপ্লয়ের জন্য Render API Key (অথবা ব্যাকআপ হিসেবে Netlify Token) সেট করুন।'
      ),
    });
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
      const blockedPathRe = /(?:^|\/)(?:node_modules|\.git|\.bnx_data)(?:\/|$)|(?:^|\/)\.env(?:\..+)?$|\.(?:jks|keystore|pem|p12|pfx)$/i;
      if (files && typeof files === 'object') {
        for (const [fPath, fContent] of Object.entries(files as Record<string, unknown>).slice(0, 250)) {
          const safePath = fPath.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\.\./g, '');
          if (
            safePath &&
            !blockedPathRe.test(safePath) &&
            typeof fContent === 'string' &&
            fContent.trim()
          ) {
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

  // Master Admin: Stage real source files imported from Google Drive BNX-AI-STUDIO-core.zip
  app.post('/api/android/import-core-zip', async (req, res) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!isVerifiedMasterAdmin(identity)) {
      res.status(403).json({ error: 'Only Master Admin can import core source modules.' });
      return;
    }
    const allowedFolders = new Set([
      'Agent-Core-Aider',
      'Agent-Workflow-LangGraph',
      'Media-Engine-FFmpeg',
      'Voice-Engine-Bark',
      'Image-BG-Remover',
      'Security-Sandbox',
      'Game-Export-Godot',
      'Local-LLM-Model',
    ]);
    try {
      const files = Array.isArray(req.body?.files) ? req.body.files : [];
      if (files.length === 0) {
        res.status(400).json({ error: 'No valid core module files provided.' });
        return;
      }
      const coreRoot = path.resolve(process.cwd(), 'android', 'core_modules');
      let writtenCount = 0;
      const folderCounts: Record<string, number> = {};

      for (const item of files.slice(0, 350)) {
        const folder = String(item?.folder || '').trim();
        const rel = String(item?.relativePath || '').replace(/\\/g, '/').trim().replace(/^\/+/, '');
        const content = typeof item?.content === 'string' ? item.content : '';
        if (!allowedFolders.has(folder) || !rel || rel.includes('..')) continue;
        if (/\.(gguf|bin)$/i.test(rel)) continue; // Never bundle model binaries in APK/assets
        if (/(^|\/)(readme|changelog|license)(\.md)?$/i.test(rel)) continue;
        if (/(^|\/)(tests?|__tests__|docs)\//i.test(rel)) continue;

        const targetPath = path.resolve(coreRoot, folder, rel);
        if (!targetPath.startsWith(coreRoot + path.sep)) continue;
        fs.mkdirSync(path.dirname(targetPath), { recursive: true });
        fs.writeFileSync(targetPath, content, 'utf8');
        writtenCount += 1;
        folderCounts[folder] = (folderCounts[folder] || 0) + 1;
      }

      if (writtenCount === 0) {
        res.status(400).json({ error: 'All files were filtered out or invalid.' });
        return;
      }
      res.json({
        ok: true,
        writtenCount,
        folderCounts,
        stagedDir: 'android/core_modules',
      });
    } catch (err: unknown) {
      res.status(500).json({
        error: redactSecrets(err instanceof Error ? err.message : 'Core module import failed.'),
      });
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
      await Promise.all(
        files.map(async (file) => {
          const target = path.join(buildDir, file.path);
          await fs.promises.mkdir(path.dirname(target), { recursive: true });
          await fs.promises.writeFile(target, file.content, 'utf8');
          zip.file(file.path, file.content);
        })
      );

      zip.file('.github/workflows/build-apk.yml', generateGitHubApkWorkflow());

      const highResPkgIcon = path.resolve(process.cwd(), 'public/pwa-512x512.png');
      const fallbackPkgIcon = path.resolve(process.cwd(), 'public/pwa-192x192.png');
      const appIconPath = fs.existsSync(highResPkgIcon) ? highResPkgIcon : fallbackPkgIcon;
      if (fs.existsSync(appIconPath)) {
        const iconBytes = await fs.promises.readFile(appIconPath);
        const mipmapFolders = [
          'app/src/main/res/mipmap-mdpi',
          'app/src/main/res/mipmap-hdpi',
          'app/src/main/res/mipmap-xhdpi',
          'app/src/main/res/mipmap-xxhdpi',
          'app/src/main/res/mipmap-xxxhdpi',
        ];
        await Promise.all(
          mipmapFolders.map(async (folder) => {
            const folderPath = path.join(buildDir, folder);
            await fs.promises.mkdir(folderPath, { recursive: true });
            const localMipmap = path.resolve(process.cwd(), 'android', folder);
            const srcIcon = fs.existsSync(path.join(localMipmap, 'ic_launcher.png'))
              ? await fs.promises.readFile(path.join(localMipmap, 'ic_launcher.png'))
              : iconBytes;
            const srcRound = fs.existsSync(path.join(localMipmap, 'ic_launcher_round.png'))
              ? await fs.promises.readFile(path.join(localMipmap, 'ic_launcher_round.png'))
              : iconBytes;
            const srcFg = fs.existsSync(path.join(localMipmap, 'ic_launcher_foreground.png'))
              ? await fs.promises.readFile(path.join(localMipmap, 'ic_launcher_foreground.png'))
              : null;
            const writes: Array<Promise<void>> = [
              fs.promises.writeFile(path.join(folderPath, 'ic_launcher.png'), srcIcon),
              fs.promises.writeFile(path.join(folderPath, 'ic_launcher_round.png'), srcRound),
            ];
            zip.file(`${folder}/ic_launcher.png`, srcIcon);
            zip.file(`${folder}/ic_launcher_round.png`, srcRound);
            if (srcFg) {
              writes.push(fs.promises.writeFile(path.join(folderPath, 'ic_launcher_foreground.png'), srcFg));
              zip.file(`${folder}/ic_launcher_foreground.png`, srcFg);
            }
            await Promise.all(writes);
          })
        );
        const adaptiveBgXml = `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#070B14</color>\n</resources>\n`;
        const adaptiveIconXml = `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/ic_launcher_background" />\n    <foreground android:drawable="@mipmap/ic_launcher_foreground" />\n</adaptive-icon>\n`;
        zip.file('app/src/main/res/values/ic_launcher_background.xml', adaptiveBgXml);
        zip.file('app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml', adaptiveIconXml);
        zip.file('app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml', adaptiveIconXml);
      }

      const zipName = `${safeFileBase}_v${String(versionName || '1.0.0').replace(/[^a-zA-Z0-9._-]/g, '')}_android_studio.zip`;
      const zipPath = path.join(APK_CACHE_DIR, `${buildId}.zip`);
      const zipBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      await fs.promises.writeFile(zipPath, zipBuffer);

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
      await fs.promises.writeFile(
        path.join(APK_CACHE_DIR, `${buildId}.meta.json`),
        JSON.stringify(meta, null, 2),
        'utf8'
      );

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

  app.get(['/api/android/download-apk', '/BNX_AI_STUDIO.apk', '/BNX-AI-STUDIO.apk'], (req, res) => {
    const primaryApk = path.resolve(process.cwd(), 'BNX-AI-STUDIO.apk');
    const legacyApk = path.resolve(process.cwd(), 'BNX_AI_STUDIO.apk');
    const apkPath = fs.existsSync(primaryApk) ? primaryApk : legacyApk;
    if (!fs.existsSync(apkPath)) {
      res.status(404).json({
        error:
          'কন্টেইনারে Android SDK না থাকায় রুট ফোল্ডারে প্রিবিল্ট APK নেই; GitHub Actions / Codemagic বিল্ড শেষে APK স্বয়ংক্রিয়ভাবে রুট ফোল্ডারে (BNX-AI-STUDIO.apk) সংরক্ষিত হবে।',
      });
      return;
    }
    const rawName = String(req.query.appName || 'BNX-AI-STUDIO').trim() || 'BNX-AI-STUDIO';
    const safeName = rawName.replace(/[^a-zA-Z0-9_-]/g, '_') || 'BNX-AI-STUDIO';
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

  // Non-blocking automatic loopback Ollama discovery & periodic reconnect health-check
  const runBackgroundOllamaAutoConnect = async () => {
    if (isProviderDisabled('ollama')) return;
    const candidates = ['http://127.0.0.1:11434', 'http://localhost:11434', 'http://[::1]:11434'];
    const probes = await Promise.all(
      candidates.map(async (baseUrl) => {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 1100);
        try {
          const r = await fetch(`${baseUrl}/api/tags`, { signal: ctl.signal });
          if (!r.ok) return null;
          const json = (await r.json()) as { models?: Array<{ name?: string }> };
          const models = Array.isArray(json.models)
            ? json.models.map((m) => String(m.name || '').trim()).filter(Boolean)
            : [];
          return { baseUrl, models };
        } catch {
          return null;
        } finally {
          clearTimeout(timer);
        }
      })
    );
    const found = probes.find((p): p is { baseUrl: string; models: string[] } => Boolean(p));
    const current = readAdminTokensVault();
    if (found) {
      const defaultModel =
        found.models.find((m) => /llama3\.2|qwen2\.5-coder|deepseek-coder/i.test(m)) ||
        found.models[0] ||
        current.ollamaModel ||
        'llama3.2';
      if (current.ollamaBaseUrl !== found.baseUrl || current.ollamaModel !== defaultModel) {
        writeAdminTokensVault({
          ...current,
          ollamaBaseUrl: found.baseUrl,
          ollamaModel: defaultModel,
          updatedAt: new Date().toISOString(),
          updatedBy: current.updatedBy || 'auto-ollama',
        });
        invalidateModelsDiscoveryCache();
        console.log(`[Ollama Auto-Connect] Connected to ${found.baseUrl} (${found.models.length} model(s))`);
      }
    } else if (current.ollamaBaseUrl && /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\]):11434$/i.test(current.ollamaBaseUrl)) {
      // Clear stale cache silently so requests immediately fall back to cloud APIs
      invalidateModelsDiscoveryCache();
    }
  };

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BNX AI Studio server running on http://0.0.0.0:${PORT}`);
    setTimeout(() => {
      void runBackgroundOllamaAutoConnect();
    }, 300);
    const ollamaTimer = setInterval(() => {
      void runBackgroundOllamaAutoConnect();
    }, 45_000);
    ollamaTimer.unref?.();
  });
}

startServer();
