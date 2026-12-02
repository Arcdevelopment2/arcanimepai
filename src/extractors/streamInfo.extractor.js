import axios from "axios";
import * as cheerio from "cheerio";
import { v1_base_url } from "../utils/base_v1.js";
import { getCurrentProviderId } from "../services/providerRegistry.js";
import { decryptSources_v1 } from "../parsers/decryptors/decrypt_v1.decryptor.js";
import { decryptSources_v2 } from "../parsers/decryptors/decrypt_v2.decryptor.js";
import decryptMegacloud from "../parsers/decryptors/megacloud.decryptor.js";
import { fetchServerData_v2 } from "../parsers/idFetch_v2.parser.js";
import { fetchServerData_v4 } from "../parsers/idFetch_v4.parser.js";

function normalizeServer(server) {
  return {
    type: server.type || "sub",
    data_id: server.data_id || server.id,
    server_id: server.server_id || server.serverId || null,
    serverName: server.serverName || server.name,
  };
}

export async function extractServers(episodeId) {
  const providerId = getCurrentProviderId();
  if (providerId === "aniwatchtv") {
    const error = new Error("AniwatchTV does not expose the legacy server-list endpoint. Use /api/providers/aniwatchtv/episode-sources with animeId and episode.");
    error.status = 501;
    throw error;
  }
  if (providerId === "kaido") {
    return (await fetchServerData_v2(episodeId)).map(normalizeServer);
  }
  if (providerId === "nineanime") {
    return (await fetchServerData_v4(episodeId)).map(normalizeServer);
  }

  const { data } = await axios.get(`https://${v1_base_url}/ajax/v2/episode/servers?episodeId=${encodeURIComponent(episodeId)}`, {
    headers: { "X-Requested-With": "XMLHttpRequest" },
  });
  const $ = cheerio.load(data.html || "");
  return $(".server-item").map((_, element) => normalizeServer({
    data_id: $(element).attr("data-id"),
    server_id: $(element).attr("data-server-id"),
    type: $(element).attr("data-type"),
    serverName: $(element).find("a").first().text().trim(),
  })).get().filter((server) => server.data_id && server.serverName);
}

export async function extractStreamingInfo(episodeId, name, type = "sub") {
  const providerId = getCurrentProviderId();
  if (providerId === "aniwatchtv") {
    const error = new Error("Use /api/providers/aniwatchtv/stream?animeId=...&episode=... for the AniwatchTV player.");
    error.status = 501;
    throw error;
  }
  if (!name) {
    const error = new Error("A server name is required.");
    error.status = 400;
    throw error;
  }

  const servers = await extractServers(episodeId);
  let selected = servers.find((server) =>
    server.serverName.toLowerCase() === name.toLowerCase() &&
    String(server.type || "raw").toLowerCase() === type.toLowerCase()
  );
  if (!selected) {
    selected = servers.find((server) => server.serverName.toLowerCase() === name.toLowerCase());
  }
  if (!selected) {
    const error = new Error(`No server named '${name}' was found for episode ${episodeId}. Available servers: ${servers.map((server) => server.serverName).join(", ") || "none"}.`);
    error.status = 404;
    throw error;
  }

  let streamingLink;
  if (providerId === "kaido") {
    streamingLink = await decryptSources_v2(selected.data_id, selected.serverName, type);
  } else if (providerId === "nineanime") {
    streamingLink = await decryptMegacloud(selected.data_id, selected.serverName, type);
  } else {
    streamingLink = await decryptSources_v1(selected.data_id, selected.serverName, type);
  }
  if (!streamingLink) {
    const error = new Error(`The ${providerId} provider did not resolve a playable stream for ${selected.serverName}.`);
    error.status = 502;
    throw error;
  }
  return { streamingLink, servers };
}
