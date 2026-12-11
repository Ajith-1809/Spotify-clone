import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** One remembered set of image sources, as the proxy needs it. */
export interface StoredCandidates {
  candidates: string[];
  expiresAt: number;
}

const DEFAULT_PATH = fileURLToPath(new URL("../../.data/artwork.json", import.meta.url));

/**
 * Where the id-to-sources map lives between runs. Album and artist artwork is
 * addressed by a hash of the artwork owner, so the client keeps sending the same
 * id after a restart; only this file makes that id resolvable again without a
 * new search. Set `ARTWORK_CACHE` to move it, or to a path on a volume that
 * survives a container rebuild.
 */
export function artworkCachePath(): string {
  return process.env.ARTWORK_CACHE || DEFAULT_PATH;
}

/**
 * Read the saved map. Every failure — a missing file, a truncated write, an
 * entry of the wrong shape — keeps the proxy working: the entry is skipped and
 * its image is simply requested again.
 */
export function readArtworkCache(path = artworkCachePath()): Map<string, StoredCandidates> {
  const entries = new Map<string, StoredCandidates>();

  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch {
    return entries;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return entries;
  }
  if (!parsed || typeof parsed !== "object") return entries;

  const now = Date.now();
  for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (!value || typeof value !== "object") continue;
    const { candidates, expiresAt } = value as { candidates?: unknown; expiresAt?: unknown };
    if (!Array.isArray(candidates) || typeof expiresAt !== "number") continue;
    if (expiresAt <= now) continue;

    const urls = candidates.filter((url): url is string => typeof url === "string" && url.length > 0);
    if (urls.length === 0) continue;
    entries.set(id, { candidates: urls, expiresAt });
  }

  return entries;
}

/**
 * Replace the saved map in one step: a temp file first, then a rename, so a
 * crash mid-write cannot leave a half-written cache behind. A failed write is
 * ignored, because the cache only saves a provider request.
 */
export function writeArtworkCache(
  entries: Iterable<[string, StoredCandidates]>,
  path = artworkCachePath(),
): void {
  try {
    const object: Record<string, StoredCandidates> = {};
    for (const [id, entry] of entries) object[id] = entry;

    mkdirSync(dirname(path), { recursive: true });
    const temp = join(dirname(path), `.${Date.now()}.artwork.json.tmp`);
    writeFileSync(temp, JSON.stringify(object));
    renameSync(temp, path);
  } catch {
    // Keep serving: the map is rebuilt by the next searches.
  }
}
