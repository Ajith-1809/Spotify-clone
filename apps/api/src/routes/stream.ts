import { Readable } from "node:stream";
import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { resolveStreamUrl } from "../providers/stream.ts";

const paramsSchema = z.object({
  videoId: z.string().regex(/^[A-Za-z0-9_-]{6,20}$/),
});

export default async function plugin(fastify: FastifyInstance) {
  // Audio elements issue many range requests; do not throttle them.
  fastify.get("/api/stream/:videoId", { config: { rateLimit: false } }, async (req, reply) => {
    const parsed = paramsSchema.safeParse(req.params);
    if (!parsed.success) {
      return reply.status(400).send({ error: "invalid videoId" });
    }

    const url = await resolveStreamUrl(parsed.data.videoId);
    if (!url) {
      return reply.status(502).send({ error: "stream unavailable" });
    }

    const range = req.headers.range;
    let upstream: Response;
    try {
      upstream = await fetch(url, {
        headers: range ? { range } : undefined,
      });
    } catch (error) {
      return reply.status(502).send({ error: `upstream fetch failed: ${String((error as Error)?.message ?? error).slice(0, 120)}` });
    }

    if (!upstream.ok && upstream.status !== 206) {
      return reply.status(502).send({ error: `upstream ${upstream.status}` });
    }
    if (!upstream.body) {
      return reply.status(502).send({ error: "empty upstream body" });
    }

    reply.status(upstream.status);
    for (const header of ["content-type", "content-length", "content-range", "accept-ranges"]) {
      const value = upstream.headers.get(header);
      if (value) reply.header(header, value);
    }
    reply.header("content-type", upstream.headers.get("content-type") ?? "audio/webm");
    reply.header("accept-ranges", upstream.headers.get("accept-ranges") ?? "bytes");
    reply.header("cache-control", "private, max-age=3600");

    return reply.send(Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]));
  });
}
