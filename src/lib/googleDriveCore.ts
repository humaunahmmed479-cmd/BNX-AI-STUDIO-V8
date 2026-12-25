import JSZip from 'jszip';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
} from 'firebase/auth';
import { auth, getCurrentIdToken } from './firebase';

/**
 * REAL GOOGLE DRIVE IMPORTER FOR `BNX-AI-STUDIO-core.zip`
 * -------------------------------------------------------
 * - Reuses existing Firebase Auth instance (never calls initializeApp twice).
 * - Keeps Google Drive access token strictly in memory (never localStorage/sessionStorage).
 * - Clears cached token automatically on sign-out.
 * - Filters out README.md, docs, __MACOSX, tests/, and .gguf files (668 MB model
 *   must NEVER be bundled inside APK / assets!).
 */

export const CORE_ZIP_FILENAME = 'BNX-AI-STUDIO-core.zip';

export const CORE_MODULE_FOLDERS = [
  'Agent-Core-Aider',
  'Agent-Workflow-LangGraph',
  'Media-Engine-FFmpeg',
  'Voice-Engine-Bark',
  'Image-BG-Remover',
  'Security-Sandbox',
  'Game-Export-Godot',
  'Local-LLM-Model',
] as const;

export type CoreModuleFolder = (typeof CORE_MODULE_FOLDERS)[number];

export interface DriveZipMetadata {
  id: string;
  name: string;
  sizeBytes: number;
  modifiedTime: string;
}

export interface CoreImportResult {
  ok: boolean;
  fileName: string;
  totalFilesImported: number;
  skippedDocsAndTests: number;
  skippedGgufFiles: string[];
  modules: Record<string, number>;
  stagedDir?: string;
}

const DRIVE_READONLY_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';

let cachedDriveAccessToken: string | null = null;
let authListenerBound = false;

function ensureAuthCleanupListener(): void {
  if (authListenerBound) return;
  authListenerBound = true;
  onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedDriveAccessToken = null;
    }
  });
}

export function clearDriveAccessToken(): void {
  cachedDriveAccessToken = null;
}

export function hasDriveAccessToken(): boolean {
  ensureAuthCleanupListener();
  return Boolean(cachedDriveAccessToken);
}

export async function connectGoogleDriveReadOnly(): Promise<string> {
  ensureAuthCleanupListener();
  const provider = new GoogleAuthProvider();
  provider.addScope(DRIVE_READONLY_SCOPE);
  provider.setCustomParameters({ prompt: 'consent select_account' });
  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const token = credential?.accessToken;
  if (!token) {
    throw new Error('Google Drive থেকে অ্যাক্সেস টোকেন পাওয়া যায়নি। পপ-আপ অনুমতি দিন।');
  }
  cachedDriveAccessToken = token;
  return token;
}

async function getOrRequestDriveToken(): Promise<string> {
  ensureAuthCleanupListener();
  if (cachedDriveAccessToken) return cachedDriveAccessToken;
  return connectGoogleDriveReadOnly();
}

export async function findCoreZipOnGoogleDrive(
  targetFileName = CORE_ZIP_FILENAME
): Promise<DriveZipMetadata | null> {
  const token = await getOrRequestDriveToken();
  const escaped = targetFileName.replace(/'/g, "\\'");
  const q = encodeURIComponent(`name = '${escaped}' and trashed = false`);
  const fields = encodeURIComponent('files(id,name,size,modifiedTime,mimeType)');
  const resp = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&pageSize=5&orderBy=modifiedTime%20desc`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (resp.status === 401) {
    cachedDriveAccessToken = null;
    throw new Error('Google Drive সেশনের মেয়াদ শেষ হয়েছে — আবার Connect করুন।');
  }
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Google Drive অনুসন্ধান ব্যর্থ (HTTP ${resp.status}): ${errText.slice(0, 120)}`);
  }
  const data = (await resp.json()) as {
    files?: Array<{ id?: string; name?: string; size?: string; modifiedTime?: string }>;
  };
  const first = data.files?.[0];
  if (!first?.id) return null;
  return {
    id: first.id,
    name: first.name || targetFileName,
    sizeBytes: Number(first.size || 0),
    modifiedTime: first.modifiedTime || '',
  };
}

function shouldSkipCoreArchivePath(rawPath: string): {
  skip: boolean;
  reason?: 'doc' | 'gguf' | 'ignored';
} {
  const clean = rawPath.replace(/\\/g, '/').trim();
  if (!clean || clean.endsWith('/')) return { skip: true, reason: 'ignored' };
  const low = clean.toLowerCase();
  if (low.includes('__macosx/') || low.includes('/.git/') || low.includes('/node_modules/')) {
    return { skip: true, reason: 'ignored' };
  }
  if (low.endsWith('.gguf') || low.endsWith('.bin') && low.includes('tinyllama')) {
    return { skip: true, reason: 'gguf' };
  }
  const segments = low.split('/');
  const fileName = segments[segments.length - 1] || '';
  if (
    fileName === 'readme.md' ||
    fileName === 'changelog.md' ||
    fileName === 'license' ||
    fileName === 'license.md' ||
    fileName.endsWith('.md') ||
    segments.includes('test') ||
    segments.includes('tests') ||
    segments.includes('__tests__') ||
    segments.includes('docs')
  ) {
    return { skip: true, reason: 'doc' };
  }
  return { skip: false };
}

