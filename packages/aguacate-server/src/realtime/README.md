# realtime

**Owner:** WS2 (Alan). Brief: `docs/streams/WS2-voice.md`.

**Contract:** `index.ts` exports `mintEphemeralKey({ voice, instructions })`. WS3 calls it in `POST /api/sessions`.

Suggested files: `fixture.ts` (fixed test instructions), `dev.ts` (dev route `GET /api/dev/realtime-key`, ask the integrator to mount it).

Read the API key from `env.OPENAI_API_KEY` in `src/env.ts`.
