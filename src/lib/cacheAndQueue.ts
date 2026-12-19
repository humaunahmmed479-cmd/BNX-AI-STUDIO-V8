// [NEW PUBLISHED] Client-side Memory LRU + IndexedDB Edge Cache, Async Worker Queue & 24h TTL Media Registry

const IDB_NAME = 'bnx_ai_studio_cache_v1';
const IDB_STORE = 'kv_entries';
const MEMORY_LRU_MAX = 80;
export const MEDIA_TTL_MS = 24 * 60 * 60 * 1000;
const MEDIA_REGISTRY_KEY = 'bnx_temp_media_ttl_v1';

interface CacheEntry<T> {
  key: string;
  value: T;
  expiresAt: number;
  storedAt: number;
}

export interface TempMediaMetadata {
  id: string;
  kind: 'photo' | 'video' | 'audio';
  prompt: string;
  createdAtMs: number;
  expiresAtMs: number;
  saved: boolean;
  externalUrl?: string;
}

const memoryLru = new Map<string, CacheEntry<unknown>>();
let idbPromise: Promise<IDBDatabase | null> | null = null;

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (idbPromise) return idbPromise;
  idbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return idbPromise;
}

function lruSet(key: string, entry: CacheEntry<unknown>): void {
  if (memoryLru.has(key)) memoryLru.delete(key);
  memoryLru.set(key, entry);
  if (memoryLru.size > MEMORY_LRU_MAX) {
    const oldestKey = memoryLru.keys().next().value;
    if (oldestKey) memoryLru.delete(oldestKey);
  }
}

export async function getCachedValue<T>(key: string): Promise<T | null> {
  const now = Date.now();
  const mem = memoryLru.get(key);
  if (mem) {
    if (mem.expiresAt > now) {
      memoryLru.delete(key);
      memoryLru.set(key, mem);
      return mem.value as T;
    }
    memoryLru.delete(key);
  }

  const db = await openCacheDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => {
        const row = req.result as CacheEntry<T> | undefined;
        if (!row || row.expiresAt <= now) {
          resolve(null);
          return;
        }
        lruSet(key, row);
        resolve(row.value);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function setCachedValue<T>(
  key: string,
  value: T,
  ttlMs = 5 * 60 * 1000
): Promise<void> {
  const now = Date.now();
  const entry: CacheEntry<T> = {
    key,
    value,
    storedAt: now,
    expiresAt: now + Math.max(1000, ttlMs),
  };
  lruSet(key, entry);

  const db = await openCacheDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function debounceAsync<T extends (...args: never[]) => void>(
  fn: T,
  waitMs = 220
): (...args: Parameters<T>) => void {
  let timer: number | undefined;
  return (...args: Parameters<T>) => {
    if (timer !== undefined) window.clearTimeout(timer);
    timer = window.setTimeout(() => fn(...args), waitMs);
  };
}

// Non-blocking concurrency-bounded async worker queue
export class AsyncWorkerQueue {
  private active = 0;
  private readonly pending: Array<() => Promise<void>> = [];

  constructor(private readonly maxConcurrency = 3) {}

  enqueue<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.pending.push(async () => {
        try {
          resolve(await task());
        } catch (err) {
          reject(err);
        }
      });
      this.drain();
    });
  }

  private drain(): void {
    while (this.active < this.maxConcurrency && this.pending.length > 0) {
      const job = this.pending.shift();
      if (!job) break;
      this.active += 1;
      void job().finally(() => {
        this.active -= 1;
        this.drain();
      });
    }
  }
}

export const sharedStudioQueue = new AsyncWorkerQueue(4);

// Lightweight 24-hour TTL temporary media metadata registry (never stores heavy raw media blobs)
export function readTempMediaRegistry(): TempMediaMetadata[] {
  try {
    const raw = localStorage.getItem(MEDIA_REGISTRY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TempMediaMetadata[];
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed.filter(
      (item) => item && typeof item.id === 'string' && (item.expiresAtMs || 0) > now
    );
  } catch {
    return [];
  }
}

export function registerTempMedia(item: Omit<TempMediaMetadata, 'expiresAtMs'>): TempMediaMetadata[] {
  const pruned = readTempMediaRegistry().filter((m) => m.id !== item.id);
  const next: TempMediaMetadata[] = [
    {
      ...item,
      externalUrl: item.externalUrl && !item.externalUrl.startsWith('data:')
        ? item.externalUrl.slice(0, 500)
        : undefined,
      expiresAtMs: item.createdAtMs + MEDIA_TTL_MS,
    },
    ...pruned,
  ].slice(0, 30);
  try {
    localStorage.setItem(MEDIA_REGISTRY_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota
  }
  return next;
}

export function markTempMediaSaved(id: string): void {
  const next = readTempMediaRegistry().map((item) =>
    item.id === id ? { ...item, saved: true } : item
  );
  try {
    localStorage.setItem(MEDIA_REGISTRY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function purgeTempMediaEntry(id: string): void {
  const next = readTempMediaRegistry().filter((item) => item.id !== id);
  try {
    localStorage.setItem(MEDIA_REGISTRY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function purgeExpiredTempMedia(): number {
  try {
    const raw = localStorage.getItem(MEDIA_REGISTRY_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as TempMediaMetadata[];
    if (!Array.isArray(parsed)) return 0;
    const now = Date.now();
    const kept = parsed.filter((m) => m && (m.expiresAtMs || 0) > now);
    const removed = Math.max(0, parsed.length - kept.length);
    if (removed > 0) {
      localStorage.setItem(MEDIA_REGISTRY_KEY, JSON.stringify(kept));
    }
    return removed;
  } catch {
    return 0;
  }
}
