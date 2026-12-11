export interface Artist {
  id: string;
  name: string;
  thumbnail: string;
  followers?: number;

}

export interface Album {
  id: string;
  title: string;
  artists: Artist[];
  thumbnail: string;
  releaseYear?: number;
  trackCount: number;
  explicit: boolean;
}

export interface Track {
  id: string;
  title: string;
  artists: Artist[];
  album: Album | null;
  durationSec: number;
  thumbnail: string;
  explicit: boolean;

}

export interface SearchResult<T> {
  items: T[];
  hasMore: boolean;
}

export interface SearchOptions {
  language?: string;
  country?: string;
  decade?: "90s" | "2010s";
  /** Language-labelled playlists keep only tracks written in this script. */
  script?: "vi" | "zh" | "th" | "tl";
}

/** Everything the search page shows, from a single API call. */
export interface CombinedSearch {
  songs: Track[];
  albums: Album[];
  artists: Artist[];
  videos: Track[];
}

import { apiBase, ensureApiBase } from "./apiBase";

async function request<T>(path: string): Promise<T> {
  await ensureApiBase();
  const res = await fetch(`${apiBase()}${path}`);
  if (!res.ok) {
    const body = await res.text();
    // Surface the API's human-readable message instead of raw JSON.
    let detail = body.slice(0, 200);
    try {
      const parsed = JSON.parse(body) as { error?: unknown };
      if (typeof parsed?.error === "string" && parsed.error) detail = parsed.error;
    } catch {
      // Not JSON: keep the text as-is.
    }
    throw new Error(`API ${res.status}: ${detail}`);
  }
  return (await res.json()) as T;
}

export interface CoverRequestItem {
  id: string;
  q: string;
  language: string;
  country: string;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  await ensureApiBase();
  const res = await fetch(`${apiBase()}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`API ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

export const api = {
  search: (q: string | string[], opts: SearchOptions = {}) => {
    const params = new URLSearchParams({ type: "song" });
    for (const query of Array.isArray(q) ? q : [q]) params.append("q", query);
    if (opts.language) params.set("language", opts.language);
    if (opts.country) params.set("country", opts.country);
    if (opts.decade) params.set("decade", opts.decade);
    if (opts.script) params.set("script", opts.script);
    return request<SearchResult<Track>>(`/api/search?${params.toString()}`);
  },
  cover: (q: string, opts: SearchOptions = {}) => {
    const params = new URLSearchParams({ q });
    if (opts.language) params.set("language", opts.language);
    if (opts.country) params.set("country", opts.country);
    return request<{ thumbnail: string | null }>(`/api/cover?${params.toString()}`);
  },
  covers: (items: CoverRequestItem[]) =>
    post<{ covers: { id: string; thumbnail: string | null }[] }>("/api/covers", { items }),
  /** Songs like a track, mixed with trends in the chosen country and language (autoplay). */
  related: (opts: {
    trackId: string;
    artist: string;
    country: string;
    language?: string;
    exclude?: string[];
    limit?: number;
  }) => {
    const params = new URLSearchParams({ artist: opts.artist, country: opts.country });
    if (opts.language) params.set("language", opts.language);
    if (opts.trackId) params.set("track", opts.trackId);
    if (opts.exclude?.length) params.set("exclude", opts.exclude.slice(-100).join(","));
    if (opts.limit) params.set("limit", String(opts.limit));
    return request<{ items: Track[] }>(`/api/related?${params.toString()}`);
  },
  suggestions: (q: string) =>
    request<{ suggestions: string[] }>(`/api/suggestions?q=${encodeURIComponent(q)}`),
  artist: (id: string) => {
    const params = new URLSearchParams({ id });
    return request<{
      artist: Artist;
      items: Track[];
      topSongs?: Track[];
      albums?: Album[];
      videos?: Track[];
    }>(`/api/artist?${params.toString()}`);
  },
  searchAll: (q: string, opts: SearchOptions = {}) => {
    const params = new URLSearchParams({ q, type: "all" });
    if (opts.language) params.set("language", opts.language);
    if (opts.country) params.set("country", opts.country);
    return request<CombinedSearch>(`/api/search?${params.toString()}`);
  },
};
