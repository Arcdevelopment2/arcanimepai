# ArcAnime API — Provider & Compatibility Guide

## Production compatibility

The original `/api/...` paths and their `{ success, results }` envelope are retained. Existing clients do not need to change their paths. Requests can optionally select an upstream with `?provider=...` or the `X-Anime-Provider` header.

For explicit provider selection, the same API routes are also mounted under `/api/providers/:provider/...`.

## Provider discovery and health

| Provider ID | Legacy config | Route support |
|---|---|---|
| `hianime` | `HIANIME_BASE_URL` | Catalogue, search, info, episodes, servers, MegaCloud stream resolver |
| `kaido` | `KAIDO_BASE_URL` | Legacy episode-server listing and RapidCloud source resolver |
| `aniwatchtv` | `ANIWATCHTV_BASE_URL` | Next.js server-action episode-source resolver |
| `nineanime` | `NINEANIME_BASE_URL` | Legacy episode-server listing and MegaCloud source resolver |

- `GET /api/providers` — configured providers and supported capabilities.
- `GET /api/providers/health` — checks each provider homepage.
- `GET /api/providers/:provider/health` — checks one provider.
- `GET /health` — API process and cache health.

A provider is marked reachable when its homepage request returns a status below 400. This does not guarantee that all AJAX endpoints or player servers are operational.

## Existing route paths (unchanged)

The following routes remain available under `/api`:

- `/api` and `/api/home`
- `/api/top-ten`, `/api/top-search`
- `/api/info?id={animeId}`
- `/api/episodes/{animeId}`
- `/api/servers/{animeId}?ep={episodeId}`
- `/api/stream?id={animeId}?ep={episodeId}&server={serverName}&type={sub|dub|raw}`
- `/api/search?keyword={query}&page={number}`
- `/api/search/suggest?keyword={query}`
- `/api/filter?...`
- `/api/schedule?date=YYYY-MM-DD` and `/api/schedule/{animeId}`
- `/api/random`, `/api/random/id`
- `/api/qtip/{id}`, `/api/producer/{id}`
- `/api/character/list/{id}`, `/api/character/{id}`, `/api/actors/{id}`
- `/api/watchlist/{userId}/{page}`
- All category paths from `src/routes/category.route.js`, e.g. `/api/most-popular?page=1` and `/api/genre/action?page=1`.

## Provider-scoped route examples

These mirror the existing routes and keep their response shapes:

```text
GET /api/providers/hianime/home
GET /api/providers/hianime/search?keyword=one%20piece&page=1
GET /api/providers/kaido/servers/anime-slug?ep=12345
GET /api/providers/kaido/stream?id=anime-slug?ep=12345&server=Vidcloud&type=sub
GET /api/providers/nineanime/servers/anime-slug?ep=12345
GET /api/providers/nineanime/stream?id=anime-slug?ep=12345&server=HD-1&type=sub
GET /api/providers/aniwatchtv/episode-sources?animeId=123&episode=1&host=hika&type=sub
GET /api/providers/aniwatchtv/stream?animeId=123&episode=1&host=hika&type=sub
```

`aniwatchtv` uses its own episode-source flow and does not provide the old `/servers/:id` server-list response. Use `animeId` and `episode` with its dedicated `episode-sources` or `stream` route.

## Selection and failover

- Existing `/api/...` calls use `DEFAULT_ANIME_PROVIDER`.
- Add `?provider=kaido` (or set `X-Anime-Provider: kaido`) to pin a request to a provider.
- Provider-scoped paths always pin to the provider in the URL.
- Unpinned requests can try the providers listed in `ANIME_PROVIDER_FALLBACKS` after common upstream blocks, 404s, rate limits, timeouts, and server errors.
- Explicitly pinned requests do not silently change providers.
- Failover reuses the same upstream path. Because providers can change their HTML/AJAX formats independently, a different provider may reject an endpoint even when its homepage is reachable.

## Environment variables

See `.env.example`. In particular, configure the provider base URLs and fallback order for the actual upstream domains available to your deployment. The defaults intentionally preserve the names in the uploaded legacy project; they are not a guarantee that those old domains remain active.

Recommended for production/serverless use:

- Configure `REDIS_URL` (and `REDIS_PASSWORD` when required) for shared cache across instances.
- Keep `UPSTREAM_TIMEOUT_MS` around 8–12 seconds.
- Keep `HOME_UPSTREAM_CONCURRENCY` low (2–3) to avoid rate limiting.
- Set `ALLOWED_ORIGINS` to your production website origin(s) rather than `*` when possible.

## Error response format

Errors are returned as JSON and do not expose Axios stack traces:

```json
{
  "success": false,
  "message": "The upstream anime provider is rate-limiting requests. Retry later or use a different configured provider.",
  "code": "UPSTREAM_RATE_LIMITED"
}
```

Common codes include `UNKNOWN_PROVIDER`, `UPSTREAM_RATE_LIMITED`, `UPSTREAM_ACCESS_DENIED`, `UPSTREAM_UNREACHABLE`, `UPSTREAM_ERROR`, and `NOT_FOUND`.

## Operational note

This project scrapes third-party websites and resolves player links; it does not host or license the content. Third-party operators can move domains, change HTML/AJAX schemas, block datacenter traffic, or shut down services. No local code patch can restore a discontinued upstream. Only configure sources you are authorized to access and verify provider status after deployment.
