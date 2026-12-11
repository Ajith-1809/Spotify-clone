"use client";

import { useShelfCovers } from "../../hooks/useShelfCovers";
import type { Playlist } from "../../lib/playlists";
import { PlaylistCard } from "../cards/PlaylistCard";
import { ShortcutCard } from "../cards/ShortcutCard";

/** One shelf's grid: sends its cover batch when the grid nears the viewport. */
export function CoverShelf({
  playlists,
  variant = "card",
  enabled = true,
}: {
  playlists: Playlist[];
  variant?: "card" | "shortcut";
  enabled?: boolean;
}) {
  const ref = useShelfCovers<HTMLDivElement>(playlists, enabled);

  return (
    <div ref={ref} className={variant === "shortcut" ? "shortcut-grid" : "card-grid"}>
      {playlists.map((playlist) =>
        variant === "shortcut" ? (
          <ShortcutCard key={playlist.id} playlist={playlist} />
        ) : (
          <PlaylistCard key={playlist.id} playlist={playlist} />
        ),
      )}
    </div>
  );
}
