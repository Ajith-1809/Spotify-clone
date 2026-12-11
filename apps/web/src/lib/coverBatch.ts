import { api } from "./api";
import type { Playlist } from "./playlists";

/**
 * Cover batches, one per shelf. A shelf registers its cards as soon as it
 * renders, so every card waits for its shelf's batch instead of asking for its
 * own cover. The request goes out when the shelf nears the viewport.
 *
 * A batch that fails is sent again a few times. Only when every attempt fails
 * are its ids marked as not requested, so a later render or scroll can batch
 * them again instead of leaving those cards on placeholders for the session.
 */
const pending = new Map<string, Promise<string | null>>();
const resolvers = new Map<string, (value: string | null) => void>();
const rejecters = new Map<string, (error: unknown) => void>();
const requested = new Set<string>();

const MAX_ATTEMPTS = 3;
const RETRY_DELAYS_MS = [700, 2000];

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Registers cards so their covers come from a batch. Safe to call on every render. */
export function planCoverBatch(playlists: Playlist[]): void {
  if (typeof window === "undefined") return;
  for (const playlist of playlists) {
    if (pending.has(playlist.id)) continue;
    let resolve!: (value: string | null) => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<string | null>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    // A card that unmounts before the batch settles must not raise an unhandled rejection.
    promise.catch(() => undefined);
    pending.set(playlist.id, promise);
    resolvers.set(playlist.id, resolve);
    rejecters.set(playlist.id, reject);
  }
}

/** Resolves one id and keeps the promise readable for cards that ask later. */
function settle(id: string, thumbnail: string | null): void {
  resolvers.get(id)?.(thumbnail);
  resolvers.delete(id);
  rejecters.delete(id);
}

/** Gives up on a batch: clears its marks and rejects waiters so they can recover. */
function abandon(ids: string[], error: unknown): void {
  for (const id of ids) {
    requested.delete(id);
    const reject = rejecters.get(id);
    // Drop the entry so the next plan/request builds a fresh promise.
    pending.delete(id);
    resolvers.delete(id);
    rejecters.delete(id);
    reject?.(error);
  }
}

/** Sends the batch for one shelf. Cards already requested by another shelf are skipped. */
export function requestCoverBatch(playlists: Playlist[]): void {
  planCoverBatch(playlists);

  // Marking each id as we go both de-duplicates this shelf and skips cards
  // that another shelf already asked for.
  const fresh: Playlist[] = [];
  for (const playlist of playlists) {
    if (requested.has(playlist.id)) continue;
    requested.add(playlist.id);
    fresh.push(playlist);
  }
  if (fresh.length === 0) return;

  const items = fresh.map((playlist) => ({
    id: playlist.id,
    q: playlist.query,
    language: playlist.language,
    country: playlist.country,
  }));

  const send = async (attempt: number): Promise<void> => {
    try {
      const { covers } = await api.covers(items);
      for (const cover of covers) settle(cover.id, cover.thumbnail);
      for (const playlist of fresh) settle(playlist.id, null);
    } catch (error) {
      if (attempt < MAX_ATTEMPTS) {
        await wait(RETRY_DELAYS_MS[attempt - 1]!);
        return send(attempt + 1);
      }
      abandon(
        fresh.map((playlist) => playlist.id),
        error,
      );
    }
  };

  void send(1);
}

/** `undefined` when this cover is not part of a batch (fetch it normally). */
export async function lookupBatchedCover(id: string): Promise<string | null | undefined> {
  const entry = pending.get(id);
  return entry ? await entry : undefined;
}
