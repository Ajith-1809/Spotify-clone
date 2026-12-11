# Deploy for $0

The app has two parts, and only one of them can live on Firebase for free.
Firebase Hosting serves static files, not a Node server.

| Part | Where | Costs |
| --- | --- | --- |
| Web app (`next build` → static files) | Firebase Hosting, Spark plan | $0 |
| API (Fastify, audio stream) | Render free web service, no card | $0 |
| API, fallback | One Always Free Oracle machine, Caddy for HTTPS | $0 |

Part A puts the API on Render. Render asks for no payment card, and it runs the
API as it is. Part B is the fallback: a small machine of your own. That machine
never sleeps, but the Oracle signup asks for a card.

## Part 0: The API on a home machine (current setup)

Render, Frankfurt and the public relays all fail: the audio source answers
`Sign in to confirm you're not a bot` to their addresses, so searched songs do
not play. A home machine with an Indian address passes the check. A free
Cloudflare tunnel then gives that machine a public HTTPS address.

This route is free and needs no card. It needs two things to stay on:

- the API process on the home machine,
- the tunnel process on the same machine.

If either stops, the site stops playing.

The site does not hold the API address in its code. It reads the address from
`/api-config.json` when it starts, so a new tunnel address needs only a new
config file and a file upload. No web build is needed.

### One command

Get `cloudflared` once:
`curl -L -o "$TEMP/cloudflared.exe" https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe`

Then run `scripts/start-api-tunnel.sh`. It starts the API on port 4010, opens a
tunnel, waits until the tunnel answers, writes the new address into
`apps/web/public/api-config.json`, and deploys the file to Firebase. At the end
it prints `Site now uses https://…trycloudflare.com`.

The API already allows the Firebase site origin, so no setting is needed.

To point the site at an address you already have, run
`scripts/publish-api-url.sh https://your-api-address`. This uploads the config
file only.

### Free options, in short

| Option | Cost | Address stays the same? | Needs an account |
| --- | --- | --- | --- |
| Quick tunnel here, with the config file | $0 | No, but the script re-points the site | No |
| Tunnel with a fixed name (Cloudflare, ngrok or Tailscale) | $0 | Yes | Yes, free |
| Oracle Cloud Always Free machine in Mumbai | $0 | Yes | Yes, with a card check |

A fixed name means no script and no upload after a restart. A free ngrok
account gives one fixed `…ngrok-free.app` address, a free Tailscale account
gives one fixed `…ts.net` address, and a Cloudflare tunnel with a fixed name
needs a domain you control. The Oracle machine is the only option that needs no
tunnel, and the only one with an Indian address of its own.

The browser loads the files from Firebase and calls the API at another address.
The API allows one web origin (`CORS_ORIGIN`), so the covers, the letter
fallback and the audio all keep working.

The steps use these names. Change them to your own:

- Firebase project id: `ajith-hosting`
- Firebase site id: `ajith-music-player` (address: `https://ajith-music-player.web.app`)
- API address on Render: `https://music-api-xxxx.onrender.com` (the dashboard shows the real one)
- API address in the fallback: `https://music-api.duckdns.org` (a free DuckDNS name)
- code folder on the Oracle machine: `/srv/spotify-clone`
- service user on the Oracle machine: `music`

Free limits to know:

- Firebase Spark: 10 GB stored and 360 MB sent per day. One visit is about
  1 MB, so this covers about 300 visits a day.
- The covers and the audio go to the API, not to Firebase. They do not use that
  360 MB.
- Render free: 512 MB memory for each service. A free service sleeps after 15
  minutes with no traffic, and the next request waits about one minute. Its disk
  is temporary, so `apps/api/.data/artwork.json` restarts empty and the API fills
  it again.
- Oracle Always Free: one small machine, free while the account is active.
  Oracle can reclaim a machine that stays idle. Keep the app in use.

## Part A: The API on Render (first choice)

Render runs a Node server as it is, and its free plan asks for no card. This
part takes about ten minutes. If the signup page asks for a card, stop and use
Part B.

### 1. Make the API on Render

