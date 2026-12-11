"use client";

import Link from "next/link";
import { Music2, Play } from "lucide-react";
import { CoverImage } from "../ui/CoverImage";
import { useCoverArt } from "../../hooks/useCover";
import { useInView } from "../../hooks/useInView";
import type { Playlist } from "../../lib/playlists";

/** Compact tile from Spotify's home shortcut grid. */
export function ShortcutCard({ playlist }: { playlist: Playlist }) {
  const [ref, inView] = useInView<HTMLAnchorElement>("400px");
  const { artwork, artworkReady, showArt, onArtworkError, onArtworkRecovered } = useCoverArt(playlist, inView);
  const icon = <Music2 size={22} aria-hidden="true" />;

  return (
    <Link ref={ref} href={`/playlist/${playlist.id}`} className="shortcut-card">
      <div
        className={`cover shortcut-cover${showArt ? " has-art" : ""}`}
        style={{ background: `linear-gradient(135deg, ${playlist.gradient[0]}, ${playlist.gradient[1]})` }}
      >
        {artworkReady ? (
          <CoverImage
            className="cover-img"
            src={artwork!}
            fallback={icon}
            onGiveUp={onArtworkError}
            onLoad={onArtworkRecovered}
          />
        ) : (
          icon
        )}
      </div>
      <span className="shortcut-title">{playlist.title}</span>
      <span className="shortcut-play" aria-hidden="true">
        <Play size={14} fill="#000" color="#000" style={{ marginLeft: 1 }} />
      </span>
    </Link>
  );
}
