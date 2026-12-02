import { extractStreamingInfo } from "../extractors/streamInfo.extractor.js";
import { getCurrentProviderId } from "../services/providerRegistry.js";
import AniplayExtractor from "../parsers/aniplay.parser.js";

export const getStreamInfo = async (req) => {
  if (getCurrentProviderId() === "aniwatchtv") {
    const animeId = req.query.animeId;
    const episode = req.query.episode || req.query.ep;
    if (!animeId || !episode) {
      const error = new Error("For aniwatchtv, provide animeId and episode. Example: /api/providers/aniwatchtv/stream?animeId=...&episode=1&host=hika&type=sub");
      error.status = 400;
      throw error;
    }
    const extractor = new AniplayExtractor();
    return extractor.fetchEpisode(String(animeId), String(episode), String(req.query.host || "hika"), String(req.query.type || "sub"));
  }

  const input = String(req.query.id || "");
  const server = String(req.query.server || "");
  const type = String(req.query.type || "sub");
  const match = input.match(/(?:\?|&)ep=(\d+)/) || input.match(/^(\d+)$/);
  if (!match || !server) {
    const error = new Error("Required query parameters: id (containing ep=...), server, and optional type=sub|dub|raw.");
    error.status = 400;
    throw error;
  }
  return extractStreamingInfo(match[1], server, type);
};
