import YouTube from "youtubei.js";
import type { Track, Album, Artist } from "@spotify-clone/types";
import { filterOriginal } from "../lib/trackFilter.ts";

const log = (...args: unknown[]) => console.error("[ytmusic]", ...args);

const SEARCH_TTL_MS = 5 * 60 * 1000;
// Expired entries are kept a while longer and used only when a refresh fails, so
// an upstream outage or API change shows the last known tracks instead of an
// empty page. Fresh requests still go upstream, so content keeps updating.
const STALE_TTL_MS = 24 * 60 * 60 * 1000;
interface CacheEntry {
  value: unknown;
  expiresAt: number;
  staleUntil: number;
  /** Refetches this entry; set by whoever wrote it. */
  revalidate?: () => Promise<void>;
}

const searchCache = new Map<string, CacheEntry>();
const revalidating = new Set<string>();

function readSearchCache<T>(key: string): { items: T[]; hasMore: boolean } | null {
  return readSearchValue<{ items: T[]; hasMore: boolean }>(key);
}

/**
 * Fresh values are returned as-is. An expired entry that can refresh itself is
 * returned immediately and refreshed in the background, so a request after the
 * TTL never waits on the provider. Entries without a refresher block once and
 * are replaced by the caller.
 */
function readSearchValue<T>(key: string): T | null {
  const entry = searchCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    if (entry.staleUntil <= Date.now()) {
      searchCache.delete(key);
      return null;
    }
    if (!entry.revalidate) return null;
    revalidateInBackground(key, entry.revalidate);
    return entry.value as T;
  }
  return entry.value as T;
}

function revalidateInBackground(key: string, revalidate: () => Promise<void>): void {
  if (revalidating.has(key)) return;
  revalidating.add(key);
  void revalidate()
    .catch((error) =>
      log("revalidation failed", String((error as Error)?.message ?? error).slice(0, 120)),
    )
    .finally(() => revalidating.delete(key));
}

/** Last known value for a key, regardless of freshness (bounded by STALE_TTL_MS). */
function readStaleSearchValue<T>(key: string): T | null {
  const entry = searchCache.get(key);
  if (!entry) return null;
  if (entry.staleUntil <= Date.now()) {
    searchCache.delete(key);
    return null;
  }
  return entry.value as T;
}

function writeSearchCache(key: string, value: unknown, revalidate?: () => Promise<void>): void {
  const now = Date.now();
  if (searchCache.size >= 200) {
    const oldest = searchCache.keys().next().value;
    if (oldest !== undefined) searchCache.delete(oldest);
  }
  searchCache.delete(key);
  searchCache.set(key, {
    value,
    expiresAt: now + SEARCH_TTL_MS,
    staleUntil: now + STALE_TTL_MS,
    revalidate,
  });
}

type Client = Awaited<ReturnType<typeof YouTube.create>>;

let clientPromise: Promise<Client> | null = null;

const defaultClientFactory = () => YouTube.create({ lang: "en", generate_session_locally: true });
let clientFactory: () => Promise<Client> = defaultClientFactory;

/** One shared client per process: creating an Innertube session costs 300-800ms. */
export async function createYTMusicClient(): Promise<Client> {
  if (!clientPromise) {
    clientPromise = clientFactory();
    clientPromise.catch(() => {
      clientPromise = null;
    });
  }
  return clientPromise;
}

/**
 * Test-only seam: replace how the shared session is created so the outage and
 * cold-start paths can be exercised without the network. Pass null to restore.
 */
export function setYTMusicClientFactory(factory: (() => Promise<Client>) | null): void {
  clientFactory = factory ?? defaultClientFactory;
  clientPromise = null;
}

/**
 * Drops the shared session so the next call builds a new one. An expired or
 * rejected Innertube session otherwise fails every request until the process is
 * restarted, which is exactly what happens when the provider changes under us.
 */
