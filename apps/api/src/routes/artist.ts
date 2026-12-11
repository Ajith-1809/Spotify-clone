import { z } from "zod";
import type { FastifyInstance } from "fastify";
import type { Album, Track } from "@spotify-clone/types";
import { createYTMusicClient } from "../providers/ytmusic.ts";
import { filterOriginal } from "../lib/trackFilter.ts";
import { proxiedArtwork, proxiedTrackArt } from "../lib/thumbnails.ts";
import { warmTrackImages } from "./image.ts";

const querySchema = z.object({
  id: z.string().min(1).max(64),
});

type RawItem = any;

function itemTitle(raw: RawItem): string {
  const text = raw?.title?.text ?? raw?.flex_columns?.[0]?.title?.text ?? (typeof raw?.title === "string" ? raw.title : "");
  return typeof text === "string" ? text : "";
}

function itemVideoId(raw: RawItem): string {
  return String(raw?.id ?? raw?.flex_columns?.[0]?.title?.runs?.[0]?.endpoint?.payload?.videoId ?? "");
}

function parseDuration(text: string): number {
  const parts = text.split(":").map(Number);
  // A missing duration (videos often have none) leaves nothing to parse.
  if (parts.length < 2 || parts.some((part) => Number.isNaN(part))) return 0;
  return parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
}

/**
 * One row of a song or video shelf, as a Track. Song rows carry the album in the
 * fourth column (the third is the play count); video rows carry no album.
 */
function toTrack(raw: RawItem, artistName: string): Track | null {
  const title = itemTitle(raw);
  const videoId = itemVideoId(raw);
  if (!title || videoId.length < 6) return null;

  const credit = raw?.authors?.[0]?.name ?? raw?.artists?.[0]?.name ?? "";
  const albumTitle = raw?.album?.name ?? raw?.flex_columns?.[3]?.title?.text ?? "";
  const seconds = raw?.duration?.seconds;

  return {
    id: videoId,
    title,
    artists: [{ id: "", name: credit || artistName, thumbnail: "" }],
    album: albumTitle
      ? { id: "", title: albumTitle, artists: [], thumbnail: "", trackCount: 0, explicit: false }
      : null,
    durationSec:
      typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0
        ? seconds
        : parseDuration(raw?.duration?.text ?? ""),
    thumbnail: "",
    explicit: false,
  };
}

/** The short shelves carry no duration, so take it from the catalog row with the same id. */
function fillDurations(tracks: Track[], catalog: Track[]): Track[] {
  const byId = new Map(catalog.map((track) => [track.id, track.durationSec]));
  return tracks.map((track) => (track.durationSec ? track : { ...track, durationSec: byId.get(track.id) ?? 0 }));
}

function toTracks(items: RawItem[], artistName: string): Track[] {
  const seen = new Set<string>();
  const tracks: Track[] = [];
  for (const raw of items) {
    const track = toTrack(raw, artistName);
    if (!track || seen.has(track.id)) continue;
    seen.add(track.id);
    tracks.push(track);
  }
  return tracks;
}

export default async function plugin(fastify: FastifyInstance) {
  fastify.get("/api/artist", async (req, reply) => {
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply.status(400).send({ error: "invalid artist id" });
    }
    const { id } = parsed.data;

    let client: Awaited<ReturnType<typeof createYTMusicClient>>;
    try {
      client = await createYTMusicClient();
    } catch (error) {
      fastify.log.warn(`[artist] provider session unavailable: ${String((error as Error)?.message ?? error).slice(0, 120)}`);
      return reply.status(503).send({ error: "Music provider is temporarily unavailable. Please try again in a moment." });
    }

    try {
      const page = await client.music.getArtist(id);
      const header = page.header as any;
      const artistName: string = header?.title?.text ?? "";
      const artistThumbnail: string = header?.thumbnail?.contents?.[0]?.url ?? "";

      const sections = (page.sections ?? []) as RawItem[];
      const contentsOf = (...titles: string[]): RawItem[] =>
        sections
          .filter((section) =>
            titles.includes((section?.title?.text ?? section?.header?.title?.text ?? "").toLowerCase()),
          )
          .flatMap((section) => section?.contents ?? []);

      // The "all songs" playlist holds the full catalog; the page's own short
      // "Top songs" shelf is shown first.
      const songs = await page.getAllSongs();
      const catalog = filterOriginal(toTracks((songs?.contents ?? []) as RawItem[], artistName)).slice(0, 200);
      // The video shelf gives only views, not a length, so most video rows stay at 0.
      const topSongs = fillDurations(toTracks(contentsOf("top songs"), artistName), catalog);
      const videos = fillDurations(toTracks(contentsOf("videos"), artistName), catalog);

      const albums: Album[] = [];
      const seenAlbums = new Set<string>();
      for (const raw of contentsOf("albums", "singles & eps", "singles and eps")) {
        const title = itemTitle(raw);
        const browseId = String(raw?.id ?? raw?.endpoint?.payload?.browseId ?? "");
        if (!title || !browseId || seenAlbums.has(browseId)) continue;
        seenAlbums.add(browseId);

        const yearMatch = /\b(19|20)\d{2}\b/.exec(`${raw?.year ?? ""} ${raw?.subtitle?.text ?? ""}`);
        albums.push({
          id: browseId,
          title,
          artists: [{ id, name: artistName, thumbnail: "" }],
          thumbnail: String(raw?.thumbnail?.[0]?.url ?? raw?.thumbnail?.contents?.[0]?.url ?? ""),
          releaseYear: yearMatch ? Number(yearMatch[0]) : undefined,
          trackCount: 0,
          explicit: false,
        });
      }

      const origin = `${req.protocol}://${req.headers.host ?? "127.0.0.1:4000"}`;

      // The catalog is a long list; start its art downloads now so each row is a
      // cache hit when the browser reaches it.
      warmTrackImages(catalog.map((track) => track.id));

      return {
        artist: {
          id,
          name: artistName,
          thumbnail: proxiedArtwork("artist", id, artistThumbnail, origin),
        },
        items: catalog.map((track) => proxiedTrackArt(track, origin)),
        topSongs: topSongs.map((track) => proxiedTrackArt(track, origin)),
        albums: albums.map((album) => ({
          ...album,
          thumbnail: proxiedArtwork("album", album.id, album.thumbnail, origin),
        })),
        videos: videos.map((track) => proxiedTrackArt(track, origin)),
      };
    } catch (error) {
      fastify.log.warn(`[artist] failed: ${String((error as Error)?.message ?? error).slice(0, 120)}`);
      return reply.status(502).send({ error: "Could not load this artist right now." });
    }
  });
}
