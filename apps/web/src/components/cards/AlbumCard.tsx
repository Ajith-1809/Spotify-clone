"use client";

import Link from "next/link";
import { useState } from "react";
import { CoverImage } from "../ui/CoverImage";
import type { Album } from "../../lib/api";

export function AlbumCard({ album }: { album: Album }) {
  const [failed, setFailed] = useState(false);
  const artistNames = album.artists.map((artist) => artist.name).filter(Boolean).join(", ");
  const label = <span className="cover-label" style={{ fontSize: "0.95rem" }}>{album.title}</span>;

  // Opening an album searches its title with the artist, so the page shows that
  // album's official tracks from the same source.
  const href = `/search?q=${encodeURIComponent([album.title, artistNames].filter(Boolean).join(" "))}`;

  return (
    <Link href={href} className="card">
      <div
        className={`cover${album.thumbnail && !failed ? " has-art" : ""}`}
        style={{ background: "linear-gradient(135deg, #3a3a52, #1f1f2e)" }}
      >
        {album.thumbnail ? (
          <CoverImage
            className="cover-img"
            src={album.thumbnail}
            fallback={label}
            onGiveUp={() => setFailed(true)}
            onLoad={() => setFailed(false)}
          />
        ) : (
          label
        )}
      </div>
      <h3 className="card-title">{album.title}</h3>
      <p className="card-subtitle">
        {artistNames || "Various artists"}
        {album.releaseYear ? ` • ${album.releaseYear}` : ""}
      </p>
    </Link>
  );
}