export function resetYTMusicClient(reason = "provider error"): void {
  if (!clientPromise) return;
  clientPromise = null;
  log("rebuilding client:", reason.slice(0, 120));
}

/** Runs one provider call, rebuilding the client and retrying once if it fails. */
async function callProvider<T>(client: Client, fn: (client: Client) => Promise<T>): Promise<T> {
  try {
    return await fn(client);
  } catch (error) {
    log("provider call failed", String((error as Error)?.message ?? error).slice(0, 120));
    resetYTMusicClient(String((error as Error)?.message ?? error));
    const retryClient = await createYTMusicClient();
    return fn(retryClient);
  }
}


export interface SearchOptions {
  limit?: number;
  language?: string;
  country?: string;
  /** Bypass the cache and do not store the result (used to retry a bad slice). */
  fresh?: boolean;
}

const COUNT_RE = /^\d[\d.,]*\s*[KMGB]?\s*(views?|plays?|monthly audience|listeners?|songs?|tracks?)$/i;
const DURATION_RE = /^(?:\d+:)?\d{1,2}:\d{2}$/;
const YEAR_RE = /^(19|20)\d{2}$/;

function runsOf(item: any, index: number): string[] {
  const runs = item?.flexColumns?.[index]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs;
  return Array.isArray(runs) ? runs.map((r: any) => String(r?.text ?? "").trim()) : [];
}

/** Split a subtitle column into bullet-separated segments. */
function splitGroups(runs: string[]): string[] {
  const groups: string[][] = [[]];
  for (const run of runs) {
    if (run === "•" || run === "·") groups.push([]);
    else groups[groups.length - 1].push(run);
  }
  return groups.map((g) => g.join("").replace(/\s+/g, " ").trim()).filter(Boolean);
}

function parseDuration(text: string): number {
  if (!DURATION_RE.test(text)) return 0;
  const parts = text.split(":").map(Number);
  return parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
}

function isCount(text: string): boolean {
  return COUNT_RE.test(text);
}

function toArtists(text: string): Artist[] {
  if (!text) return [];
  return text
    .split(/\s*(?:,|&|\bfeat\.?\b|\bft\.?\b|\bwith\b)\s*/i)
    .map((name) => name.trim())
    .filter((name) => name.length > 0)
    .map((name) => ({ id: "", name, thumbnail: "" }));
}

function normalizeTrackFromYouTubeItem(item: any): Track | null {
  if (!item) return null;

  const title = runsOf(item, 0)[0] ?? "";
  if (!title) return null;

  const videoId = item.playlistItemData?.videoId ?? "";
  if (!videoId || videoId.length < 6) return null;

  // With the songs filter the subtitle is "Artists • Album • Duration".
  // Uploads look like "Channel • Views • Duration".
  const groups = [1, 2].flatMap((column) => splitGroups(runsOf(item, column)));

  let durationSec = 0;
  let albumTitle = "";
  const artists: Artist[] = [];

  for (const group of groups) {
    const seconds = parseDuration(group);
    if (seconds > 0) {
      if (!durationSec) durationSec = seconds;
      continue;
    }
    if (isCount(group) || YEAR_RE.test(group)) continue;
    if (!artists.length) {
      const names = toArtists(group);
      if (names.length) {
        artists.push(...names);
        continue;
      }
    }
    if (!albumTitle && group !== title) albumTitle = group;
  }

  let thumbnail = "";
  const thumbs = item.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails;
  if (Array.isArray(thumbs) && thumbs.length) {
    thumbnail = String(thumbs[thumbs.length - 1]?.url ?? "");
  }

  return {
    id: String(videoId),
    title,
    artists,
    album: albumTitle
      ? { id: "", title: albumTitle, artists: [], thumbnail, trackCount: 0, explicit: false }
      : null,
    durationSec,
    thumbnail,
    explicit: false,
  };
}

