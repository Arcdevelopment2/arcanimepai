import axios from "axios";
import * as cheerio from "cheerio";
import formatTitle from "../helper/formatTitle.helper.js";
import { v1_base_url } from "../utils/base_v1.js";

export default async function extractSeasons(id) {
  const response = await axios.get(`https://${v1_base_url}/watch/${encodeURIComponent(id)}`);
  const $ = cheerio.load(response.data);
  return $(".anis-watch>.other-season>.inner>.os-list>a").map((index, element) => {
    const $element = $(element);
    const href = $element.attr("href") || "";
    const title = $element.attr("title") || $element.find(".title").text().trim();
    const dataId = Number.parseInt(href.split("-").pop(), 10);
    const style = $element.find(".season-poster").attr("style") || "";
    const poster = style.match(/url\(['"]?(.*?)['"]?\)/)?.[1] || null;
    if (!title || !Number.isFinite(dataId)) return null;
    return {
      id: formatTitle(title, dataId),
      data_number: index,
      data_id: dataId,
      season: $element.find(".title").text().trim(),
      title,
      season_poster: poster,
    };
  }).get().filter(Boolean);
}
