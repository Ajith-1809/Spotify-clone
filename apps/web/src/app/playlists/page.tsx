"use client";

import { useMemo } from "react";
import { TopBar } from "../../components/shell/TopBar";
import { CoverShelf } from "../../components/home/CoverShelf";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { useLocation } from "../../lib/location";
import { COUNTRIES, LANGUAGES, labelFor } from "../../lib/regions";
import {
  countryPlaylists,
  countryWithArticle,
  globalTrending,
  languagePlaylists,
} from "../../lib/playlists";

export default function PlaylistsPage() {
  const { country, language, ready, setCountry, setLanguage } = useLocation();
  const countryLabel = countryWithArticle(country);
  const languageLabel = labelFor(LANGUAGES, language);

  // Both lists follow the pickers below, so a change replaces every shelf.
  const local = useMemo(() => countryPlaylists(country, language), [country, language]);
  // The language shelf hides a card the country shelf already shows.
  const inLanguage = useMemo(() => {
    const shown = new Set(local.map((playlist) => playlist.title));
    return languagePlaylists(language).filter((playlist) => !shown.has(playlist.title));
  }, [local, language]);
  const global = useMemo(() => globalTrending(), []);

  return (
    <>
      <TopBar />

      <section className="section" style={{ paddingTop: 8 }}>
        <h1 className="section-title" style={{ fontSize: "2rem", marginBottom: 8 }}>
          Playlists
        </h1>
        <p className="page-subtitle">
          Cards for {countryLabel} in {languageLabel}, and the charts that travel worldwide.
        </p>
        <div className="chip-row" style={{ padding: 0 }}>
          <select
            className="select-pill"
            value={country}
            onChange={(event) => setCountry(event.target.value)}
            aria-label="Country"
          >
            {COUNTRIES.map((option) => (
              <option key={option.code} value={option.code}>{option.label}</option>
            ))}
          </select>
          <select
            className="select-pill"
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
            aria-label="Language"
          >
            {LANGUAGES.map((option) => (
              <option key={option.code} value={option.code}>{option.label}</option>
            ))}
          </select>
        </div>
      </section>

      <section className="section">
        <SectionHeader title={`Popular in ${countryLabel}`} />
        <CoverShelf playlists={local} enabled={ready} />
      </section>

      <section className="section">
        <SectionHeader title={`Music in ${languageLabel}`} />
        <CoverShelf playlists={inLanguage} enabled={ready} />
      </section>

      <section className="section">
        <SectionHeader title="Global trending" />
        <CoverShelf playlists={global} />
      </section>
    </>
  );
}
