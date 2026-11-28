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

**Result:** not measured yet. Since the switch to Eleven Realtime, the patient voice runs over a WebSocket relay. Read the latency samples in the debug overlay and record them here.

### Eleven Realtime: `set_state` scale drift

**Risk:** in one live test, `set_state` returned values on a 0 to 1 scale instead of 0 to 10. The schema accepts these values, so the mood and the disclosure gates read a calm, distrustful patient.

**Check:** watch the state log in the admin view for values below 1 on all four dimensions. If it recurs, state the scale with examples in the tool description or in the prompt.

### Patient creator: accepted risks

**Creator role and impersonation:** the creator role sits on the student row, and a student identifies with name and birth date only. Anybody who knows a creator's name and birth date can open the creator and add patients to the live pool. The team accepted this for the demo. Grant the role by hand:

```sql
UPDATE students SET role = 'creator' WHERE name_key = '<lower-case display name>|<dd-mm-yyyy>';
```

**Scoreboard is still a mock:** `screens/select/scoreboard.ts` shows mock rows. Sessions store `viaCode`, and `countsForScoreboard` in `@aguacate/shared` excludes code sessions. The real scoreboard route must use that rule.

**Guest rows:** every visit of a shared link creates one `guest` student and one session. In development, React StrictMode runs the start effect twice, so a visit creates two. Nothing cleans old guests up yet.

**Draft spend guard:** the case draft uses one `SpendGuard` per server process with `GRADER_MAX_SPEND_USD`. After that limit, drafts answer 502 until the server restarts.
