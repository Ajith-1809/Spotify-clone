/**
 * The source's song results mix real tracks with uploads that are not the
 * original recording: karaoke versions, 8D edits, "rendition" fillers, beat
 * sellers and chart-brand compilations such as "Top 50 Songs 2017 — Buddhist
 * Awakening Maestro". Every pattern here was added for a row that actually
 * appeared in a playlist, and nothing looks at duration: live, unplugged,
 * acoustic, remix and indie tracks are all kept.
 */
// Chinese reupload tags: "R&B每日新歌｜完整版", "…｜完整版 中国风", and the
// "…纯音乐专辑" compilations. Matched on the title or the album name.
const CHINESE_UPLOAD_TAG = /完整版|每日新歌|纯音乐/;

const TITLE_PATTERNS: RegExp[] = [
  /\bkaraoke\b/i,
  /\b8[\s-]?d\s+(?:audio|song|version)\b/i,
  // "Kannada Evergreen Melodies - Rendition", "… (Made Famous By Coldplay)",
  // "Piano Tribute Players".
  /\b(?:rendition|made popular by|originally performed by|in the style of|tribute (?:to|version|album|song))\b/i,
  /\b(?:backing tracks?|sing[\s-]?along version)\b/i,
  /\btype beats?\b/i,
  // Covers tagged in parentheses: "(Slow Rock Cover)", "(Cover Version)",
  // "(Romantic RNB Cover)". A bare "cover" is left alone, so a real title like
  // "Cover Me" survives.
  /\(\s*[^()]{0,24}\bcover\w*(?:\s+version)?\s*\)/i,
  /\bmashups?\b/i,
  // Compilations named after the chart: "Top 50 Buddhist Songs 2017",
  // "Top Hits 2026 (New Popular Songs 2026 Best English Songs Best Music)".
  /^top\s*(?:\d+[^(]*\b(?:songs?|hits?|music)\b|(?:hits|songs|charts|music)\b)/i,
  // Vietnamese upload titles that describe themselves: "SAU NÀY ANH CƯỚI AI RỒI -
  // nhạc mới 2026 hay nhất", "THƯ GIÃN VỚI NHẠC BOSANOVA LATIN HAY NHẤT 2026".
  /\bnhạc (?:mới|hot|trẻ)\b/i,
  /\bnhạc\b.{0,40}\bhay nhất\b/i,
  CHINESE_UPLOAD_TAG,
  // Translated covers tag the language instead of the word "cover":
  // "Andamanaya (Tagalog)", "Ocean Deep (Tagalog Version)", "I Love You
  // Goodbye Tagalog (Male)", "ANDAMANAYA tagalog (Seth)". The tag has to end the
  // title (only a short performer parenthetical may follow), so a lyric that
  // mentions the word — "… (Tagalog Hugot Songs, …)" — is not matched, and a
  // Tagalog-language original, which needs no language tag, is left alone.
  /.+\btagalog\b(?:\s*[-/&]\s*english)?(?:\s+(?:version|ver\.?|male|female|girl|boy))*\s*\)?\s*(?:\([^()]{0,20}\))?\s*$/i,
  // Uploads tag a genre after a single pipe: "PORQUE | SOULFUL BLUES",
  // "ALAM KO | SOULFUL BLUES". One pipe is common in real titles ("Arz Kiya
  // Hai | Coke Studio Bharat"), so the tail has to be genre words and nothing
  // else; "opm" is left out because it also tags real songs.
  /[^|]\|\s*(?:(?:soulful|slow|chill|acoustic|romantic|smooth|classic)\s+)?(?:blues|jazz|r&b|rnb|soul|pop|rock|reggae|ballad)\s*$/i,

  // "BEST OF AFROBEATS NAIJA (Afrobeat Mix 2026)".
  /^(?:the )?best of\b.{0,60}\b(?:mix|playlist|collection|songs)\b/i,
  // Generic lo-fi beats uploads: "Chill Lofi Beats Sixteen", "Lofi Coding Beats".
  /^\s*(?:chill\s+)?lo[-\s]?fi\b[^!?]{0,40}\bbeats?\b/i,
  // Shouty upload titles tagging the genre between dashes:
  // "CADEIRA CATIVA - SERTANEJO - HIT DO MOMENTO".
  /\s-\s[A-ZÀ-ÖØ-Þ]{5,}\s-\s/,
  // Uploads ending in a "(HIT)" tag: "Se Eu Te Ligar - Sertanejo Modão Raiz (HIT)".
  /\s-\s[^(]*\(\s*hit\s*\)\s*$/i,
];

// Uploads cram search keywords into one parenthesis: "… (Hygge OPM, Hugot Love
// Songs, Tagalog Music, Viral OPM Hits, OPM Favorites, 2026)". A real
// parenthetical — "(feat. A, B)", "(From \"X\")", "(Rock Version)", a live
// recording's city and date — holds at most a couple of commas, so the shape
// needs four or more comma-separated segments and at least two keyword phrases.
const PARENTHETICAL = /\(([^()]*)\)/g;
const KEYWORD_SEGMENT =
  /\b(?:songs?|hits?|music|opm|playlists?|favorites?|trending|viral|hugot|pinoy|tagalog|spotify)\b/i;

function hasStuffedParenthetical(title: string): boolean {
  for (const match of title.matchAll(PARENTHETICAL)) {
    const segments = match[1].split(",").map((segment) => segment.trim()).filter(Boolean);
    if (segments.length < 4) continue;
    if (segments.filter((segment) => KEYWORD_SEGMENT.test(segment)).length >= 2) return true;
  }
  return false;
}

// Description-style titles put a genre and a mood phrase around a dash:
// "Japanese J-Pop Songs – Tokyo Love and Dreams". A dash alone is common in real
// titles, so the descriptor word has to be there too; hyphens are everywhere
// ("Hukum - Thalaivar Alappara - Tamil"), so there the genre name does the work.
const DASH_SEPARATOR = /\s[–—]\s/;
const SPACED_DASH = /\s[-–—]\s/;
const DESCRIPTOR_WORD =
  /\b(?:songs?|music|vibes?|mixes?|anthems?|mood|chill|relax(?:ing)?|study|sleep|best|collection|lounge|cafe|café|playlist|compilation|medley|hits)\b/i;
const GENRE_NAME = /\b(?:j-?pop|k-?pop|c-?pop|city ?pop)\b/i;

// Cover uploads from brand channels: "Kick Back (Cover)" by "J-POP CHANNEL
// PROJECT", "WORK (Cover Ver.) [Mixed]" on a "Must-Have J-POP" hits album.
// A real cover by a working artist ("Wicked Game (Cover)" — Theory of a Deadman)
// has neither a brand name nor a hits album, so it survives.
const COVER_TAG = /\bcover(?:\s*(?:ver|version)\.?)?\b/i;
const BRAND_ARTIST = /\b(?:channels?|covers?|karaoke|tribute band|hits?)\b/i;
const COMPILATION_ALBUM = /\b(?:hits?|songs?|popular|best of|must-?have|top \d+)\b/i;

const ARTIST_PATTERNS: RegExp[] = [
  /\bkaraoke\b/i,
  /\b(?:rendition|cover band)\b/i,
  // Cover channels: "Job Covers".
  /covers?$/i,
  // Chart-brand channels rather than performers: "Forró Hits", "Hits Do Brasil",
  // "Viral Hits", "Etrusco Music", "Gym Music".
  /\bhits\b/i,
  /\bmusic\b/i,
  // Upload channels that sign themselves: "PMV OFFICIAL CHANNEL". Bare
  // "channel" is left alone, so the real artist Channel Tres survives.
  /\bofficial channel\b/i,
  /\bcity ?pop\b/i,
  /\bparty tyme\b/i,
  // A remix channel rather than an act ("SS Remix, Nguyễn Thạc Bảo Ngọc").
  /^ss remix$/i,
  // Brand channels mixing a station name with a genre: "Rádio Chapéu Sertanejão".
  // A bare "Rádio" would also swallow the real band Rádio Táxi.
  /^r[áa]dio\b.*\b(?:sertanej|forr[óo]|piseiro|mod[ãa]o|pagode)\b/i,
  // "Lofi Hip-Hop Beats", "Lofi Chill Hip Hop Beat", "Mandarin Lofi Melody Lab".
  /^lo[-\s]?fi\b.*\bbeats?\b/i,
  /\blo[-\s]?fi\b.*\b(?:lab|melody|chill|sleep|study|radio)\b/i,
  /\bbacking tracks?\b/i,
  // Channel names that are just the local word for "music"/"songs":
  // "Nhạc top 1 Việt Nam", "ThaiTune เพลงไทย".
  /\bnhạc\b/i,
  /เพลง/,
  /^various artists$/i,
];

type FilterableTrack = { title: string; artists: { name: string }[]; album?: { title: string } | null };

export function isNonOriginalUpload(track: FilterableTrack): boolean {
  const title = track.title.trim();
  if (TITLE_PATTERNS.some((pattern) => pattern.test(title))) return true;

  // Uploads tag their titles ("… #New #POP #B"); catalog titles do not.
  if (/\s#[\p{L}\p{N}]/u.test(title)) return true;

  // Uploads cram a description into the title with several pipes
  // ("Timro aakhama |New Nepali Pop Song 2026| Bikash | Arumusic Official");
  // one pipe is common in legitimate titles ("Arz Kiya Hai | Coke Studio Bharat").
  if ((title.match(/\|/g) ?? []).length >= 2) return true;

  if (hasStuffedParenthetical(title)) return true;

  if (DASH_SEPARATOR.test(title) && DESCRIPTOR_WORD.test(title)) return true;
  if (GENRE_NAME.test(title) && (SPACED_DASH.test(title) || DESCRIPTOR_WORD.test(title))) return true;

  const artistNames = track.artists.map((artist) => artist.name.trim());
  const albumTitle = track.album?.title ?? "";

  if (albumTitle && CHINESE_UPLOAD_TAG.test(albumTitle)) return true;

  if (COVER_TAG.test(title)) {
    if (artistNames.some((name) => BRAND_ARTIST.test(name)) || COMPILATION_ALBUM.test(albumTitle)) return true;
  }

  return artistNames.some((name) => ARTIST_PATTERNS.some((pattern) => pattern.test(name)));
}

/**
 * Non-Filipino regional acts that reach the Filipino lists: Indian film
 * composers and singers, and Nepali singers. A romanised Tamil, Hindi or Nepali
 * song looks exactly like an English or Tagalog title in Latin script, so the
 * script guard cannot see it; the people credited on it can. Used only for the
 * Filipino lists (script="tl"), where none of these names is a local act.
 *
 * Frozen net, deliberately not a growing blocklist. Admission rule: a name is
 * added only when a row carrying it appears in a tagalog-led batch (the tl
 * queries all name the language). A foreign row under an "opm ..." query is a
 * query problem — fix the query set, not this list. The list under-catches by
 * nature (one observed page of 20 Bhojpuri/Nepali rows matched 3 names here),
 * so it complements the query wording rather than replacing it.
 */
const REGIONAL_ARTIST =
  /\b(?:ken karunaas|g\.?\s?v\.?\s?prakash(?: kumar)?|shashwat sachdev|arijit singh|sai abhyankkar|shruti haasan|thaman\.?\s?s|hiphop tamizha|anirudh ravichander|nischal dawadi|shanti shree pariyar)\b/i;

export function isRegionalArtistTrack(track: { artists: { name: string }[] }): boolean {
  return track.artists.some((artist) => REGIONAL_ARTIST.test(artist.name));
}

/**
 * Drops non-original uploads. The unscreened list comes back only when nothing
 * at all survives, so a broken query still shows something instead of a blank
 * page — but real results are never padded with uploads.
 */
export function filterOriginal<T extends FilterableTrack>(tracks: T[]): T[] {
  const kept = tracks.filter((track) => !isNonOriginalUpload(track));
  return kept.length ? kept : tracks;
}
