"use client";

import { usePathname } from "next/navigation";
import { AlertCircle, Loader2, Play } from "lucide-react";
import Link from "next/link";
import { TopBar } from "../../components/shell/TopBar";
import { TrackList } from "../../components/tracks/TrackList";
import { useSearch } from "../../hooks/useSearch";
import { usePlayer } from "../../stores/player";
import { useLocation } from "../../lib/location";
import { getPlaylist } from "../../lib/playlists";

/**
 * Static files cannot answer /playlist/<id>, so this one page reads the id from
 * the address. Firebase sends /playlist/** here; the dev server does the same
 * through the rewrite in next.config.ts.
 */
function idFromAddress(pathname: string): string {
  const rest = pathname.replace(/^\/playlist\/?/, "").split("/")[0] ?? "";
  try {
    return decodeURIComponent(rest);
  } catch {
    return rest;
  }
}

export default function PlaylistPage() {
  const pathname = usePathname();
  const id = idFromAddress(pathname ?? "");
  const { language } = useLocation();
  // Generated country cards follow the language picker; catalogue playlists keep theirs.
  const playlist = getPlaylist(id, language);

  const { data, isLoading, error } = useSearch(playlist?.queries?.length ? playlist.queries : playlist?.query ?? "", {
    language: playlist?.language ?? "en",
    country: playlist?.country ?? "US",
    decade: playlist?.decade,
    script: playlist?.script,
  });

  const items = data?.items ?? [];
  const artwork = items.find((item) => item.thumbnail)?.thumbnail ?? null;
  const setQueue = usePlayer((state) => state.setQueue);
  const play = usePlayer((state) => state.play);

  if (!playlist) {
    return (
      <>
        <TopBar />
        <div className="empty-state">
          <p>Playlist not found.</p>
          <Link href="/" style={{ color: "var(--accent)" }}>Back to home</Link>
        </div>
      </>
    );
  }

  const heroBackground = `linear-gradient(180deg, ${playlist.gradient[0]} 0%, ${playlist.gradient[1]} 70%, #121212 100%)`;

  const playAll = () => {
    if (!items.length) return;
    setQueue(items);
    play(items[0]);
  };

  return (
    <>
      <TopBar />
      <div style={{ background: heroBackground }}>
        <div className="playlist-hero">
          <div
            className={`cover${artwork ? " has-art" : ""}`}
            style={{ background: `linear-gradient(135deg, ${playlist.gradient[0]}, ${playlist.gradient[1]})` }}
          >
            {artwork ? (
              <img className="cover-img" src={artwork} alt="" />
            ) : (
              <span className="cover-label" style={{ fontSize: "1.1rem" }}>{playlist.title}</span>
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <p className="playlist-kicker">Public Playlist</p>
            <h1 className="playlist-title">{playlist.title}</h1>
            <p className="playlist-meta">{playlist.description}</p>
            <p className="playlist-meta" style={{ marginTop: 8, color: "var(--text)" }}>
              <strong>{playlist.owner}</strong> · {items.length || 20} songs
              {playlist.tracksLabel ? ` · ${playlist.tracksLabel}` : ""}
            </p>
          </div>
        </div>
      </div>

      <div className="section" style={{ paddingBottom: 8 }}>
        <button
          type="button"
          onClick={playAll}
          disabled={!items.length}
          aria-label="Play playlist"
          className="play-button"
          style={{ width: 56, height: 56, background: "var(--accent)", opacity: items.length ? 1 : 0.5 }}
        >
          <Play size={24} fill="#000" color="#000" style={{ marginLeft: 3 }} />
        </button>
      </div>

      {isLoading && (
        <div className="section" style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--text-secondary)" }}>
          <Loader2 className="spinner" size={16} /> Loading songs…
        </div>
      )}

      {error && (
        <div className="section" style={{ display: "flex", alignItems: "center", gap: 8, color: "#f87171" }}>
          <AlertCircle size={16} /> {error.message}
        </div>
      )}

      {!isLoading && !error && items.length > 0 && <TrackList items={items} />}

      {!isLoading && !error && items.length === 0 && (
        <p className="empty-state">No songs found for this playlist right now.</p>
      )}
    </>
  );
}
