/**
 * The source ignores the language hint: a Vietnamese query still returns Hindi
 * film songs and K-pop, and a Mandarin one returns Tamil and Japanese tracks.
 * Like the decade filter, this enforces the playlist's claim server-side, but on
 * writing system instead of release year.
 *
 * Vietnamese and Filipino use the Latin alphabet, so only Vietnamese (which has
 * letters no other Latin language uses) and the non-Latin scripts can be told
 * apart; Filipino gets the weaker "Latin only" rule, which still drops
 * Devanagari, CJK, Thai and Arabic rows.
 */
export type TrackScript = "vi" | "zh" | "th" | "tl";

// Letters and tone marks that only Vietnamese uses (ă â đ ê ô ơ ư plus the
// hooked/tone-marked vowels). Shared accents like é or ó are not enough.
const VIETNAMESE = /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;
const CJK = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u;
const THAI = /[\u0e00-\u0e7f]/u;
// Anything that is not a Latin letter, digit, space, punctuation or symbol.
const NON_LATIN_LETTER = /[^\p{Script=Latin}\p{N}\p{P}\p{S}\p{Z}\p{M}]/u;

type ScriptTrack = { title: string; artists: { name: string }[]; album?: { title: string } | null };

function textOf(track: ScriptTrack): string {
  const artists = track.artists.map((artist) => artist.name).join(" ");
  return `${track.title} ${artists} ${track.album?.title ?? ""}`;
}

export function isInScript(track: ScriptTrack, script: TrackScript): boolean {
  const text = textOf(track);
  switch (script) {
    case "vi":
      return VIETNAMESE.test(text);
    case "zh":
      return CJK.test(text);
    case "th":
      return THAI.test(text);
    case "tl":
      return !NON_LATIN_LETTER.test(text);
  }
}

/**
 * Strict, unlike the upload filter: when nothing matches, the list is empty
 * rather than padded with songs in another language. A playlist labelled
 * "Vietnamese" showing Hindi film songs is worse than showing none.
 */
export function filterScript<T extends ScriptTrack>(tracks: T[], script: TrackScript): T[] {
  return tracks.filter((track) => isInScript(track, script));
}
