# WS2: Voice

**Owner:** Alan
**Integrator contact:** Claude (main session)

## Mission

The student talks to the patient as to a person. The patient answers fast, lets the student interrupt, and tolerates pauses. Low latency is graded, so this stream measures every turn from the first prototype on.

## Avelios criteria this stream serves

- **Voice-first realism** (one of the five ways to win): speech in and out, low latency, interruptions and pauses.
- **Hard part 1, latency:** "Time each turn end to end, starting with your first prototype."
- **Hard part 4, turn-taking:** students interrupt, pause, think aloud and change topic.
- **Practical advice:** keep a text fallback, watch API costs.

## Goals

### M1 (T+1 to T+6): works alone

| Goal | Done when |
|---|---|
| Ephemeral key | `mintEphemeralKey({ voice, instructions })` in `packages/aguacate-server/src/realtime/` returns a short-lived key. The real API key never reaches the browser. |
| Voice session | The browser opens a same-origin WebSocket to the server relay, which connects to Eleven Realtime. The browser sends microphone audio and plays the patient audio. |
| Events | Transcript entries for the student and the patient, with timestamps, in the `TranscriptEntry` shape. |
| `set_state` | The tool is registered. Each call is validated with `SetStateArgsSchema` and logged as a `StateLogEntry`. |
| Latency | Each turn is measured: end of student speech to first patient audio. The numbers go to the debug console and to `TODO.md`; they are not stored per session. |
| **Latency check** | The `set_state` check in `TODO.md` is done, with numbers. |
| `useSession` | The hook from `PLAN.md` exists with a fixed instructions string. |

### M2 (T+6 to T+12): vertical slice

| Goal | Done when |
|---|---|
| Real patient | `connect` uses the `StartSessionResponse` from WS3: instructions, voice, start state. |
| End | `end` closes the connection and returns a complete `SessionRecord`. |

### M3 (T+12 to T+24): complete

| Goal | Done when |
|---|---|
| Interruptions | The patient stops speaking when the student starts. The cut-off reply is truncated in the conversation. |
| Pauses | The student can think aloud for a few seconds without the patient jumping in. |
| Silence timeout | After about 10 seconds of silence at the start, the patient says the opening line. |
| Timer | Soft timer in practice mode (pause and extend), hard stop after 8 minutes in test mode. |
| Text fallback | The student can type a message instead of speaking. |
| Latency work | Measurable improvement over the M1 numbers. |
| Robustness | A dropped connection shows a clear message and allows a reconnect. |

## Interfaces

- **You provide:** `useSession` from `packages/aguacate-web/src/session/index.ts`, `mintEphemeralKey` from `packages/aguacate-server/src/realtime/index.ts`.
- **You consume:** `StartSessionResponse`, `SetStateArgs`, `TranscriptEntry`, `StateLogEntry`, `SessionRecord` from `@aguacate/shared`.
- **Consumers of your work:** WS1 (session screen, visor pulse), WS3 (calls `mintEphemeralKey`), WS4 (receives the `SessionRecord`).

## Research and brainstorming for humans

Write each result as a short note in this file under "Results".

### 1. Current Realtime API facts

Read the current OpenAI Realtime documentation. Do not trust memory or older blog posts; this API changes often.

- Current model names (full and mini) and their prices per minute of audio in and out.
- The Eleven Realtime client secret endpoint. A client secret lives 600 seconds; the CATE ticket is single-use.
- The `session.update` fields: instructions, voice, tools, `turn_detection`, input transcription.
- `turn_detection` options: `server_vad` and `semantic_vad`, silence duration, eagerness.
- The list of voices. Which voices follow style instructions ("speak anxiously, fast, with hesitation")?
- Rate limits and spending caps for the keys Avelios gives out.
- **Result:** a fact sheet with links.

### 2. Latency budget

- Break one turn into stages: voice activity detection waits for silence, the model produces the first audio, the network delivers it.
- Define how you measure each stage. Candidate events: `input_audio_buffer.speech_stopped` for the end of student speech, the first `response.audio.delta` or the first audible frame on the remote track for the start of the patient reply.
- Set a target. I suggest under 800 ms from end of speech to first audio.
- **Result:** a table of stages, measurement points and first numbers.

### 3. The "smart innovation" for latency

Manuel wants an innovation here. Brainstorm, then test the two most promising ideas:

- Tune `semantic_vad` eagerness so that the patient answers fast after a complete question but waits during thinking pauses.
- Short local backchannel sounds ("mm", a breath) that play at once while the model produces the real answer.
- Keep the instructions short and stable, so prompt caching helps.
- Open the connection and send `session.update` during the walk-in, so the first turn starts warm.
- Let the visor pulse react to the audio level of the remote track, so the patient looks alive before the words arrive.
- Speak first, then call `set_state` (see `TODO.md`).
- **Result:** a ranked list with measured gains.

### 4. Tool call behaviour

- Test: does a `set_state` call in the same response delay the first audio?
- Test: what happens if the client never sends a tool result?
- **Result:** numbers for the `TODO.md` check, and the chosen pattern.

### 5. Turn-taking in practice

- Record yourself and a teammate talking as students do: interrupting, "uhm", long pauses, changing topic mid-sentence.
- Find the settings that handle this best.
- Check how the API truncates a cut-off reply (`conversation.item.truncate`) so the transcript matches what the student heard.
- **Result:** the chosen VAD settings and a list of known problem cases.

### 6. Room and hardware

- Test with laptop speakers and with a headset. Does the patient hear itself?
- Test in a noisy room (play recorded crowd noise).
- **Result:** a hardware recommendation for the demo.

### 7. Emotion in the voice

- Avelios lists "emotion in the voice" as a must-have.
- Test the same line with calm, anxious and irritated style instructions on two or three voices.
- **Result:** the best voice per sex and age group, and the style phrases that work. Share them with WS3.

### 8. Cost

- Estimate the cost of one 8-minute session.
- Find a cheap mode for development: a mini model, or text-only sessions for prompt tests.
- **Result:** cost per session and the development setting.

## Decisions to make

| Decision | My recommendation |
|---|---|
| `server_vad` or `semantic_vad` | `semantic_vad` with medium eagerness, then tune |
| Model for the demo | the full model for the demo, the mini model for development |
| `set_state` pattern | decide after the measurement in `TODO.md` |
| Text fallback | same Realtime session with text input, so state and transcript stay in one place |

## Risks

- The venue network blocks secure WebSocket connections. Test with a phone hotspot.
- The capped API key runs out during development. Use the mini model and short sessions.
- The patient hears itself through the laptop speakers and answers its own voice.

## Results

_Write your research results here._
