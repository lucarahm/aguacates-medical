# session

**Owner:** WS2 (Alan). Brief: `docs/streams/WS2-voice.md`.

**Contract:** `index.ts` exports `useSession(): SessionController`. The controller connects to a `StartSessionResponse`, streams audio over WebRTC, logs transcript/state/latency data, and returns a `SessionRecord` when ended. It also exposes `sendText` for a text fallback.

The local voice harness in this folder is standalone. It uses a fixed fictional patient and is not mounted in the main app.

## Start the local smoke test

## Start the local servers

Put `OPENAI_API_KEY` in `packages/aguacate-server/.env`. The repository ignores `.env` files. Do not commit or share this file.

In terminal 1, from the repository root:

```sh
ENABLE_DEV_REALTIME_ROUTE=true bun --env-file=packages/aguacate-server/.env run packages/aguacate-server/src/realtime/dev-server.ts
```

In terminal 2:

```sh
cd packages/aguacate-web
bun run vite --config src/session/ws2-vite.config.ts
```

Open `http://127.0.0.1:5174/`. The standalone Vite config proxies `/api` to the WS2 server on port `8788`; it does not use or edit the main app entry point.

## Run the latency comparison

Connecting starts a Realtime session and may incur API usage. Keep the test short:

1. Start with the mini model and `set_state` disabled; connect and ask a few short questions.
2. Repeat the same questions with `set_state` enabled to compare tool overhead.
3. If mini's voice quality or patient behavior needs comparison, repeat a short run with full `gpt-realtime-2.1`, keeping the `set_state` setting the same.
4. End each run after a few turns. Compare the number of recorded samples and their median response-start time.
5. Check API usage after each run, then close both local servers.

For each turn, the harness records the Realtime VAD speech-stopped event and the first remote audio frame above its RMS threshold. The resulting sample is end-of-student-speech to audible-patient-audio-start; confirm the measurements in a live run before treating them as a benchmark.
