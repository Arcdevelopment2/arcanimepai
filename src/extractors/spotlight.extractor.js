import * as cheerio from "cheerio";
import { fetchProviderPage } from "../helper/fetchProviderPage.helper.js";

export default async function extractSpotlights() {
  const html = await fetchProviderPage("/home", 120);
  const $ = cheerio.load(html);
  return $("div.deslide-wrap div.swiper-wrapper div.swiper-slide").map((_, element) => {
    const $element = $(element);
    const anchor = $element.find(".desi-buttons a").first();
    const href = anchor.attr("href") || "";
    const titleElement = $element.find(".desi-head-title").first();
    const id = href.split("/").filter(Boolean).pop() || null;
    if (!id) return null;
    const tvInfoMapping = ["showType", "duration", "releaseDate", "quality", "episodeInfo"];
    const tvInfo = {};
    $element.find(".sc-detail .scd-item").each((index, item) => {
      const key = tvInfoMapping[index];
      if (!key) return;
      const text = $(item).text().trim().replace(/\s+/g, " ");
      const tick = $(item).find(".tick");
      tvInfo[key] = tick.length ? {
        sub: tick.find(".tick-sub").text().trim(),
        dub: tick.find(".tick-dub").text().trim(),
      } : text;
    });
    return {
      id,
      data_id: id.split("-").pop(),
      poster: $element.find(".deslide-cover-img img").attr("data-src") || $element.find(".deslide-cover-img img").attr("src") || null,
      title: titleElement.text().trim(),
      jname: titleElement.attr("data-jname") || null,
      description: $element.find(".desi-description").text().trim(),
      tvInfo,
    };
  }).get().filter(Boolean);
}
