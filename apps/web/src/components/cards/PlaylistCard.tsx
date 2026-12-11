"use client";

import Link from "next/link";
import { CoverImage } from "../ui/CoverImage";
import { useCoverArt } from "../../hooks/useCover";
import { useInView } from "../../hooks/useInView";
import type { Playlist } from "../../lib/playlists";

export function PlaylistCard({ playlist }: { playlist: Playlist }) {
  const [ref, inView] = useInView<HTMLAnchorElement>("400px");
  const { artwork, artworkReady, showArt, onArtworkError, onArtworkRecovered } = useCoverArt(playlist, inView);
  const label = <span className="cover-label" style={{ fontSize: "1.05rem" }}>{playlist.title}</span>;

  return (
    <Link ref={ref} href={`/playlist/${playlist.id}`} className="card">
      <div
        className={`cover${showArt ? " has-art" : ""}`}
        style={{ background: `linear-gradient(135deg, ${playlist.gradient[0]}, ${playlist.gradient[1]})` }}
      >
        {artworkReady ? (
          <CoverImage
            className="cover-img"
            src={artwork!}
            fallback={label}
            onGiveUp={onArtworkError}
            onLoad={onArtworkRecovered}
          />
        ) : (
          label
        )}
      </div>
      <h3 className="card-title">{playlist.title}</h3>
      <p className="card-subtitle">{playlist.description}</p>
    </Link>
  );
}
