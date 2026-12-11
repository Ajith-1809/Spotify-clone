import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readArtworkCache, writeArtworkCache } from "./artworkCache.ts";

/**
 * Album and artist artwork is addressed by an id the proxy has to resolve after
 * a restart, so the id-to-sources map is kept in a file. These tests hold that
 * file to its contract:
 *  - a written map comes back unchanged
 *  - an expired entry and an entry without sources are dropped
 *  - a missing or corrupt file is an empty map, never a crash
 */

const dir = mkdtempSync(join(tmpdir(), "artwork-cache-"));
const file = (name: string) => join(dir, name);

test("a written map is read back", () => {
  const path = file("round-trip.json");
  const expiresAt = Date.now() + 60_000;
  writeArtworkCache([["abc", { candidates: ["https://images.example/a.jpg"], expiresAt }]], path);

  const entries = readArtworkCache(path);
  assert.deepEqual(entries.get("abc"), { candidates: ["https://images.example/a.jpg"], expiresAt });
});

test("expired and empty entries are dropped", () => {
  const path = file("stale.json");
  writeArtworkCache(
    [
      ["live", { candidates: ["https://images.example/live.jpg"], expiresAt: Date.now() + 60_000 }],
      ["dead", { candidates: ["https://images.example/dead.jpg"], expiresAt: Date.now() - 1 }],
      ["empty", { candidates: [], expiresAt: Date.now() + 60_000 }],
    ],
    path,
  );

  const entries = readArtworkCache(path);
  assert.deepEqual([...entries.keys()], ["live"]);
});

test("a missing file is an empty map", () => {
  assert.equal(readArtworkCache(file("nothing-here.json")).size, 0);
});

test("a corrupt file is an empty map", () => {
  const path = file("corrupt.json");
  writeFileSync(path, "{not json");
  assert.equal(readArtworkCache(path).size, 0);
});
