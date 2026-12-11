import Fastify from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import searchRoutes from "./routes/search.ts";
import coverRoutes from "./routes/cover.ts";
import coversRoutes from "./routes/covers.ts";
import imageRoutes from "./routes/image.ts";
import streamRoutes from "./routes/stream.ts";
import relatedRoutes from "./routes/related.ts";
import artistRoutes from "./routes/artist.ts";
import suggestionsRoutes from "./routes/suggestions.ts";
import { createYTMusicClient } from "./providers/ytmusic.ts";

const PORT = Number(process.env.PORT) || 4000;
// Explicit CORS_ORIGIN wins; otherwise allow any loopback origin, because the
// Next dev server falls back to a random port when 3000 is taken.
const CORS_ORIGINS = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean)
  : null;

const isLoopbackOrigin = (origin: string | undefined): boolean => {
  if (!origin) return true;
  try {
    const { hostname } = new URL(origin);
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" || hostname === "::1";
  } catch {
    return false;
  }
};
// The web app is a static site on a fixed address. Without CORS_ORIGIN, the
// API also allows these origins, so a hosted API needs no configuration.
const WEB_ORIGINS = ["https://ajith-music-player.web.app", "https://ajith-hosting.web.app"];
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX) || 50;
const RATE_LIMIT_TIME = Number(process.env.RATE_LIMIT_TIME) || 60;

const fastify = Fastify({
  logger: process.env.LOG_LEVEL ? { level: process.env.LOG_LEVEL } : false,
  // Behind the reverse proxy in production, count each visitor for the rate
  // limit, not the proxy's loopback address. Only the loopback proxy is
  // trusted, so a header from the client cannot change the address.
  trustProxy: "127.0.0.1",
});

await fastify.register(cors, {
  origin:
    CORS_ORIGINS ??
    ((origin, cb) => cb(null, isLoopbackOrigin(origin) || WEB_ORIGINS.includes(origin ?? ""))),
});

await fastify.register(rateLimit, {
  max: RATE_LIMIT_MAX,
  timeWindow: `${RATE_LIMIT_TIME}s`,
});

fastify.get("/health", async () => ({ ok: true, uptime: process.uptime() }));

await fastify.register(searchRoutes);
await fastify.register(coverRoutes);
await fastify.register(coversRoutes);
await fastify.register(imageRoutes);
await fastify.register(streamRoutes);
await fastify.register(relatedRoutes);
await fastify.register(artistRoutes);
await fastify.register(suggestionsRoutes);

fastify.setNotFoundHandler((req, reply) => {
  reply.code(404).send({ error: `No route for ${req.method} ${req.url}` });
});

// A container host gives the API a public address of its own, so HOST is
// needed there. Render sets PORT to a real port number, so bind every address
// then and leave HOST unset. Without it the API stays on the loopback address.
const HOSTED = Number(process.env.PORT) > 0;
const HOST = process.env.HOST || (HOSTED ? "0.0.0.0" : "127.0.0.1");

const start = async () => {
  try {
    await fastify.listen({ port: PORT, host: HOST });
    console.log(`API listening on http://${HOST}:${PORT}`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();

// Warm the provider session once at boot: creating it costs several seconds, and
// otherwise whoever opens the app first pays that cost on their first search.
// Cover art is not prewarmed: the client's batch request runs only when a page
// is shown, and costs a few searches instead of one per card.
void createYTMusicClient().catch(() => undefined);
