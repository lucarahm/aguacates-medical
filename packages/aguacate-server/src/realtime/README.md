# realtime

**Owner:** WS2 (Alan). Brief: `docs/streams/WS2-voice.md`.

**Contract:** `index.ts` exports `mintEphemeralKey({ voice, instructions })`. WS3 calls it from `POST /api/sessions` and returns the key to the browser in `StartSessionResponse`. The server reads the OpenAI API key from `env.OPENAI_API_KEY` in `src/env.ts`. The key never reaches the browser.

Put `OPENAI_API_KEY` in `packages/aguacate-server/.env`. Do not commit this file.

`mintEphemeralKey` throws a `RealtimeError` with a `code`:

| Code | Cause | Suggested HTTP status |
|---|---|---|
| `missing_api_key` | `OPENAI_API_KEY` is empty | 503 |
| `invalid_input` | `voice` or `instructions` is empty | 500 |
| `upstream_failed` | OpenAI rejected the request; `status` holds the upstream status | 502 |
