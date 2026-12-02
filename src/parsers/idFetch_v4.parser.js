import axios from "axios";
import * as cheerio from "cheerio";
import { v4_base_url } from "../utils/base_v4.js";

export async function fetchServerData_v4(episodeId) {
  const { data } = await axios.get(`https://${v4_base_url}/ajax/episode/servers?episodeId=${encodeURIComponent(episodeId)}`, {
    headers: { "X-Requested-With": "XMLHttpRequest" },
  });
  const $ = cheerio.load(data.html || "");
  return $(".server-item").map((_, element) => ({
    name: $(element).find("a").first().text().trim(),
    id: $(element).attr("data-id"),
    type: $(element).attr("data-type") || "sub",
    serverId: $(element).attr("data-server-id") || null,
  })).get().filter((server) => server.id && server.name);
}
