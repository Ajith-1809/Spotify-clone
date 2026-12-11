/**
 * Shared, short-lived memory of cover URLs that just exhausted their retries.
 * The same artwork appears in several places (home shelves, search grid, sidebar
 * rows) and those unmount on every navigation, so a per-component failure flag
 * would replay the whole ladder - 64 covers x 5 attempts on a home reload - while
 * the CDN is still throttling. Failing fast for a couple of minutes costs one
 * placeholder instead.
 */
const COOLDOWN_MS = 2 * 60 * 1000;
const MAX_ENTRIES = 500;

const gaveUpAt = new Map<string, number>();

/** Remember that `src` gave up; later mounts show the placeholder until it expires. */
export function markCoverGivenUp(src: string): void {
  gaveUpAt.delete(src);
  gaveUpAt.set(src, Date.now());

  if (gaveUpAt.size > MAX_ENTRIES) {
    const oldest = gaveUpAt.keys().next().value;
    if (oldest !== undefined) gaveUpAt.delete(oldest);
  }
}

/** True while `src` is still within its cooldown, so it should not be requested. */
export function isCoverCoolingDown(src: string): boolean {
  const at = gaveUpAt.get(src);
  if (at === undefined) return false;

  if (Date.now() - at >= COOLDOWN_MS) {
    gaveUpAt.delete(src);
    return false;
  }
  return true;
}

/** Forget `src`, e.g. before an explicit retry or when it loads successfully. */
export function clearCoverCooldown(src: string): void {
  gaveUpAt.delete(src);
}
