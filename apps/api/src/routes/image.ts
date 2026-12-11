import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { knownCandidates, trackThumbnailCandidates } from "../lib/thumbnails.ts";

const IMAGE_TTL_MS = 60 * 60 * 1000;
const MISS_TTL_MS = 60 * 1000;
// The browser may keep a cover, but not for long: when a cover goes away the
// proxy starts to answer 404, and a hard-cached image would keep the old picture
// (or a blank tile) on screen. Five minutes is short enough for the page to ask
// again and swap in the letter, and long enough to skip repeat downloads.
const HIT_CACHE_CONTROL = "public, max-age=300, must-revalidate";
// A miss is never cached: the next load must be able to get the cover if it is
// back, and a remembered 404 would keep the letter on a track that has artwork.
const MISS_CACHE_CONTROL = "no-store";
const MAX_IMAGES = 200;
// One oversized image must not be buffered, and the cache as a whole is bounded
// by bytes as well as entries: 200 x an allowed 5 MB would be a gigabyte.
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_CACHE_BYTES = 16 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 6000;

interface StoredImage {
  body: Buffer;
  contentType: string;
  expiresAt: number;
}

const images = new Map<string, StoredImage>();
// Requests for the same id while its download is in progress share that download.
const inFlight = new Map<string, Promise<StoredImage>>();
let cachedBytes = 0;

// Cover artwork arrives as an id the cover route handed out; track artwork is
// addressed by its video id, whose thumbnail URLs are derivable.
const querySchema = z.union([
  z.object({ id: z.string().min(4).max(64) }),
  z.object({ track: z.string().min(6).max(20).regex(/^[A-Za-z0-9_-]+$/) }),
]);

/**
 * The CDN sometimes answers 200 with an HTML error page (Chrome then blocks it
 * as ORB), so the content type and the bytes themselves both have to look like
 * an image before anything is served.
 */
function imageContentType(bytes: Buffer): string | null {
  const ascii = (start: number, end: number) => bytes.toString("ascii", start, end);

  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length > 8 && bytes[0] === 0x89 && ascii(1, 4) === "PNG") return "image/png";
  if (bytes.length > 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (bytes.length > 6 && ascii(0, 3) === "GIF") return "image/gif";
  return null;
}

/** Read a body, aborting as soon as it passes the limit instead of buffering it. */
async function readCapped(response: Response, limit: number): Promise<Buffer | null> {
  if (!response.body) return null;

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      total += value.byteLength;
      if (total > limit) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }

  return Buffer.concat(chunks, total);
}

async function download(url: string): Promise<StoredImage | null> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;

  try {
    const response = await fetch(parsed, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { accept: "image/*", "user-agent": "Mozilla/5.0 (compatible; spotify-clone image proxy)" },
      redirect: "follow",
    });
    if (!response.ok) return null;

    const declared = response.headers.get("content-type") ?? "";
    if (declared && !declared.startsWith("image/")) return null;

    // Refuse a declared oversize body before reading any of it.
    const declaredLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(declaredLength) && declaredLength > MAX_IMAGE_BYTES) return null;

    const body = await readCapped(response, MAX_IMAGE_BYTES);
    if (!body || body.length === 0) return null;

    const contentType = imageContentType(body);
    return contentType ? { body, contentType, expiresAt: Date.now() + IMAGE_TTL_MS } : null;
  } catch {
    return null;
  }
}

/**
 * Resolve one id, reusing an in-progress download for it. A home page can show
 * the same artwork in several cards at once; without this each of them would
 * hit the CDN separately while the first is still fetching.
 */
