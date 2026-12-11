"use client";

import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import { readRecent, type RecentTrack } from "../../lib/recent";
import { usePlayer } from "../../stores/player";
import { SectionHeader } from "../ui/SectionHeader";
import { TrackArt } from "../ui/TrackArt";

/** Spotify's "Jump back in" row: recently played tracks, newest first. */
export function JumpBackIn() {
  const [items, setItems] = useState<RecentTrack[]>([]);
  const play = usePlayer((state) => state.play);

  useEffect(() => {
    const refresh = () => setItems(readRecent());
    refresh();
    window.addEventListener("sc-recent", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("sc-recent", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  if (!items.length) return null;

  return (
    <section className="section">
      <SectionHeader title="Jump back in" />
      <div className="jump-row">
        {items.map((track) => (
          <button key={track.id} type="button" className="jump-card" onClick={() => play(track)}>
            <div className="jump-cover">
              <TrackArt id={track.id} title={track.title} />
              <span className="jump-play" aria-hidden="true">
                <Play size={16} fill="#000" color="#000" style={{ marginLeft: 2 }} />
              </span>
            </div>
            <p className="track-title" style={{ fontSize: "0.875rem", marginTop: 8 }}>{track.title}</p>
            <p className="track-artist">{track.artists?.map((artist) => artist.name).join(", ") ?? "Track"}</p>
          </button>
        ))}
      </div>
    </section>
  );
}
