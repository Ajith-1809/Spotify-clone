import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

import { lookupBatchedCover, planCoverBatch, requestCoverBatch } from "./coverBatch";

// The batch registry is only active in a browser; this stub stands in for it.
// planCoverBatch checks for it when it is called, not when the module loads.
(globalThis as { window?: unknown }).window ??= {};

type Playlist = import("./playlists").Playlist;

const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

function card(id: string): Playlist {
  return { id, query: `query ${id}`, language: "en", country: "US" } as unknown as Playlist;
}

/** Answers a cover request from its body, so each card gets its own image. */
function answeringFetch(prefix: string, onCall: () => void): typeof fetch {
  return (async (_url: unknown, init: unknown) => {
    onCall();
    const body = JSON.parse(String((init as RequestInit).body)) as { items: { id: string }[] };
    return {
      ok: true,
      json: async () => ({
        covers: body.items.map((item) => ({ id: item.id, thumbnail: `${prefix}${item.id}` })),
      }),
    } as unknown as Response;
  }) as typeof fetch;
}

test("a batch that fails once retries and still fills its cards", async () => {
  const ids = ["retry-one", "retry-two"];
  let calls = 0;
  const ok = answeringFetch("https://img/", () => {
    calls += 1;
  });
  globalThis.fetch = (async (url: unknown, init: unknown) => {
    if (calls === 0) {
      calls += 1;
      throw new TypeError("network down");
    }
    return ok(url as string, init as RequestInit);
  }) as typeof fetch;

  const cards = ids.map(card);
  planCoverBatch(cards);
  requestCoverBatch(cards);

  assert.equal(await lookupBatchedCover(ids[0]!), "https://img/retry-one");
  assert.equal(await lookupBatchedCover(ids[1]!), "https://img/retry-two");
  assert.equal(calls, 2, "one failed attempt, then one retry");

  // A card that asks again after success joins the finished batch, not a new one.
  requestCoverBatch(cards);
  assert.equal(calls, 2);
});

test("a batch that fails every attempt clears its ids so the cards recover", async () => {
  const ids = ["fail-one", "fail-two"];
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    throw new TypeError("network down");
  }) as typeof fetch;

  const cards = ids.map(card);
  requestCoverBatch(cards);

  await assert.rejects(lookupBatchedCover(ids[0]!));
  assert.equal(calls, 3, "the batch is tried three times, then it gives up");

  // The ids are cleared, so lookupBatchedCover reports "no batch owns this card".
  // That is what lets useCover fetch the cover itself instead of waiting forever.
  assert.equal(await lookupBatchedCover(ids[0]!), undefined);
  assert.equal(await lookupBatchedCover(ids[1]!), undefined);

  // A later shelf render can batch the same cards again, and this time it works.
  globalThis.fetch = answeringFetch("https://img/", () => {
    calls += 1;
  });
  requestCoverBatch(cards);

  assert.equal(await lookupBatchedCover(ids[0]!), "https://img/fail-one");
  assert.equal(await lookupBatchedCover(ids[1]!), "https://img/fail-two");
  assert.equal(calls, 4, "the cleared ids were sent once more");
});
