import extractVoiceActor from "../extractors/voiceactor.extractor.js";

export const getVoiceActors = async (req) => {
  const requestedPage = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const id = req.params.id;
  const { totalPages, charactersVoiceActors: data } = await extractVoiceActor(id, requestedPage);
  return { currentPage: requestedPage, totalPages, data };
};
