# Claude handoff: WS2 voice and personality testing

## Start here

Read `AGENTS.md`, `PLAN.md`, `docs/streams/WS2-voice.md`, `docs/architecture/patient-model.md`, and this folder's `README.md` before editing.

Work only in the WS2-owned paths:

- `packages/aguacate-web/src/session/**`
- `packages/aguacate-server/src/realtime/**`

Do not change `packages/aguacate-shared`, `packages/aguacate-server/src/index.ts`, other streams, or integrator-owned docs. If a shared type does not fit, describe the required contract change for the integrator. Keep the OpenAI API key server-side and avoid live API calls unless Alan requests a voice test.

## Branch state

`ws2/mvp-voice` contains the standalone WS2 voice harness and is rebased on `origin/main` at `ad28d4a` as of this handoff. If `main` advances, follow the rebase workflow in `PLAN.md` and keep changes inside WS2-owned paths. Coordinate any shared contract changes with the integrator. The separate `origin/feat/data` branch changes shared session types; do not merge it without the integrator's direction.

## Current data flow

### Working WS2 developer path

1. `DevVoiceSession.tsx` requests `POST /api/dev/realtime-session` from the local WS2 Hono server.
2. `realtime/dev.ts` builds fixed instructions for the fictional patient Alex and calls `mintEphemeralKey`.
3. `realtime/index.ts` uses the server's `OPENAI_API_KEY` to mint an ephemeral key. The browser receives that short-lived key, not the server key.
4. `src/session/index.ts` exports the `useSession` controller implemented in `src/session/useSession.ts`. It opens WebRTC to Realtime, streams microphone audio, plays remote audio, and receives data-channel events.
5. The hook accumulates transcript entries, validated `set_state` updates, latency samples, and a `SessionRecord` for the local panel.

This path is a local smoke-test harness. It uses a fixed prompt; it does not load case or mask files and is not mounted in the main application.

### Intended integrated path

1. WS1's session flow sends `POST /api/sessions` with student, block, level, and mode.
2. WS3 selects a valid case and mask, builds patient instructions, and calls WS2's `mintEphemeralKey({ voice, instructions })`.
3. WS3 returns `StartSessionResponse`; WS1 passes it to `useSession.connect()` and calls `goLive()` when the patient is seated.
4. WS2 returns the finished `SessionRecord`; WS1 sends it to WS4 for grading and persistence.

The patient route is still a stub on `origin/main`; the WS2 harness has not been wired into the main app.

## Personality and clinical data model

A patient is a **case plus a mask**:

- `Case` is medical truth: demographics, voice, opening line, facts and disclosure tiers, approved misreports, emotional cues, challenge questions, and answer key.
- `Mask` is behavior: tone, pace, verbosity, quirks, starting emotional state, sensitivity to student behavior, rapport threshold, and expressed fears.
- WS3 combines them into `StartSessionResponse.instructions`. WS2 should treat those instructions as opaque and handle voice transport, events, state, and transcript.

The current shared contracts on this branch are older than `origin/feat/data`. In particular, the data branch changes `SessionRecord` and adds a `channel` field to transcript entries. Coordinate that mismatch with the integrator before integration; do not edit shared schemas here.

## Minimal personality test proposal

Use one fixed case and vary only the mask so personality is the controlled variable. Start with three fixture profiles: calm/forthcoming, guarded/embarrassed, and anxious/catastrophizing. Keep the underlying symptoms identical; only use misreports explicitly approved in the case.

Check each profile for:

- Distinct tone, pace, verbosity, and emotional response.
- No invented or contradictory clinical facts.
- Correct disclosure tiers, including a rapport-gated fact.
- Consistent answers when the same question is repeated.
- Lay language and in-character answers to unexpected questions.
- `set_state` changes that fit the student's empathy, clarity, and behavior.

First produce a small test matrix and reusable scripted questions. Keep prompt/persona fixtures separate from medical truth. Prefer offline prompt/schema checks before any paid Realtime runs. WS3 owns case/mask files and the eventual patient evaluation harness; coordinate there rather than duplicating its prompt builder or scoring logic in WS2.

## Before calling WS2 ready

- Confirm the harness works against the current shared contracts.
- Keep the dev endpoint disabled in production and the main server entry untouched.
- Record test conditions and observed results; do not claim latency numbers without captured samples.
- Run the repo verification command required by `AGENTS.md` before handing off code.
