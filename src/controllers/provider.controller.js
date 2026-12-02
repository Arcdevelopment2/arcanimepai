import AniplayExtractor from "../parsers/aniplay.parser.js";
import { listProviders, checkProviderHealth, getCurrentProviderId } from "../services/providerRegistry.js";

export const getProviders = () => ({ providers: listProviders() });

export const getProvidersHealth = async () => {
  const providers = listProviders();
  const results = await Promise.all(providers.map((provider) => checkProviderHealth(provider.id)));
  return { providers: results };
};

export const getProviderHealth = async (req) => {
  return checkProviderHealth(req.params.provider);
};

export async function getProviderEpisodeSources(req) {
  if (getCurrentProviderId() !== "aniwatchtv") {
    const error = new Error("The episode-sources endpoint is only available for the aniwatchtv provider.");
    error.status = 400;
    throw error;
  }
  const animeId = req.query.animeId;
  const episode = req.query.episode || req.query.ep;
  const host = req.query.host || "hika";
  const type = req.query.type || "sub";
  if (!animeId || !episode) {
    const error = new Error("Required query parameters: animeId and episode. Optional: host, type.");
    error.status = 400;
    throw error;
  }
  const extractor = new AniplayExtractor();
  return extractor.fetchEpisode(String(animeId), String(episode), String(host), String(type));
}
