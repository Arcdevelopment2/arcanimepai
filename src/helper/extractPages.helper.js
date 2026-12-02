import axios from "axios";
import * as cheerio from "cheerio";
import { v1_base_url } from "../utils/base_v1.js";
import { DEFAULT_HEADERS } from "../configs/header.config.js";
import { installProviderFailover } from "../services/providerRegistry.js";

const axiosInstance = axios.create({ headers: DEFAULT_HEADERS, timeout: Number(process.env.UPSTREAM_TIMEOUT_MS) || 12000 });
installProviderFailover(axiosInstance);

async function extractPage(page, params) {
  const normalizedPage = Math.max(1, Number.parseInt(page, 10) || 1);
  const normalizedParams = String(params || "").replace(/^\/+/, "");
  try {
    const resp = await axiosInstance.get(`https://${v1_base_url}/${normalizedParams}?page=${normalizedPage}`);
    const $ = cheerio.load(resp.data);
    const totalPages = Number(
      $('.pre-pagination nav .pagination > .page-item a[title="Last"]').attr("href")?.split("=").pop() ||
      $('.pre-pagination nav .pagination > .page-item a[title="Next"]').attr("href")?.split("=").pop() ||
      $(".pre-pagination nav .pagination > .page-item.active a").text().trim() || 1
    ) || 1;

    const contentSelector = normalizedParams.includes("az-list") ? ".tab-content" : "#main-content";
    const data = $(`${contentSelector} .film_list-wrap .flw-item`).map((_, element) => {
      const $element = $(element);
      const showType = $element.find(".film-detail .fd-infor .fdi-item").filter((__, item) => {
        const text = $(item).text().trim().toLowerCase();
        return ["tv", "ona", "movie", "ova", "special"].some((type) => text.includes(type));
      }).first();
      const poster = $element.find(".film-poster>img").attr("data-src") || $element.find(".film-poster>img").attr("src") || null;
      const title = $element.find(".film-detail .film-name").text().trim();
      const anchor = $element.find(".film-poster>a").first();
      const href = anchor.attr("href") || $element.find(".film-detail .film-name>a").attr("href") || "";
      const tvInfo = {
        showType: showType.length ? showType.text().trim() : "Unknown",
        duration: $element.find(".film-detail .fd-infor .fdi-duration").text().trim(),
      };
      for (const property of ["sub", "dub", "eps"]) {
        const value = $element.find(`.tick .tick-${property}`).text().trim();
        if (value) tvInfo[property] = value;
      }
      return {
        id: href.split("/").filter(Boolean).pop() || null,
        data_id: anchor.attr("data-id") || null,
        poster,
        title,
        jname: $element.find(".film-detail>.film-name>a").attr("data-jname") || null,
        description: $element.find(".film-detail .description").text().trim(),
        tvInfo,
        adultContent: $element.find(".film-poster>.tick-rate").text().trim().includes("18+"),
      };
    }).get();
    return [data, totalPages];
  } catch (error) {
    console.error(`[extractPage] ${normalizedParams} page ${normalizedPage}:`, error.message);
    throw error;
  }
}

export default extractPage;
