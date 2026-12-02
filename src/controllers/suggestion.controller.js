import getSuggestion from "../extractors/suggestion.extractor.js";
export const getSuggestions = async (req) => {
  const keyword = String(req.query.keyword || "").trim();
  if (!keyword) {
    const error = new Error("Missing required query parameter: keyword");
    error.status = 400;
    throw error;
  }
  return getSuggestion(encodeURIComponent(keyword));
};
