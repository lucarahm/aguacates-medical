# session

**Owner:** WS2 (Alan). Brief: `docs/streams/WS2-voice.md`.

**Contract:** `index.ts` exports `useSession(options?): SessionController` and the `SessionController` type. The session screen owns the hook and passes `{ mode }` from the start request.

## Flow

1. Call `POST /api/sessions` and pass the `StartSessionResponse` to `connect(start)`. The hook asks for the microphone, opens a same-origin WebSocket with the short-lived session ticket, and sets `phase` to `entering`. The microphone stays muted. If `end()` runs or the screen closes while `connect` waits, the hook releases the microphone and the connection and `connect` rejects with an `AbortError`. If the connection fails, `phase` goes back to `briefing` and `connect` rejects with the error.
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
| `patientLine` | Text of the patient line that is audible now, without audio tags such as `[sad]`. It stays for 1 second after the audio ends, then becomes `null`. The live screen shows it as subtitles. |
| `patientWordsShown` | How many words of `patientLine` the patient has spoken. While audio streams, the count follows the local playback time and an estimated time per word (`wordTime` in `captions.ts`). After the whole audio has arrived, it follows the played fraction. It never decreases within one line. With reduced motion, all received words show. |
| `leaving` | `true` when the patient walks out (`leave_consultation`, or frustration 10 on two `set_state` calls in a row) and its last line has played. The live screen then ends the session as `walkout`. |
| `timeLeftSec` | Seconds left on the countdown. In test mode the hook mutes the microphone at zero and sets `closing`. In practice mode the countdown stays at zero and the session continues. |
| `paused`, `togglePause()` | Practice mode only: mutes the microphone and stops the countdown. In test mode `togglePause` does nothing. |
| `extend(seconds)` | Adds time to a running countdown |
| `connection` | `connecting`, `live` or `lost`, from the WebSocket connection state |
| `sendText(text)` | Text fallback while `phase` is `live` |

`realtime.ts` reports playback, not network arrival: `output_audio_buffer.started` when the first chunk is audible, `output_audio_buffer.stopped` after 300 ms without audio (1.5 s while the provider still streams). `playback()` returns `{ itemId, playedSec, totalSec, complete }` for the audible item. It is a getter, so the caption loop reads it per animation frame without a React update per frame. Each audio item holds its transcript until its own audio ends.

Response latency (end of student speech to first audible patient audio) is debug data. The controller exposes the samples as `latency`. The `SessionRecord` does not contain them.

## Room sound

`roomSound.ts` routes the patient voice through a light high-pass, a presence dip, a softer top end and a short room reverb, so the voice sounds like a person across a desk. It adds no network latency. The live screen toggles it in View, Room sound; the choice is stored per browser.

## Voice lab

`speakSample.ts` plays one patient answer to one doctor line. The voice lab at `#/voice-lab` uses it to compare voices, models and room sound. The page and its server route (`/api/voice-lab/*`) exist only in development.
