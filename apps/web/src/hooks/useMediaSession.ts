"use client";

import { useEffect, type RefObject } from "react";
import { usePlayer } from "../stores/player";

/** How far the lock-screen / headset "seek" actions move by default. */
const SEEK_STEP = 10;

function mediaSessionSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    "mediaSession" in navigator &&
    typeof window !== "undefined" &&
    "MediaMetadata" in window
  );
}

/**
 * Mirrors the player store into the Media Session API so lock screen,
 * notification shade, headset buttons and OS media keys control playback.
 * The metadata/state portion is Web-aware; handlers use the store directly so
 * they always act on fresh state without re-registering on every render.
 */
export function useMediaSession(audioRef: RefObject<HTMLAudioElement | null>) {
  const track = usePlayer((state) => state.queue[state.index] ?? null);
  const isPlaying = usePlayer((state) => state.isPlaying);
  const progress = usePlayer((state) => state.progress);
  const trackId = track?.id ?? null;
  const title = track?.title ?? "";
  const artist = track?.artists?.map((entry) => entry.name).filter(Boolean).join(", ") ?? "";
  const thumbnail = track?.thumbnail ?? "";

  // Handlers are registered once; they read the store so they never go stale.
  useEffect(() => {
    if (!mediaSessionSupported()) return;
    const session = navigator.mediaSession;

    const setHandler = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null,
    ) => {
      try {
        session.setActionHandler(action, handler);
      } catch {
        // Older browsers expose MediaSession but reject actions they don't know.
      }
    };

    const seekTo = (time: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      const duration =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : (usePlayer.getState().queue[usePlayer.getState().index]?.durationSec ?? 0);
      if (!(duration > 0)) return;
      const target = Math.max(0, Math.min(duration, time));
      audio.currentTime = target;
      usePlayer.getState().setProgress(target / duration);
    };

    setHandler("play", () => usePlayer.getState().resume());
    setHandler("pause", () => usePlayer.getState().pause());
    setHandler("previoustrack", () => usePlayer.getState().prev());
    setHandler("nexttrack", () => usePlayer.getState().next());
    setHandler("seekbackward", (details) => {
      const audio = audioRef.current;
      seekTo((audio?.currentTime ?? 0) - (details.seekOffset ?? SEEK_STEP));
    });
    setHandler("seekforward", (details) => {
      const audio = audioRef.current;
      seekTo((audio?.currentTime ?? 0) + (details.seekOffset ?? SEEK_STEP));
    });
    setHandler("seekto", (details) => {
      if (typeof details.seekTime === "number") seekTo(details.seekTime);
    });

    return () => {
      setHandler("play", null);
      setHandler("pause", null);
      setHandler("previoustrack", null);
      setHandler("nexttrack", null);
      setHandler("seekbackward", null);
      setHandler("seekforward", null);
      setHandler("seekto", null);
    };
  }, [audioRef]);

  // Track metadata for the lock screen and notification shade.
  useEffect(() => {
    if (!mediaSessionSupported()) return;
    if (!trackId) {
      navigator.mediaSession.metadata = null;
      return;
    }
    // Thumbnails come from video sources at varying aspect ratios, so the true
    // size is unknown; omitting `sizes` lets the OS scale it instead of
    // trusting a made-up square size.
    const artwork = thumbnail
      ? [{ src: new URL(thumbnail, window.location.href).href }]
      : [];
    navigator.mediaSession.metadata = new MediaMetadata({
      title: title || "Unknown track",
      artist: artist || "Unknown artist",
      artwork,
    });
  }, [trackId, title, artist, thumbnail]);

  // Drives the play/pause icon and the "is this tab playing" state in the OS.
  useEffect(() => {
    if (!mediaSessionSupported()) return;
    navigator.mediaSession.playbackState = trackId ? (isPlaying ? "playing" : "paused") : "none";
  }, [trackId, isPlaying]);

  // Gives the OS a real timeline so the lock-screen scrubber tracks playback.
  useEffect(() => {
    if (!mediaSessionSupported() || !trackId) return;
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: audio.duration,
        playbackRate: audio.playbackRate || 1,
        position: Math.max(0, Math.min(audio.duration, audio.currentTime)),
      });
    } catch {
      // Position state is best-effort; never let it break playback.
    }
  }, [audioRef, trackId, isPlaying, progress]);
}
