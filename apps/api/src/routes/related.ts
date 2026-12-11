import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { PLAYLISTS } from "@spotify-clone/types/catalog";
import type { Track } from "@spotify-clone/types";
import { createYTMusicClient, searchTracks } from "../providers/ytmusic.ts";

// YouTube video ids; only these get a derivable thumbnail URL on the proxy.
const TRACK_ID_RE = /^[A-Za-z0-9_-]{6,20}$/;

const querySchema = z.object({
  /** Current track, removed from the answer. */
  track: z.string().max(30).optional().default(""),
  artist: z.string().min(1).max(120),
  country: z.string().length(2).optional().default("US"),
  /** The language chosen in the top bar; the country's own language when absent. */
  language: z.string().min(2).max(8).optional(),
  /** Ids already in the queue, so autoplay never repeats them. */
  exclude: z.string().max(3000).optional().default(""),
  limit: z.coerce.number().int().min(4).max(20).optional().default(12),
});

/**
 * Songs to play after the queue ends: the tracks near the current artist, then
 * current charts in the chosen language. A catalogue playlist in that language
 * supplies the trending search, so a queue ending keeps the language the rest
 * of the app shows.
 */
export default async function plugin(fastify: FastifyInstance) {
  fastify.get("/api/related", async (req, reply) => {
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? "invalid query" });
    }

    const { track, artist, country, language: chosen, exclude, limit } = parsed.data;
    const excluded = new Set(
      exclude
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean),
    );
    if (track) excluded.add(track);

    // Prefer a chart in the chosen language, starting with the chosen country's;
    // without a choice, the country's own chart decides the language.
    const countryChart = PLAYLISTS.find(
      (playlist) => playlist.country === country && !playlist.script && !playlist.decade,
    );
    const pickedChart = chosen
      ? (PLAYLISTS.find(
          (playlist) =>
            playlist.country === country &&
            playlist.language === chosen &&
            !playlist.script &&
            !playlist.decade,
        ) ??
        PLAYLISTS.find(
          (playlist) =>
            playlist.language === chosen && !playlist.script && !playlist.decade,
        ))
      : undefined;
    const trend = pickedChart ?? countryChart;
    const language = chosen ?? trend?.language ?? "en";
    const trendQuery = trend?.query ?? "trending now";

    let client: Awaited<ReturnType<typeof createYTMusicClient>>;
    try {
      client = await createYTMusicClient();
    } catch {
      return reply.status(503).send({ error: "Music provider is temporarily unavailable." });
    }

    // Run both searches together: one request, two upstream lookups at most.
    const [near, trending] = await Promise.all([
      searchTracks(client, artist, { language, country, limit: 20 }).catch(() => ({ items: [] })),
      searchTracks(client, trendQuery, { language, country, limit: 20 }).catch(() => ({ items: [] })),
    ]);

    const picked: Track[] = [];
    const seen = new Set(excluded);
    // Half from the artist first, then the country's trends, so a short artist
    // list still fills the queue with local hits.
    const nearLimit = Math.ceil(limit / 2);
    for (const item of near.items) {
      if (picked.length >= nearLimit) break;
      if (!item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      picked.push(item);
    }
    for (const item of [...trending.items, ...near.items]) {
      if (picked.length >= limit) break;
      if (!item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      picked.push(item);
    }

    const origin = `${req.protocol}://${req.headers.host ?? "127.0.0.1:4000"}`;
    return {
      items: picked.map((item) =>
        item.thumbnail && TRACK_ID_RE.test(item.id)
          ? { ...item, thumbnail: `${origin}/api/image?track=${item.id}` }
          : item,
      ),
    };
  });
}
