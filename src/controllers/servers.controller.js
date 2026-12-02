import { extractServers } from "../extractors/streamInfo.extractor.js";

export const getServers = async (req) => {
  const episodeId = String(req.query.ep || req.params.id || "").trim();
  if (!episodeId) {
    const error = new Error("Provide the episode ID using ?ep=... or the route parameter.");
    error.status = 400;
    throw error;
  }
  return extractServers(episodeId);
};
