# Spotify clone

A Spotify-style music player for the browser. It has a Next.js web app and a
Fastify API. The web app shows search, artist pages, playlists and autoplay
songs. The country and language pickers in the top bar change the home shelves
and the library.

The API finds the songs in a large online catalogue. The browser never names the
catalogue: the API keeps it behind its own routes.

## Layout

| Path | What it holds |
| --- | --- |
| `apps/web` | Next.js 15 web app, routes and UI. |
| `apps/api` | Fastify API: search, covers, image proxy, audio stream, autoplay. |
| `packages/types` | Shared types and the sample playlist catalogue. |

## Requirements

- Node 22 (see `.nvmrc`).
- pnpm.
- `yt-dlp` for audio playback. Put it on `PATH`, or set `YTDLP_PATH`, or install
  it in `apps/api/.venv`.

## Run it

Install the packages once, from the repo root:

```sh
pnpm install
```

Start both apps together:

```sh
pnpm dev
```

Start them in separate terminals:

```sh
pnpm --filter @spotify-clone/api dev
pnpm --filter @spotify-clone/web dev
```

The web app listens on http://localhost:3000. The API listens on
http://localhost:4000; open `/health` to check it.

## Checks

```sh
pnpm typecheck   # web and API types
pnpm test        # web and API tests
pnpm --filter @spotify-clone/web build
```

## Deploy

[`DEPLOY.md`](DEPLOY.md) has the free process: static files on Firebase
Hosting, and the API on one Always Free Oracle machine with Caddy for HTTPS and
`yt-dlp` in `apps/api/.venv`.

## Environment variables

The API reads these values from the environment of the process that starts it.
The API does **not** load `apps/api/.env` by itself. Export the values in your
shell, or start the API with `node --env-file-if-exists=.env --import tsx
src/server.ts` from `apps/api`. `apps/api/.env.example` lists every name.
Every value is optional.

| Name | Default | Use |
| --- | --- | --- |
| `PORT` | `4000` | API port. |
| `CORS_ORIGIN` | empty | Comma-separated web origins. Empty allows any localhost origin, which is for development only. Set the real web address in production. |
| `RATE_LIMIT_MAX` | `50` | Requests allowed per client in one window. |
| `RATE_LIMIT_TIME` | `60` | Window length in seconds. |
| `LOG_LEVEL` | empty | Fastify log level, for example `info`. Empty turns logs off. |
| `YTDLP_PATH` | empty | Path to the `yt-dlp` binary. Empty uses `apps/api/.venv`, then `PATH`. |
| `COUNT_UPSTREAM` | empty | Set `1` to log each catalogue search. It is a measurement aid. |
| `ARTWORK_CACHE` | `apps/api/.data/artwork.json` | The id-to-artwork map the image proxy keeps between restarts. |

The web app loads `apps/web/.env.local` by itself (copy
`apps/web/.env.local.example`). It reads one variable:

| Name | Default | Use |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | Address of the API, as the browser sees it. |