1. Open `https://dashboard.render.com/register` and sign up with GitHub.
2. Click **New +**, then **Web Service**, then connect GitHub and choose
   `Ajith-1809/Spotify-clone`.
3. Fill these fields:

| Field | Value |
| --- | --- |
| Name | `music-api` |
| Branch | `main` |
| Language | Node |
| Root Directory | leave empty |
| Build Command | see the note below |
| Start Command | `pnpm --filter @spotify-clone/api start` |
| Instance Type | Free |

The build command installs pnpm, the packages and the `yt-dlp` binary that the
audio stream uses. Paste it as one line:

```sh
npm install -g pnpm@12.26.0 && pnpm install --frozen-lockfile --prod=false && mkdir -p apps/api/.venv/bin && curl -fsSL -o apps/api/.venv/bin/yt-dlp https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp && chmod +x apps/api/.venv/bin/yt-dlp
```

4. Open **Environment**. The API needs no variable here, because it reads
   Render's `PORT` and allows the Firebase site on its own. You may add these:

| Name | Value |
| --- | --- |
| `CORS_ORIGIN` | `https://ajith-music-player.web.app` (only if you use another site) |
| `RATE_LIMIT_MAX` | `300` (the free default is 50) |

Do not set `NODE_ENV=production`: the API runs with `tsx`, and a production
install leaves it out. Do not set `PORT` either; Render gives it.

5. Click **Create Web Service**. The first build takes 3 to 6 minutes. The log
   ends with `API listening on http://0.0.0.0:<port>`.
6. Copy the address at the top of the page, such as
   `https://music-api-ab12.onrender.com`. The web build needs it.

Render puts its proxy in front of the API, and the API cannot tell visitors
apart there. The rate limit then covers all visitors together, so
`RATE_LIMIT_MAX` is higher than in the fallback. Raise it again if you see
`429` replies.

### 2. Check the API

Give the first call 90 seconds: the service may be asleep.

```sh
curl -s -m 90 https://music-api-ab12.onrender.com/health
curl -s https://music-api-ab12.onrender.com/api/image?track=ZZZZ0000000 -o /dev/null -w '%{http_code}\n'
```

The first line prints `{"ok":true,...}`. The second prints `404`, which is
right for an unknown track.

### 3. Build the web app

Build on your own computer. The build reads the API address from the
environment, so give the Render address with no trailing slash:

```sh
NEXT_PUBLIC_API_URL=https://music-api-ab12.onrender.com pnpm --filter @spotify-clone/web build
```

This writes static files to `apps/web/out`. A new API address needs a new build.

### 4. Put the files on Firebase

The project is `ajith-hosting`. The site is `ajith-music-player`, not the
default site of the project, so `firebase.json` names it in `site`.

```sh
npm install -g firebase-tools
firebase login
firebase use ajith-hosting      # writes .firebaserc
firebase deploy --only hosting
```

`.firebaserc` is not in git. Run `firebase use` once on each computer.

Keep the project on the Spark plan. Do not upgrade: Cloud Functions and App
Hosting need the paid plan, and this app needs neither.

### 5. Check the live site

```sh
curl -s -o /dev/null -w '%{http_code}\n' https://ajith-music-player.web.app
```

Then in a browser, on the Firebase address:

1. The home page shows the shelves.
2. Search finds songs.
3. A cover loads in the player bar.
4. A song plays to the end of the track.
5. A playlist row with no cover shows the first letter of the title.
6. A link to an artist and a link to a playlist both open, and the address
   stays `/artist/<id>` and `/playlist/<id>`.

Before a deploy, check the same two links on the local emulator:

```sh
firebase emulators:start --only hosting --project demo-local
```

The emulator does not send the `headers` block from `firebase.json`; only the
live site sends it. Check it after the deploy with
`curl -sI https://ajith-music-player.web.app`.

### 6. Update the app

API only. Push to `main`; Render builds again by itself.

```sh
git push origin main
```

A change in an environment variable needs no push: edit it in the dashboard,
and Render restarts the service. A change in `packages/types` also reaches the
API this way, because the build runs again.

Web only, on your computer:

