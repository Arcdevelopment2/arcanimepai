import dotenv from "dotenv";
import NodeCache from "node-cache";
import { createClient } from "redis";

dotenv.config();

const REDIS_URL = process.env.REDIS_URL || null;
const REDIS_PASSWORD = process.env.REDIS_PASSWORD || null;
const localCache = new NodeCache({ stdTTL: 180, checkperiod: 60, useClones: false });
const inFlight = new Map();

let redisClient = null;
let redisConnecting = null;
if (REDIS_URL) {
  redisClient = createClient({
    url: REDIS_URL,
    password: REDIS_PASSWORD || undefined,
    socket: {
      connectTimeout: Number(process.env.REDIS_CONNECT_TIMEOUT_MS) || 3000,
      reconnectStrategy: () => false,
    },
  });
  redisClient.on("error", (error) => {
    console.warn("[cache] Redis error; using in-memory cache:", error.message);
  });
  redisConnecting = redisClient.connect()
    .then(() => console.info("[cache] Connected to Redis"))
    .catch((error) => {
      console.warn("[cache] Redis connection failed; using in-memory cache:", error.message);
      redisClient = null;
    });
}

async function readRedis(key) {
  if (!redisClient) return undefined;
  try {
    if (redisConnecting) await Promise.race([redisConnecting, new Promise((resolve) => setTimeout(resolve, 1200))]);
    if (!redisClient?.isReady) return undefined;
    const value = await redisClient.get(key);
    return value === null ? undefined : JSON.parse(value);
  } catch (error) {
    console.warn("[cache] Redis read failed:", error.message);
    return undefined;
  }
}

export async function getCachedData(key) {
  const redisValue = await readRedis(key);
  if (redisValue !== undefined) return redisValue;
  const localValue = localCache.get(key);
  return localValue === undefined ? undefined : localValue;
}

export async function setCachedData(key, value, ttl = 180) {
  const safeTtl = Math.max(1, Math.floor(Number(ttl) || 180));
  localCache.set(key, value, safeTtl);
  if (!redisClient) return;
  try {
    if (redisConnecting) await redisConnecting;
    if (redisClient?.isReady) {
      await redisClient.set(key, JSON.stringify(value), { EX: safeTtl });
    }
  } catch (error) {
    console.warn("[cache] Redis write failed:", error.message);
  }
}

export async function deleteCachedData(key) {
  localCache.del(key);
  if (!redisClient) return;
  try {
    if (redisConnecting) await redisConnecting;
    if (redisClient?.isReady) await redisClient.del(key);
  } catch (error) {
    console.warn("[cache] Redis delete failed:", error.message);
  }
}

/** Read-through cache with per-key request coalescing (prevents duplicate scraper calls). */
export async function getOrSetCachedData(key, ttl, loader, options = {}) {
  const cached = await getCachedData(key);
  if (cached !== undefined && cached !== null) return cached;
  if (inFlight.has(key)) return inFlight.get(key);

  const pending = (async () => {
    try {
      const value = await loader();
      if (value !== undefined && value !== null && (!options.shouldCache || options.shouldCache(value))) {
        await setCachedData(key, value, ttl);
      }
      return value;
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, pending);
  return pending;
}

export function getCacheStats() {
  return {
    localKeys: localCache.keys().length,
    redisConfigured: Boolean(REDIS_URL),
    redisReady: Boolean(redisClient?.isReady),
    pendingLoads: inFlight.size,
  };
}
