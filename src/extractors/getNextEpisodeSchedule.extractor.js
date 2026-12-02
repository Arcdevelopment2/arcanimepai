import axios from "axios";
import * as cheerio from "cheerio";
import { v1_base_url } from "../utils/base_v1.js";

export default async function extractNextEpisodeSchedule(id) {
  const { data } = await axios.get(`https://${v1_base_url}/watch/${encodeURIComponent(id)}`);
  const $ = cheerio.load(data);
  return $(".schedule-alert > .alert.small > span:last").attr("data-value") || null;
}
