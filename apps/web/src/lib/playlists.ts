// The catalog lives in @spotify-clone/types. Re-exported here to keep existing
// import paths.
export type { CatalogPlaylist as Playlist } from "@spotify-clone/types/catalog";
export {
  PLAYLISTS,
  getPlaylists,
  CATEGORY_IDS,
} from "@spotify-clone/types/catalog";

import {
  PLAYLISTS,
  getPlaylist as catalogPlaylist,
  getPlaylists,
  type CatalogPlaylist,
} from "@spotify-clone/types/catalog";
import { COUNTRIES, LANGUAGES, labelFor } from "./regions";

/**
 * The word used in searches for a country's music. Countries that share a
 * language share the word, so "Arabic pop" serves Egypt and Saudi Arabia alike.
 * These queries were checked against the provider for several languages.
 */
const COUNTRY_ADJECTIVE: Record<string, string> = {
  US: "English",
  GB: "English",
  CA: "English",
  AU: "English",
  NZ: "English",
  IE: "English",
  SG: "English",
  IN: "Hindi",
  PK: "Urdu",
  BD: "Bengali",
  LK: "Sinhala",
  NP: "Nepali",
  BR: "Portuguese",
  PT: "Portuguese",
  MX: "Spanish",
  AR: "Spanish",
  CL: "Spanish",
  CO: "Spanish",
  PE: "Spanish",
  VE: "Spanish",
  EC: "Spanish",
  ES: "Spanish",
  FR: "French",
  BE: "French",
  NL: "Dutch",
  DE: "German",
  AT: "German",
  CH: "German",
  IT: "Italian",
  GR: "Greek",
  SE: "Swedish",
  NO: "Norwegian",
  DK: "Danish",
  FI: "Finnish",
  IS: "Icelandic",
  PL: "Polish",
  CZ: "Czech",
  SK: "Slovak",
  HU: "Hungarian",
  RO: "Romanian",
  BG: "Bulgarian",
  RS: "Serbian",
  HR: "Croatian",
  SI: "Slovenian",
  RU: "Russian",
  UA: "Ukrainian",
  TR: "Turkish",
  IL: "Hebrew",
  AE: "Arabic",
  SA: "Arabic",
  QA: "Arabic",
  KW: "Arabic",
  EG: "Arabic",
  MA: "Arabic",
  DZ: "Arabic",
  TN: "Arabic",
  ZA: "South African",
  NG: "Nigerian",
  GH: "Ghanaian",
  KE: "Kenyan",
  TZ: "Tanzanian",
  JP: "Japanese",
  KR: "Korean",
  CN: "Chinese",
  TW: "Chinese",
  HK: "Chinese",
  MY: "Malaysian",
  ID: "Indonesian",
  TH: "Thai",
  VN: "Vietnamese",
  PH: "Filipino",
};

/** The service's main interface language for each country. */
const COUNTRY_LANGUAGE: Record<string, string> = {
  IN: "hi",
  PK: "ur",
  BD: "bn",
  LK: "si",
  NP: "ne",
  BR: "pt",
  PT: "pt",
  MX: "es",
  AR: "es",
  CL: "es",
  CO: "es",
  PE: "es",
  VE: "es",
  EC: "es",
  ES: "es",
  FR: "fr",
  BE: "fr",
  NL: "nl",
  DE: "de",
  AT: "de",
  CH: "de",
  IT: "it",
  GR: "el",
  SE: "sv",
  NO: "no",
  DK: "da",
  FI: "fi",
  IS: "is",
  PL: "pl",
  CZ: "cs",
  SK: "sk",
  HU: "hu",
  RO: "ro",
  BG: "bg",
  RS: "sr",
  HR: "hr",
  SI: "sl",
  RU: "ru",
  UA: "uk",
  TR: "tr",
  IL: "he",
  AE: "ar",
  SA: "ar",
  QA: "ar",
  KW: "ar",
  EG: "ar",
  MA: "ar",
  DZ: "ar",
  TN: "ar",
  KE: "sw",
  TZ: "sw",
  JP: "ja",
  KR: "ko",
  CN: "zh-CN",
  TW: "zh-TW",
  HK: "zh-TW",
  MY: "ms",
  ID: "id",
  TH: "th",
  VN: "vi",
  PH: "tl",
};

const GRADIENTS: [string, string][] = [
  ["#e13300", "#ff4632"],
  ["#7358ff", "#1e3264"],
  ["#148a08", "#cdf564"],
  ["#8d67ab", "#e8115b"],
  ["#477d95", "#1e3264"],
  ["#bc5900", "#f5c542"],
  ["#b02897", "#503750"],
  ["#0b6e4f", "#45c98b"],
];

/** A stable colour pair per card, so two country cards never look the same. */
function gradientFor(seed: string): [string, string] {
  let sum = 0;
  for (const character of seed) sum += character.charCodeAt(0);
  return GRADIENTS[sum % GRADIENTS.length]!;
}

