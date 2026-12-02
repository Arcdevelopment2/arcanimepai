import "dotenv/config";
import { AsyncLocalStorage } from "node:async_hooks";
import axios from "axios";

const contextStorage = new AsyncLocalStorage();
const installedClients = new WeakSet();
const DEFAULT_HEADERS = {
  "User-Agent":
    process.env.UPSTREAM_USER_AGENT ||
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.8,*/*;q=0.7",
};

function normalizeBaseUrl(value, fallback) {
  const raw = String(value || fallback).trim();
  const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  return url.origin;
}

const providerDefinitions = [
  {
    id: "hianime",
    aliases: ["v1", "hi-anime", "hianime.se"],
    name: "HiAnime legacy",
    env: "HIANIME_BASE_URL",
    defaultUrl: "https://hianime.se",
    style: "hianime-v2",
    features: ["catalog", "search", "episodes", "servers", "megacloud-stream"],
    note: "Legacy provider retained for compatibility with existing deployments.",
  },
  {
    id: "kaido",
    aliases: ["v2", "kaido.to"],
    name: "Kaido legacy",
    env: "KAIDO_BASE_URL",
    defaultUrl: "https://kaido.to",
    style: "episode-ajax-v1",
    features: ["servers"],
    note: "Legacy episode-server endpoint; stream decryption is not enabled in this build.",
  },
  {
    id: "aniwatchtv",
    aliases: ["aniwatch", "v3", "aniwatchtv.to"],
    name: "AniwatchTV legacy",
    env: "ANIWATCHTV_BASE_URL",
    defaultUrl: "https://aniwatchtv.to",
    style: "next-action",
    features: ["episode-sources"],
    note: "Uses the site's Next.js server-action episode source flow.",
  },
  {
    id: "nineanime",
    aliases: ["9anime", "9animetv", "v4", "9animetv.to"],
    name: "9AnimeTV legacy",
    env: "NINEANIME_BASE_URL",
    defaultUrl: "https://9animetv.to",
    style: "megacloud",
    features: ["servers", "megacloud-stream"],
    note: "Legacy MegaCloud source resolver.",
  },
];

const providers = providerDefinitions.map((definition) => ({
  ...definition,
  baseUrl: normalizeBaseUrl(process.env[definition.env], definition.defaultUrl),
}));

const aliasMap = new Map();
for (const provider of providers) {
  aliasMap.set(provider.id, provider.id);
  for (const alias of provider.aliases) aliasMap.set(alias.toLowerCase(), provider.id);
}

export const DEFAULT_PROVIDER_ID =
  aliasMap.get((process.env.DEFAULT_ANIME_PROVIDER || "hianime").toLowerCase()) || "hianime";

function parseFallbackOrder() {
  const raw = process.env.ANIME_PROVIDER_FALLBACKS;
  if (raw !== undefined) {
    return raw.split(",").map((item) => normalizeProviderId(item)).filter(Boolean);
  }
  return providers.map((provider) => provider.id).filter((id) => id !== DEFAULT_PROVIDER_ID);
}

const fallbackOrder = parseFallbackOrder();

export function normalizeProviderId(value) {
  if (value === undefined || value === null || value === "") return null;
  return aliasMap.get(String(value).trim().toLowerCase()) || null;
}

export function getProvider(providerId = DEFAULT_PROVIDER_ID) {
  const normalized = normalizeProviderId(providerId) || DEFAULT_PROVIDER_ID;
  return providers.find((provider) => provider.id === normalized) || providers[0];
}

export function listProviders() {
  return providers.map(({ id, name, baseUrl, style, features, note }) => ({
    id, name, baseUrl, style, features, note,
  }));
}

export function getProviderContext() {
  return contextStorage.getStore() || { providerId: DEFAULT_PROVIDER_ID, explicit: false };
}

export function getCurrentProviderId() {
  return getProviderContext().providerId;
}

export function getCurrentProviderBaseUrl() {
  return getProvider(getCurrentProviderId()).baseUrl;
}

export function withProvider(providerId, callback) {
  const explicit = providerId !== undefined && providerId !== null && String(providerId).trim() !== "";
  const normalized = explicit ? normalizeProviderId(providerId) : DEFAULT_PROVIDER_ID;
  if (explicit && !normalized) {
    const error = new Error(`Unknown provider '${providerId}'. Use GET /api/providers to list supported providers.`);
    error.status = 400;
    error.code = "UNKNOWN_PROVIDER";
    throw error;
  }
  return contextStorage.run({ providerId: normalized, explicit }, callback);
}

function makeDynamicHost(defaultProviderId, followSelected = true) {
  const resolve = () => {
    const context = getProviderContext();
    const selectedId = followSelected ? context.providerId : defaultProviderId;
    return getProvider(selectedId).baseUrl.replace(/^https?:\/\//i, "");
  };
  return Object.freeze({ toString: resolve, valueOf: resolve, [Symbol.toPrimitive]: resolve });
}

export const dynamicV1Host = makeDynamicHost(DEFAULT_PROVIDER_ID, true);
export const dynamicV2Host = makeDynamicHost("kaido", false);
export const dynamicV3Host = makeDynamicHost("aniwatchtv", false);
export const dynamicV4Host = makeDynamicHost("nineanime", false);

function replaceHost(urlValue, nextBaseUrl) {
  const requestUrl = new URL(urlValue);
  const nextUrl = new URL(nextBaseUrl);
  requestUrl.protocol = nextUrl.protocol;
  requestUrl.host = nextUrl.host;
  return requestUrl.toString();
}

function retryableUpstreamError(error) {
  const status = error.response?.status;
  return [403, 404, 408, 429, 500, 502, 503, 504].includes(status) ||
    ["ECONNRESET", "ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT", "EHOSTUNREACH"].includes(error.code);
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Install bounded provider failover. Explicit provider requests stay on that provider. */
export function installProviderFailover(client = axios) {
  if (installedClients.has(client)) return client;
  installedClients.add(client);

  client.interceptors.request.use((config) => {
    config.timeout = Number(config.timeout) || Number(process.env.UPSTREAM_TIMEOUT_MS) || 12000;
    config.headers = config.headers || {};
    for (const [key, value] of Object.entries(DEFAULT_HEADERS)) {
      if (!config.headers[key] && !config.headers[key.toLowerCase()]) config.headers[key] = value;
    }
    return config;
  });

  client.interceptors.response.use((response) => response, async (error) => {
    const config = error.config;
    const context = getProviderContext();
    if (!config || context.explicit || config.__providerFailoverDisabled || !retryableUpstreamError(error)) throw error;

    let currentUrl;
    try { currentUrl = new URL(config.url, config.baseURL); } catch { throw error; }
    const knownHosts = new Set(providers.map((provider) => new URL(provider.baseUrl).host));
    if (!knownHosts.has(currentUrl.host)) throw error;

    const tried = Array.isArray(config.__providerFallbackTried) ? config.__providerFallbackTried : [context.providerId];
    const candidateId = fallbackOrder.find((id) =>
      !tried.includes(id) && new URL(getProvider(id).baseUrl).host !== currentUrl.host
    );
    if (!candidateId) throw error;

    const candidate = getProvider(candidateId);
    config.__providerFallbackTried = [...tried, candidateId];
    config.__providerFailoverAttempt = config.__providerFallbackTried.length - 1;
    config.url = replaceHost(config.url, candidate.baseUrl);
    config.headers = config.headers || {};
    config.headers.Referer = `${candidate.baseUrl}/`;
    config.headers.Origin = candidate.baseUrl;
    const retryAfter = error.response?.headers?.["retry-after"];
    let retryAfterMs = 0;
    if (retryAfter !== undefined) {
      const seconds = Number(retryAfter);
      retryAfterMs = Number.isFinite(seconds)
        ? Math.max(0, seconds * 1000)
        : Math.max(0, Date.parse(retryAfter) - Date.now());
    }
    const maxRetryAfter = Number(process.env.UPSTREAM_MAX_RETRY_AFTER_MS) || 3000;
    const backoffMs = Math.min(150 * config.__providerFallbackTried.length, 600);
    await pause(Math.min(Math.max(backoffMs, retryAfterMs), maxRetryAfter));
    return client.request(config);
  });
  return client;
}

installProviderFailover(axios);

export async function checkProviderHealth(providerId, timeoutMs = 6000) {
  const normalized = normalizeProviderId(providerId);
  if (!normalized) {
    const error = new Error(`Unknown provider '${providerId}'. Use GET /api/providers to list supported providers.`);
    error.status = 400;
    error.code = "UNKNOWN_PROVIDER";
    throw error;
  }
  const provider = getProvider(normalized);
  const startedAt = Date.now();
  try {
    const response = await withProvider(provider.id, () => axios.get(`${provider.baseUrl}/`, {
      timeout: timeoutMs,
      maxRedirects: 4,
      validateStatus: (status) => status >= 200 && status < 500,
      __providerFailoverDisabled: true,
    }));
    return {
      id: provider.id, name: provider.name, baseUrl: provider.baseUrl,
      status: response.status, reachable: response.status < 400,
      responseTimeMs: Date.now() - startedAt,
    };
  } catch (error) {
    return {
      id: provider.id, name: provider.name, baseUrl: provider.baseUrl,
      status: error.response?.status || null, reachable: false,
      responseTimeMs: Date.now() - startedAt, error: error.code || error.message,
    };
  }
}
