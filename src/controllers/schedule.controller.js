import extractSchedule from "../extractors/schedule.extractor.js";

export const getSchedule = async (req) => {
  const date = String(req.query.date || new Date().toISOString().slice(0, 10));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const error = new Error("date must use YYYY-MM-DD format.");
    error.status = 400;
    throw error;
  }
  return extractSchedule(encodeURIComponent(date));
};
