import 'dotenv/config';
import express from 'express';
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
  return /(429|503|500|502|504|404|resource_exhausted|quota|rate.?limit|overloaded|unavailable|not.?found|deadline|fetch failed|econnreset)/i.test(
    raw
  );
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

function buildConversationContents(history: ChatTurnInput[], prompt: string) {
  const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
  for (const turn of history.slice(-10)) {
    if (turn.prompt && turn.response) {
      contents.push({ role: 'user', parts: [{ text: turn.prompt }] });
      contents.push({ role: 'model', parts: [{ text: turn.response }] });
    }
  }
  contents.push({ role: 'user', parts: [{ text: prompt }] });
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
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_KEY]');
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

async function startServer() {
  ensureCacheDir();
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '6mb' }));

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
    const contents = buildConversationContents(historySlice, trimmedPrompt);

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
          stream = (await ai.models.generateContentStream({
            model: candidateModel,
            contents,
            config: buildConfig(isFirst && shouldUseTools, candidateThinking || null),
          })) as AsyncIterable<{ text?: string; candidates?: unknown[] }>;
          activeModel = candidateModel;
          break;
        } catch (attemptErr) {
          lastErr = attemptErr;
          if (isFirst && shouldUseTools) {
            try {
              stream = (await ai.models.generateContentStream({
                model: candidateModel,
                contents,
                config: buildConfig(
                  false,
                  resolvedThinking === ThinkingLevel.XHIGH ? ThinkingLevel.HIGH : resolvedThinking
                ),
              })) as AsyncIterable<{ text?: string; candidates?: unknown[] }>;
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
          response = (await ai.models.generateContent({
            model: candidateModel,
            contents,
            config: makeConfig(isFirst && shouldUseTools, candidateThinking || null),
          })) as { text?: string; candidates?: unknown[] };
          activeModel = candidateModel;
          break;
        } catch (attemptErr) {
          lastErr = attemptErr;
          if (isFirst && shouldUseTools) {
            try {
              response = (await ai.models.generateContent({
                model: candidateModel,
                contents,
                config: makeConfig(
                  false,
                  resolvedThinking === ThinkingLevel.XHIGH ? ThinkingLevel.HIGH : resolvedThinking
                ),
              })) as { text?: string; candidates?: unknown[] };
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
        path: '.github/workflows/bnx-apk-build.yml',
        content: generateGitHubApkWorkflow(),
      });

      const commitResult = await commitFilesToGithub({
        owner: parsedRepo.owner,
        repo: parsedRepo.repo,
        token,
        message: `BNX APK Factory: ${cleanName} v${versionName} (${nextVersionCode})`,
        files: commitPayload,
      });

      // Dispatch GitHub Actions workflow
      const dispatchResp = await githubFetch(
        `/repos/${parsedRepo.owner}/${parsedRepo.repo}/actions/workflows/bnx-apk-build.yml/dispatches`,
        token,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ref: commitResult.branch,
            inputs: { app_dir: appDir },
          }),
        }
      );

      if (!dispatchResp.ok) {
        const errText = await dispatchResp.text();
        throw new Error(`Workflow dispatch failed (${dispatchResp.status}): ${redactSecrets(errText)}`);
      }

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
        workflowUrl: `https://github.com/${parsedRepo.full}/actions/workflows/bnx-apk-build.yml`,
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
          aiRes = (await ai.models.generateContent({
            model: candidateModel,
            contents: analysisPrompt,
            config: {
              thinkingConfig: {
                thinkingLevel: candidateModel.startsWith('gemini-4')
                  ? ThinkingLevel.HIGH
                  : ThinkingLevel.LOW,
              },
            },
          })) as { text?: string };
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
        await githubFetch(
          `/repos/${parsedRepo.owner}/${parsedRepo.repo}/actions/workflows/bnx-apk-build.yml/dispatches`,
          token,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ref: commitRes.branch,
              inputs: { app_dir: cleanAppDir },
            }),
          }
        );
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
      const imageChain = Array.from(new Set([imageModel, 'gemini-3.1-flash-lite-image', 'gemini-2.5-flash-image']));
      let response: ImageGenRes | null = null;
      let usedImgModel = imageModel;
      let lastImgErr: unknown = null;

      for (const candidateImgModel of imageChain) {
        try {
          response = (await ai.models.generateContent({
            model: candidateImgModel,
            contents: { parts },
            config: {
              imageConfig: {
                aspectRatio: safeRatio,
              },
            },
          })) as unknown as ImageGenRes;
          usedImgModel = candidateImgModel;
          break;
        } catch (err) {
          lastImgErr = err;
          if (!isRetryableModelError(err)) break;
        }
      }

      if (!response) {
        throw lastImgErr || new Error('Image model unavailable.');
      }

      let imageUrl = '';
      let noteText = '';
      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if ((part as { thought?: boolean }).thought) continue;
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType || 'image/png';
          imageUrl = `data:${mime};base64,${part.inlineData.data}`;
        } else if (part.text) {
          noteText += part.text;
        }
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
          response = (await ttsAi.models.generateContent({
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
          })) as unknown as TtsGenRes;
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

      zip.file('.github/workflows/bnx-apk-build.yml', generateGitHubApkWorkflow());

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
      zip.file('.github/workflows/bnx-apk-build.yml', generateGitHubApkWorkflow());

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
