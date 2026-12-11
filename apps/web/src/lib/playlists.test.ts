import test from "node:test";
import assert from "node:assert/strict";

import { countryPlaylists, countryWithArticle, getPlaylist, languagePlaylists } from "./playlists";

/**
 * Generated cards are built on the fly, so their pages depend on the id alone.
 * These tests lock the id format: a card's own id must open that same card.
 */

test("every country card opens from its own id", () => {
  const pairs = [
    ["US", "en"],
    ["IN", "ta"],
    ["MX", "es"],
    ["JP", "ja"],
    ["BR", "en"],
    ["PH", "fil"],
  ] as const;

  for (const [country, language] of pairs) {
    const cards = countryPlaylists(country, language);
    // The language is not part of the id, so the page passes the picked one.
    for (const card of cards) {
      const resolved = getPlaylist(card.id, language);
      assert.ok(resolved, `${card.id} (${country}/${language}) must resolve`);
      assert.equal(resolved.title, card.title);
      assert.equal(resolved.query, card.query);
      assert.equal(resolved.language, language);
      assert.equal(resolved.country, country);
    }
  }
});

test("the trending and new cards read naturally", () => {
  assert.equal(getPlaylist("country-us-trending")?.title, "Trending in the United States");
  assert.equal(getPlaylist("country-us-trending")?.query, "trending English songs");
  assert.equal(getPlaylist("country-in-trending", "ta")?.query, "trending Tamil songs");
  assert.equal(getPlaylist("country-us-new")?.title, "New songs in the United States");
  assert.equal(getPlaylist("country-us-new")?.query, "English new songs 2026");
  assert.equal(getPlaylist("country-in-new")?.title, "New songs in India");
  assert.equal(getPlaylist("country-in-new", "ta")?.title, "New Tamil songs");
  assert.equal(getPlaylist("country-in-new", "ta")?.query, "Tamil new songs 2026");
});

test("a genre card names the country, not its language", () => {
  // The US music word is "English", which is a language and not the country.
  assert.equal(getPlaylist("country-us-pop")?.title, "Pop in the United States");
  assert.equal(getPlaylist("country-us-rap")?.title, "Rap in the United States");
  assert.equal(getPlaylist("country-us-rock")?.title, "Rock in the United States");
  assert.equal(getPlaylist("country-us-chill")?.title, "Chill songs in the United States");
  // The search keeps the music word, so the provider still finds the songs.
  assert.equal(getPlaylist("country-us-pop")?.query, "English pop");
  // A picked language still reads as the adjective.
  assert.equal(getPlaylist("country-us-pop", "es")?.title, "Spanish pop");
});

test("a card description names the country only once", () => {
  for (const country of ["US", "IN", "JP", "BR"]) {
    for (const card of countryPlaylists(country)) {
      const name = countryWithArticle(country);
      const count = card.description.split(name).length - 1;
      assert.ok(count <= 1, `${card.id} repeats "${name}": ${card.description}`);
    }
  }
});

test("a country name that takes an article keeps it in the text", () => {
  for (const country of ["US", "GB", "NL", "AE", "PH"]) {
    const card = getPlaylist(`country-${country.toLowerCase()}-top`);
    const name = countryWithArticle(country);
    assert.equal(card?.title, `Top hits in ${name}`);
    // The title names the country once, so the description adds no second name.
    assert.equal(card?.description, `Top hits in ${name} — picked for you.`);
    // The search keeps the plain name, so the provider still finds the songs.
    assert.equal(card?.query, `top hits ${name.replace("the ", "")}`);
  }

  // Countries without an article read the same as before.
  assert.equal(getPlaylist("country-in-top")?.title, "Top hits in India");
  // A language other than the country's own names the language, not the country.
  assert.equal(getPlaylist("country-us-top", "es")?.title, "Top hits in Spanish");
});

test("a country id without a language uses the country's own music", () => {
  assert.equal(getPlaylist("country-in-pop")?.title, "Pop in India");
  assert.equal(getPlaylist("country-in-pop")?.language, "hi");
  assert.equal(getPlaylist("country-in-pop", "ta")?.title, "Tamil pop");
  assert.equal(getPlaylist("country-in-pop", "ta")?.language, "ta");
});

test("every generated language card opens from its own id", () => {
  // These languages have no catalogue playlists, so all cards are generated.
  // zh-CN also checks that a hyphenated code survives the trip through the id.
  for (const language of ["zh-CN", "fil", "ta"]) {
    const cards = languagePlaylists(language).filter((card) => card.id.startsWith("language-"));
    assert.ok(cards.length > 0, `${language} must have generated cards`);
    for (const card of cards) {
      const resolved = getPlaylist(card.id);
      assert.ok(resolved, `${card.id} must resolve`);
      assert.equal(resolved.title, card.title);
      assert.equal(resolved.query, card.query);
      assert.equal(resolved.language, language);
    }
  }

  assert.equal(getPlaylist("language-zh-cn-hits")?.language, "zh-CN");
  assert.equal(getPlaylist("language-zh-cn-hits")?.title, "Top hits in Mandarin");
});
