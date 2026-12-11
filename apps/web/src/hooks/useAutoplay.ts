"use client";

import { useCallback, useRef } from "react";
import { api } from "../lib/api";
import { useLocation } from "../lib/location";
import { usePlayer } from "../stores/player";

/**
 * Autoplay, Spotify style: when the queue ends, add songs like the last track
 * (same artists) mixed with the chosen country's trends, in the chosen language,
 * then play the first. Returns false when nothing could be added, so the caller
 * can stop playback.
 */
export function useAutoplay(): () => Promise<boolean> {
  const { country, language } = useLocation();
  const busy = useRef(false);

  return useCallback(async () => {
    if (busy.current) return false;
    const { queue, index } = usePlayer.getState();
    const track = queue[index];
    if (!track) return false;

    busy.current = true;
    try {
      const artist =
        track.artists?.map((entry) => entry.name).filter(Boolean).join(" ") || track.title;
      const { items } = await api.related({
        trackId: track.id,
        artist,
        country,
        language,
        exclude: queue.map((entry) => entry.id),
      });
      // The queue drops ids it already has, so it also decides what is new.
      const before = queue.length;
      usePlayer.getState().appendTracks(items);
      if (usePlayer.getState().queue.length === before) return false;
      usePlayer.getState().next();
      return true;
    } catch {
      return false;
    } finally {
      busy.current = false;
    }
  }, [country, language]);
}