function loadImage(key: string, candidates: string[]): Promise<StoredImage> {
  const existing = inFlight.get(key);
  if (existing) return existing;

  const pending = (async (): Promise<StoredImage> => {
    for (const candidate of candidates) {
      const image = await download(candidate);
      if (image) return image;
    }
    // Remember the dead end briefly so a broken cover is not re-fetched by every
    // card that shows it; the client renders its own placeholder in the meantime.
    return { body: Buffer.alloc(0), contentType: "image/jpeg", expiresAt: Date.now() + MISS_TTL_MS };
  })();

  const tracked = pending.then(
    (image) => {
      inFlight.delete(key);
      store(key, image);
      return image;
    },
    (error) => {
      inFlight.delete(key);
      throw error;
    },
  );

  inFlight.set(key, tracked);
  return tracked;
}

function store(id: string, image: StoredImage): void {
  const previous = images.get(id);
  if (previous) cachedBytes -= previous.body.length;
  images.delete(id);
  images.set(id, image);
  cachedBytes += image.body.length;

  while (images.size > MAX_IMAGES || cachedBytes > MAX_CACHE_BYTES) {
    const oldest = images.keys().next().value;
    if (oldest === undefined) break;

    const evicted = images.get(oldest);
    images.delete(oldest);
    if (evicted) cachedBytes -= evicted.body.length;
  }
}

/**
 * Starts the downloads for a set of track ids before the browser asks for them,
 * so the rows on a long page are cache hits instead of one request each. The
 * browser opens only six connections per host, which is what makes a 100-row
 * page fill in slowly; this runs on the server, where that limit does not apply.
 *
 * It runs in the background and is safe to call again: a download already in
 * flight is shared, and a request that fails is left to the browser to retry.
 */
const WARM_CONCURRENCY = 6;

export function warmTrackImages(trackIds: string[], limit = 120): void {
  const ids = [...new Set(trackIds)].slice(0, limit);
  const queue = ids.filter((id) => {
    const cached = images.get(`track:${id}`);
    return !cached || cached.expiresAt <= Date.now();
  });
  if (queue.length === 0) return;

  const run = async (): Promise<void> => {
    for (let i = 0; i < queue.length; i += WARM_CONCURRENCY) {
      const batch = queue.slice(i, i + WARM_CONCURRENCY);
      await Promise.allSettled(
        batch.map((id) => loadImage(`track:${id}`, trackThumbnailCandidates(id))),
      );
    }
  };

  // Let the response go out first; the page needs the ids before it can show rows.
  setTimeout(() => void run(), 0);
}

/**
 * Same-origin-on-the-API image endpoint. The client never sends a URL, only the
 * id the cover route handed out, so this cannot be used to fetch arbitrary
 * hosts. Candidates are tried in order: a dead or throttled first result falls
 * through to the next one, and the successful bytes are cached under the stable
 * URL so later requests (and the browser) reuse them.
 */
export default async function plugin(fastify: FastifyInstance) {
  fastify.get("/api/image", { config: { rateLimit: false } }, async (req, reply) => {
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply.status(400).header("cache-control", MISS_CACHE_CONTROL).send({ error: "invalid id" });
    }

    const key = "id" in parsed.data ? parsed.data.id : `track:${parsed.data.track}`;
    const cached = images.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      if (cached.body.length === 0) {
        return reply.status(404).header("cache-control", MISS_CACHE_CONTROL).send({ error: "no image available" });
      }
      return reply
        .header("cache-control", HIT_CACHE_CONTROL)
        .header("x-image-cache", "hit")
        .type(cached.contentType)
        .send(cached.body);
    }

    const candidates =
      "id" in parsed.data ? knownCandidates(parsed.data.id) ?? [] : trackThumbnailCandidates(parsed.data.track);

    let image: StoredImage;
    try {
      image = await loadImage(key, candidates);
    } catch {
      return reply.status(502).header("cache-control", MISS_CACHE_CONTROL).send({ error: "image fetch failed" });
    }

    if (image.body.length === 0) {
      return reply.status(404).header("cache-control", MISS_CACHE_CONTROL).send({ error: "no image available" });
    }

    return reply
      .header("cache-control", HIT_CACHE_CONTROL)
      .header("x-image-cache", "miss")
      .type(image.contentType)
      .send(image.body);
  });
}
