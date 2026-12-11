import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { createYTMusicClient } from "../providers/ytmusic.ts";
import { coverId, resolveCoverBatch } from "../lib/coverArt.ts";

const bodySchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1).max(80),
        q: z.string().min(1).max(200),
        language: z.string().min(2).max(8).optional().default("en"),
        country: z.string().length(2).optional().default("US"),
      }),
    )
    .min(1)
    .max(64),
});

/**
 * Batch cover lookup for one screen: the client sends the cards it is about to
 * paint and gets all their artwork back in one round trip. Requests that share a
 * locale are resolved by a single upstream search, so a six-card shortcut grid
 * costs a handful of searches instead of one per card.
 */
export default async function plugin(fastify: FastifyInstance) {
  fastify.post("/api/covers", { config: { rateLimit: false } }, async (req, reply) => {
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? "invalid body" });
    }

    const items = parsed.data.items;

    let resolved: string[][] = items.map(() => []);
    try {
      const client = await createYTMusicClient();
      resolved = await resolveCoverBatch(client, items);
    } catch {
      // No session: every card falls back to its gradient placeholder.
      resolved = items.map(() => []);
    }

    const origin = `${req.protocol}://${req.headers.host ?? "127.0.0.1:4000"}`;
    reply.header("cache-control", "no-store");
    return {
      covers: items.map((item, index) => ({
        id: item.id,
        thumbnail: resolved[index]?.length
          ? `${origin}/api/image?id=${coverId(item.q, item.language, item.country)}`
          : null,
      })),
    };
  });
}
