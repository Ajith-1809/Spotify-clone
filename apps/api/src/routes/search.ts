import { z } from "zod";
import type { FastifyInstance } from "fastify";
import {
  searchAll,
  searchDecadeTracks,
  searchTracks,
  searchTracksMerged,
  createYTMusicClient,
} from "../providers/ytmusic.ts";
import { proxiedArtwork, proxiedTrackArt } from "../lib/thumbnails.ts";
import { filterScript } from "../lib/scriptGuard.ts";
import { isRegionalArtistTrack } from "../lib/trackFilter.ts";

const querySchema = z.object({
  // Decade playlists send several related queries to build a large enough pool.
  q: z.union([z.string().min(1).max(200), z.array(z.string().min(1).max(200)).min(1).max(6)]),
  // "all" answers the search page; "song" answers playlists.
  type: z.enum(["all", "song"]).optional().default("all"),
  language: z.string().min(2).max(8).optional().default("en"),
  country: z.string().length(2).optional().default("US"),
  // Decade-labelled playlists ask for song lists whose album year is in range.
  decade: z.enum(["90s", "2010s"]).optional(),
  // Language-labelled playlists keep only tracks written in that script.
  script: z.enum(["vi", "zh", "th", "tl"]).optional(),
});

export default async function plugin(fastify: FastifyInstance) {
  fastify.get("/api/search", async (req, reply) => {
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? "invalid query" });
    }

    const { q, type, language, country, decade, script } = parsed.data;
    const queries = (Array.isArray(q) ? q : [q]).map((entry) => entry.trim()).filter(Boolean);
    if (!queries.length) {
      return reply.status(400).send({ error: "invalid query" });
    }
    if (queries.length > 1 && !decade && !script) {
      return reply.status(400).send({ error: "multiple queries need a decade or a script" });
    }
    const term = queries[0];

    // A cold start during a provider outage used to surface as a generic 500.
    // Answer with a short, retryable message the client can show instead.
    let client: Awaited<ReturnType<typeof createYTMusicClient>>;
    try {
      client = await createYTMusicClient();
    } catch (error) {
      fastify.log.warn(`[search] provider session unavailable: ${String((error as Error)?.message ?? error).slice(0, 120)}`);
      return reply.status(503).send({
        error: "Music provider is temporarily unavailable. Please try again in a moment.",
      });
    }

    const origin = `${req.protocol}://${req.headers.host ?? "127.0.0.1:4000"}`;

    // One request answers the whole search page: songs, albums, artists, videos.
    if (type === "all") {
      const result = await searchAll(client, term, { language, country });
      return {
        songs: result.songs.map((track) => proxiedTrackArt(track, origin)),
        albums: result.albums.map((album) => ({
          ...album,
          thumbnail: proxiedArtwork("album", album.id, album.thumbnail, origin),
        })),
        artists: result.artists.map((artist) => ({
          ...artist,
          thumbnail: proxiedArtwork("artist", artist.id, artist.thumbnail, origin),
        })),
        videos: result.videos.map((track) => proxiedTrackArt(track, origin)),
      };
    }

    if (decade) {
      const result = await searchDecadeTracks(client, queries, decade, { language, country });
      return {
        items: result.items.map((track) => proxiedTrackArt(track, origin)),
        hasMore: result.hasMore,
      };
    }

    // Language playlists merge several queries so one foreign or throttled slice
    // cannot empty the list; the strict script guard then keeps only rows in the
    // playlist's writing system.
    // Filipino lists also drop romanised Indian and Nepali songs, which pass the
    // Latin-only script guard but are credited to regional acts.
    const keep = (track: { artists: { name: string }[] }) => script !== "tl" || !isRegionalArtistTrack(track);

    let matched = script
      ? filterScript(
          (await searchTracksMerged(client, queries, { language, country, maxItems: 25 })).items,
          script,
        ).filter(keep)
      : (await searchTracks(client, term, { language, country })).items;

    // A throttled source answers with a generic list in another language. When
    // that leaves nothing, ask the same queries once more past the cache.
    if (script && !matched.length) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      const retry = await searchTracksMerged(client, queries, { language, country, fresh: true, maxItems: 25 });
      matched = filterScript(retry.items, script).filter(keep);
    }

    const items = matched.map((track) => proxiedTrackArt(track, origin)).slice(0, 25);
    return { items, hasMore: matched.length > items.length };
  });
}
