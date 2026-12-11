/**
 * Device storage for the app's small settings and history: country, recent
 * tracks and player settings.
 *
 * The web build, an installed desktop build and an installed mobile build all
 * run this code in a WebView, so `window.localStorage` is the device's own
 * storage in every case. No database and no server-side store is involved.
 */

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    // Blocked storage must never break the app.
    return null;
  }
}

export function readText(key: string): string | null {
  try {
    return storage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** A full or blocked storage is ignored: the caller keeps working without a save. */
export function writeText(key: string, value: string): void {
  try {
    storage()?.setItem(key, value);
  } catch {
    // ignored on purpose
  }
}

export function readJson<T>(key: string): T | null {
  const raw = readText(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function writeJson(key: string, value: unknown): void {
  writeText(key, JSON.stringify(value));
}
