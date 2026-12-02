import extractAnimeInfo from "../extractors/animeInfo.extractor.js";
import extractSeasons from "../extractors/seasons.extractor.js";

export const getAnimeInfo = async (req) => {
  const id = String(req.query.id || "").trim();
  if (!id) {
    const error = new Error("Missing required query parameter: id");
    error.status = 400;
    throw error;
  }
  const [seasons, data] = await Promise.all([extractSeasons(id), extractAnimeInfo(id)]);
  if (!data) {
    const error = new Error(`Anime '${id}' was not found or the provider returned no data.`);
    error.status = 404;
    throw error;
  }
  return { data, seasons };
};
