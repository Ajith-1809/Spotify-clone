"use client";

import { useEffect, useRef } from "react";
import { useAutoplay } from "../../hooks/useAutoplay";
import { useMediaSession } from "../../hooks/useMediaSession";
import { startPlayerSettingsPersistence } from "../../lib/playerSettings";
import { apiBase, ensureApiBase } from "../../lib/apiBase";
import { usePlayer } from "../../stores/player";

// One short line in the player bar, so a failed track is never silent.
const TRACK_ERROR = "This track cannot play.";
// A 502 or a slow source can leave the element silent with no error. After
// this wait with no audio data, the track counts as failed. The API looks up
// the stream first, so the first request can take 30 s on a busy day.
const STALL_MS = 45_000;

export function AudioEngine() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // Tracks that already failed once. One retry covers a dropped request.
  const retried = useRef<string | null>(null);

  useMediaSession(audioRef);
  const autoplayNext = useAutoplay();

  // Restore and save volume/shuffle/repeat (after hydration, so markup matches).
  useEffect(() => startPlayerSettingsPersistence(), []);

  const trackId = usePlayer((state) => state.queue[state.index]?.id ?? null);
  const isPlaying = usePlayer((state) => state.isPlaying);
  const progress = usePlayer((state) => state.progress);
  const volume = usePlayer((state) => state.volume);
  const repeat = usePlayer((state) => state.repeat);
  const next = usePlayer((state) => state.next);
  const setProgress = usePlayer((state) => state.setProgress);
  const setPlaybackError = usePlayer((state) => state.setPlaybackError);

  // Load a new track and honour the current play intent.
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      // The API address comes from the site's config file, so wait for it.
      await ensureApiBase();
      if (cancelled) return;
      const audio = audioRef.current;
      if (!audio) return;
      if (!trackId) {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
        return;
      }
      setPlaybackError(null);
      retried.current = null;
      audio.src = `${apiBase()}/api/stream/${trackId}`;
      audio.load();
      if (usePlayer.getState().isPlaying) {
        void audio.play().catch(() => undefined);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [trackId, setPlaybackError]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !trackId) return;
    if (isPlaying) {
      void audio.play().catch(() => undefined);
    } else {
      audio.pause();
    }
  }, [isPlaying, trackId]);

  // Watch a new track until the browser has its audio data. If nothing arrives,
  // show the message instead of leaving the player silent.
  useEffect(() => {
    if (!trackId) return;
    const audio = audioRef.current;
    if (!audio) return;
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      if (audio.readyState < 2) setPlaybackError(TRACK_ERROR);
    }, STALL_MS);
    const onData = () => {
      settled = true;
      window.clearTimeout(timer);
    };
    audio.addEventListener("loadedmetadata", onData);
    audio.addEventListener("error", onData);
    return () => {
      window.clearTimeout(timer);
      audio.removeEventListener("loadedmetadata", onData);
      audio.removeEventListener("error", onData);
    };
  }, [trackId, setPlaybackError]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) audio.volume = volume;
  }, [volume]);

  // Seek only when the store progress diverges from the element (i.e. a user seek).
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
    const target = progress * audio.duration;
    if (Math.abs(audio.currentTime - target) > 1.5) {
      audio.currentTime = target;
    }
  }, [progress]);

  return (
    <audio
      ref={audioRef}
      preload="auto"
      onTimeUpdate={(event) => {
        const audio = event.currentTarget;
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setProgress(audio.currentTime / audio.duration);
        }
      }}
      onEnded={() => {
        if (repeat === "one") {
          const audio = audioRef.current;
          if (audio) {
            audio.currentTime = 0;
            void audio.play().catch(() => undefined);
          }
          return;
        }
        const state = usePlayer.getState();
        // At the end of the queue, autoplay adds related and trending songs.
        if (state.index >= state.queue.length - 1 && state.repeat === "off") {
          void autoplayNext().then((added) => {
            if (!added) usePlayer.getState().next();
          });
          return;
        }
        next();
      }}
      onError={() => {
        const audio = audioRef.current;
        if (!audio?.src) return;
        // A dropped request is common on a relayed stream. Load it once more,
        // and show the message only if the second try also fails.
        if (retried.current !== trackId) {
          retried.current = trackId;
          audio.load();
          void audio.play().catch(() => undefined);
          return;
        }
        setPlaybackError(TRACK_ERROR);
      }}
      onPlaying={() => setPlaybackError(null)}
    />
  );
}