interface Kind {
  key: string;
  /**
   * `place` follows in/from: "Trending in India", "Trending in Tamil". `own`
   * is true when the card follows the country's own language.
   */
  title: (place: string, own: boolean) => string;
  /** `style` goes before a noun: "Tamil pop", "English rap". */
  query: (place: string, style: string) => string;
}

/**
 * A genre card. A picked language goes before the words: "Tamil pop". The
 * country's own music word is often its language, and "English pop" would name
 * England, so that card names the country after "in": "Pop in India".
 */
function genreKind(key: string, words: string, search: string): Kind {
  return {
    key,
    title: (place, own) => (own ? `${words} in ${place}` : `${place} ${words.toLowerCase()}`),
    query: (_place, style) => `${style} ${search}`,
  };
}

/** The country playlists a shelf can ask for. Each kind is one search. */
const KINDS: Kind[] = [
  { key: "trending", title: (place) => `Trending in ${place}`, query: (_place, style) => `trending ${style} songs` },
  { key: "new", title: (place, own) => (own ? `New songs in ${place}` : `New ${place} songs`), query: (_place, style) => `${style} new songs 2026` },
  { key: "top", title: (place) => `Top hits in ${place}`, query: (place) => `top hits ${place}` },
  genreKind("pop", "Pop", "pop"),
  genreKind("rap", "Rap", "rap"),
  genreKind("rock", "Rock", "rock"),
  { key: "love", title: (place) => `Love songs in ${place}`, query: (place) => `love songs ${place}` },
  genreKind("party", "Party songs", "party songs"),
  genreKind("classics", "Classics", "classics"),
  genreKind("chill", "Chill songs", "chill"),
  genreKind("indie", "Indie", "indie"),
];

const KIND_BY_KEY = new Map(KINDS.map((kind) => [kind.key, kind]));

/** Country names that take "the" in English: the United States, the Philippines. */
const ARTICLE_COUNTRIES = new Set(["US", "GB", "NL", "AE", "PH"]);

/** The country name as it reads in a sentence: "the United States", "India". */
export function countryWithArticle(country: string): string {
  const label = labelFor(COUNTRIES, country);
  return ARTICLE_COUNTRIES.has(country) ? `the ${label}` : label;
}

/** The main music language for a country. */
export function countryLanguage(country: string): string {
  return COUNTRY_LANGUAGE[country] ?? "en";
}

/**
 * One playlist for the selected country, built on the client. The catalogue
 * only carries playlists for a dozen countries, so these cards are what make
 * every home shelf follow the country in the top bar.
 */
export function countryPlaylist(
  country: string,
  key: string,
  language: string = countryLanguage(country),
): CatalogPlaylist {
  const kind = KIND_BY_KEY.get(key) ?? KINDS[0]!;
  // Titles read "Top hits in the United States", but the search drops "the".
  const plainLabel = labelFor(COUNTRIES, country);
  const countryLabel = countryWithArticle(country);
  // A language other than the country's own turns the card into that language's
  // music, so the title and the search follow the picker too.
  const ownLanguage = language === countryLanguage(country);
  const place = ownLanguage ? countryLabel : LANGUAGE_NAME[language] ?? countryLabel;
  const placeInQuery = ownLanguage ? plainLabel : place;
  const style = ownLanguage ? COUNTRY_ADJECTIVE[country] ?? plainLabel : place;
  const title = kind.title(place, ownLanguage);
  return {
    id: `country-${country.toLowerCase()}-${kind.key}`,
    title,
    // The title says the country for its own music, so only a language card
    // needs the country here: "Tamil pop — picked for India."
    description: ownLanguage ? `${title} — picked for you.` : `${title} — picked for ${countryLabel}.`,
    owner: "Spotify",
    query: kind.query(placeInQuery, style),
    language,
    country,
    gradient: gradientFor(`${country}-${kind.key}`),
    tracksLabel: title,
  };
}

function countryPlaylistsFor(country: string, keys: string[], language?: string): CatalogPlaylist[] {
  return keys.map((key) => countryPlaylist(country, key, language));
}

/** Every generated card for a country, for the playlists page. */
export function countryPlaylists(country: string, language?: string): CatalogPlaylist[] {
  return KINDS.map((kind) => countryPlaylist(country, kind.key, language));
}

/** English names for the language codes, used in search queries. */
const LANGUAGE_NAME: Record<string, string> = {
  en: "English",
  hi: "Hindi",
  es: "Spanish",
  pt: "Portuguese",
  fr: "French",
  de: "German",
  it: "Italian",
  nl: "Dutch",
  sv: "Swedish",
  da: "Danish",
  no: "Norwegian",
  fi: "Finnish",
  pl: "Polish",
  cs: "Czech",
  sk: "Slovak",
  hu: "Hungarian",
  ro: "Romanian",
  bg: "Bulgarian",
  ru: "Russian",
  uk: "Ukrainian",
  el: "Greek",
  tr: "Turkish",
  ar: "Arabic",
  fa: "Persian",
  he: "Hebrew",
  ur: "Urdu",
  bn: "Bengali",
  ta: "Tamil",
  te: "Telugu",
  ml: "Malayalam",
  kn: "Kannada",
  mr: "Marathi",
  gu: "Gujarati",
  pa: "Punjabi",
  ja: "Japanese",
  ko: "Korean",
  "zh-CN": "Mandarin",
  "zh-TW": "Mandarin",
  th: "Thai",
  vi: "Vietnamese",
  id: "Indonesian",
  ms: "Malay",
  fil: "Filipino",
  sw: "Swahili",
};

