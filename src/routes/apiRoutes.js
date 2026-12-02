import * as homeInfoController from "../controllers/homeInfo.controller.js";
import * as categoryController from "../controllers/category.controller.js";
import * as topTenController from "../controllers/topten.controller.js";
import * as animeInfoController from "../controllers/animeInfo.controller.js";
import * as streamController from "../controllers/streamInfo.controller.js";
import * as searchController from "../controllers/search.controller.js";
import * as episodeListController from "../controllers/episodeList.controller.js";
import * as suggestionsController from "../controllers/suggestion.controller.js";
import * as scheduleController from "../controllers/schedule.controller.js";
import * as serversController from "../controllers/servers.controller.js";
import * as randomController from "../controllers/random.controller.js";
import * as qtipController from "../controllers/qtip.controller.js";
import * as randomIdController from "../controllers/randomId.controller.js";
import * as producerController from "../controllers/producer.controller.js";
import * as characterListController from "../controllers/voiceactor.controller.js";
import * as nextEpisodeScheduleController from "../controllers/nextEpisodeSchedule.controller.js";
import { routeTypes } from "./category.route.js";
import { getWatchlist } from "../controllers/watchlist.controller.js";
import getVoiceActors from "../controllers/actors.controller.js";
import getCharacter from "../controllers/characters.controller.js";
import * as filterController from "../controllers/filter.controller.js";
import getTopSearch from "../controllers/topsearch.controller.js";
import { getProviderEpisodeSources, getProviders, getProvidersHealth, getProviderHealth } from "../controllers/provider.controller.js";
import { withProvider, getCurrentProviderId } from "../services/providerRegistry.js";
import { getOrSetCachedData } from "../helper/cache.helper.js";

function ttlForPath(path) {
  if (path.includes("/stream") || path.includes("episode-sources")) return 20;
  if (path.includes("/search")) return 60;
  if (path.endsWith("/home") || path === "/api") return 180;
  if (path.includes("/schedule")) return 120;
  return 120;
}

function shouldCachePath(path) {
  return !path.includes("/stream") &&
    !path.includes("episode-sources") &&
    !path.includes("/watchlist/") &&
    !path.includes("/providers/health");
}

export const createApiRoutes = (app, jsonResponse, jsonError) => {
  const createRoute = (prefix, routePath, controllerMethod, label = routePath) => {
    const fullPath = `${prefix}${routePath ? `/${routePath}` : ""}`;
    app.get(fullPath, async (req, res) => {
      const selectedProvider = req.params.provider || req.query.provider || req.get("x-anime-provider");
      try {
        await withProvider(selectedProvider, async () => {
          const cacheable = shouldCachePath(fullPath) && req.query.refresh !== "1";
          const canonicalQuery = Object.entries(req.query)
            .filter(([key]) => key !== "refresh")
            .sort(([a], [b]) => a.localeCompare(b));
          const cacheKey = `api:v2:${getCurrentProviderId()}:${req.path}:${JSON.stringify(canonicalQuery)}`;
          const load = () => controllerMethod(req, res);
          const result = cacheable
            ? await getOrSetCachedData(cacheKey, ttlForPath(fullPath), load, {
                shouldCache: (value) => value !== undefined && value !== null && !(value instanceof Error) && !res.headersSent,
              })
            : await load();

          if (result instanceof Error) throw result;
          if (!res.headersSent && result !== undefined) return jsonResponse(res, result);
        });
      } catch (error) {
        console.error(`[route ${fullPath}]`, error.code || error.message);
        if (!res.headersSent) return jsonError(res, error);
      }
    });
  };

  const registerRouteSet = (prefix) => {
    createRoute(prefix, "", homeInfoController.getHomeInfo, "home");
    createRoute(prefix, "home", homeInfoController.getHomeInfo, "home");

    routeTypes.forEach((routeType) =>
      createRoute(prefix, routeType, (req, res) => categoryController.getCategory(req, res, routeType), routeType)
    );

    createRoute(prefix, "top-ten", topTenController.getTopTen);
    createRoute(prefix, "info", animeInfoController.getAnimeInfo);
    createRoute(prefix, "episodes/:id", episodeListController.getEpisodes);
    createRoute(prefix, "servers/:id", serversController.getServers);
    createRoute(prefix, "stream", streamController.getStreamInfo);
    createRoute(prefix, "search", searchController.search);
    createRoute(prefix, "filter", filterController.filter);
    createRoute(prefix, "search/suggest", suggestionsController.getSuggestions);
    createRoute(prefix, "schedule", scheduleController.getSchedule);
    createRoute(prefix, "schedule/:id", nextEpisodeScheduleController.getNextEpisodeSchedule);
    createRoute(prefix, "random", randomController.getRandom);
    createRoute(prefix, "random/id", randomIdController.getRandomId);
    createRoute(prefix, "qtip/:id", qtipController.getQtip);
    createRoute(prefix, "producer/:id", producerController.getProducer);
    createRoute(prefix, "character/list/:id", characterListController.getVoiceActors);
    createRoute(prefix, "watchlist/:userId/:page?", getWatchlist);
    createRoute(prefix, "actors/:id", getVoiceActors);
    createRoute(prefix, "character/:id", getCharacter);
    createRoute(prefix, "top-search", getTopSearch);
  };

  // These stable discovery/health endpoints are intentionally registered before :provider routes.
  app.get("/api/providers", (req, res) => jsonResponse(res, getProviders()));
  app.get("/api/providers/health", async (req, res) => {
    try { return jsonResponse(res, await getProvidersHealth()); }
    catch (error) { return jsonError(res, error); }
  });
  app.get("/api/providers/:provider/health", async (req, res) => {
    try { return jsonResponse(res, await getProviderHealth(req)); }
    catch (error) { return jsonError(res, error); }
  });

  // Original production routes are intentionally preserved byte-for-byte in path shape.
  registerRouteSet("/api");
  // Provider-scoped copies allow explicit, reproducible calls to each configured upstream.
  registerRouteSet("/api/providers/:provider");

  app.get("/api/providers/:provider/episode-sources", async (req, res) => {
    try {
      const result = await withProvider(req.params.provider, () => getProviderEpisodeSources(req));
      return jsonResponse(res, result);
    } catch (error) {
      return jsonError(res, error);
    }
  });
};
