import axios from "axios";
import * as cheerio from "cheerio";
import { v1_base_url } from "../utils/base_v1.js";
import { getCurrentProviderId } from "../services/providerRegistry.js";

const animeDetailCache = new Map();
const CACHE_MS = 5 * 60 * 1000;

async function extractAnimeBasicDetails(id) {
  const cacheKey = `${getCurrentProviderId()}:${id}`;
  const cached = animeDetailCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const { data } = await axios.get(`https://${v1_base_url}/${id}`);
  const $ = cheerio.load(data);
  const poster = $("#ani_detail .film-poster img").attr("src") || $("#ani_detail .film-poster img").attr("data-src") || null;
  const adultContent = $("#ani_detail .film-stats .tick-rate").text().trim().includes("18+");
  const value = { poster, adultContent };
  animeDetailCache.set(cacheKey, { value, expiresAt: Date.now() + CACHE_MS });
  return value;
}

async function mapLimit(items, limit, mapper) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      try { results[index] = await mapper(items[index], index); }
      catch (error) { console.warn(`[schedule] Details for ${items[index].id} failed:`, error.message); results[index] = null; }
    }
  }));
  return results;
}

export default async function extractFullScheduleInfo(date) {
  const response = await axios.get(`https://${v1_base_url}/ajax/schedule/list?tzOffset=-330&date=${encodeURIComponent(date)}`, {
    headers: { "X-Requested-With": "XMLHttpRequest" },
  });
  const $ = cheerio.load(response.data.html || "");
  const scheduleItems = $("li").map((_, element) => {
    const $element = $(element);
    const href = $element.find("a").attr("href") || "";
    const id = href.split("?")[0].replace(/^\//, "");
    if (!id) return null;
    return {
      id,
      data_id: id.split("-").pop(),
      title: $element.find(".film-name").text().trim(),
      jname: $element.find(".film-name").attr("data-jname")?.trim() || "",
      releaseDate: date,
      time: $element.find(".time").text().trim(),
      episode_no: Number.parseInt($element.find(".btn-play").text().trim().split(" ").pop(), 10) || null,
    };
  }).get().filter(Boolean);

  const details = await mapLimit(scheduleItems, Number(process.env.SCHEDULE_DETAIL_CONCURRENCY) || 3, (item) => extractAnimeBasicDetails(item.id));
  return scheduleItems.map((item, index) => ({
    ...item,
    poster: details[index]?.poster || null,
    adultContent: details[index]?.adultContent || false,
  }));
}
