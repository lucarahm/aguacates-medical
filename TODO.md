# TODO

## Check areas

### `set_state` tool call and voice latency

**Risk:** the design has the patient model call `set_state` with every reply (`docs/architecture/patient-model.md`). The call sets the emotional state, drives RoboEyes and unlocks `on_rapport` facts. The design assumes that the call adds no delay. This is not verified.

**Why:** in the Realtime event protocol, a tool call can end the model's turn. The client must then send the tool result back and request a new response. That is an extra round trip before the patient speaks. Voice latency is a graded criterion.

**Check:**

1. Build a minimal Realtime session early, before the scene work depends on it.
2. Measure the time from the end of the student's speech to the first audio of the patient.
3. Measure it with `set_state` enabled and with `set_state` disabled.
4. Record both values in this file.

**If the delay is real, try these options:**

- Instruct the model to speak first and call `set_state` after the audio.
- Do not wait for the tool result before the next response. Acknowledge the call without a follow-up response.
- Derive the emotional state from the transcript in the background with a separate fast model, outside the voice path.

**Result:** not measured yet.
