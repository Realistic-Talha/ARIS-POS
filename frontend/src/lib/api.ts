import axios, { type Method } from 'axios';
import type {
  AxiosError,
  AxiosHeaderValue,
  AxiosResponse,
  RawAxiosResponseHeaders,
} from 'axios';

const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:3000';

const GET_CACHE_TTL_MS = 30_000;
const STALE_GET_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const MAX_OUTBOX_ENTRIES = 1000;
const GET_CACHE_STORAGE_KEY = 'aris:get-cache:v1';
const OUTBOX_STORAGE_KEY = 'aris:mutation-outbox:v1';
const LAST_SYNC_STORAGE_KEY = 'aris:last-sync:v1';

type AsyncKVStorage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

type CachedGetResponse = {
  key: string;
  expiresAt: number;
  staleAt: number;
  data: unknown;
  headers: RawAxiosResponseHeaders;
};

type QueuedMutation = {
  id: string;
  method: Method;
  url: string;
  data?: unknown;
  params?: unknown;
  idempotencyKey: string;
  createdAt: number;
};

export type SyncStatus = {
  online: boolean;
  queueSize: number;
  syncing: boolean;
  lastSyncAt: number | null;
  lastError: string | null;
};

const getResponseCache = new Map<string, CachedGetResponse>();
const outboxQueue: QueuedMutation[] = [];
const statusListeners = new Set<(status: SyncStatus) => void>();

let syncing = false;
let lastError: string | null = null;
let lastSyncAt: number | null = null;

function createStorageAdapter(): AsyncKVStorage {
  if (
    typeof window !== 'undefined' &&
    window.arisStorage &&
    typeof window.arisStorage.getItem === 'function' &&
    typeof window.arisStorage.setItem === 'function' &&
    typeof window.arisStorage.removeItem === 'function'
  ) {
    return {
      getItem: (key) => window.arisStorage!.getItem(key),
      setItem: async (key, value) => {
        await window.arisStorage!.setItem(key, value);
      },
      removeItem: async (key) => {
        await window.arisStorage!.removeItem(key);
      },
    };
  }

  return {
    getItem: async (key) => {
      if (typeof localStorage === 'undefined') return null;
      return localStorage.getItem(key);
    },
    setItem: async (key, value) => {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(key, value);
    },
    removeItem: async (key) => {
      if (typeof localStorage === 'undefined') return;
      localStorage.removeItem(key);
    },
  };
}

const storage = createStorageAdapter();

const online = () => (typeof navigator === 'undefined' ? true : navigator.onLine);