interface LanguageKind {
  key: string;
  title: (name: string) => string;
  query: (name: string) => string;
}

/** The cards a language gets when the catalogue has none of its own. */
const LANGUAGE_KINDS: LanguageKind[] = [
  { key: "hits", title: (name) => `Top hits in ${name}`, query: (name) => `${name} hit songs` },
  { key: "pop", title: (name) => `${name} pop`, query: (name) => `${name} pop` },
  { key: "classics", title: (name) => `${name} classics`, query: (name) => `${name} classics` },
  { key: "new", title: (name) => `New ${name} songs`, query: (name) => `${name} new songs 2026` },
];

const LANGUAGE_KIND_BY_KEY = new Map(LANGUAGE_KINDS.map((kind) => [kind.key, kind]));

/** One generated playlist for a language, in that language. */
function languagePlaylist(language: string, key: string): CatalogPlaylist {
  const kind = LANGUAGE_KIND_BY_KEY.get(key) ?? LANGUAGE_KINDS[0]!;
  const name = LANGUAGE_NAME[language] ?? language;
  return {
    id: `language-${language.toLowerCase()}-${kind.key}`,
    title: kind.title(name),
    description: `${kind.title(name)} — songs sung in ${name}.`,
    owner: "Spotify",
    query: kind.query(name),
    language,
    country: "US",
    gradient: gradientFor(`${language}-${kind.key}`),
    tracksLabel: kind.title(name),
  };
}

/** Catalogue playlists in a language, then the generated cards that fill it out. */
export function languagePlaylists(language: string): CatalogPlaylist[] {
  const inLanguage = PLAYLISTS.filter((playlist) => playlist.language === language);
  const generated = LANGUAGE_KINDS.map((kind) => languagePlaylist(language, kind.key));
  return [...inLanguage, ...generated].slice(0, 8);
}

/** The worldwide charts on the playlists page. */
const GLOBAL_TRENDING_IDS = [
  "global-50",
  "viral-hits",
  "todays-top-hits",
  "pop-rising",
  "kpop-on",
  "viva-latino",
  "japanese-hits",
  "arabic-hits",
];

export function globalTrending(): CatalogPlaylist[] {
  return getPlaylists(GLOBAL_TRENDING_IDS);
}

/** The language code with its proper case, from a lowercase id part. */
function findLanguage(code: string): string {
  return LANGUAGES.find((option) => option.code.toLowerCase() === code)?.code ?? code;
}

/** Catalog playlists plus the generated country and language playlists, so their pages open. */
export function getPlaylist(id: string, language?: string): CatalogPlaylist | undefined {
  const known = catalogPlaylist(id);
  if (known) return known;
  const country = /^country-([a-z]{2})-([a-z]+)$/.exec(id);
  if (country) return countryPlaylist(country[1]!.toUpperCase(), country[2]!, language);
  // Language codes are two or three letters, and some carry a region: zh-CN.
  const byLanguage = /^language-([a-z]{2,3}(?:-[a-z]{2})?)-([a-z]+)$/.exec(id);
  return byLanguage
    ? languagePlaylist(findLanguage(byLanguage[1]!), byLanguage[2]!)
    : undefined;
}

/** The country's own catalogue playlists, at most `max` of them. */
function localPlaylists(country: string, max: number): CatalogPlaylist[] {
  return PLAYLISTS.filter((playlist) => playlist.country === country).slice(0, max);
}

/** The top row on home: what is trending, then the newest songs, in that place. */
export function homeTopRow(country: string, language?: string): CatalogPlaylist[] {
  return countryPlaylistsFor(country, ["trending", "new"], language);
}

/** Home's shortcut tiles: the country's main lists. */
export function homeShortcuts(country: string, language?: string): CatalogPlaylist[] {
  return countryPlaylistsFor(country, ["top", "pop"], language);
}

/** "Good evening": the country's real lists first, then generated picks. */
export function homeFeatured(country: string, language?: string): CatalogPlaylist[] {
  return countryPlaylistsFor(country, ["rap", "rock"], language);
}

/** The country shelf, under its "Popular in …" header. */
export function locationShelf(country: string, language?: string): CatalogPlaylist[] {
  return [
    ...localPlaylists(country, 4),
    ...countryPlaylistsFor(country, ["love", "party"], language),
  ].slice(0, 7);
}

/** "Made for you": the country's genre mixes. */
export function homeMadeForYou(country: string, language?: string): CatalogPlaylist[] {
  return countryPlaylistsFor(country, ["classics", "chill"], language);
}

/** "Moods & moments": the country's mood mixes. */
export function homeMoods(country: string, language?: string): CatalogPlaylist[] {
  return countryPlaylistsFor(country, ["indie"], language);
}
