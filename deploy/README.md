# deploy

Docker Compose setup for the VPS. Owner: WS4. See `docs/architecture/deployment.md`.

For now the `app` service is a placeholder: a tiny Bun server that serves a test page, `GET /api/health` and a visit counter at `GET /api/visit`. It checks the whole chain (DNS, Caddy, HTTPS, reverse proxy, data volume) before the real server exists. Later the `app` service gets replaced by an image built from the monorepo.

## Files

| File | Purpose |
|---|---|
| `compose.yml` | Caddy on 80 and 443, `app` on 8787 inside the Docker network only |
| `Caddyfile` | HTTPS for `$DOMAIN` with automatic certificates, proxies everything to `app:8787` |
| `.env` | not committed; holds `DOMAIN=your.domain` |
| `placeholder/` | test page and health route |

## First run on the VPS

1. Point an A record (and AAAA if the VPS has IPv6) for the domain to the VPS.
2. Open ports 80 and 443 (TCP) and 443 (UDP) in the firewall.
3. Install Docker with the Compose plugin.
4. Copy this folder to the VPS, for example `scp -r deploy user@vps:~/cate`.
5. On the VPS:

```sh
cd ~/cate
echo 'DOMAIN=your.domain' > .env
docker compose up -d
docker compose logs -f caddy   # wait for "certificate obtained successfully"
```

6. Open `https://<domain>`. The page should say "API ok" and "Secure context: yes". Reload it: the counter goes up, and it survives `docker compose restart app`, which shows the volume works.

## Useful commands

```sh
docker compose ps
docker compose logs -f app
docker compose down          # keeps volumes
docker compose pull && docker compose up -d
```
