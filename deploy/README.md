# deploy

Docker Compose setup for the VPS. Owner: WS4. See `docs/architecture/deployment.md`.

Caddy serves HTTPS for `$DOMAIN`. It serves the built frontend from `/srv` and sends `/api/*` to the `app` service. The `app` service runs the Bun server from `packages/aguacate-server/src/index.ts`. Both images build from the monorepo, so the build needs the whole repository, not only this folder.

## Files

| File | Purpose |
|---|---|
| `compose.yml` | Caddy on 80 and 443, `app` on 8787 inside the Docker network only |
| `Dockerfile` | multi-stage build: `app` target (Bun server) and `caddy` target (Caddy with the built frontend) |
| `Dockerfile.dockerignore` | keeps `node_modules`, `.env`, databases and `.git` out of the build context |
| `Caddyfile` | HTTPS for `$DOMAIN` with automatic certificates, `/api/*` to `app:8787`, everything else from `/srv` |
| `.env.example` | template for `.env` |
| `.env` | not committed; holds `DOMAIN`, `OPENAI_API_KEY`, `ELEVENLABS_API_KEY`, `ADMIN_PASSWORD` |

## Data

| Volume | Content |
|---|---|
| `app_data` | SQLite database `/data/cate.db` with its WAL files |
| `caddy_data` | certificates; keep it, or Let's Encrypt rate limits can block new certificates |
| `caddy_config` | Caddy runtime config |

The server applies the migrations and the seed files from `data/seed` at each start.

## First run on the VPS

1. Point an A record (and AAAA if the VPS has IPv6) for the domain to the VPS.
2. Open ports 80 and 443 (TCP) and 443 (UDP) in the firewall.
3. Install Docker with the Compose plugin.
4. Clone the repository on the VPS and check out the branch to deploy.
5. On the VPS:

```sh
cd aguacates-medical/deploy
cp .env.example .env         # then set DOMAIN, OPENAI_API_KEY, ELEVENLABS_API_KEY and ADMIN_PASSWORD
docker compose up -d --build
docker compose logs -f caddy   # wait for "certificate obtained successfully"
```

6. Open `https://<domain>`. `https://<domain>/api/health` returns `{"ok":true,...}`. Its `voice` field shows the ElevenLabs credits: `ok`, `low` (below 5%), `empty` or `unknown` (the key lacks the `user_read` permission).

Compose stops with an error if `DOMAIN`, `OPENAI_API_KEY`, `ELEVENLABS_API_KEY` or `ADMIN_PASSWORD` is not set. `ELEVENLABS_API_KEY` drives the patient voice, `OPENAI_API_KEY` the grader.

## Update

```sh
git pull
docker compose up -d --build
```

## Useful commands

```sh
docker compose ps
docker compose logs -f app
docker compose restart app
docker compose down          # keeps volumes
```

## Offline page

`compose.offline.yml` serves only the static page in `offline/` (logo, a note that the demo is offline, the demo video). It runs no `app` service and needs no API keys, only `DOMAIN` in `.env`.

```sh
docker compose down
docker compose -f compose.offline.yml up -d
```

To bring the full app back, run `docker compose -f compose.offline.yml down` and then `docker compose up -d --build`. Both setups share the `caddy_data` volume, so the certificates are kept.

## Test on a laptop

Set `DOMAIN=localhost` in `.env`. Caddy then uses its own local certificate authority, so the browser shows a certificate warning. If ports 80 and 443 are in use, change the `caddy` ports in a local override file.
