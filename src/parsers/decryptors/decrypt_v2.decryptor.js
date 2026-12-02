import axios from "axios";
import CryptoJS from "crypto-js";
import fetchScript from "../../helper/fetchScript.helper.js";
import getKeys from "../../helper/getKey.helper.js";
import { PLAYER_SCRIPT_URL } from "../../configs/player_v2.config.js";
import { v2_base_url } from "../../utils/base_v2.js";

export async function decryptSources_v2(id, name, type) {
  const [{ data: sourcesData }, decryptKey] = await Promise.all([
    axios.get(`https://${v2_base_url}/ajax/episode/sources?id=${encodeURIComponent(id)}`, {
      headers: { "X-Requested-With": "XMLHttpRequest" },
    }),
    fetchScript(process.env.PLAYER_V2_SCRIPT_URL || PLAYER_SCRIPT_URL).then(getKeys),
  ]);

  if (!sourcesData?.link) throw new Error("Kaido did not return an embed URL.");
  const embedUrl = new URL(sourcesData.link);
  const sourceId = embedUrl.pathname.split("/").filter(Boolean).pop();
  if (!sourceId) throw new Error("Unable to extract the Kaido source ID.");

  const sourceUrl = new URL(`/ajax/embed-6-v2/getSources?id=${encodeURIComponent(sourceId)}`, embedUrl.origin);
  const { data: source } = await axios.get(sourceUrl.toString(), {
    headers: { Referer: sourcesData.link, "X-Requested-With": "XMLHttpRequest" },
  });

  if (source?.encrypted === true) {
    if (!Array.isArray(decryptKey) || decryptKey.length === 0) {
      throw new Error("Could not extract the RapidCloud player decryption key.");
    }
    const chars = String(source.sources || "").split("");
    let extractedKey = "";
    let currentIndex = 0;
    for (const [offset, length] of decryptKey) {
      const start = offset + currentIndex;
      const end = start + length;
      for (let index = start; index < end && index < chars.length; index += 1) {
        extractedKey += chars[index];
        chars[index] = "";
      }
      currentIndex += length;
    }
    const decrypted = CryptoJS.AES.decrypt(chars.join(""), extractedKey).toString(CryptoJS.enc.Utf8);
    if (!decrypted) throw new Error("RapidCloud returned an invalid encrypted source payload.");
    const [firstSource] = JSON.parse(decrypted);
    source.sources = firstSource ? { file: firstSource.file, type: "hls" } : null;
  }

  return {
    id,
    type,
    link: source.sources || null,
    tracks: source.tracks || [],
    intro: source.intro || null,
    outro: source.outro || null,
    server: name,
  };
}