```sh
git pull
NEXT_PUBLIC_API_URL=https://music-api-ab12.onrender.com pnpm --filter @spotify-clone/web build
firebase deploy --only hosting
```

### 7. Roll back

Firebase keeps every release, and the console rolls back:

1. Open the Firebase console, then Hosting & Serverless > Hosting.
2. In the Release history table, find the release that worked.
3. Click the three dots, then Roll back.

The Firebase CLI has no `hosting:rollback` command. It can copy a version to
the live channel instead. Take the version id from the console:

```sh
firebase hosting:clone ajith-music-player:@<version-id> ajith-music-player:live
```

For the API, open the Render dashboard, then **Deploys**, and use **Redeploy**
on the last deploy that worked. The other way is to undo the commit and push:

```sh
git revert <commit>
git push origin main
```

## Part B: The API on an Oracle machine (fallback)

The Oracle signup asks for a card. It holds about $1 on the card for a moment
and gives it back, and Always Free resources cost nothing. Take this part when
you have a card, or when you want a machine that never sleeps. Playback starts
at once on such a machine, with no wake-up wait.

### 1. Make the machine

In the Oracle Cloud console:

1. Create a compute instance with an Always Free shape. `VM.Standard.E2.1.Micro`
   (1 GB memory) is enough: the machine runs no build.
2. Choose Ubuntu 22.04 or 24.04 and save the SSH key.
3. In the instance's subnet security list, add an ingress rule for TCP ports
   80 and 443 from `0.0.0.0/0`. The default list blocks them, and Caddy needs
   them for the certificate.

### 2. Put the code on GitHub

The machine copies the code with `git clone`, so the code needs a repository.
The section "Send the code to the machine" (step 4) also has an archive
fallback.

The repository `Ajith-1809/Spotify-clone` already exists, so you can skip this
step. For a new repository, make it on github.com and add no README, no
`.gitignore` and no licence: the project already has them.

On your computer, in the project folder:

```sh
git remote add origin https://github.com/Ajith-1809/Spotify-clone.git
git push -u origin main
```

The first push opens a sign-in window. Later pushes use the same login.

Make the repository public, or give the machine a read-only login: step 4 shows
how. A public repository needs nothing.

### 3. Prepare the machine

The script `deploy/setup-api-host.sh` does steps 3 to 7 of this part on one
fresh machine. Check its values at the top first (step 4), copy it over, and
run it as root. The steps stay here, so you can also do the work by hand and
see what each part does.

Log in as root.

```sh
adduser --system --group --home /srv/spotify-clone music
apt-get update
apt-get install -y ca-certificates curl git gnupg python3-venv ufw
```

Install Node 22 (`.nvmrc` asks for 22) and Caddy:

```sh
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs
node --version   # v22.x
corepack enable  # gives pnpm, which installs the API packages

curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
apt-get update
apt-get install -y caddy
```

Caddy install needs `gnupg` only if `gpg` is missing. Add it with
`apt-get install -y gnupg` in that case.

### 4. Send the code to the machine

The repository is the first choice. The machine clones it once, and `git pull`
keeps it current (step 10). Git is already installed by step 3.

The three lines at the top of `deploy/setup-api-host.sh` already point at the
repository, so most readers change nothing:

```sh
SOURCE_ARCHIVE=""
SOURCE_DIR=""
REPO_URL="https://github.com/Ajith-1809/Spotify-clone.git"
```

Keep `REPO_URL` as it is and leave the other two empty. That makes the script
run `git clone`. The script checks `SOURCE_ARCHIVE` and `SOURCE_DIR` first, so
fill one of those only to use the fallback below. Set `REPO_URL=""` to let the
script copy its own `deploy/` folder instead.

If the repository is still missing when the script runs, `git clone` stops with
`Repository not found` and the script stops there. The same message appears when
the repository is private and `root` has no login.

In that case the machine has the packages and the `music` user, but no code, no
`.env`, no Caddyfile, no service and no firewall rules. Make the empty
repository, push `main` from your computer, then run the script again.

A private repository needs a login before the first run. Both the clone in this
step and the pull in step 10 run as `root`, and a script has no window to type a
password. Give `root` a key that can only read the repository:

