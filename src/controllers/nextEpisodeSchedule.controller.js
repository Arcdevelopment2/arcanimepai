import extractNextEpisodeSchedule from "../extractors/getNextEpisodeSchedule.extractor.js";

export const getNextEpisodeSchedule = async (req) => {
  const nextEpisodeSchedule = await extractNextEpisodeSchedule(req.params.id);
  return { nextEpisodeSchedule };
};
