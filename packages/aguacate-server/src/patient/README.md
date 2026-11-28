# patient

**Owner:** WS3 (Manuel, Rodri). Brief: `docs/streams/WS3-patient.md`. Design: `docs/architecture/patient-model.md`.

**Contract:** `index.ts` exports `patientRoutes` with `POST /api/sessions` (`StartSessionRequest` to `StartSessionResponse`). The response sends `instructions` as an empty string, so the browser never sees the case. The ephemeral key carries the prompt, and the stored session keeps it for the grader. The time limit in the response is fixed at 480 seconds; the client applies the practice limit itself. An optional 8-digit `code` starts exactly that patient; the response `block` is then the block of the patient's case, and the session stores `viaCode: true`.

| File | Content |
|---|---|
| `loader.ts` | reads diagnoses, cases, masks, demographics and patients; merges the demographic into the case snapshot |
| `code.ts` | the 8-digit patient code: a hash of the combination, salted again on a collision |
| `seed.ts` | runs at server start: validates `data/seed` (or `env.SEED_DIR`) with the insert schemas and upserts by id. Seed patients are only inserted, never updated, so creator edits survive a restart; a removed seed patient comes back unless a creator stored its combination again. A broken file or a patient outside the case eligibility stops the server with a `SeedError` |
| `picker.ts` | a random row of `patients` for the block, or the patient with the requested code |
| `prompt.ts` | builds the instructions from a case snapshot (with its demographic) and a mask |
| `patient.test.ts` | seed, prompt, `POST /api/sessions` and `POST /api/students/identify` tests |
