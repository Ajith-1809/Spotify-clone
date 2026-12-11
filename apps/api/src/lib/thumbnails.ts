import { createHash } from "node:crypto";
import type { Track } from "@spotify-clone/types";
import { readArtworkCache, writeArtworkCache } from "./artworkCache.ts";

/**
 * The image proxy is addressed by a stable id rather than a URL: the client only
 * ever sees `/api/image?id=...`, the candidate list stays on the server, and the
 * same playlist query always maps to the same id (so the browser can cache it).
 */
const HIT_TTL_MS = 30 * 60 * 1000;
// A miss is usually upstream throttling, not a playlist without artwork.
const MISS_TTL_MS = 30 * 1000;
// Covers, track art and now album/artist art all share this map: a single search
// registers up to 20 entries, so the ceiling has to hold a few pages of results
// without evicting the playlist covers a mounted page still needs.
const MAX_ENTRIES = 2000;

interface CandidateSet {
  candidates: string[];
  expiresAt: number;
}

// Album and artist artwork is worth keeping across a restart: the client holds
// the id in its query cache and asks for it again, so a lost entry would turn a
// working cover into a 404 until the next search. The file holds the same
// bounded map, and a bad file just means an empty one.
const sets = readArtworkCache();

// Writes are batched: one screen can register dozens of entries at once, and a
// sync write per entry would put the disk in front of every response.
const SAVE_DELAY_MS = 2000;
let saveTimer: NodeJS.Timeout | null = null;

function scheduleSave(): void {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    writeArtworkCache([...sets]);
  }, SAVE_DELAY_MS);
  saveTimer.unref?.();
}

// A process that stops between two writes must not lose the last entries.
process.once("exit", () => {
  if (saveTimer) clearTimeout(saveTimer);
  writeArtworkCache([...sets]);
});

/**
 * Thumbnails for a YouTube video id, best first. Track artwork needs no stored
 * state: the id is stable, so the proxy can rebuild the candidate list on any
 * request, including after a restart.
 */
export function trackThumbnailCandidates(videoId: string): string[] {
  if (!/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) return [];

  return ["maxresdefault", "sddefault", "hqdefault", "mqdefault"].map(
    (size) => `https://i.ytimg.com/vi/${videoId}/${size}.jpg`,
  );
}

export function thumbnailSetId(key: string): string {
  return createHash("sha1").update(key).digest("hex").slice(0, 16);
}

export function rememberCandidates(id: string, candidates: string[]): void {
  const unique = [...new Set(candidates.filter(Boolean))];
  sets.delete(id);
  sets.set(id, {
    candidates: unique,
    expiresAt: Date.now() + (unique.length ? HIT_TTL_MS : MISS_TTL_MS),
  });

  if (sets.size > MAX_ENTRIES) {
    const oldest = sets.keys().next().value;
    if (oldest !== undefined) sets.delete(oldest);
  }

  scheduleSave();
}

/**
 * Track artwork goes through the image proxy under its video id, which is the
 * stable handle: the proxy derives the thumbnail URLs and validates the bytes.
 */
export function proxiedTrackArt(track: Track, origin: string): Track {
  return trackThumbnailCandidates(track.id).length
    ? { ...track, thumbnail: `${origin}/api/image?track=${track.id}` }
    : track;
}

/**
 * Album and artist artwork is addressed by a hash of the release or channel, so
 * the client asks only for /api/image?id=… and the source URL stays here.
 */
export function proxiedArtwork(kind: "album" | "artist", id: string, url: string, origin: string): string {
  if (!url || !id) return url;
  const setId = thumbnailSetId(`${kind}|${id}`);
  rememberCandidates(setId, [url]);
  return `${origin}/api/image?id=${setId}`;
}

/** `null` when this id was never resolved (or expired); `[]` when it resolved to nothing. */
export function knownCandidates(id: string): string[] | null {
  const entry = sets.get(id);
  if (!entry) return null;

  if (entry.expiresAt <= Date.now()) {
    sets.delete(id);
    scheduleSave();
    return null;
  }
  return entry.candidates;
}
