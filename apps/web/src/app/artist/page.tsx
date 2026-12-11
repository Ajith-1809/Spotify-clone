"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import Link from "next/link";
import { TopBar } from "../../components/shell/TopBar";
import { TrackList } from "../../components/tracks/TrackList";
import { api, type Artist, type Track, type Album } from "../../lib/api";
import { safeArtwork } from "../../lib/artwork";
import { AlbumCard } from "../../components/cards/AlbumCard";
import { SectionHeader } from "../../components/ui/SectionHeader";

/**
 * Static files cannot answer /artist/<id>, so this one page reads the id from
 * the address. Firebase sends /artist/** here; the dev server does the same
 * through the rewrite in next.config.ts.
 */
function idFromAddress(pathname: string): string {
  const rest = pathname.replace(/^\/artist\/?/, "").split("/")[0] ?? "";
  try {
    return decodeURIComponent(rest);
  } catch {
    return rest;
  }
}

export default function ArtistPage() {
  const pathname = usePathname();
  const id = idFromAddress(pathname ?? "");
  const [artist, setArtist] = useState<Artist | null>(null);
  const [topSongs, setTopSongs] = useState<Track[]>([]);
  const [items, setItems] = useState<Track[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [videos, setVideos] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      setArtist(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .artist(id)
      .then((data) => {
        if (cancelled) return;
        setArtist(data.artist);
        setTopSongs(data.topSongs ?? []);
        setItems(data.items ?? []);
        setAlbums(data.albums ?? []);
        setVideos(data.videos ?? []);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load artist");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <>
      <TopBar />
      <div className="section" style={{ paddingTop: 8 }}>
        {loading && (
          <p style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--text-secondary)" }}>
            <Loader2 className="spinner" size={16} /> Loading artist…
          </p>
        )}
        {error && (
          <p style={{ display: "flex", alignItems: "center", gap: 8, color: "#f87171" }}>
            <AlertCircle size={16} /> {error}
          </p>
        )}
        {!loading && !error && artist && (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 16 }}>
              {safeArtwork(artist.thumbnail) ? (
                <img
                  src={safeArtwork(artist.thumbnail)!}
                  alt=""
                  style={{ width: 96, height: 96, borderRadius: "50%", objectFit: "cover" }}
                />
              ) : null}
              <div>
                <p className="playlist-kicker">Artist</p>
                <h1 className="section-title" style={{ fontSize: "2rem", margin: 0 }}>
                  {artist.name}
                </h1>
                <p className="playlist-meta">{items.length} songs</p>
              </div>
            </div>

            {topSongs.length > 0 && (
              <section className="section">
                <SectionHeader title="Top songs" />
                <TrackList items={topSongs} />
              </section>
            )}

            {albums.length > 0 && (
              <section className="section">
                <SectionHeader title="Albums" />
                <div className="card-grid">
                  {albums.map((album) => (
                    <AlbumCard key={album.id} album={album} />
                  ))}
                </div>
              </section>
            )}

            {videos.length > 0 && (
              <section className="section">
                <SectionHeader title="Videos" />
                <TrackList items={videos} />
              </section>
            )}

            {items.length > 0 && (
              <section className="section">
                <SectionHeader title="Full catalog" />
                <TrackList items={items} />
              </section>
            )}

            {topSongs.length === 0 && albums.length === 0 && videos.length === 0 && items.length === 0 && (
              <p className="empty-state">No content found for this artist.</p>
            )}
          </>
        )}
        {!loading && !error && !artist && (
          <p className="empty-state">
            Artist not found. <Link href="/" style={{ color: "var(--accent)" }}>Back home</Link>
          </p>
        )}
      </div>
    </>
  );
}
