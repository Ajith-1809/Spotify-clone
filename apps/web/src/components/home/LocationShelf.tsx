"use client";

import { useMemo } from "react";
import { useLocation } from "../../lib/location";
import { countryWithArticle, locationShelf } from "../../lib/playlists";
import { SectionHeader } from "../ui/SectionHeader";
import { CoverShelf } from "./CoverShelf";

/** Spotify shows a country shelf ("Popular in India"); ours follows the pill in the top bar. */
export function LocationShelf() {
  const { country, language, ready } = useLocation();
  const items = useMemo(() => locationShelf(country, language), [country, language]);

  return (
    <section className="section">
      <SectionHeader title={`Popular in ${countryWithArticle(country)}`} />
      <CoverShelf playlists={items} enabled={ready} />
    </section>
  );
}
