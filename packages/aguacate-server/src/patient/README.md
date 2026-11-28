# patient

**Owner:** WS3 (Manuel, Rodri). Brief: `docs/streams/WS3-patient.md`. Design: `docs/architecture/patient-model.md`.

**Contract:** `index.ts` exports `patientRoutes` with `POST /api/sessions` (`StartSessionRequest` to `StartSessionResponse`). The response sends `instructions` as an empty string, so the browser never sees the case. The ephemeral key carries the prompt, and the stored session keeps it for the grader. The time limit in the response is fixed at 480 seconds; the client applies the practice limit itself.

| File | Content |
|---|---|
| `loader.ts` | reads diagnoses, cases and masks from the database (through `db/` functions) |
| `seed.ts` | runs at server start: validates `data/seed` (or `env.SEED_DIR`) with the insert schemas and upserts by id. A broken file stops the server with a `SeedError` |
| `picker.ts` | random valid case and mask pair for a block and level |
| `prompt.ts` | builds the instructions from a case and a mask |
| `patient.test.ts` | seed, prompt, `POST /api/sessions` and `POST /api/students/identify` tests |