// ---- search ----
// YouTube Music filter chips: results come from the music catalog (official
// releases) instead of whatever YouTube uploads happen to match the words.
const SEARCH_FILTER_PARAMS = {
  songs: "EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D",
  albums: "EgWKAQIYAWoKEAkQBRAKEAMQBA%3D%3D",
  artists: "EgWKAQIgAWoKEAkQBRAKEAMQBA%3D%3D",
} as const;

/** Direct innerTube search, bypassing the youtubei.js response parsers. */
async function rawSearch(
  client: Client,
  query: string,
  params: string | undefined,
  hl: string,
  gl: string,
  max: number,
): Promise<any[]> {
  const response = await client.session.actions.execute("/search", {
    query,
    client: "YTMUSIC",
    hl,
    gl,
    ...(params ? { params } : {}),
  });

  if (!response?.success || !response?.data) {
    // Thrown so the caller can rebuild the session and retry once; a plain
    // empty list would be cached as "no results" and hide the failure.
    throw new Error("search failed: no success or data");
  }

  const collected: any[] = [];
  const seen = new Set<string>();

  const visit = (node: any) => {
    if (!node || typeof node !== "object" || collected.length >= max) return;
    if (node.musicResponsiveListItemRenderer) {
      const item = node.musicResponsiveListItemRenderer;
      const id = item.playlistItemData?.videoId ?? item?.navigationEndpoint?.browseEndpoint?.browseId;
      if (id && !seen.has(id)) {
        seen.add(id);
        collected.push(item);
      }
      return;
    }
    for (const key of Object.keys(node)) visit(node[key]);
  };

  visit(response.data?.contents ?? response.data);
  return collected;
}

function largestThumbnail(item: any): string {
  const thumbs = item?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails;
  return Array.isArray(thumbs) && thumbs.length ? String(thumbs[thumbs.length - 1]?.url ?? "") : "";
}

function normalizeAlbum(item: any): Album | null {
  const title = runsOf(item, 0)[0] ?? "";
  const browseId = String(item?.navigationEndpoint?.browseEndpoint?.browseId ?? "");
  if (!title || !browseId) return null;

  // Subtitle is "Album • Artist • Year".
  const groups = splitGroups(runsOf(item, 1)).filter((group) => group !== "Album");
  const yearText = groups.find((group) => YEAR_RE.test(group));
  const artistText = groups.find((group) => !YEAR_RE.test(group) && !isCount(group)) ?? "";

  return {
    id: browseId,
    title,
    artists: toArtists(artistText),
    thumbnail: largestThumbnail(item),
    releaseYear: yearText ? Number(yearText) : undefined,
    trackCount: 0,
    explicit: false,
  };
}

function normalizeArtist(item: any): Artist | null {
  const name = runsOf(item, 0)[0] ?? "";
  const browseId = String(item?.navigationEndpoint?.browseEndpoint?.browseId ?? "");
  if (!name || !browseId) return null;

  // Subtitle is "Artist • 652M monthly audience".
  const subtitle = splitGroups(runsOf(item, 1)).find((group) => group !== "Artist") ?? "";
  const audience = /^([\d.]+)\s*([KMB])?/i.exec(subtitle);
  const scale = audience?.[2] ? { K: 1e3, M: 1e6, B: 1e9 }[audience[2].toUpperCase()] ?? 1 : 1;
  const followers = audience && Number.isFinite(Number(audience[1])) ? Math.round(Number(audience[1]) * scale) : undefined;

  return {
    id: browseId,
    name,
    thumbnail: largestThumbnail(item),
    followers,
  };
}

export interface CombinedSearch {
  songs: Track[];
  albums: Album[];
  artists: Artist[];
  videos: Track[];
}

const combinedInflight = new Map<string, Promise<CombinedSearch>>();

/**
 * Everything one search page needs, from a single client request: songs, albums
 * and artists. Each set still comes from its own catalog filter on the source
 * (the unfiltered mixed result has no artist/album metadata on its song rows and
 * only a handful of albums), so the three run concurrently here, share one
 * combined cache entry, and identical in-flight queries share one promise.
 */
