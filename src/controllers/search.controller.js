import extractSearchResults from "../extractors/search.extractor.js";

export const search = async (req) => {
  const keyword = String(req.query.keyword || "").trim();
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  if (!keyword) {
    const error = new Error("Missing required query parameter: keyword");
    error.status = 400;
    throw error;
  }
  const [totalPage, data] = await extractSearchResults(encodeURIComponent(keyword), page);
  if (page > totalPage) {
    const error = new Error("Requested page exceeds total available pages.");
    error.status = 404;
    throw error;
  }
  return { data, totalPage };
};
