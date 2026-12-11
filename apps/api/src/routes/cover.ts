import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { createYTMusicClient } from "../providers/ytmusic.ts";
import { coverId, resolveCover } from "../lib/coverArt.ts";

const querySchema = z.object({
  q: z.string().min(1).max(200),
  language: z.string().min(2).max(8).optional().default("en"),
  country: z.string().length(2).optional().default("US"),
});

/**
 * Representative artwork for a playlist: the thumbnail of its first search
 * result, with a few more results kept as fallbacks. The URL handed to clients
 * points at the image proxy, so the bytes come from our own origin, are
 * validated, and can fall through to another candidate.
 */
export default async function plugin(fastify: FastifyInstance) {
  fastify.get("/api/cover", { config: { rateLimit: false } }, async (req, reply) => {
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? "invalid query" });
    }

    const { q, language, country } = parsed.data;

    let candidates: string[] = [];
    try {
      const client = await createYTMusicClient();
      candidates = await resolveCover(client, q, language, country);
    } catch {
      // No session (provider outage): let the card render its gradient
      // placeholder instead of failing the whole request.
      candidates = [];
    }

    reply.header("cache-control", "public, max-age=600");
    if (candidates.length === 0) return { thumbnail: null };

    const origin = `${req.protocol}://${req.headers.host ?? "127.0.0.1:4000"}`;
    return { thumbnail: `${origin}/api/image?id=${coverId(q, language, country)}` };
  });
}
