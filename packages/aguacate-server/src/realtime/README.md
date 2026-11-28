# Realtime voice

**Owner** WS2 (Alan)

`POST /api/sessions` builds patient instructions from the selected case and mask. `mintEphemeralKey` sends those instructions and the `set_state`, `leave_consultation` and `go_to_waiting_room` tool schemas to ElevenLabs and returns a single-use CATE ticket in `StartSessionResponse.ephemeralKey`. The same-origin `/api/realtime` WebSocket exchanges that ticket for a voice session and forwards the audio, transcript, and emotion events the browser uses. The upstream credential and private patient instructions stay behind the relay.

Set `ELEVENLABS_API_KEY` in the server environment or `packages/aguacate-server/.env`. It authorizes requests to create Eleven Realtime client secrets. `OPENAI_API_KEY` still authorizes the separate grader.

| Variable | Default |
|---|---|
| `ELEVENLABS_REALTIME_MODEL` | `eleven_realtime_v1_max`; also accepts `eleven_realtime_v1_mini` |

The stored voice choice (`ugandan_man`, `markus`, `alabama_granny`, `manus_sister`, `sarah`, `brian`) maps to an ElevenLabs voice ID in `voices.ts`. The custom voices must belong to the workspace of `ELEVENLABS_API_KEY`. `sarah` and `brian` are built-in voices that work on any workspace. Without a stored choice, the server picks `manus_sister` for a female patient and `markus` for a male one. The mask still supplies delivery instructions and sample lines. Playback uses the provider's default voice speed.

## Relay rules

`relay.ts` adapts the browser to these verified Eleven Realtime behaviours:

- Opening line: Eleven Realtime ignores `response.create` on an empty conversation and ignores `system` items. On `cate.opening` the relay sends a user stage cue, then `response.create` with the opening line.
- Follow-up after a tool output: Eleven Realtime starts a new response by itself after every `function_call_output`. If the response that called the tool already spoke, the relay cancels the next response (`response.cancel`) and drops its events. After a bare tool call it lets the response through, so the patient still answers. A cancelled response that carries a tool call gets an acknowledgement from the relay. Student speech, typed text and `response.create` reset the rule.
- Walkout: the relay forwards `leave_consultation` calls with `reason` reduced to a string of at most 200 characters.
- Errors: the relay logs the upstream `error` payload on the server. The browser receives `{ type: 'error' }` only.
