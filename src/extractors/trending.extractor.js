import * as cheerio from "cheerio";
import { fetchProviderPage } from "../helper/fetchProviderPage.helper.js";

export default async function extractTrending() {
  const html = await fetchProviderPage("/home", 120);
  const $ = cheerio.load(html);
  return $("#anime-trending #trending-home .swiper-slide").map((_, element) => {
    const $element = $(element);
    const anchor = $element.find("a").first();
    const href = anchor.attr("href") || "";
    const id = href.split("/").filter(Boolean).pop() || null;
    if (!id) return null;
    const titleElement = $element.find(".film-title").first();
    return {
      id,
      data_id: $element.attr("data-id") || null,
      number: $element.find(".number > span").text().trim(),
      poster: $element.find("img").attr("data-src") || $element.find("img").attr("src") || null,
      title: titleElement.text().trim(),
      jname: titleElement.attr("data-jname") || null,
    };
  }).get().filter(Boolean);
}
