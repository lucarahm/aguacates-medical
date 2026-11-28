# Deployment

## Development

The team develops on localhost only. Browsers treat `localhost` as a secure context, so the microphone and audio worklet work without HTTPS.

## Production

- One VPS with the team's own domain.
- Caddy terminates HTTPS with automatic certificates.
- One Bun process serves the API and the built frontend.
- Docker Compose runs Caddy and the Bun process: `docker compose up -d`.
- The SQLite database file lives on a Docker volume.
- The bundle in `dist/` cannot find the seed files and the migrations by relative path. Set `SEED_DIR` and `MIGRATIONS_DIR` in the container, or run the server from `src/index.ts`.

## Demo

The demo browser runs on the team's laptop or on a judge's laptop. It opens the production domain.

Before the pitch:

1. Test the domain in Chrome, Firefox and Safari with the microphone.
2. Set spending limits for ElevenLabs voice and OpenAI grading.
3. Protect the admin route with the shared password.
4. Prepare a phone hotspot in case the venue network blocks secure WebSocket connections.
5. Record a backup video of one full session.
6. Use a headset or a directional microphone. Room noise and the patient voice from the speakers break turn detection.

## Decisions

| Decision | Why | Rejected |
|---|---|---|
| VPS with own domain | judges can open the app on any laptop | local-only demo |
| Caddy for HTTPS | automatic certificates; the microphone and audio worklet need a secure context | manual certificates |
| One Bun process for API and frontend | one service to deploy and monitor | separate frontend hosting |
