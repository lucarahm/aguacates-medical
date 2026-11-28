# Realtime voice

**Owner** WS2 (Alan)

`POST /api/sessions` builds patient instructions from the selected case and mask. `mintEphemeralKey` sends those instructions and the `set_state` tool schema to ElevenLabs and returns a single-use CATE ticket in `StartSessionResponse.ephemeralKey`. The same-origin `/api/realtime` WebSocket exchanges that ticket for a voice session and forwards the audio, transcript, and emotion events the browser uses. The upstream credential and private patient instructions stay behind the relay.

Set `ELEVENLABS_API_KEY` in the server environment or `packages/aguacate-server/.env`. It authorizes requests to create Eleven Realtime client secrets. `OPENAI_API_KEY` still authorizes the separate grader.

| Variable | Default |
|---|---|
| `ELEVENLABS_REALTIME_MODEL` | `eleven_realtime_v1_max`; also accepts `eleven_realtime_v1_mini` |
| `ELEVENLABS_VOICE_MARIN` | `sarah`, a built-in Eleven Realtime voice |
| `ELEVENLABS_VOICE_CEDAR` | `brian`, a built-in Eleven Realtime voice |

The stored case voice choice maps to the configured alias or a voice ID accessible to the ElevenLabs workspace. The mask still supplies delivery instructions and sample lines. Playback uses the provider's default voice speed.
