import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import relatedRoutes from "./related.ts";
import { setYTMusicClientFactory } from "../providers/ytmusic.ts";

/**
 * Autoplay calls /api/related when the queue ends. These tests hold the route
 * to its contract with a fake Innertube client:
 *  - half the answer comes from the last artist, half from the country's trends
 *  - the current track and the ids already in the queue never come back
 *  - each half costs one upstream search
 */

interface FakeItem {
  videoId: string;
  title: string;
  artist: string;
}

function listItem({ videoId, title, artist }: FakeItem) {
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
                { text: "Album" },
                { text: "•" },
                { text: "3:10" },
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

function payload(items: FakeItem[]) {
  return { success: true, data: { contents: { rows: items.map(listItem) } } };
}

function fakeClient(execute: (endpoint: string, options: { query: string }) => unknown) {
  return { session: { actions: { execute } } } as never;
}

let fastify: FastifyInstance;

beforeEach(async () => {
  fastify = Fastify({ logger: false });
  await fastify.register(relatedRoutes);
  await fastify.ready();
});

afterEach(async () => {
  setYTMusicClientFactory(null);
  await fastify.close();
});

const NEAR: FakeItem[] = [
  { videoId: "near0000001", title: "Near One", artist: "Artist Test" },
  { videoId: "near0000002", title: "Near Two", artist: "Artist Test" },
  { videoId: "near0000003", title: "Near Three", artist: "Artist Test" },
  { videoId: "near0000004", title: "Near Four", artist: "Artist Test" },
  { videoId: "near0000005", title: "Near Five", artist: "Artist Test" },
];

const TREND: FakeItem[] = [
  { videoId: "trend000001", title: "Trend One", artist: "Local Act" },
  { videoId: "trend000002", title: "Trend Two", artist: "Local Act" },
  { videoId: "trend000003", title: "Trend Three", artist: "Local Act" },
  { videoId: "trend000004", title: "Trend Four", artist: "Local Act" },
  { videoId: "trend000005", title: "Trend Five", artist: "Local Act" },
];

test("half the answer is near the artist, half is the country's trends", async () => {
  const queries: string[] = [];
  setYTMusicClientFactory(async () =>
    fakeClient((_endpoint, options) => {
      queries.push(options.query);
      if (options.query === "Near Artist Test") return payload(NEAR);
      if (options.query === "bollywood hits") return payload(TREND);
      throw new Error(`unexpected query: ${options.query}`);
    }),
  );

  // India's first chart is "bollywood hits" in the catalogue.
  const res = await fastify.inject(
    "/api/related?artist=Near%20Artist%20Test&country=IN&limit=8",
  );
  assert.equal(res.statusCode, 200);

  const items = res.json().items as { id: string; thumbnail: string }[];
  assert.equal(queries.length, 2, "one upstream search per half");
  assert.deepEqual(queries, ["Near Artist Test", "bollywood hits"]);
  assert.equal(items.length, 8);

  const near = items.slice(0, 4).map((item) => item.id);
  const trend = items.slice(4).map((item) => item.id);
  assert.ok(
    near.every((id) => id.startsWith("near")),
    "the first half comes from the artist search",
  );
  assert.ok(
    trend.every((id) => id.startsWith("trend")),
    "the second half comes from the country's trends",
  );
  assert.equal(new Set(items.map((item) => item.id)).size, items.length, "no repeats");
  assert.ok(
    items.every((item) => item.thumbnail.includes("/api/image?track=")),
    "artwork goes through the image proxy",
  );
});

test("the current track and queue ids are left out of the answer", async () => {
  setYTMusicClientFactory(async () =>
    fakeClient((_endpoint, options) => {
      if (options.query === "Near Artist Test Two") return payload(NEAR);
      if (options.query === "latin songs") return payload(TREND);
      throw new Error(`unexpected query: ${options.query}`);
    }),
  );

  // Mexico's first chart is "latin songs" in the catalogue.
  const res = await fastify.inject(
    "/api/related?artist=Near%20Artist%20Test%20Two&country=MX&limit=8" +
      "&track=near0000001&exclude=near0000002,trend000002",
  );
  assert.equal(res.statusCode, 200);

  const ids = (res.json().items as { id: string }[]).map((item) => item.id);
  // The dropped ids are not refilled from another source, and nothing repeats.
  assert.deepEqual(ids, [
    "near0000003",
    "near0000004",
    "near0000005",
    "trend000001",
    "trend000003",
    "trend000004",
    "trend000005",
  ]);
  assert.equal(new Set(ids).size, ids.length, "no repeats");
});