```sh
ssh-keygen -t ed25519 -N "" -f /root/.ssh/github_deploy
ssh-keyscan github.com >> /root/.ssh/known_hosts
git config --global core.sshCommand "ssh -i /root/.ssh/github_deploy"
cat /root/.ssh/github_deploy.pub
```

Add the printed key on GitHub: repository > Settings > Deploy keys. Leave
"Allow write access" off. Then set this URL in the script instead:

```sh
REPO_URL="git@github.com:Ajith-1809/Spotify-clone.git"
```

`core.sshCommand` is in root's config, so a later `git pull` finds the key with
no prompt. A token with `git config --global credential.helper store` also
works, but it saves the token as plain text in `/root/.git-credentials`.

Copy the script over and run it as root:

```sh
scp -i <key> deploy/setup-api-host.sh ubuntu@<machine-ip>:~/
```

```sh
bash /home/ubuntu/setup-api-host.sh   # as root; ~ is /root when you log in as root
```

The clone keeps `.git` on the machine. An archive is filtered: the script
leaves out `node_modules`, `.git`, `.next`, `out`, `.venv`, `.data`, `.env`,
`.turbo` and `*.log` at any depth, so a local build or a local `.env` never
goes over.

By hand, the same clone:

```sh
mkdir -p /srv/spotify-clone
git clone https://github.com/Ajith-1809/Spotify-clone.git /srv/spotify-clone
cd /srv/spotify-clone
pnpm install --frozen-lockfile
cd apps/api
python3 -m venv .venv
.venv/bin/pip install -U yt-dlp
.venv/bin/yt-dlp --version
```

If you cannot use the repository, send the code as one archive instead. The
script needs no repository for this. It takes the code from one of these
places:

- `SOURCE_ARCHIVE`: a `.tar.gz` file on the machine.
- `SOURCE_DIR`: a folder on the machine that holds the project.
- none of them, with `REPO_URL` empty: the copy that the script sits in, in its
  `deploy/` folder.

On your computer, in the project folder, make the archive and send it with the
script:

```sh
tar -czf /tmp/spotify-clone.tar.gz \
  --exclude=node_modules --exclude=.git --exclude=.next --exclude=out \
  --exclude=.venv --exclude=.data --exclude=.env --exclude=.turbo \
  --exclude='*.log' .
scp -i <key> /tmp/spotify-clone.tar.gz deploy/setup-api-host.sh ubuntu@<machine-ip>:~/
```

On the machine, set `SOURCE_ARCHIVE="/home/ubuntu/spotify-clone.tar.gz"` and run
the script as root. It installs the audio helper too.

By hand, or with a folder you sent with `scp -r`:

```sh
mkdir -p /srv/spotify-clone
tar -xzf /home/ubuntu/spotify-clone.tar.gz -C /srv/spotify-clone
cd /srv/spotify-clone
pnpm install --frozen-lockfile
cd apps/api
python3 -m venv .venv
.venv/bin/pip install -U yt-dlp
.venv/bin/yt-dlp --version
```

The API looks for the helper in `apps/api/.venv` first, then on `PATH`.
Update it about once a month; a stale helper stops playback:

```sh
/srv/spotify-clone/apps/api/.venv/bin/pip install -U yt-dlp
systemctl restart music-api
```

### 5. Give the API a name

DuckDNS gives a free name that points at the machine's public address:

1. Sign in at duckdns.org and add a subdomain, for example `music-api`.
2. Set its `current value` to the machine's public IP.
3. Check it: `getent hosts music-api.duckdns.org`.

Then edit the `api.example.com {` line in `deploy/Caddyfile` (line 4) to
`music-api.duckdns.org` and install it. The script does this for you from its
`DOMAIN` value:

```sh
cp /srv/spotify-clone/deploy/Caddyfile /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile
systemctl reload caddy
journalctl -u caddy -f    # watch the certificate request
```

Caddy gets the certificate by itself, so the API has HTTPS. The Firebase site
needs HTTPS too, or the browser blocks the calls as mixed content.

