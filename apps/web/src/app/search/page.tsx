"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import { TopBar } from "../../components/shell/TopBar";
import { TrackList } from "../../components/tracks/TrackList";
import { useSearchAll } from "../../hooks/useSearch";
import { COUNTRIES, LANGUAGES } from "../../lib/regions";
import { useLocation } from "../../lib/location";
import { CATEGORY_IDS, getPlaylists } from "../../lib/playlists";
import { CategoryCard } from "../../components/cards/CategoryCard";
import { AlbumCard } from "../../components/cards/AlbumCard";
import { ArtistCard } from "../../components/cards/ArtistCard";
import { SectionHeader } from "../../components/ui/SectionHeader";

function SearchView() {
  const params = useSearchParams();
  const initial = params.get("q") ?? "";
  const [query, setQuery] = useState(initial);
  // One country and one language for the whole app: the top bar pills change both.
  const { country, language, setCountry, setLanguage } = useLocation();
  const [type, setType] = useState<"all" | "songs" | "albums" | "artists" | "videos">("all");

  useEffect(() => {
    setQuery(initial);
  }, [initial]);

  const { data, isLoading: loading, error } = useSearchAll(query, { language, country });

  const items = data?.songs ?? [];
  const albums = data?.albums ?? [];
  const artists = data?.artists ?? [];
  const videos = data?.videos ?? [];
  const categories = getPlaylists(CATEGORY_IDS);

  return (
    <>
      <TopBar initialQuery={initial} />

      <div className="filter-row">
        <select className="select-pill" value={language} onChange={(event) => setLanguage(event.target.value)} aria-label="Language">
          {LANGUAGES.map((option) => (
            <option key={option.code} value={option.code}>{option.label}</option>
          ))}
        </select>
        <select className="select-pill" value={country} onChange={(event) => setCountry(event.target.value)} aria-label="Country">
          {COUNTRIES.map((option) => (
            <option key={option.code} value={option.code}>{option.label}</option>
          ))}
        </select>
      </div>

      {!query && (
        <section className="section">
          <SectionHeader title="Browse all" />
          <div className="category-grid">
            {categories.map((playlist) => (
              <CategoryCard key={playlist.id} playlist={playlist} />
            ))}
          </div>
        </section>
      )}

      {query && (
        <>
          <div className="chip-row">
            {([
              ["all", "All"],
              ["songs", "Songs"],
              ["albums", "Albums"],
              ["artists", "Artists"],
              ["videos", "Videos"],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className="filter-chip"
                data-active={type === value}
                onClick={() => setType(value)}
              >
                {label}
              </button>
            ))}
          </div>

          <section className="section" style={{ paddingTop: 8 }}>
            {loading && (
              <p style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--text-secondary)" }}>
                <Loader2 className="spinner" size={16} /> Searching for “{query}”…
              </p>
            )}

            {error && (
              <p style={{ display: "flex", alignItems: "center", gap: 8, color: "#f87171" }}>
                <AlertCircle size={16} /> {error.message}
              </p>
            )}
          </section>

          {artists.length > 0 && (type === "all" || type === "artists") && (
            <section className="section">
              <h2 className="section-title">Artists</h2>
              <div className="artist-grid">
                {artists.map((artist) => (
                  <ArtistCard key={artist.id} artist={artist} />
                ))}
              </div>
            </section>
          )}

          {albums.length > 0 && (type === "all" || type === "albums") && (
            <section className="section">
              <h2 className="section-title">Albums</h2>
              <div className="card-grid">
                {albums.map((album) => (
                  <AlbumCard key={album.id} album={album} />
                ))}
              </div>
            </section>
          )}

          {videos.length > 0 && (type === "all" || type === "videos") && (
            <section className="section">
              <h2 className="section-title">Videos</h2>
              <TrackList items={videos} />
            </section>
          )}

          {(type === "all" || type === "songs") && (
            <section className="section">
              <h2 className="section-title">Songs</h2>

              {!loading && !error && items.length === 0 && albums.length === 0 && artists.length === 0 && (
                <p style={{ color: "var(--text-secondary)" }}>Nothing found. Try another search, language or country.</p>
              )}

              {items.length > 0 && <TrackList items={items} />}
            </section>
          )}
        </>
      )}
    </>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={null}>
      <SearchView />
    </Suspense>
  );
}
