"use client";

import { useEffect, type RefObject } from "react";
import { planCoverBatch, requestCoverBatch } from "../lib/coverBatch";
import type { Playlist } from "../lib/playlists";
import { useInView } from "./useInView";

/**
 * Registers a shelf's cards for the batch and requests them once the shelf nears
 * the viewport. Returns the ref to put on the shelf's grid. Callers pass a
 * memoized array, so a new array means new cards (a country change) and sends a
 * new batch.
 */
export function useShelfCovers<T extends HTMLElement>(
  playlists: Playlist[],
  enabled = true,
): RefObject<T | null> {
  const [ref, inView] = useInView<T>("600px");

  // Registration must happen before the cards' queries run, so it is done here
  // during render rather than in an effect.
  planCoverBatch(playlists);

  useEffect(() => {
    if (inView && enabled) requestCoverBatch(playlists);
  }, [inView, enabled, playlists]);

  return ref;
}
