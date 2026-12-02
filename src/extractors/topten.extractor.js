import * as cheerio from "cheerio";
import { fetchProviderPage } from "../helper/fetchProviderPage.helper.js";

export default async function extractTopTen() {
  const html = await fetchProviderPage("/home", 120);
  const $ = cheerio.load(html);
  const labels = ["today", "week", "month"];
  const result = {};
  labels.forEach((label, index) => {
    result[label] = $(`#main-sidebar .block_area-realtime .block_area-content ul:eq(${index})>li`).map((_, element) => {
      const $element = $(element);
      const anchor = $element.find(".film-detail>.film-name>a").first();
      const href = anchor.attr("href") || "";
      const id = href.split("/").filter(Boolean).pop() || null;
      if (!id) return null;
      const tvInfo = {};
      for (const property of ["sub", "dub", "eps"]) {
        const value = $element.find(`.tick .tick-${property}`).text().trim();
        if (value) tvInfo[property] = value;
      }
      return {
        id,
        data_id: $element.find(".film-poster").attr("data-id") || null,
        number: $element.find(".film-number>span").text().trim(),
        title: anchor.text().trim(),
        jname: anchor.attr("data-jname") || null,
        poster: $element.find(".film-poster>img").attr("data-src") || null,
        tvInfo,
      };
    }).get().filter(Boolean);
  });
  return result;
}
