"use client";

import { useMemo } from "react";
import { TopBar } from "../components/shell/TopBar";
import { SectionHeader } from "../components/ui/SectionHeader";
import { CoverShelf } from "../components/home/CoverShelf";
import { JumpBackIn } from "../components/home/JumpBackIn";
import { LocationShelf } from "../components/home/LocationShelf";
import { useLocation } from "../lib/location";
import {
  homeFeatured,
  homeMadeForYou,
  homeMoods,
  homeShortcuts,
  homeTopRow,
} from "../lib/playlists";

export default function HomePage() {
  const { country, language } = useLocation();

  // Every row is built from the selected country and language, so a change
  // replaces all cards, not just the first ones.
  const topRow = useMemo(() => homeTopRow(country, language), [country, language]);
  const shortcuts = useMemo(() => homeShortcuts(country, language), [country, language]);
  const featured = useMemo(() => homeFeatured(country, language), [country, language]);
  const madeForYou = useMemo(() => homeMadeForYou(country, language), [country, language]);
  const moods = useMemo(() => homeMoods(country, language), [country, language]);

  return (
    <>
      <TopBar />

      <section className="section" style={{ paddingTop: 8 }}>
        <SectionHeader title="Trending and new songs" />
        <CoverShelf playlists={topRow} variant="shortcut" />
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <CoverShelf playlists={shortcuts} variant="shortcut" />
      </section>

      <section className="section">
        <h1 className="section-title" style={{ fontSize: "2rem" }}>Good evening</h1>
        <CoverShelf playlists={featured} />
      </section>

      <JumpBackIn />

      <LocationShelf />

      <section className="section">
        <SectionHeader title="Made for you" href="/library" />
        <CoverShelf playlists={madeForYou} />
      </section>

      <section className="section">
        <SectionHeader title="Moods & moments" href="/library" />
        <CoverShelf playlists={moods} />
      </section>

    </>
  );
}