function buildMutationId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function buildIdempotencyKey() {
  return `ik_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function buildCacheKey(url?: string, params?: unknown) {
  return `${url ?? ''}::${JSON.stringify(params ?? {})}`;
}

function normalizeResponseHeaders(headers: unknown): RawAxiosResponseHeaders {
  const normalized: RawAxiosResponseHeaders = {};

  if (!headers || typeof headers !== 'object') {
    return normalized;
  }

  for (const [key, value] of Object.entries(headers as Record<string, unknown>)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      normalized[key] = value
        .map((item) => String(item))
        .join(', ') as AxiosHeaderValue;
      continue;
    }

    if (
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean' ||
      value === null
    ) {
      normalized[key] = value as AxiosHeaderValue;
      continue;
    }

    normalized[key] = String(value);
  }

  return normalized;
}

function emitStatus() {
  const snapshot: SyncStatus = {
    online: online(),
    queueSize: outboxQueue.length,
    syncing,
    lastSyncAt,
    lastError,
  };
  statusListeners.forEach((listener) => listener(snapshot));
}

async function loadPersistentState() {
  try {
    const cachedRaw = await storage.getItem(GET_CACHE_STORAGE_KEY);
    if (cachedRaw) {
      const entries = JSON.parse(cachedRaw) as CachedGetResponse[];
      for (const entry of entries) {
        if (!entry?.key || typeof entry.expiresAt !== 'number') continue;
        if (entry.staleAt <= Date.now()) continue;
        getResponseCache.set(entry.key, entry);
      }
    }
  } catch {
    // ignore cache load errors
  }

  try {
    const outboxRaw = await storage.getItem(OUTBOX_STORAGE_KEY);
    if (outboxRaw) {
      const entries = JSON.parse(outboxRaw) as QueuedMutation[];
      for (const entry of entries) {
        if (!entry?.id || !entry.url || !entry.method) continue;
        outboxQueue.push(entry);
      }
    }
  } catch {
    // ignore outbox load errors
  }

  try {
    const raw = await storage.getItem(LAST_SYNC_STORAGE_KEY);
    if (raw) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) {
        lastSyncAt = parsed;
      }
    }
  } catch {
    // ignore sync timestamp load errors
  }
}

function persistCache() {
  const entries = Array.from(getResponseCache.values())
    .filter((entry) => entry.staleAt > Date.now())
    .sort((a, b) => b.expiresAt - a.expiresAt)
    .slice(0, MAX_CACHE_ENTRIES);

  void storage.setItem(GET_CACHE_STORAGE_KEY, JSON.stringify(entries)).catch(() => {
    // ignore storage quota and serialization errors
  });
}

function persistOutbox() {
  void storage.setItem(OUTBOX_STORAGE_KEY, JSON.stringify(outboxQueue)).catch(() => {
    // ignore storage errors
  });
}

function queueMutation(config: {
  method: Method;
  url: string;
  data?: unknown;
  params?: unknown;
  idempotencyKey: string;
}) {
  const now = Date.now();
  const method = String(config.method).toUpperCase() as Method;
  const signature = `${method}|${config.url}|${JSON.stringify(config.data ?? {})}|${JSON.stringify(config.params ?? {})}`;
  const duplicateRecent = outboxQueue.some(
    (item) =>
      Date.now() - item.createdAt < 3000 &&
      `${String(item.method).toUpperCase()}|${item.url}|${JSON.stringify(item.data ?? {})}|${JSON.stringify(item.params ?? {})}` === signature,
  );

  if (duplicateRecent) {
    return;
  }

  if (outboxQueue.length >= MAX_OUTBOX_ENTRIES) {
    outboxQueue.shift();
  }

  outboxQueue.push({
    id: buildMutationId(),
    method,
    url: config.url,
    data: config.data,
    params: config.params,
    idempotencyKey: config.idempotencyKey,
    createdAt: now,
  });
  persistOutbox();
  emitStatus();
}

function clearReadCache() {
  getResponseCache.clear();
  persistCache();
}

function shouldQueueError(error: AxiosError) {
  if (!error.response) return true;
  return error.response.status >= 500;
}

function isPermanentOutboxError(error: unknown) {
  if (!axios.isAxiosError(error) || !error.response) return false;
  const status = error.response.status;
  return status >= 400 && status < 500;
}

function getSyncErrorMessage(error: unknown) {
  if (!axios.isAxiosError(error)) {
    return error instanceof Error ? error.message : 'Unknown sync error';
  }

  const responseMessage =
    (error.response?.data as { message?: unknown } | undefined)?.message;

  if (Array.isArray(responseMessage)) {
    return responseMessage.map((item) => String(item)).join(', ');
  }

  if (typeof responseMessage === 'string' && responseMessage.trim().length > 0) {
    return responseMessage;
  }

  if (typeof error.message === 'string' && error.message.trim().length > 0) {
    return error.message;
  }

  return 'Unknown sync error';
}

function canQueueMutation(url: string) {
  const normalized = url.toLowerCase();
  if (normalized.startsWith('/auth')) return false;
  if (normalized.startsWith('/users')) return false;
  if (normalized.startsWith('/settings')) return false;
  return true;
}

function normalizeQueuedPayload(data: unknown) {
  if (typeof data !== 'string') {
    return data;
  }

  const trimmed = data.trim();
  if (!trimmed) {
    return data;
  }

  if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    try {
      return JSON.parse(trimmed) as unknown;
    } catch {
      return data;
    }
  }

  return data;
}

const syncClient = axios.create({ baseURL: API_BASE_URL, timeout: 15000 });

async function flushOutbox() {
  await stateReady;

  if (syncing || !online() || outboxQueue.length === 0) {
    return;
  }

  syncing = true;
  lastError = null;
  emitStatus();

  try {
    while (outboxQueue.length > 0 && online()) {
      const next = outboxQueue[0];
      try {
        const replayData = normalizeQueuedPayload(next.data);
        await syncClient.request({
          method: next.method,
          url: next.url,
          data: replayData,
          params: next.params,
          headers: {
            'x-idempotency-key': next.idempotencyKey,
            'content-type': 'application/json',
            accept: 'application/json',
          },
        });
        outboxQueue.shift();
        persistOutbox();
        clearReadCache();
      } catch (error) {
        const message = getSyncErrorMessage(error);

        if (isPermanentOutboxError(error)) {
          outboxQueue.shift();
          persistOutbox();
          clearReadCache();
          lastError = `Skipped invalid queued request (${next.method} ${next.url}): ${message}`;
          continue;
        }

        lastError = message;
        break;
      }
    }

    if (outboxQueue.length === 0) {
      lastSyncAt = Date.now();
      void storage.setItem(LAST_SYNC_STORAGE_KEY, String(lastSyncAt)).catch(() => {
        // ignore storage errors
      });
    }
  } finally {
    syncing = false;
    emitStatus();
  }
}

export const api = axios.create({
  baseURL: API_BASE_URL,
});

const stateReady = loadPersistentState();

api.interceptors.request.use(async (config) => {
  await stateReady;

  const method = (config.method ?? 'get').toLowerCase();

  if (method === 'get') {
    const cacheKey = buildCacheKey(config.url, config.params);
    (config as typeof config & { __cacheKey?: string }).__cacheKey = cacheKey;

    const cached = getResponseCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      config.adapter = async () => ({
        data: cached.data,
        status: 200,
        statusText: 'OK',
        headers: normalizeResponseHeaders(cached.headers),
        config,
        request: null,
      });
    }
  } else {
    const mutationKey = buildIdempotencyKey();
    (config as typeof config & { __mutationKey?: string }).__mutationKey = mutationKey;
    const headers = (config.headers ?? {}) as Record<string, unknown>;
    headers['x-idempotency-key'] = mutationKey;
    config.headers = headers as typeof config.headers;
  }

  return config;
});

api.interceptors.response.use((response) => {
  const method = (response.config.method ?? 'get').toLowerCase();
  if (method === 'get') {
    const cfg = response.config as typeof response.config & { __cacheKey?: string };
    const cacheKey = cfg.__cacheKey ?? buildCacheKey(response.config.url, response.config.params);
    getResponseCache.set(cacheKey, {
      key: cacheKey,
      expiresAt: Date.now() + GET_CACHE_TTL_MS,
      staleAt: Date.now() + STALE_GET_TTL_MS,
      data: response.data,
      headers: normalizeResponseHeaders(response.headers),
    });
    persistCache();
  } else {
    clearReadCache();
    void flushOutbox();
  }

  return response;
}, async (error: AxiosError) => {
  await stateReady;

  const config = (error.config ?? {}) as typeof error.config & { __cacheKey?: string };
  const method = (config?.method ?? 'get').toLowerCase();

  if (method === 'get') {
    const cacheKey = config.__cacheKey ?? buildCacheKey(config.url, config.params);
    const cached = getResponseCache.get(cacheKey);
    if (cached && cached.staleAt > Date.now()) {
      const fallback: AxiosResponse = {
        data: cached.data,
        status: 200,
        statusText: 'OK (cached)',
        headers: normalizeResponseHeaders(cached.headers),
        config,
        request: null,
      };
      return fallback;
    }
  }

  if (method !== 'get' && config.url && shouldQueueError(error) && canQueueMutation(config.url)) {
    const mutationKey = (config as typeof config & { __mutationKey?: string }).__mutationKey ?? buildIdempotencyKey();
    queueMutation({
      method: (config.method ?? 'post') as Method,
      url: config.url,
      data: config.data,
      params: config.params,
      idempotencyKey: mutationKey,
    });

    const queuedResponse: AxiosResponse = {
      data: {
        queued: true,
        message: 'Request queued for sync when connection is available.',
      },
      status: 202,
      statusText: 'Accepted (queued)',
      headers: normalizeResponseHeaders({}),
      config,
      request: null,
    };

    return queuedResponse;
  }

  return Promise.reject(error);
});

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    emitStatus();
    void flushOutbox();
  });
  window.addEventListener('offline', emitStatus);

  window.setInterval(() => {
    void flushOutbox();
  }, 5000);
}

emitStatus();

export async function syncNow() {
  await flushOutbox();
}

export function clearOfflineData() {
  getResponseCache.clear();
  outboxQueue.splice(0, outboxQueue.length);
  lastError = null;
  lastSyncAt = null;
  persistCache();
  persistOutbox();
  void storage.removeItem(LAST_SYNC_STORAGE_KEY).catch(() => {
    // ignore storage errors
  });
  emitStatus();
}

export function subscribeSyncStatus(listener: (status: SyncStatus) => void) {
  statusListeners.add(listener);
  listener({
    online: online(),
    queueSize: outboxQueue.length,
    syncing,
    lastSyncAt,
    lastError,
  });

  return () => {
    statusListeners.delete(listener);
  };
}

export function getSyncStatus(): SyncStatus {
  return {
    online: online(),
    queueSize: outboxQueue.length,
    syncing,
    lastSyncAt,
    lastError,
  };
}

export function isQueuedResponse(response: { status?: number; data?: unknown } | null | undefined) {
  if (!response) return false;
  const payload = response.data as { queued?: boolean } | undefined;
  return response.status === 202 || payload?.queued === true;
}

export function toNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return Number(value);
  return 0;
}

export function formatBackendDate(value: string | Date): string {
  const date = new Date(value);
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