### 6. Set the API environment

```sh
cat > /srv/spotify-clone/apps/api/.env <<'EOF'
CORS_ORIGIN=https://ajith-music-player.web.app
LOG_LEVEL=info
RATE_LIMIT_MAX=120
EOF

chown -R music:music /srv/spotify-clone
chmod 600 /srv/spotify-clone/apps/api/.env
```

| Name | Why |
| --- | --- |
| `CORS_ORIGIN` | The only web address that may call the API. Add more with commas. |
| `LOG_LEVEL` | `info` writes each request to the journal. Empty turns logs off. |
| `RATE_LIMIT_MAX` | Requests per visitor in one window. Raise it for many visitors. |

`apps/api/.data/artwork.json` holds the id-to-cover map. It stays on this disk,
so it survives restarts. `ARTWORK_CACHE` can move it.

### 7. Start the API

```sh
cp /srv/spotify-clone/deploy/music-api.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now music-api
systemctl status music-api --no-pager
```

The unit starts the API on `127.0.0.1:4000`. Only Caddy reaches it; port 4000
stays closed.

```sh
ufw allow OpenSSH
ufw allow 80,443/tcp
ufw enable
```

### 8. Build and deploy the web app

Do steps 3 and 4 of Part A, and give `NEXT_PUBLIC_API_URL` the value
`https://music-api.duckdns.org`. A new API address needs a new build.

### 9. First check

```sh
curl -s https://music-api.duckdns.org/api/image?track=ZZZZ0000000 -o /dev/null -w '%{http_code}\n'
curl -s -o /dev/null -w '%{http_code}\n' https://ajith-music-player.web.app
```

The first line prints `404`. The second prints `200`.

Then do the browser checks in step 5 of Part A.

### 10. Update the app

API only. On the machine, pull the new commit. A private repository needs the
deploy key from step 4 first:

```sh
cd /srv/spotify-clone && git pull && systemctl restart music-api
```

Run `bash /home/ubuntu/setup-api-host.sh` after a pull that changes
`deploy/Caddyfile`, `deploy/music-api.service` or the dependencies.

Without the repository, send a new archive and run the script again. It keeps
`.env` and the artwork cache:

```sh
# on your computer
tar -czf /tmp/spotify-clone.tar.gz --exclude=node_modules --exclude=.git --exclude=.next --exclude=out --exclude=.venv --exclude=.data --exclude=.env --exclude=.turbo --exclude='*.log' .
scp -i <key> /tmp/spotify-clone.tar.gz ubuntu@<machine-ip>:~/

# on the machine
bash /home/ubuntu/setup-api-host.sh
```

Web only, on your computer:

```sh
git pull
NEXT_PUBLIC_API_URL=https://music-api.duckdns.org pnpm --filter @spotify-clone/web build
firebase deploy --only hosting
```

Restart the API after a change in `packages/types`, because the API reads it.

### 11. Roll back

Firebase keeps every release, and the console rolls back:

1. Open the Firebase console, then Hosting & Serverless > Hosting.
2. In the Release history table, find the release that worked.
3. Click the three dots, then Roll back.

The Firebase CLI has no `hosting:rollback` command. It can copy a version to
the live channel instead. Take the version id from the console:

```sh
firebase hosting:clone ajith-music-player:@<version-id> ajith-music-player:live
```

The API has no build step. Go back with git:

```sh
cd /srv/spotify-clone
git rev-parse --short HEAD > /srv/last-good   # before every update
git reset --hard "$(cat /srv/last-good)"
systemctl restart music-api
```

An archive update has no history. For that route, run the script again with an
older `.tar.gz`.

Neither route touches these files, so a rollback keeps them: `apps/api/.env` and
`apps/api/.data/`. Do not delete them.

## Logs

On Render, open the service in the dashboard, then **Logs**.

On the Oracle machine:

```sh
journalctl -u music-api -f
journalctl -u caddy -f
```

If playback fails but the API answers, the audio helper on the Oracle machine is
usually stale, or the provider blocks the machine's address. Run
`curl -s <your API address>/health` and update `yt-dlp` first.
