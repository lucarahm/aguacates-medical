# Deployment

## Development

The team develops on localhost only. Browsers treat `localhost` as a secure context, so the microphone and WebRTC work without HTTPS.

## Production

- One VPS with the team's own domain.
- Caddy terminates HTTPS with automatic certificates.
- One Bun process serves the API. Caddy serves the built frontend as static files and sends `/api/*` to the Bun process.
- Docker Compose runs Caddy and the Bun process. The setup lives in `deploy/`: `docker compose up -d --build`. See `deploy/README.md`.
- The SQLite database file lives on a Docker volume.
- The container runs the server from `src/index.ts`, not from the bundle in `dist/`. The bundle cannot find the seed files, the migrations and the grader rubric by relative path.

## Demo

The demo browser runs on the team's laptop or on a judge's laptop. It opens the production domain.

Before the pitch:

1. Test the domain in Chrome, Firefox and Safari with the microphone.
2. Set a spending cap on the OpenAI API key.
3. Protect the admin route with the shared password.
4. Prepare a phone hotspot in case the venue network blocks WebRTC (UDP).
5. Record a backup video of one full session.
6. Use a headset or a directional microphone. Room noise and the patient voice from the speakers break turn detection.

## Decisions

| Decision | Why | Rejected |
|---|---|---|
| VPS with own domain | judges can open the app on any laptop | local-only demo |
| Caddy for HTTPS | automatic certificates; WebRTC and the microphone need a secure context | manual certificates |
| One Bun process for the API, Caddy for the built frontend | one app service to deploy and monitor; the server has no static file route, and Caddy already runs | separate frontend hosting; static file route in the Bun server |
| Images built from the monorepo on the VPS | no registry needed; `git pull` and `docker compose up -d --build` deploy a new version | image registry |
