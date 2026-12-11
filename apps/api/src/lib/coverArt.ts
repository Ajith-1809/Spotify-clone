import type { createYTMusicClient } from "../providers/ytmusic.ts";
import { searchTracks } from "../providers/ytmusic.ts";
import { knownCandidates, rememberCandidates, thumbnailSetId } from "./thumbnails.ts";

type Client = Awaited<ReturnType<typeof createYTMusicClient>>;

// How many results to keep as alternatives when a thumbnail is dead or throttled.
const CANDIDATE_LIMIT = 4;

// Home shelves ask for every cover at once; upstream search throttles a burst of them.
const MAX_CONCURRENT = 4;
let active = 0;
const waiting: Array<() => void> = [];

async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= MAX_CONCURRENT) {
    await new Promise<void>((resolve) => waiting.push(resolve));
  }
  active++;
  try {
    return await fn();
  } finally {
    active--;
    waiting.shift()?.();
  }
}

/** Stable identity for a cover request, shared by the route and the cache. */
function coverKey(q: string, language: string, country: string): string {
  return `${q.trim().toLowerCase()}|${language}|${country}`;
}

export function coverId(q: string, language: string, country: string): string {
  return thumbnailSetId(coverKey(q, language, country));
}

async function searchThumbnails(
  client: Client,
  q: string,
  language: string,
  country: string,
  limit = CANDIDATE_LIMIT,
): Promise<string[]> {
  const attempts = 2;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const { items } = await withSlot(() => searchTracks(client, q, { language, country }));
    const thumbnails = items.map((item) => item.thumbnail).filter(Boolean);
    if (thumbnails.length > 0) return [...new Set(thumbnails)].slice(0, limit);
    if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, 400));
  }
  return [];
}

// One search per cover: a card that asks while the batch is running joins its work.
const inflight = new Map<string, Promise<string[]>>();

export interface CoverRequest {
  q: string;
  language: string;
  country: string;
}

/**
 * Resolve several covers at once, sharing one upstream search between every
 * request that shares a locale.
 *
 * Results are positional: `covers[i]` belongs to `items[i]`, and each request in
 * a locale group gets a different thumbnail from that group's single search.
 */
export async function resolveCoverBatch(
  client: Client,
  items: CoverRequest[],
): Promise<string[][]> {
  const covers: string[][] = items.map(() => []);

  const groups = new Map<string, number[]>();
  items.forEach((item, index) => {
    const locale = `${item.language}|${item.country}`;
    const group = groups.get(locale);
    if (group) group.push(index);
    else groups.set(locale, [index]);
  });

  await Promise.all(
    [...groups.values()].map(async (indices) => {
      const first = items[indices[0]]!;

      // A cover that is already known needs no search; only the rest share one.
      const pending = indices.filter((index) => {
        const known = knownCandidates(coverId(items[index]!.q, first.language, first.country));
        if (known === null) return true;
        covers[index] = known;
        return false;
      });
      if (pending.length === 0) return;

      // One search per locale, wide enough to give each card a different image.
      // A failed search leaves every card with its gradient placeholder.
      const search = searchThumbnails(client, first.q, first.language, first.country, 20).catch(
        () => [] as string[],
      );

      await Promise.all(
        pending.map(async (index, offset) => {
          const item = items[index]!;
          const id = coverId(item.q, item.language, item.country);

          // A card may have started this cover's own search first: join it.
          const running = inflight.get(id);
          if (running) {
            covers[index] = await running;
            return;
          }

          // Register the shared search as this cover's in-flight work, so a card
          // that asks for one cover while the batch runs joins it.
          const task = search.then((thumbnails) => {
            const primary = thumbnails.length ? thumbnails[offset % thumbnails.length]! : null;
            const candidates = primary
              ? [primary, ...thumbnails.filter((url) => url !== primary)].slice(0, CANDIDATE_LIMIT)
              : [];
            rememberCandidates(id, candidates);
            return candidates;
          });
          inflight.set(id, task);
          try {
            covers[index] = await task;
          } finally {
            inflight.delete(id);
          }
        }),
      );
    }),
  );

  return covers;
}

/**
 * Thumbnail candidates for a playlist query, resolved once and then served from
 * memory for 30 minutes. Throws only when there is no provider session at all.
 */
export async function resolveCover(
  client: Client,
  q: string,
  language: string,
  country: string,
): Promise<string[]> {
  const id = coverId(q, language, country);

  const known = knownCandidates(id);
  if (known !== null) return known;

  const running = inflight.get(id);
  if (running) return running;

  const task = (async () => {
    try {
      const candidates = await searchThumbnails(client, q, language, country);
      rememberCandidates(id, candidates);
      return candidates;
    } finally {
      inflight.delete(id);
    }
  })();

  inflight.set(id, task);
  return task;
}
