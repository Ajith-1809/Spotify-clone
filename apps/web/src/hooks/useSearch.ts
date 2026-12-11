"use client";

import { useQuery } from "@tanstack/react-query";
import { api, type CombinedSearch, type SearchResult, type Track } from "../lib/api";

export function useSearch(
  query: string | string[],
  opts: { language: string; country: string; decade?: "90s" | "2010s"; script?: "vi" | "zh" | "th" | "tl" },
) {
  const queries = Array.isArray(query) ? query : [query];
  return useQuery<SearchResult<Track>, Error>({
    queryKey: ["search", queries, opts.language, opts.country, opts.decade ?? "", opts.script ?? ""],
    queryFn: () =>
      api.search(queries, {
        language: opts.language,
        country: opts.country,
        decade: opts.decade,
        script: opts.script,
      }),
    enabled: queries.some((entry) => entry.trim().length > 0),
    staleTime: 10 * 60 * 1000,
  });
}

/**
 * Songs, albums and artists from one request: the search page used to fire
 * three, which tripled upstream searches for the same query.
 */
export function useSearchAll(query: string, opts: { language: string; country: string }) {
  return useQuery<CombinedSearch, Error>({
    queryKey: ["search-all", query, opts.language, opts.country],
    queryFn: () => api.searchAll(query, { language: opts.language, country: opts.country }),
    enabled: query.trim().length > 0,
    staleTime: 10 * 60 * 1000,
  });
}

export function formatDuration(total: number): string {
  if (!Number.isFinite(total) || total <= 0) return "--:--";
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = Math.floor(total % 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}
