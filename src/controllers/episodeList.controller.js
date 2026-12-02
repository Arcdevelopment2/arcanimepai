import extractEpisodesList from "../extractors/episodeList.extractor.js";

export const getEpisodes = async (req) => {
  const id = String(req.params.id || "").trim();
  if (!id) {
    const error = new Error("Missing anime ID.");
    error.status = 400;
    throw error;
  }
  return extractEpisodesList(encodeURIComponent(id));
};