export async function searchAll(
  client: Client,
  query: string,
  options: SearchOptions = {},
): Promise<CombinedSearch> {
  const hl = options.language || "en";
  const gl = options.country || "US";
  const cacheKey = `all|${query.trim().toLowerCase()}|${hl}|${gl}`;

  const revalidate = async () => {
    const freshClient = await createYTMusicClient();
    await searchAll(freshClient, query, { ...options, fresh: true });
  };

  if (!options.fresh) {
    const cached = readSearchValue<CombinedSearch>(cacheKey);
    if (cached) return cached;
  }

  const pending = combinedInflight.get(cacheKey);
  if (pending) return pending;

  const request = (async () => {
    const [songResult, albumResult, artistResult, videoResult] = await Promise.all([
      searchTracks(client, query, options),
      searchAlbums(client, query, options),
      searchArtists(client, query, options),
      searchVideos(client, query, options),
    ]);

    const value: CombinedSearch = {
      songs: songResult.items,
      albums: albumResult.items.slice(0, 12),
      artists: artistResult.items.slice(0, 8),
      videos: videoResult.items.slice(0, 12),
    };
    if (!value.songs.length && !value.albums.length && !value.artists.length) {
      const stale = readStaleSearchValue<CombinedSearch>(cacheKey);
      if (stale) return stale;
    }
    writeSearchCache(cacheKey, value, revalidate);
    return value;
  })().finally(() => combinedInflight.delete(cacheKey));

  combinedInflight.set(cacheKey, request);
  return request;
}

/** Albums from the YouTube Music catalog for a title or artist name. */
export const DECADE_RANGES: Record<string, { from: number; to: number }> = {
  "90s": { from: 1990, to: 1999 },
  "2010s": { from: 2010, to: 2019 },
};

// Reissues carry the reissue year ("True Blue (2005)", "Spice (25th Anniversary
// Deluxe) 2021"), so years are matched on the bare album title and the earliest
// match is used.
function normalizeAlbumTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[([][^)\]]*[)\]]/g, " ")
    .replace(/\b(deluxe|expanded|edition|remaster|remastered|anniversary|version|reissue|bonus)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const YEAR_TTL_MS = 24 * 60 * 60 * 1000;
const yearCache = new Map<string, { year: number | null; expiresAt: number }>();

function readYear(key: string): number | null | undefined {
  const entry = yearCache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    yearCache.delete(key);
    return undefined;
  }
  return entry.year;
}

function rememberYear(key: string, year: number | null): void {
  yearCache.set(key, { year, expiresAt: Date.now() + YEAR_TTL_MS });
  if (yearCache.size > 2000) {
    const oldest = yearCache.keys().next().value;
    if (oldest !== undefined) yearCache.delete(oldest);
  }
}

/** Release year for a track's album, resolved from the album catalog. */
async function albumYear(
  client: Client,
  albumTitle: string,
  artistName: string,
  hl: string,
  gl: string,
): Promise<{ year: number | null; cached: boolean }> {
  const key = `${normalizeAlbumTitle(albumTitle)}|${artistName.toLowerCase()}`;
  const cached = readYear(key);
  if (cached !== undefined) return { year: cached, cached: true };

  let year: number | null = null;
  try {
    const result = await searchAlbums(client, `${albumTitle} ${artistName}`.trim(), { language: hl, country: gl, limit: 10 });
    const wanted = normalizeAlbumTitle(albumTitle);
    const artist = artistName.toLowerCase();
    const years = result.items
      .filter((album) => {
        if (typeof album.releaseYear !== "number") return false;
        if (normalizeAlbumTitle(album.title) !== wanted) return false;
        // Same title by a different act is a different record.
        const artists = album.artists.map((entry) => entry.name.toLowerCase());
        return !artists.length || artists.some((name) => name.includes(artist) || artist.includes(name));
      })
      .map((album) => album.releaseYear as number);
    year = years.length ? Math.min(...years) : null;
  } catch {
    year = null;
  }

  rememberYear(key, year);
  return { year, cached: false };
}

