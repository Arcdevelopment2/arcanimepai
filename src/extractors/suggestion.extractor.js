import axios from "axios";
import * as cheerio from "cheerio";
import { v1_base_url } from "../utils/base_v1.js";

export default async function getSuggestions(keyword) {
  const { data } = await axios.get(`https://${v1_base_url}/ajax/search/suggest?keyword=${encodeURIComponent(keyword)}`, {
    headers: { "X-Requested-With": "XMLHttpRequest" },
  });
  const $ = cheerio.load(data.html || "");
  return $(".nav-item").not(".nav-bottom").map((_, element) => {
    const $element = $(element);
    const href = $element.attr("href") || "";
    const id = href.split("?")[0].replace(/^\//, "");
    if (!id) return null;
    const filmInfo = $element.find(".film-infor");
    const showTypeMatch = /<i class="dot"><\/i>([^<]+)<i class="dot"><\/i>/.exec(filmInfo.html() || "");
    return {
      id,
      data_id: id.split("-").pop(),
      poster: $element.find(".film-poster-img").attr("data-src") || null,
      title: $element.find(".film-name").text().trim(),
      jname: $element.find(".film-name").attr("data-jname") || null,
      releaseDate: filmInfo.find("span").first().text().trim(),
      showType: showTypeMatch?.[1]?.trim() || "",
      duration: filmInfo.find("span").last().text().trim(),
    };
  }).get().filter(Boolean);
}
