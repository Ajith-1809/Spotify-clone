import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);

const TTL_MS = 30 * 60 * 1000;

interface Cached {
  url: string;
  expiresAt: number;
}

const cache = new Map<string, Cached>();
const inFlight = new Map<string, Promise<string | null>>();

function ytdlpBinary(): string {
  if (process.env.YTDLP_PATH) return process.env.YTDLP_PATH;
  const candidates = [
    new URL("../../.venv/Scripts/yt-dlp.exe", import.meta.url),
    new URL("../../.venv/bin/yt-dlp", import.meta.url),
  ];
  for (const candidate of candidates) {
    const path = fileURLToPath(candidate);
    if (existsSync(path)) return path;
  }
  return "yt-dlp";
}

async function resolve(videoId: string): Promise<string | null> {
  try {
    const { stdout } = await run(
      ytdlpBinary(),
      [
        "-f",
        "bestaudio",
        "-g",
        "--no-warnings",
        "--no-playlist",
        "--no-cache-dir",
        `https://www.youtube.com/watch?v=${videoId}`,
      ],
      { timeout: 30_000, maxBuffer: 4 * 1024 * 1024 },
    );
    const url = stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.startsWith("http"));
    return url ?? null;
  } catch (error) {
    const failure = error as Error & { stderr?: string };
    const detail = String(failure?.stderr || failure?.message || error)
      .replace(/\s+/g, " ")
      .slice(0, 400);
    console.error(`[stream] yt-dlp failed for ${videoId}: ${detail}`);
    return null;
  }
}

export async function resolveStreamUrl(videoId: string): Promise<string | null> {
  const cached = cache.get(videoId);
  if (cached && cached.expiresAt > Date.now()) return cached.url;

  const pending = inFlight.get(videoId);
  if (pending) return pending;

  const promise = resolve(videoId)
    .then((url) => {
      if (url) cache.set(videoId, { url, expiresAt: Date.now() + TTL_MS });
      return url;
    })
    .finally(() => inFlight.delete(videoId));

  inFlight.set(videoId, promise);
  return promise;
}
