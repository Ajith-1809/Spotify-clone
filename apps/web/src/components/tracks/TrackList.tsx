"use client";

import { Clock3 } from "lucide-react";
import { TrackArt } from "../ui/TrackArt";
import type { Track } from "../../lib/api";
import { formatDuration } from "../../hooks/useSearch";
import { usePlayer } from "../../stores/player";

export function TrackList({ items }: { items: Track[] }) {
  const setQueue = usePlayer((state) => state.setQueue);
  const play = usePlayer((state) => state.play);
  const activeId = usePlayer((state) => state.queue[state.index]?.id);

  const playAt = (index: number) => {
    setQueue(items);
    play(items[index]);
  };

  return (
    <div className="tracklist">
      <div className="tracklist-head">
        <span>#</span>
        <span>Title</span>
        <span className="track-album-col">Album</span>
        <span style={{ justifySelf: "end" }}>
          <Clock3 size={14} />
        </span>
      </div>

      {items.map((track, index) => {
        const artist = track.artists.map((a) => a.name).filter(Boolean).join(", ") || "Unknown artist";
        return (
          <button
            key={`${track.id}-${index}`}
            type="button"
            className="track-row"
            data-active={activeId === track.id}
            onClick={() => playAt(index)}
          >
            <span className="track-index">{index + 1}</span>
            <span className="track-main">
              <TrackArt id={track.id} title={track.title} className="track-art" />
              <span style={{ minWidth: 0 }}>
                <p className="track-title">{track.title}</p>
                <p className="track-artist">{artist}</p>
              </span>
            </span>
            <span className="track-album-col">
              <span className="track-album">{track.album?.title ?? "Single"}</span>
            </span>
            <span className="track-duration">{formatDuration(track.durationSec)}</span>
          </button>
        );
      })}
    </div>
  );
}
