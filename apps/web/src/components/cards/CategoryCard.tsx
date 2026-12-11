"use client";

import Link from "next/link";
import { CoverImage } from "../ui/CoverImage";
import { useCoverArt } from "../../hooks/useCover";
import { useInView } from "../../hooks/useInView";
import type { Playlist } from "../../lib/playlists";

/** Coloured square card used in Spotify's Browse all grid. */
export function CategoryCard({ playlist }: { playlist: Playlist }) {
  const [ref, inView] = useInView<HTMLAnchorElement>("400px");
  const { artwork, artworkReady, onArtworkError, onArtworkRecovered } = useCoverArt(playlist, inView);

  return (
    <Link
      ref={ref}
      href={`/playlist/${playlist.id}`}
      className="category-card"
      style={{ background: `linear-gradient(160deg, ${playlist.gradient[0]}, ${playlist.gradient[1]})` }}
    >
      <span className="category-title">{playlist.title}</span>
      <span className="category-art" aria-hidden="true">
        {artworkReady ? (
          <CoverImage
            className="category-art-img"
            src={artwork!}
            onGiveUp={onArtworkError}
            onLoad={onArtworkRecovered}
          />
        ) : null}
      </span>
    </Link>
  );
}
