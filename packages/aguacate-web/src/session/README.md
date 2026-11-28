# session

**Owner:** WS2 (Alan). Brief: `docs/streams/WS2-voice.md`.

**Contract:** `index.ts` exports `useSession()` and the `SessionController` interface. Do not change the interface without the integrator.

Suggested files:

| File | Content |
|---|---|
| `useSession.ts` | the hook: phase, emotional state, transcript, timer |
| `realtime.ts` | WebRTC connection to the OpenAI Realtime API with the ephemeral key |
| `tools.ts` | `set_state` tool definition and handling, validated with `SetStateArgsSchema` |
| `latency.ts` | per-turn latency samples (`LatencySample`) |
| `timer.ts` | soft timer (practice) and hard stop (test) |

The browser never sees the real OpenAI API key.
