import { readJson, writeJson } from "./storage";
import { safeArtwork } from "./artwork";

export interface RecentTrack {
  id: string;
  title: string;
  thumbnail?: string;
  durationSec?: number;
  artists?: { name: string }[];
}

const KEY = "sc_recent";
const LIMIT = 8;

export function readRecent(): RecentTrack[] {
  const parsed = readJson<RecentTrack[]>(KEY);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((track) => track && typeof track.id === "string")
    // An entry saved before the image proxy can still hold a catalogue image
    // address: drop it, so the row falls back to the proxied artwork.
    .map((track) => ({ ...track, thumbnail: safeArtwork(track.thumbnail) ?? undefined }));
}

export function recordRecent(track: RecentTrack): void {
  const next = [track, ...readRecent().filter((entry) => entry.id !== track.id)].slice(0, LIMIT);
  writeJson(KEY, next);
  window.dispatchEvent(new Event("sc-recent"));
}
