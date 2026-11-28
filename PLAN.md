# Plan: switch the patient voice from OpenAI Realtime to Eleven Realtime on a clean branch

## Scope

- Only the patient voice (live session and voice lab sample) moves to ElevenLabs (`eleven_realtime_v1_max`, OpenAI-compatible Realtime protocol over a same-origin WebSocket relay).
- The grader and every other AI feature stay on OpenAI. The server needs both `OPENAI_API_KEY` and `ELEVENLABS_API_KEY`.
- Source: `origin/Eleven-Labs-replacement` = `f505c59` (switch) + `cf479cf` (voice defaults `sarah` / `brian`).
- Target: new branch `feat/elevenlabs-realtime` from `origin/main`. PR into `main`.

## Facts verified in this session

Live API tests (`eleven_realtime_v1_max`, team key):
1. `response.create` on an empty conversation is ignored silently. A `role: 'system'` item is also ignored. A user stage-cue item followed by `response.create` works.
2. After every `function_call_output`, Eleven Realtime starts a new response by itself (OpenAI does not). Chains occur: a set_state-only response, then a speech response. `response.cancel` with `response_id` works (status `cancelled`, no audio).
3. That extra response overwrites `audioItem` in `packages/aguacate-web/src/session/realtime.ts`, so the held transcript of the real answer is lost.
4. Transcripts contain audio tags such as `[sad]`, `[clears throat]`.
5. No `conversation.item.input_audio_transcription.delta` events, only `.completed`.
6. Max streams audio at real-time pace. Transcript deltas arrive early and in bursts.
7. Library voices and the aliases `marin` / `cedar` need a free workspace voice slot. Premade voices (`sarah`, `brian`, `george`) do not.
8. One `set_state` call returned values on a 0 to 1 scale instead of 0 to 10.

Repository checks:
- `cf479cf` only changes the default voices in `packages/aguacate-server/src/env.ts` and the realtime README.
- `git merge-tree origin/main origin/Eleven-Labs-replacement`: conflicts only in `docs/architecture/overview.md` and `packages/aguacate-web/src/session/useSession.ts`. `env.ts`, `realtime/index.ts` (both tools present after merge), `patient-model.md` and `useLiveSource.ts` merge clean.
- `POST /api/sessions` sends `instructions: ''` (`packages/aguacate-server/src/patient/index.ts`), so the case prompt does not reach the browser. The relay Decision row is correct.
- `relay.ts` `browserEvent` forwards only `set_state` tool calls. `leave_consultation` would be dropped.

## Steps

### 1. Branch and squash the switch

```sh
git switch -c feat/elevenlabs-realtime origin/main
git merge --squash origin/Eleven-Labs-replacement
```

Resolve:
- `docs/architecture/overview.md`: take the ElevenLabs text and keep main's `leave_consultation` sentence.
- `packages/aguacate-web/src/session/useSession.ts`: take the branch version (`connectRealtime`). Re-apply main's walkout completely:
  - state and refs: `leaving`, `responseRunningRef`, `leaveRequestedRef`, `leaveTimerRef`, `maxFrustrationStreakRef`, `LEAVE_FALLBACK_MS`;
  - `requestLeave`, `leaveWhenQuiet`;
  - `responseRunningRef` set on `response.created`, cleared on `response.done`;
  - `leaveWhenQuiet()` at audio stop and at `response.done`;
  - angry mood lock in the `set_state` handler, frustration-10 streak fallback;
  - `leave_consultation` handler (ack plus `requestLeave`);
  - guards via `leaveRequestedRef` in `sendText` (send through `realtimeRef`, not `channelRef`) and `togglePause`;
  - leave timer cleanup in the close path.
- Main's changes in `LiveSession.tsx` (`angryExit`), `ReportScreen.tsx` and `patient/prompt.ts` come along untouched.
- Keep `OPENAI_API_KEY` in `env.ts` (merges clean).

### 2. Relay the walkout (`packages/aguacate-server/src/realtime/relay.ts`)

- `browserEvent`: forward `response.function_call_arguments.done` for `leave_consultation`, with `reason` validated as a string.
- Test in `relay.test.ts`.

### 3. Fix the verified protocol bugs

- Opening (`relay.ts`, `cate.opening`): send a user stage-cue `conversation.item.create`, then `response.create` with the opening-line instructions.
- Unprompted follow-ups: the relay owns the rule.
  - It tracks whether each response produced audio.
  - After a tool output, if the response that called the tool already spoke, the relay cancels the next `response.created` (`response.cancel`) and drops its events.
  - If that response was a bare tool call, the relay lets the auto-response through, so the patient still answers.
  - If a cancelled response still carries a tool call, the relay acks it upstream and applies the same rule.
  - `input_audio_buffer.speech_started` resets the state.
  - Remove the client follow-up `response.create` after a bare `set_state` turn in `useSession.ts`. Eleven Realtime auto-continues, so the client follow-up only races with it.
  - Tests in `relay.test.ts` for both cases (spoke then cancel; bare tool call then pass).
- Lost transcript (`realtime.ts`): hold transcripts per audio item (`earlierItems` with an `end` time).

### 4. Subtitles that render while streaming

