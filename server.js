import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { createApiRoutes } from "./src/routes/apiRoutes.js";
import { getCacheStats } from "./src/helper/cache.helper.js";

const app = express();
const PORT = Number(process.env.PORT) || 4444;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.join(__dirname, "public");
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "*")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const allowAllOrigins = allowedOrigins.includes("*");

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowAllOrigins || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin not allowed by CORS"));
  },
  methods: ["GET", "HEAD", "OPTIONS"],
  allowedHeaders: ["Content-Type", "X-Anime-Provider"],
  maxAge: 86400,
}));
app.use(express.json({ limit: "100kb" }));
app.use(express.static(publicDir, { redirect: false, maxAge: process.env.NODE_ENV === "production" ? "1h" : 0 }));

const jsonResponse = (res, data, status = 200) =>
  res.status(status).json({ success: true, results: data ?? null });

const jsonError = (res, error = "Internal server error") => {
  const err = error instanceof Error ? error : new Error(String(error));
  let status = Number(err.status) || Number(err.response?.status) || 500;
  let code = err.code || "INTERNAL_ERROR";
  let message = err.message || "Internal server error";

  if (err.response?.status === 429) {
    status = 503;
    code = "UPSTREAM_RATE_LIMITED";
    message = "The upstream anime provider is rate-limiting requests. Retry later or use a different configured provider.";
  } else if (err.response?.status === 403) {
    status = 503;
    code = "UPSTREAM_ACCESS_DENIED";
    message = "The upstream provider denied this request.";
  } else if (err.response?.status >= 500) {
    status = 502;
    code = "UPSTREAM_ERROR";
    message = "The upstream anime provider returned a server error.";
  } else if (!err.status && err.response) {
    status = 502;
    code = "UPSTREAM_ERROR";
    message = "The upstream anime provider could not complete the request.";
  } else if (!err.status && ["ENOTFOUND", "ECONNREFUSED", "ETIMEDOUT", "ECONNRESET"].includes(err.code)) {
    status = 502;
    code = "UPSTREAM_UNREACHABLE";
    message = "Could not connect to the upstream anime provider.";
  }

  if (status < 400 || status > 599) status = 500;
  return res.status(status).json({ success: false, message, code });
};

app.get("/health", (req, res) => {
  res.json({
    success: true,
    status: "ok",
    service: "arcanime-api",
    timestamp: new Date().toISOString(),
    cache: getCacheStats(),
  });
});
app.get("/api/health", (req, res) => res.json({ success: true, results: { status: "ok", timestamp: new Date().toISOString() } }));

createApiRoutes(app, jsonResponse, jsonError);

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  return jsonError(res, error);
});

app.use((req, res) => {
  const filePath = path.join(publicDir, "404.html");
  if (fs.existsSync(filePath) && req.accepts("html")) return res.status(404).sendFile(filePath);
  return res.status(404).json({ success: false, message: "Endpoint not found", code: "NOT_FOUND" });
});

// Vercel imports the app as a serverless function. Other hosts run the listener.
if (!process.env.VERCEL && process.env.NODE_ENV !== "test") {
  app.listen(PORT, () => console.info(`[arcanime-api] Listening on port ${PORT}`));
}

export { app };
export default app;
