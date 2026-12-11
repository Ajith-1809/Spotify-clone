import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import searchRoutes from "./search.ts";
import coverRoutes from "./cover.ts";
import coversRoutes from "./covers.ts";
import {
  createYTMusicClient,
  setYTMusicClientFactory,
} from "../providers/ytmusic.ts";

/**
 * These tests cover the provider-failure behaviour end to end through the real
 * routes, with a fake Innertube client instead of the network:
 *  - a cold start while the provider is unreachable must answer 503, not 500
 *  - an expired cache entry must still serve its tracks when a refresh fails
 *  - a failed boot prewarm must not poison the process
 */

interface FakeItem {
  videoId: string;
  title: string;
  artist: string;
  album: string;
  duration: string;
}

function listItem({ videoId, title, artist, album, duration }: FakeItem) {
  return {
    musicResponsiveListItemRenderer: {
      playlistItemData: { videoId },
      flexColumns: [
        {
          musicResponsiveListItemFlexColumnRenderer: {
            text: { runs: [{ text: title }] },
          },
        },
        {
          musicResponsiveListItemFlexColumnRenderer: {
            text: {
              runs: [
                { text: artist },
                { text: "•" },
                { text: album },
                { text: "•" },
                { text: duration },
              ],
            },
          },
        },
      ],
      thumbnail: {
        musicThumbnailRenderer: {
          thumbnail: { thumbnails: [{ url: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` }] },
        },
      },
    },
  };
}

const TRACKS: FakeItem[] = [
  { videoId: "aaaaaaaaaaa", title: "First Song", artist: "Artist One", album: "Album One", duration: "3:21" },
  { videoId: "bbbbbbbbbbb", title: "Second Song", artist: "Artist Two", album: "Album Two", duration: "4:02" },
];

function searchPayload(items: FakeItem[] = TRACKS) {
  return { success: true, data: { contents: { rows: items.map(listItem) } } };
}

type Execute = (endpoint: string, options: unknown) => unknown;

function fakeClient(execute: Execute) {
  return { session: { actions: { execute } } } as never;
}

function useClient(execute: Execute) {
  setYTMusicClientFactory(async () => fakeClient(execute));
}

let fastify: FastifyInstance;
const realNow = Date.now.bind(Date);
let clockOffset = 0;

beforeEach(async () => {
  clockOffset = 0;
  Date.now = () => realNow() + clockOffset;
  fastify = Fastify({ logger: false });
  await fastify.register(searchRoutes);
  await fastify.register(coverRoutes);
  await fastify.register(coversRoutes);
  await fastify.ready();
});

afterEach(async () => {
  Date.now = realNow;
  setYTMusicClientFactory(null);
  await fastify.close();
});

test("cold start with an unreachable provider answers 503, not 500", async () => {
  setYTMusicClientFactory(async () => {
    throw new Error("simulated outage");
  });

  const search = await fastify.inject(
    "/api/search?type=song&q=cold%20start&language=en&country=US",
  );
  assert.equal(search.statusCode, 503);
  assert.match(String(search.json().error), /temporarily unavailable/i);

  const cover = await fastify.inject("/api/cover?q=cold%20start&language=en&country=US");
  assert.equal(cover.statusCode, 200);
  assert.equal(cover.json().thumbnail, null);
});

test("an expired entry is served without waiting for the provider", async () => {
  useClient(() => searchPayload());

  const path = "/api/search?type=song&q=stale%20proof&language=en&country=US";
  const warm = await fastify.inject(path);
  assert.equal(warm.statusCode, 200);
  const warmIds = warm.json().items.map((track: { id: string }) => track.id);
  assert.equal(warmIds.length, 2);

  // Past the fresh TTL, inside the stale window, and the provider is slow.
  clockOffset = 6 * 60 * 1000;
  useClient(
    () =>
      new Promise((resolve) => {
        setTimeout(() => resolve(searchPayload()), 1500);
      }),
  );

  const startedAt = Date.now();
  const stale = await fastify.inject(path);
  const elapsedMs = Date.now() - startedAt;

  assert.equal(stale.statusCode, 200);
  assert.deepEqual(
    stale.json().items.map((track: { id: string }) => track.id),
    warmIds,
  );
  // A blocking fetch would take the provider's 1.5s.
  assert.ok(elapsedMs < 500, `stale response took ${elapsedMs}ms`);
});

test("tracks survive a failed background refresh", async () => {
  useClient(() => searchPayload());

  const path = "/api/search?type=song&q=failed%20refresh&language=en&country=US";
  const warm = await fastify.inject(path);
  assert.equal(warm.statusCode, 200);
  const warmIds = warm.json().items.map((track: { id: string }) => track.id);

  clockOffset = 6 * 60 * 1000;
  useClient(() => {
    throw new Error("simulated outage");
  });

  const during = await fastify.inject(path);
  assert.equal(during.statusCode, 200);
  assert.deepEqual(
    during.json().items.map((track: { id: string }) => track.id),
    warmIds,
  );

  // Let the background refresh fail, then ask again: the entry must still be there.
  await new Promise((resolve) => setTimeout(resolve, 150));
  const again = await fastify.inject(path);
  assert.equal(again.statusCode, 200);
  assert.deepEqual(
    again.json().items.map((track: { id: string }) => track.id),
    warmIds,
  );
});

test("a query with no cached copy returns an empty list during an outage", async () => {
  useClient(() => {
    throw new Error("simulated outage");
  });

  const res = await fastify.inject(
    "/api/search?type=song&q=never%20cached%20query&language=en&country=US",
  );
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.json().items, []);
});

test("a failed boot prewarm does not poison later requests", async () => {
  setYTMusicClientFactory(async () => {
    throw new Error("simulated outage");
  });

  // What server.ts does at boot.
  await createYTMusicClient().catch(() => undefined);

  const during = await fastify.inject(
    "/api/search?type=song&q=boot%20failure&language=en&country=US",
  );
  assert.equal(during.statusCode, 503);

  useClient(() => searchPayload());
  const after = await fastify.inject(
    "/api/search?type=song&q=boot%20failure&language=en&country=US",
  );
  assert.equal(after.statusCode, 200);
  assert.equal(after.json().items.length, 2);
});

test("a failed provider call rebuilds the client and retries once", async () => {
  let calls = 0;
  useClient(() => {
    calls += 1;
    if (calls === 1) throw new Error("session expired");
    return searchPayload();
  });

  const res = await fastify.inject(
    "/api/search?type=song&q=retry%20proof&language=en&country=US",
  );
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().items.length, 2);
  assert.equal(calls, 2);
});

test("the batch route resolves a locale group with one upstream search", async () => {
  let calls = 0;
  useClient(() => {
    calls += 1;
    return searchPayload();
  });

  const res = await fastify.inject({
    method: "POST",
    url: "/api/covers",
    payload: {
      items: [
        { id: "one", q: "batch first", language: "en", country: "US" },
        { id: "two", q: "batch second", language: "en", country: "US" },
      ],
    },
  });

  assert.equal(res.statusCode, 200);
  const covers = res.json().covers as { id: string; thumbnail: string | null }[];
  assert.equal(covers.length, 2);
  assert.ok(covers[0]!.thumbnail, "first item should get artwork");
  assert.ok(covers[1]!.thumbnail, "second item should get artwork");
  assert.notEqual(covers[0]!.thumbnail, covers[1]!.thumbnail, "items share a search but not the same image");
  assert.equal(calls, 1, "one locale means one upstream search");
});

