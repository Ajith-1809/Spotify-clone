/**
 * Address of the API, as the browser sees it.
 *
 * The address is read at run time from `/api-config.json`, so a new API address
 * needs only a new config file on the site, never a new web build. The value in
 * `NEXT_PUBLIC_API_URL` (or the local default) is used until the file loads, and
 * stays in use when the file is missing or empty.
 */
let base = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/+$/, "");

let loaded: Promise<void> | null = null;

export function apiBase(): string {
  return base;
}

export function ensureApiBase(): Promise<void> {
  loaded ??= load();
  return loaded;
}

async function load(): Promise<void> {
  try {
    const res = await fetch("/api-config.json", { cache: "no-store" });
    if (!res.ok) return;
    const body = (await res.json()) as { apiUrl?: unknown };
    if (typeof body?.apiUrl === "string" && /^https?:\/\//.test(body.apiUrl)) {
      base = body.apiUrl.replace(/\/+$/, "");
    }
  } catch {
    // No config file: keep the built address.
  }
}
