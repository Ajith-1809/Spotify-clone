import { apiBase } from "./apiBase";

function apiOrigin(): string | null {
  try {
    return new URL(apiBase()).origin;
  } catch {
    return null;
  }
}

/**
 * A thumbnail URL may arrive from an older saved entry or from a field the API
 * has not rewritten yet. The page must never ask another host for artwork, so
 * anything that is not on our own API origin is dropped and the caller shows
 * its placeholder instead. The URL is resolved against the API base, because a
 * relative address is the API's too.
 */
export function safeArtwork(src: string | null | undefined): string | null {
  if (!src) return null;

  const origin = apiOrigin();
  if (!origin) return null;

  try {
    const url = new URL(src, apiBase());
    return url.origin === origin ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Artwork for a track, always through the API image proxy: the server keeps the
 * catalogue's own image addresses, and the video id is the only handle that
 * reaches the browser.
 */
export function trackArtwork(id: string): string {
  return `${apiBase()}/api/image?track=${encodeURIComponent(id)}`;
}
