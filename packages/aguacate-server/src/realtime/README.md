# realtime

**Owner:** WS2 (Alan). Brief: `docs/streams/WS2-voice.md`.

**Contract:** `index.ts` exports `mintEphemeralKey({ voice, instructions })`. WS3 calls it from `POST /api/sessions`; the OpenAI API key is read server-side from `env.OPENAI_API_KEY` in `src/env.ts`.

`dev.ts` and `dev-server.ts` provide a WS2-only local smoke-test route. The standalone server is not mounted by the main server entry point. It is enabled only when `ENABLE_DEV_REALTIME_ROUTE=true` and the environment is not production. Do not mount this route in production.
