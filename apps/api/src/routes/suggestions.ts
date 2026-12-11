import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { createYTMusicClient } from "../providers/ytmusic.ts";

const querySchema = z.object({
  q: z.string().min(1).max(200),
});

const MAX_SUGGESTIONS = 10;

export default async function plugin(fastify: FastifyInstance) {
  fastify.get("/api/suggestions", async (req, reply) => {
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply.status(400).send({ error: "invalid query" });
    }

    try {
      const client = await createYTMusicClient();
      const suggestions = await client.getSearchSuggestions(parsed.data.q);
      const unique = [...new Set(suggestions.map((entry) => entry.trim()).filter(Boolean))];
      return { suggestions: unique.slice(0, MAX_SUGGESTIONS) };
    } catch (error) {
      fastify.log.warn(`[suggestions] failed: ${String((error as Error)?.message ?? error).slice(0, 120)}`);
      return { suggestions: [] };
    }
  });
}
