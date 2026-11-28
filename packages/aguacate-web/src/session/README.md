# session

**Owner:** WS2 (Alan). Brief: `docs/streams/WS2-voice.md`.

**Contract:** `index.ts` exports `useSession(options?): SessionController` and the `SessionController` type. The session screen owns the hook and passes `{ mode }` from the start request.

## Flow

1. Call `POST /api/sessions` and pass the `StartSessionResponse` to `connect(start)`. The hook asks for the microphone, opens a WebRTC connection to the OpenAI Realtime API with the ephemeral key, and sets `phase` to `entering`. The microphone stays muted. If `end()` runs or the screen closes while `connect` waits, the hook releases the microphone and the connection and `connect` rejects with an `AbortError`. If the connection fails, `phase` goes back to `briefing` and `connect` rejects with the error.
2. Call `goLive()` when the student enters the room. The microphone opens and the countdown starts from `timeLimitSec`. If the student says nothing for 10 seconds, the patient says `openingLine`. A second call does nothing.
3. Call `end(reason)` to close the connection. It returns a `SessionRecord` that is validated with `SessionRecordSchema`. Send it to `POST /api/sessions/:id/finish`.

## Controller fields

| Field | Meaning |
|---|---|
| `phase` | `briefing`, `connecting`, `entering`, `live`, `closing` (time is up in test mode), `report` or `walkout` |
| `state`, `mood` | Latest values from the `set_state` tool |
| `speaking` | `student`, `patient` or `null` |
| `transcript` | Final `TranscriptEntry` items. Voice turns have `channel: 'voice'`, `sendText` turns have `channel: 'text'`. |
| `partial` | The student's in-progress voice transcript, `null` when no turn is in progress |
| `patientLine` | Text of the patient's current or last spoken response, filled from the transcript deltas while the audio plays. The live screen shows it as subtitles. |
| `timeLeftSec` | Seconds left on the countdown. In test mode the hook mutes the microphone at zero and sets `closing`. In practice mode the countdown stays at zero and the session continues. |
| `paused`, `togglePause()` | Practice mode only: mutes the microphone and stops the countdown. In test mode `togglePause` does nothing. |
| `extend(seconds)` | Adds time to a running countdown |
| `connection` | `connecting`, `live` or `lost`, from the `RTCPeerConnection` connection state |
| `sendText(text)` | Text fallback while `phase` is `live` |

Response latency (end of student speech to first audible patient audio) is debug data. The controller exposes the samples as `latency`. The `SessionRecord` does not contain them.

## Room sound

`roomSound.ts` routes the patient voice through a light high-pass, a presence dip, a softer top end and a short room reverb, so the voice sounds like a person across a desk. It adds no network latency. The live screen toggles it in View, Room sound; the choice is stored per browser.

## Voice lab

`speakSample.ts` plays one patient answer to one doctor line. The voice lab at `#/voice-lab` uses it to compare voices, models and room sound. The page and its server route (`/api/voice-lab/*`) exist only in development.
