"use client";

import Link from "next/link";
import { Music2 } from "lucide-react";
import { CoverImage } from "../ui/CoverImage";
import type { Artist } from "../../lib/api";

function formatFollowers(followers: number | undefined): string | null {
  if (!followers) return null;
  if (followers >= 1e9) return `${(followers / 1e9).toFixed(1).replace(/\.0$/, "")}B monthly audience`;
  if (followers >= 1e6) return `${(followers / 1e6).toFixed(1).replace(/\.0$/, "")}M monthly audience`;
  if (followers >= 1e3) return `${Math.round(followers / 1e3)}K monthly audience`;
  return `${followers} monthly audience`;
}

export function ArtistCard({ artist }: { artist: Artist }) {
  const audience = formatFollowers(artist.followers);

  return (
    <Link href={`/artist/${encodeURIComponent(artist.id)}`} className="artist-card">
      <div className="artist-avatar">
        {artist.thumbnail ? (
          <CoverImage
            className="artist-avatar-img"
            src={artist.thumbnail}
            fallback={<Music2 size={28} aria-hidden="true" />}
          />
        ) : (
          <Music2 size={28} aria-hidden="true" />
        )}
      </div>
      <span className="artist-name">{artist.name}</span>
      <span className="artist-meta">{audience ? `Artist • ${audience}` : "Artist"}</span>
    </Link>
  );
}
