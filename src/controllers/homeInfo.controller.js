import getSpotlights from "../extractors/spotlight.extractor.js";
import getTrending from "../extractors/trending.extractor.js";
import extractPage from "../helper/extractPages.helper.js";
import extractTopTen from "../extractors/topten.extractor.js";
import { routeTypes } from "../routes/category.route.js";
import extractSchedule from "../extractors/schedule.extractor.js";

const genres = routeTypes.slice(0, 41).map((genre) => genre.replace("genre/", ""));

async function runLimited(tasks, limit = 3) {
  const results = new Array(tasks.length);
  let nextIndex = 0;
  async function worker() {
    while (true) {
      const index = nextIndex++;
      if (index >= tasks.length) return;
      try {
        results[index] = await tasks[index]();
      } catch (error) {
        console.warn(`[home] Section ${index} failed:`, error.response?.status || error.code || error.message);
        results[index] = null;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, () => worker()));
  return results;
}

const asArray = (value) => Array.isArray(value) ? value : [];

export const getHomeInfo = async () => {
  const today = new Date().toISOString().slice(0, 10);
  const tasks = [
    () => getSpotlights(),
    () => getTrending(),
    () => extractTopTen(),
    () => extractSchedule(today),
    () => extractPage(1, "top-airing"),
    () => extractPage(1, "most-popular"),
    () => extractPage(1, "most-favorite"),
    () => extractPage(1, "completed"),
    () => extractPage(1, "recently-updated"),
    () => extractPage(1, "top-upcoming"),
    () => extractPage(1, "recently-added"),
  ];

  const [spotlights, trending, topTen, schedule, topAiring, mostPopular,
    mostFavorite, latestCompleted, latestEpisode, topUpcoming, recentlyAdded] =
    await runLimited(tasks, Number(process.env.HOME_UPSTREAM_CONCURRENCY) || 3);

  const response = {
    spotlights: asArray(spotlights),
    trending: asArray(trending),
    topTen: topTen && typeof topTen === "object" ? topTen : { today: [], week: [], month: [] },
    today: { schedule: asArray(schedule) },
    topAiring: asArray(topAiring?.[0]),
    mostPopular: asArray(mostPopular?.[0]),
    mostFavorite: asArray(mostFavorite?.[0]),
    latestCompleted: asArray(latestCompleted?.[0]),
    latestEpisode: asArray(latestEpisode?.[0]),
    topUpcoming: asArray(topUpcoming?.[0]),
    recentlyAdded: asArray(recentlyAdded?.[0]),
    genres,
  };

  const populatedSections = Object.entries(response).filter(([key, value]) =>
    key === "genres" || (Array.isArray(value) ? value.length > 0 :
      value && typeof value === "object" && Object.values(value).some((item) => Array.isArray(item) && item.length > 0))
  ).length;
  if (populatedSections <= 1) {
    const error = new Error("The selected upstream provider did not return homepage data. Check /api/providers/health or configure an active provider URL.");
    error.status = 503;
    error.code = "UPSTREAM_UNAVAILABLE";
    throw error;
  }
  return response;
};
