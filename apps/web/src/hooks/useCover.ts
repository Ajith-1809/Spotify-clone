"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { lookupBatchedCover } from "../lib/coverBatch";
import type { Playlist } from "../lib/playlists";

/** Playlist cover art from the API, cached for an hour; null while loading or when none exists. */
export function useCover(playlist: Playlist, enabled = true): string | null {
  const { data } = useQuery<{ thumbnail: string | null }, Error>({
    queryKey: ["cover", playlist.id, playlist.query, playlist.language, playlist.country],
    queryFn: async () => {
      // A screen-level batch may already be resolving this cover.
      const batched = await lookupBatchedCover(playlist.id);
      if (batched) return { thumbnail: batched };
      // No batch, or the batch found nothing: ask for this cover directly. A
      // batch that came back empty is usually a throttled search, so the card
      // gets its own chance instead of keeping its placeholder.
      return api.cover(playlist.query, { language: playlist.language, country: playlist.country });
    },
    enabled,
    // Retry a missing cover soon: it usually means the upstream search was throttled.
    staleTime: (query) => (query.state.data?.thumbnail ? 60 * 60 * 1000 : 60 * 1000),
    retry: 1,
  });

  return data?.thumbnail || null;
}

/** True only after the first client render, so SSR markup stays deterministic. */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

export interface CoverArt {
  artwork: string | null;
  /** True once mounted with a cover URL: the image may be rendered. */
  artworkReady: boolean;
  /** Whether the cover is actually shown: false on the server, on first render, and while it is given up. */
  showArt: boolean;
  /** Pass to the image's onGiveUp: drops this cover so the card shows its gradient/label. */
  onArtworkError: () => void;
  /** Pass to the image's onLoad: restores the cover styling after a retry succeeds. */
  onArtworkRecovered: () => void;
}

/**
 * Cover art together with a hydration- and load-aware flag. Cover data can
 * survive a hot reload in the query cache, so the server and the first client
 * render must agree on art-less markup; `showArt` stays false until after
 * mount, and is false while the image has failed. A failure is remembered per
 * URL, so a refetch that returns a different cover gets a fresh chance.
 */
export function useCoverArt(playlist: Playlist, enabled = true): CoverArt {
  const artwork = useCover(playlist, enabled);
  const mounted = useMounted();
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const onArtworkError = useCallback(() => {
    setFailedSrc(artwork);
  }, [artwork]);

  const onArtworkRecovered = useCallback(() => setFailedSrc(null), []);

  return {
    artwork,
    artworkReady: mounted && Boolean(artwork),
    showArt: mounted && Boolean(artwork) && failedSrc !== artwork,
    onArtworkError,
    onArtworkRecovered,
  };
}