Current path: `useSession.patientLine` (transcript deltas) -> `useLiveSource.ts` shows `chunks(patientLine).at(-1)` (the newest received chunk, not the spoken one) only while `speaking === 'patient'`, with `shown` = all words -> `LiveSession.tsx` renders `words` / `shown` (already supports partial reveal; no change there).

Problems: `stopped`/`started` flap between audio chunks (30 ms buffer, real-time pacing), so the subtitle blinks; text runs ahead of the voice; the newest chunk is shown instead of the spoken one; audio tags show.

Fixes:
- `realtime.ts`:
  - Emit `output_audio_buffer.stopped` only after no source has played for about 300 ms.
  - If the stream stalls, emit `stopped` anyway after a timeout. Main's `leaveWhenQuiet` depends on it.
  - Expose a getter `playbackFor(itemId)` returning `{ playedSec, complete }`, where `complete` means `response.output_audio.done` arrived. Use a getter, not a per-frame event, to avoid re-rendering at 60 Hz.
- `useSession.ts`:
  - Keep the full streamed text per item.
  - Strip audio tags (`/\[[^\]]*(\]|$)/g`) in the delta handler and in the `.done` handler (`event.transcript` is raw).
  - A rAF loop that runs only while the patient speaks computes `patientWordsShown`:
    - while streaming: `min(words received, floor(playedSec / wordTime))`, with `wordTime` from `useDemoSession.ts`;
    - after `output_audio.done`: `words x playedSec / totalSec`, and all words at the end.
  - Update the state only when the count changes.
  - Honor reduced motion (show all received words), as `useDemoSession.ts` does.
- `useLiveSource.ts`:
  - Pick the chunk that contains word `patientWordsShown`, not `.at(-1)`.
  - Make `shown` relative to that chunk.
  - Keep the subtitle visible until the debounced `stopped`.
- Transcript store and grader receive the clean text.
- Student captions: no change. Live student captions are not needed.

Acceptance criteria for the patient captions (checked in the harness log and in the manual session):
- The caption appears with the first audible word and stays on screen without gaps until the patient's audio ends, plus a short hold (about 1 s).
- The revealed text never runs ahead of the voice by more than a few words, and never shrinks or jumps back during one reply.
- The text never shows audio tags.
- A cancelled follow-up response and an interruption never blank or replace the caption of the reply that is playing.
- A long reply moves to its next chunk only when the first word of that chunk is spoken, with no blank frame in between.

### 5. Small fixes

- `relay.ts`: log the upstream `error` payload on the server.
- `realtime/index.ts`: include ElevenLabs `detail.message` in mint errors.

### 6. Docs (same commit)

- `docs/architecture/overview.md`:
  - The relay row contradicts main's Decision that rejected "server relay over WebSocket (one more hop)" for latency. State the reason for the change: Eleven Realtime documents no WebRTC transport.
  - Add a row for the WebSocket transport.
  - Record a measured latency (the debug overlay's latency samples) and update `TODO.md`, which says "not measured yet".
- `docs/architecture/patient-model.md`: the branch rewrites the voice and speed rows. Check them against `cf479cf` (`sarah` / `brian`).
- Keys:
  - `AGENTS.md` hard rule: the OpenAI key stays on the server; add the same for the ElevenLabs key.
  - `docs/architecture/deployment.md`.
  - `PLAN.md` env line: both keys in `packages/aguacate-server/.env`. Demo mode starts only when `ELEVENLABS_API_KEY` is missing. A missing `OPENAI_API_KEY` affects grading only.
- Stale WebRTC references:
  - `PLAN.md` (WebRTC, `mintEphemeralKey` signature now has `openingLine`);
  - `packages/aguacate-web/PRODUCT.md`;
  - `docs/streams/WS2-voice.md`.
- `packages/aguacate-server/src/realtime/README.md`: opening cue, follow-up rule, voice slots.
- `packages/aguacate-web/src/session/README.md`: `patientWordsShown`, `playbackFor`.
- `TODO.md`: set_state scale drift to watch.
- If `origin/ws4/feedback` merges first: its `deploy/compose.yml` passes only `PORT`. Add `ELEVENLABS_API_KEY` and `OPENAI_API_KEY` wiring there or in a follow-up.

### 7. Verify

- `bun run script:verify`.
- Headless Chromium harness (scratchpad, fake mic WAV) against this branch's server on a spare port. Cover: opening, a spoken turn, a subtitle word-count log against playback time, and two insults for the walkout.
- A manual session with a real mic on laptop speakers, to check echo cancellation with `AudioContext` playback.

## Out of scope

- Dev-port fallback (`scripts/dev.ts`, untracked): a separate commit or PR.

## Ownership and seams

- WS2 (Alan): `packages/aguacate-web/src/session/**`, `packages/aguacate-server/src/realtime/**`.
- WS0 (Manuel and Claude): `packages/aguacate-web/src/screens/session/**` (`useLiveSource.ts`, `LiveSession.tsx`, `useDemoSession.ts`).
- Integrator: `env.ts`, server `index.ts`, `docs/architecture/**`, `AGENTS.md`, `PLAN.md`, `TODO.md`.
- WS3: `patient/index.ts`. `voice-lab/` has no listed owner.
- `patientWordsShown` on `SessionController` crosses the WS2 to WS0 seam (`docs/architecture/structure.md`). Agree on it with Alan.
- Branch author: Rodrigo.