// Film-soundtrack albums and non-Latin titles are how regional, non-pop tracks
// reach a supposedly English pop list.
const SOUNDTRACK_ALBUM = /original motion picture soundtrack|motion picture soundtrack|bollywood|jhankar/i;
const NON_LATIN =
  /[\u0600-\u06FF\u0900-\u097F\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/;

/**
 * Songs from one decade. The source has no year filter on search, so each
 * candidate's album year is resolved (cached for a day, at most 16 upstream
 * lookups per request) and only in-range tracks are kept.
 */
export async function searchDecadeTracks(
  client: Client,
  queries: string[],
  decade: string,
  options: SearchOptions = {},
): Promise<{ items: Track[]; hasMore: boolean }> {
  const range = DECADE_RANGES[decade];
  const limit = options.limit ?? 15;
  const hl = options.language || "en";
  const gl = options.country || "US";
  if (!range) return { items: [], hasMore: false };

  const wanted = queries.map((query) => query.trim()).filter(Boolean).slice(0, 6);
  if (!wanted.length) return { items: [], hasMore: false };

  const cacheKey = `decade|${decade}|${wanted.join("|").toLowerCase()}|${hl}|${gl}|${limit}`;
  const cachedList = readSearchValue<{ items: Track[] }>(cacheKey);
  if (cachedList) return { items: cachedList.items, hasMore: cachedList.items.length >= limit };

  // One search yields only ~20 rows, too few to fill a decade after year
  // filtering, so several related queries are merged before the year check.
  const { items: merged } = await searchTracksMerged(client, wanted, { ...options, limit: 30, maxItems: 100 });

  const pool = merged
    .filter((track) => {
      const albumTitle = track.album?.title ?? "";
      if (!albumTitle || SOUNDTRACK_ALBUM.test(albumTitle)) return false;
      const text = `${track.title} ${track.artists.map((artist) => artist.name).join(" ")} ${albumTitle}`;
      return !NON_LATIN.test(text);
    })
    .slice(0, 60);

  const kept: Track[] = [];
  const known = new Map<string, number | null>();
  const albumKey = (track: Track) =>
    `${normalizeAlbumTitle(track.album?.title ?? "")}|${(track.artists[0]?.name ?? "").toLowerCase()}`;
  let lookups = 0;

  // Years are resolved a handful at a time: one lookup per album, several in
  // flight, so a cold load stays a few seconds instead of tens of seconds.
  const CHUNK = 6;
  const MAX_LOOKUPS = 48;

  for (let start = 0; start < pool.length && kept.length < limit; start += CHUNK) {
    const chunk = pool.slice(start, start + CHUNK);
    const unresolved = chunk.filter((track) => !known.has(albumKey(track))).slice(0, Math.max(0, MAX_LOOKUPS - lookups));
    const unique = new Map<string, Track>();
    for (const track of unresolved) unique.set(albumKey(track), track);

    await Promise.all(
      [...unique.entries()].map(async ([key, track]) => {
        lookups += 1;
        const result = await albumYear(client, track.album?.title ?? "", track.artists[0]?.name ?? "", hl, gl);
        known.set(key, result.year);
      }),
    );

    for (const track of chunk) {
      if (kept.length >= limit) break;
      const year = known.get(albumKey(track));
      if (year !== undefined && year !== null && year >= range.from && year <= range.to) kept.push(track);
    }
  }

  if (kept.length) {
    writeSearchCache(cacheKey, { items: kept });
  } else {
    const stale = readStaleSearchValue<{ items: Track[] }>(cacheKey);
    if (stale) return { items: stale.items, hasMore: stale.items.length >= limit };
  }
  return { items: kept, hasMore: kept.length >= limit };
}

/**
 * Merges several related queries into one list, deduplicated by track id. Used
 * where a single search yields too few rows to survive the decade year check or
 * the language script guard (one search returns ~20 rows).
 */
export async function searchTracksMerged(
  client: Client,
  queries: string[],
  options: SearchOptions & { maxItems?: number } = {},
): Promise<{ items: Track[]; hasMore: boolean }> {
  const merged = new Map<string, Track>();
  const maxItems = options.maxItems ?? 100;
  let hasMore = false;

  for (const query of queries) {
    const batch = await searchTracks(client, query, options);
    hasMore = hasMore || batch.hasMore;
    for (const track of batch.items) {
      if (!merged.has(track.id)) merged.set(track.id, track);
    }
    if (merged.size >= maxItems) break;
  }

  const items = [...merged.values()].slice(0, maxItems);
  return { items, hasMore: hasMore || merged.size > items.length };
}

export async function searchAlbums(
  client: Client,
  query: string,
  options: SearchOptions = {},
): Promise<{ items: Album[]; hasMore: boolean }> {
  const limit = options.limit ?? 20;
  const hl = options.language || "en";
  const gl = options.country || "US";
  const cacheKey = `album|${query.trim().toLowerCase()}|${hl}|${gl}|${limit}`;

  const cached = options.fresh ? null : readSearchCache<Album>(cacheKey);
  if (cached) return cached;

  try {
    const raw = await callProvider(client, (c) =>
      rawSearch(c, query, SEARCH_FILTER_PARAMS.albums, hl, gl, limit * 2),
    );
    const albums: Album[] = [];
    for (const item of raw) {
      const album = normalizeAlbum(item);
      if (album && !albums.some((existing) => existing.id === album.id)) albums.push(album);
    }

    const trimmed = albums.slice(0, limit);
    const value = { items: trimmed, hasMore: albums.length > trimmed.length };
    if (!trimmed.length) {
      const stale = readStaleSearchValue<{ items: Album[]; hasMore: boolean }>(cacheKey);
      if (stale) return stale;
    }
    writeSearchCache(cacheKey, value);
    return value;
  } catch (e) {
    log("album search error", (e as Error).message?.slice(0, 120));
    const stale = readStaleSearchValue<{ items: Album[]; hasMore: boolean }>(cacheKey);
    return stale ?? { items: [], hasMore: false };
  }
}

/** Artists from the YouTube Music catalog for a name. */
export async function searchArtists(
  client: Client,
  query: string,
  options: SearchOptions = {},
): Promise<{ items: Artist[]; hasMore: boolean }> {
  const limit = options.limit ?? 12;
  const hl = options.language || "en";
  const gl = options.country || "US";
  const cacheKey = `artist|${query.trim().toLowerCase()}|${hl}|${gl}|${limit}`;

  const cached = options.fresh ? null : readSearchCache<Artist>(cacheKey);
  if (cached) return cached;

  try {
    const raw = await callProvider(client, (c) =>
      rawSearch(c, query, SEARCH_FILTER_PARAMS.artists, hl, gl, limit * 2),
    );
    const artists: Artist[] = [];
    for (const item of raw) {
      const artist = normalizeArtist(item);
      if (artist && !artists.some((existing) => existing.id === artist.id)) artists.push(artist);
    }

    const trimmed = artists.slice(0, limit);
    const value = { items: trimmed, hasMore: artists.length > trimmed.length };
    if (!trimmed.length) {
      const stale = readStaleSearchValue<{ items: Artist[]; hasMore: boolean }>(cacheKey);
      if (stale) return stale;
    }
    writeSearchCache(cacheKey, value);
    return value;
  } catch (e) {
    log("artist search error", (e as Error).message?.slice(0, 120));
    const stale = readStaleSearchValue<{ items: Artist[]; hasMore: boolean }>(cacheKey);
    return stale ?? { items: [], hasMore: false };
  }
}

/** Lowercase words of a text, without accents or punctuation, for word matching. */
function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

/**
 * Rank tiers, best first: 0 the artist name is the query, 1 the title opens
 * with the query, 2 anything else. The artist name holds the channel name on a
 * video row.
 */
function rankOf(track: Track, phrase: string): number {
  if (wordsOf(track.artists[0]?.name ?? "").join(" ") === phrase) return 0;
  return wordsOf(track.title).join(" ").startsWith(phrase) ? 1 : 2;
}

/**
 * A video row belongs to a search only when every query word starts a word in
 * its title or channel. One common word such as "queen" otherwise pulls in any
 * upload that uses it once, whatever the video is about. A longer word also
 * matches its shorter forms, so "queen" keeps "Queens" and "beat" keeps
 * "Beatles".
 */
function usesWholeQuery(track: Track, queryWords: string[]): boolean {
  const words = wordsOf(`${track.title} ${track.artists[0]?.name ?? ""}`);
  return queryWords.every((word) => words.some((candidate) => candidate.startsWith(word)));
}

/** Sorts rows by rank and keeps every row, ties in the provider's order. */
function sortByRank(items: Track[], query: string): Track[] {
  const phrase = wordsOf(query).join(" ");
  if (!phrase) return items;
  return items
    .map((track) => ({ track, rank: rankOf(track, phrase) }))
    .sort((a, b) => a.rank - b.rank)
    .map((entry) => entry.track);
}

/** Videos (official and user) from the YouTube Music catalog for a query. */
export async function searchVideos(
  client: Client,
  query: string,
  options: SearchOptions = {},
): Promise<{ items: Track[]; hasMore: boolean }> {
  const limit = options.limit ?? 20;
  const hl = options.language || "en";
  const gl = options.country || "US";
  const cacheKey = `video|${query.trim().toLowerCase()}|${hl}|${gl}|${limit}`;

  const cached = options.fresh ? null : readSearchCache<Track>(cacheKey);
  if (cached) return cached;

  try {
    const result = await callProvider(client, (c) => c.music.search(query, { type: "video" }));
    const shelf = (result as any)?.videos;
    const items: Track[] = [];
    for (const raw of (shelf?.contents ?? []) as any[]) {
      const title = raw?.title?.text ?? raw?.flex_columns?.[0]?.title?.text ?? "";
      const videoId = raw?.id ?? raw?.flex_columns?.[0]?.title?.runs?.[0]?.endpoint?.payload?.videoId ?? "";
      if (!title || !videoId || videoId.length < 6) continue;
      const authorName = raw?.authors?.[0]?.name ?? raw?.artists?.[0]?.name ?? "";
      const artists = authorName ? [{ id: "", name: authorName, thumbnail: "" }] : [];
      const durationSec =
        typeof raw?.duration?.seconds === "number" ? raw.duration.seconds : parseDuration(raw?.duration?.text ?? "");
      const thumbnailRaw = Array.isArray(raw?.thumbnail?.contents)
        ? raw.thumbnail.contents[raw.thumbnail.contents.length - 1]?.url ?? ""
        : "";
      const track: Track = {
        id: String(videoId),
        title,
        artists: artists.length ? artists : [{ id: "", name: "", thumbnail: "" }],
        album: null,
        durationSec,
        thumbnail: thumbnailRaw,
        explicit: false,
      };
      if (!items.some((existing) => existing.id === track.id)) items.push(track);
    }

    // Videos are the one list that drops rows. With no match the list is empty
    // and the page leaves the section out, so rank the matches.
    const queryWords = wordsOf(query);
    const ranked = sortByRank(
      items.filter((track) => usesWholeQuery(track, queryWords)),
      query,
    );

    const trimmed = ranked.slice(0, limit);
    const value = { items: trimmed, hasMore: ranked.length > trimmed.length };
    if (trimmed.length && !options.fresh) writeSearchCache(cacheKey, value);
    if (!trimmed.length && !options.fresh) {
      const stale = readStaleSearchValue<{ items: Track[]; hasMore: boolean }>(cacheKey);
      if (stale) return stale;
    }
    return value;
  } catch (e) {
    log("video search error", (e as Error).message?.slice(0, 120));
    const stale = options.fresh ? null : readStaleSearchValue<{ items: Track[]; hasMore: boolean }>(cacheKey);
    return stale ?? { items: [], hasMore: false };
  }
}

export async function searchTracks(
  client: Client,
  query: string,
  options: SearchOptions = {},
): Promise<{ items: Track[]; hasMore: boolean }> {
  const limit = options.limit ?? 25;
  const hl = options.language || "en";
  const gl = options.country || "US";
  const cacheKey = `song|${query.trim().toLowerCase()}|${hl}|${gl}|${limit}`;

  // Refetch this entry after it expires, so the stale copy can be served while
  // the provider works in the background.
  const revalidate = async () => {
    const freshClient = await createYTMusicClient();
    const fresh = await searchTracks(freshClient, query, { ...options, fresh: true });
    if (fresh.items.length) writeSearchCache(cacheKey, fresh, revalidate);
  };

  if (!options.fresh) {
    const cachedResult = readSearchCache<Track>(cacheKey);
    if (cachedResult) return cachedResult;
  }

  try {
    // Only retries a request that threw. A throttled source answers with an empty
    // or wrong-language page instead, and that recovery belongs to the caller that
    // can see the merged result (see the script retry in routes/search.ts).
    const fetchRaw = () => {
      // Set COUNT_UPSTREAM=1 to count real provider searches (measurement aid).
      if (process.env.COUNT_UPSTREAM) log(`[upstream] song search ${hl}/${gl} "${query}"`);
      return callProvider(client, (c) =>
        rawSearch(c, query, SEARCH_FILTER_PARAMS.songs, hl, gl, limit * 2),
      );
    };
    let collected: any[];
    try {
      collected = await fetchRaw();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 400));
      collected = await fetchRaw();
    }

    const items: Track[] = [];
    for (const raw of collected) {
      try {
        const track = normalizeTrackFromYouTubeItem(raw);
        if (track && !items.some((t) => t.id === track.id)) items.push(track);
      } catch (e) {
        log("normalize error", (e as Error).message?.slice(0, 80));
      }
    }

    // Song search should not surface hour-long compilations and jukeboxes, nor
    // karaoke / 8D / chart-brand uploads, but a mostly-junk list is kept whole.
    const songs = filterOriginal(items.filter((item) => item.durationSec === 0 || item.durationSec <= 1200));

    // Keep every song, but put the artist's own tracks above other matches.
    const ranked = sortByRank(songs, query);

    const trimmed = ranked.slice(0, limit);
    const value = { items: trimmed, hasMore: ranked.length > trimmed.length };
    // An empty batch is usually a throttled response, not a real "no results":
    // caching it would pin an empty list (or an empty language playlist) for the
    // whole TTL, so only real results are remembered.
    if (trimmed.length && !options.fresh) writeSearchCache(cacheKey, value, revalidate);

    // Upstream answered with nothing: fall back to the last known list rather
    // than showing an empty playlist while the provider recovers.
    if (!trimmed.length && !options.fresh) {
      const stale = readStaleSearchValue<{ items: Track[]; hasMore: boolean }>(cacheKey);
      if (stale) return stale;
    }

    return value;
  } catch (e) {
    log("search error", (e as Error).message?.slice(0, 120));
    const stale = options.fresh
      ? null
      : readStaleSearchValue<{ items: Track[]; hasMore: boolean }>(cacheKey);
    return stale ?? { items: [], hasMore: false };
  }
}
