import { installProviderFailover } from "../services/providerRegistry.js";
import axios from "axios";
import { v1_base_url } from "../utils/base_v1.js";
import extractAnimeInfo from "./animeInfo.extractor.js";
import { DEFAULT_HEADERS } from "../configs/header.config.js";

const axiosInstance = axios.create({ headers: DEFAULT_HEADERS });
installProviderFailover(axiosInstance);

export default async function extractRandom() {
  try {
    const resp = await axiosInstance.get(`https://${v1_base_url}/random`);
    const redirectedUrl = resp.request?.res?.responseUrl || resp.request?._redirectable?._currentUrl || resp.config.url;
    const id = redirectedUrl.split("/").pop();
    const animeInfo = await extractAnimeInfo(id);
    return animeInfo;
  } catch (error) {
    console.error("Error extracting random anime info:", error.message);
    throw error;
  }
}
