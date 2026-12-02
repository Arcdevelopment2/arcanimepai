import { extractor } from "../extractors/category.extractor.js";

export const getCategory = async (req, res, routeType) => {
  const normalizedRoute = routeType === "genre/martial-arts" ? "genre/marial-arts" : routeType;
  const requestedPage = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const { data, totalPages } = await extractor(normalizedRoute, requestedPage);
  if (requestedPage > totalPages) {
    const error = new Error("Requested page exceeds total available pages.");
    error.status = 404;
    throw error;
  }
  return { totalPages, data };
};