function matchCoreModuleFolder(rawPath: string): {
  folder: CoreModuleFolder;
  relativePath: string;
} | null {
  const parts = rawPath.replace(/\\/g, '/').split('/').filter(Boolean);
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i];
    const matched = CORE_MODULE_FOLDERS.find((f) => f.toLowerCase() === seg.toLowerCase());
    if (matched) {
      const rest = parts.slice(i + 1).join('/');
      if (rest && !rest.includes('..')) {
        return { folder: matched, relativePath: rest };
      }
    }
  }
  return null;
}

const TEXT_EXT_RE = /\.(kt|java|cpp|cc|c|h|hpp|cmake|txt|xml|gradle|kts|json|py|ts|tsx|js|jsx|sh|yaml|yml|gd|tscn|tres|cfg|ini|properties|pro|sql|css|html|svg)$/i;

export async function downloadAndImportCoreZipFromDrive(
  onProgress?: (msg: string) => void
): Promise<CoreImportResult> {
  const token = await getOrRequestDriveToken();
  onProgress?.('Google Drive-এ BNX-AI-STUDIO-core.zip খোঁজা হচ্ছে…');
  const meta = await findCoreZipOnGoogleDrive(CORE_ZIP_FILENAME);
  if (!meta) {
    throw new Error(
      `আপনার Google Drive-এ "${CORE_ZIP_FILENAME}" ফাইলটি পাওয়া যায়নি। ফাইলটি আপলোড করে আবার চেষ্টা করুন।`
    );
  }

  onProgress?.(`${meta.name} ডাউনলোড হচ্ছে (${Math.max(1, Math.round(meta.sizeBytes / 1024))} KB)…`);
  const dlResp = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(meta.id)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (dlResp.status === 401) {
    cachedDriveAccessToken = null;
    throw new Error('Google Drive সেশনের মেয়াদ শেষ হয়েছে — আবার Connect করুন।');
  }
  if (!dlResp.ok) {
    throw new Error(`Archive ডাউনলোড ব্যর্থ (HTTP ${dlResp.status})`);
  }

  const zipBytes = await dlResp.arrayBuffer();
  onProgress?.('Archive যাচাই ও README/test/.gguf ফাইল বাদ দেওয়া হচ্ছে…');
  const zip = await JSZip.loadAsync(zipBytes);

  const filesToImport: Array<{
    folder: CoreModuleFolder;
    relativePath: string;
    content: string;
    encoding: 'utf8' | 'base64';
  }> = [];
  const moduleCounts: Record<string, number> = {};
  const skippedGgufFiles: string[] = [];
  let skippedDocsAndTests = 0;

  for (const [entryPath, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    const check = shouldSkipCoreArchivePath(entryPath);
    if (check.skip) {
      if (check.reason === 'gguf') skippedGgufFiles.push(entryPath);
      else if (check.reason === 'doc') skippedDocsAndTests += 1;
      continue;
    }

    const mapped = matchCoreModuleFolder(entryPath);
    if (!mapped) continue;

    const isText = TEXT_EXT_RE.test(mapped.relativePath) || /CMakeLists\.txt$/i.test(mapped.relativePath);
    if (!isText) continue;

    const content = await entry.async('string');
    if (content.length > 1_200_000) continue; // skip huge generated blobs

    filesToImport.push({
      folder: mapped.folder,
      relativePath: mapped.relativePath,
      content,
      encoding: 'utf8',
    });
    moduleCounts[mapped.folder] = (moduleCounts[mapped.folder] || 0) + 1;
  }

  if (filesToImport.length === 0) {
    throw new Error(
      'BNX-AI-STUDIO-core.zip-এ নির্ধারিত ৮টি সোর্স ফোল্ডারের কোনো কার্যকর কোড ফাইল পাওয়া যায়নি।'
    );
  }

  const idToken = await getCurrentIdToken(true);
  if (!idToken) {
    throw new Error('ফাইলগুলো প্রজেক্টে ইমপোর্ট করতে Admin অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।');
  }

  onProgress?.(`${filesToImport.length}টি সোর্স ফাইল প্রজেক্টে ম্যাপ করা হচ্ছে…`);
  const importResp = await fetch('/api/android/import-core-zip', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      archiveName: meta.name,
      files: filesToImport.slice(0, 350),
    }),
  });
  const json = (await importResp.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    writtenCount?: number;
    stagedDir?: string;
  };
  if (!importResp.ok || !json.ok) {
    throw new Error(json.error || `ইমপোর্ট ব্যর্থ (HTTP ${importResp.status})`);
  }

  return {
    ok: true,
    fileName: meta.name,
    totalFilesImported: json.writtenCount || filesToImport.length,
    skippedDocsAndTests,
    skippedGgufFiles,
    modules: moduleCounts,
    stagedDir: json.stagedDir,
  };
}
