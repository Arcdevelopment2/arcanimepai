import axios from "axios";
import { getOrSetCachedData } from "./cache.helper.js";
import { v1_base_url } from "../utils/base_v1.js";

export async function fetchProviderPage(path, ttlSeconds = 90, config = {}) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `https://${v1_base_url}${normalizedPath}`;
  const key = `upstream-html:${url}`;
  return getOrSetCachedData(key, ttlSeconds, async () => {
    const response = await axios.get(url, config);
    return response.data;
  }, { shouldCache: (value) => typeof value === "string" && value.length > 100 });
}
