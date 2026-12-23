import { createHash } from "node:crypto";
import { Redis as UpstashRedis } from "@upstash/redis";
import IORedis from "ioredis";
import { NextResponse } from "next/server";

export type CacheStatus = "HIT" | "MISS" | "BYPASS";
export type CacheDriver = "upstash" | "redis" | "none";

export type CacheKeyInput = {
  resource: string;
  scope?: string[] | null;
  perm?: string;
  params?: Record<string, string | number | boolean | null | undefined>;
  env?: Record<string, string | undefined>;
};

export type CacheStore = {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, opts?: { ex?: number }): Promise<unknown>;
};

const CACHE_TIMEOUT_MS = 1500;

const globalForCache = globalThis as unknown as {
  __bfCacheClient?: CacheStore | null;
  __bfCacheSig?: string | null;
};

function envName(
  env: Record<string, string | undefined> = process.env,
): string {
  const raw =
    env.BRANCHFLOW_ENV ||
    (env.NODE_ENV === "production" ? "production" : "development");
  return raw.replace(/[^a-zA-Z0-9_-]/g, "_");
}

function shortHash(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 16);
}

export function getCacheDriver(
  env: Record<string, string | undefined> = process.env,
): CacheDriver {
  if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
    return "upstash";
  }
  if (env.REDIS_URL) {
    return "redis";
  }
  return "none";
}

function createIORedisStore(url: string): CacheStore {
  const client = new IORedis(url, {
    maxRetriesPerRequest: 1,
    connectTimeout: CACHE_TIMEOUT_MS,
    commandTimeout: CACHE_TIMEOUT_MS,
    enableOfflineQueue: false,
    lazyConnect: true,
  });
  client.on("error", () => {
    // Fail-open: avoid crashing the process on Redis disconnects.
  });
  return {
    async get<T>(key: string): Promise<T | null> {
      if (client.status === "wait") await client.connect();
      const raw = await client.get(key);
      if (raw === null) return null;
      return JSON.parse(raw) as T;
    },
    async set(key: string, value: unknown, opts?: { ex?: number }) {
      if (client.status === "wait") await client.connect();
      const payload = JSON.stringify(value);
      if (opts?.ex && opts.ex > 0) {
        return client.set(key, payload, "EX", opts.ex);
      }
      return client.set(key, payload);
    },
  };
}

export function getRedisClient(
  env: Record<string, string | undefined> = process.env,
): CacheStore | null {
  const driver = getCacheDriver(env);
  if (driver === "none") return null;

  if (driver === "upstash") {
    const url = env.UPSTASH_REDIS_REST_URL!;
    const token = env.UPSTASH_REDIS_REST_TOKEN!;
    const sig = `upstash:${url.length}:${shortHash(url)}:${shortHash(token)}`;
    if (
      !globalForCache.__bfCacheClient ||
      globalForCache.__bfCacheSig !== sig
    ) {
      globalForCache.__bfCacheClient = new UpstashRedis({ url, token });
      globalForCache.__bfCacheSig = sig;
    }
    return globalForCache.__bfCacheClient;
  }

  const url = env.REDIS_URL!;
  const sig = `redis:${url.length}:${shortHash(url)}`;
  if (!globalForCache.__bfCacheClient || globalForCache.__bfCacheSig !== sig) {
    globalForCache.__bfCacheClient = createIORedisStore(url);
    globalForCache.__bfCacheSig = sig;
  }
  return globalForCache.__bfCacheClient;
}

export function timeBucket(
  raw: string | null | undefined,
  bucketSec = 60,
  nowMs = Date.now(),
): string {
  if (raw) return raw;
  const bucketMs = bucketSec * 1000;
  return String(Math.floor(nowMs / bucketMs) * bucketMs);
}

export function buildCacheKey(input: CacheKeyInput): string {
  const env = envName(input.env);
  const resource = input.resource.replace(/[^a-zA-Z0-9:._-]/g, "_");
  const scopePart =
    input.scope == null
      ? "global"
      : shortHash([...new Set(input.scope)].sort().join(","));
  const permPart = (input.perm || "default").replace(/[^a-zA-Z0-9._-]/g, "_");
  const entries = Object.entries(input.params ?? {})
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .sort(([a], [b]) => a.localeCompare(b));
  const paramsPart = entries.length
    ? shortHash(JSON.stringify(entries))
    : "none";
  return `bf:${env}:${resource}:${scopePart}:${permPart}:${paramsPart}`;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("CACHE_TIMEOUT"));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export async function getOrSetCache<T>(
  key: string,
  ttlSec: number,
  loader: () => Promise<T>,
  opts?: { store?: CacheStore | null; timeoutMs?: number },
): Promise<{ data: T; status: CacheStatus }> {
  const store = opts?.store !== undefined ? opts.store : getRedisClient();
  if (!store || ttlSec <= 0) {
    return { data: await loader(), status: "BYPASS" };
  }

  const timeoutMs = opts?.timeoutMs ?? CACHE_TIMEOUT_MS;
  try {
    const hit = await withTimeout(store.get<T>(key), timeoutMs);
    if (hit !== null && hit !== undefined) {
      return { data: hit, status: "HIT" };
    }
  } catch {
    console.warn({ area: "cache", code: "READ_FAILED" });
    return { data: await loader(), status: "BYPASS" };
  }

  const data = await loader();
  try {
    await withTimeout(store.set(key, data, { ex: ttlSec }), timeoutMs);
  } catch {
    console.warn({ area: "cache", code: "WRITE_FAILED" });
  }
  return { data, status: "MISS" };
}

export function okCached<T>(data: T, status: CacheStatus) {
  return NextResponse.json(
    { data },
    {
      status: 200,
      headers: { "X-Cache": status },
    },
  );
}
