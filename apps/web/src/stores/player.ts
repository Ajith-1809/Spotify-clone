import { create } from "zustand";
import { recordRecent } from "../lib/recent";

export type RepeatMode = "off" | "all" | "one";

export interface PlayerState {
  queue: Track[];
  /** Playlist order before shuffle, so turning shuffle off restores it. */
  originalQueue: Track[] | null;
  index: number;
  isPlaying: boolean;
  progress: number;
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
  playbackError: string | null;
  setQueue: (tracks: Track[]) => void;
  /** Adds songs after the queue without restarting it (used by autoplay). */
  appendTracks: (tracks: Track[]) => void;
  setIndex: (i: number) => void;
  playIndex: (i: number) => void;
  moveInQueue: (from: number, to: number) => void;
  play: (track: Track, queue?: Track[]) => void;
  resume: () => void;
  pause: () => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  seek: (progress: number) => void;
  setProgress: (progress: number) => void;
  setVolume: (v: number) => void;
  setPlaybackError: (message: string | null) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  setFullscreen: (fs: boolean) => void;
  isFullscreen: boolean;
}

export interface Track {
  id: string;
  title: string;
  thumbnail?: string;
  durationSec?: number;
  artists?: { name: string }[];
}

/** Fisher-Yates, keeping one index first so playback does not jump. */
function shuffledKeeping(tracks: Track[], keepIndex: number): Track[] {
  const keep = tracks[keepIndex];
  const rest = tracks.filter((_, i) => i !== keepIndex);
  for (let i = rest.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return keep ? [keep, ...rest] : rest;
}

export const usePlayer = create<PlayerState>((set, get) => ({
  queue: [],
  originalQueue: null,
  index: 0,
  isPlaying: false,
  progress: 0,
  volume: 1,
  shuffle: false,
  repeat: "off",
  playbackError: null,
  isFullscreen: false,

  setQueue: (tracks) => {
    if (get().shuffle) {
      set({ queue: shuffledKeeping(tracks, 0), originalQueue: tracks, index: 0, progress: 0 });
    } else {
      set({ queue: tracks, originalQueue: null, index: 0, progress: 0 });
    }
  },
  appendTracks: (tracks) =>
    set((s) => {
      const known = new Set(s.queue.map((track) => track.id));
      const fresh = tracks.filter((track) => track.id && !known.has(track.id));
      if (!fresh.length) return s;
      return {
        queue: [...s.queue, ...fresh],
        originalQueue: s.originalQueue ? [...s.originalQueue, ...fresh] : s.originalQueue,
      };
    }),
  setIndex: (i) => set({ index: i, progress: 0 }),
  playIndex: (i) => set((s) => (i >= 0 && i < s.queue.length ? { index: i, progress: 0, isPlaying: true } : s)),
  moveInQueue: (from, to) =>
    set((s) => {
      if (from < 0 || to < 0 || from >= s.queue.length || to >= s.queue.length || from === to) return s;
      const queue = [...s.queue];
      const [moved] = queue.splice(from, 1);
      queue.splice(to, 0, moved);
      let index = s.index;
      if (from === s.index) index = to;
      else if (from < s.index && to >= s.index) index -= 1;
      else if (from > s.index && to <= s.index) index += 1;
      return { queue, index };
    }),
  play: (track, queue) => {
    const nextQueue = queue ?? get().queue;
    const found = nextQueue.findIndex((t) => t.id === track.id);
    if (get().shuffle) {
      set({
        isPlaying: true,
        queue: shuffledKeeping(nextQueue, found >= 0 ? found : 0),
        originalQueue: nextQueue,
        index: 0,
        progress: 0,
        playbackError: null,
      });
    } else {
      set({ isPlaying: true, queue: nextQueue, originalQueue: null, index: found >= 0 ? found : 0, progress: 0, playbackError: null });
    }
    recordRecent(track);
  },
  resume: () => set({ isPlaying: true }),
  pause: () => set({ isPlaying: false }),
  toggle: () => set((s) => ({ isPlaying: !s.isPlaying })),
  // Repeat decides what happens past the ends of the queue: "all" wraps, "off"
  // stops at the last track (that is the difference between the two modes).
  next: () => {
    const { queue, index, repeat } = get();
    if (!queue.length) return;
    if (index < queue.length - 1) set({ index: index + 1, isPlaying: true, progress: 0 });
    else if (repeat === "all") set({ index: 0, isPlaying: true, progress: 0 });
    else set({ isPlaying: false, progress: 0 });
  },
  prev: () => {
    const { queue, index, repeat } = get();
    if (!queue.length) return;
    if (index > 0) set({ index: index - 1, isPlaying: true, progress: 0 });
    else if (repeat === "all") set({ index: queue.length - 1, isPlaying: true, progress: 0 });
  },
  seek: (p) => set({ progress: Math.max(0, Math.min(1, p)) }),
  setProgress: (p) => set({ progress: Math.max(0, Math.min(1, p)) }),
  setVolume: (v) => set({ volume: Math.max(0, Math.min(1, v)) }),
  setPlaybackError: (message) =>
    set({ playbackError: message, isPlaying: message ? false : get().isPlaying }),
  toggleShuffle: () =>
    set((s) => {
      if (!s.shuffle) {
        return { shuffle: true, originalQueue: s.queue, queue: shuffledKeeping(s.queue, s.index), index: 0 };
      }
      const original = s.originalQueue ?? s.queue;
      const currentId = s.queue[s.index]?.id;
      const restored = original.findIndex((track) => track.id === currentId);
      return { shuffle: false, queue: original, index: restored >= 0 ? restored : 0, originalQueue: null };
    }),
  cycleRepeat: () =>
    set((s) => ({
      repeat: s.repeat === "off" ? "all" : s.repeat === "all" ? "one" : "off",
    })),
  setFullscreen: (fs) => set({ isFullscreen: fs }),
}));