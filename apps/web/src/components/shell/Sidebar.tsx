"use client";

import { Home, Info, Library, ListMusic, Music, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CoverImage } from "../ui/CoverImage";
import { useCoverArt } from "../../hooks/useCover";
import { useInView } from "../../hooks/useInView";
import { countryPlaylists, type Playlist } from "../../lib/playlists";
import { useLocation } from "../../lib/location";

function PlaylistRow({ playlist }: { playlist: Playlist }) {
  const [ref, inView] = useInView<HTMLLIElement>("250px");
  const { artwork, artworkReady, showArt, onArtworkError, onArtworkRecovered } = useCoverArt(playlist, inView);
  const pathname = usePathname();
  const router = useRouter();
  const href = `/playlist/${playlist.id}`;

  return (
    <li ref={ref}>
      <button
        type="button"
        className="library-row"
        data-active={pathname === href}
        onClick={() => router.push(href)}
      >
        <div className={"cover" + (showArt ? " has-art" : "")} style={{ width: 48, height: 48 }}>
          {artworkReady ? (
            <CoverImage
              className="cover-img"
              src={artwork!}
              fallback={<Music size={22} aria-hidden="true" />}
              onGiveUp={onArtworkError}
              onLoad={onArtworkRecovered}
            />
          ) : (
            <Music size={22} aria-hidden="true" />
          )}
          <span className="cover-label">{playlist.title}</span>
        </div>
        <div style={{ minWidth: 0 }}>
          <p className="track-title" style={{ fontSize: "0.875rem" }}>{playlist.title}</p>
          <p className="track-artist">Playlist · {playlist.owner}</p>
        </div>
      </button>
    </li>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  // The library follows the top bar, so it never shows another country's names.
  const { country, language } = useLocation();
  const library = countryPlaylists(country, language);

  return (
    <aside className="sidebar">
      <div className="nav-panel">
        <Link href="/" className="nav-item" data-active={pathname === "/"}>
          <Home size={24} />
          <span className="nav-label">Home</span>
        </Link>
        <Link href="/search" className="nav-item" data-active={pathname === "/search"}>
          <Search size={24} />
          <span className="nav-label">Search</span>
        </Link>
        <Link
          href="/playlists"
          className="nav-item"
          data-active={pathname === "/playlists" || pathname.startsWith("/playlist/")}
        >
          <ListMusic size={24} />
          <span className="nav-label">Playlists</span>
        </Link>
        <Link href="/about" className="nav-item" data-active={pathname === "/about"}>
          <Info size={24} />
          <span className="nav-label">About</span>
        </Link>
      </div>

      <div className="library-panel">
        <div className="library-header">
          <Library size={22} />
          <span className="nav-label">Your Library</span>
        </div>
        <ul className="library-list">
          {library.map((playlist) => (
            <PlaylistRow key={playlist.id} playlist={playlist} />
          ))}
        </ul>
      </div>
    </aside>
  );
}
