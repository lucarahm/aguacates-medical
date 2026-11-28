# patient

**Owner:** WS3 (Manuel, Rodri). Brief: `docs/streams/WS3-patient.md`. Design: `docs/architecture/patient-model.md`.

**Contract:** `index.ts` exports `patientRoutes` with `POST /api/sessions` (`StartSessionRequest` to `StartSessionResponse`).

| File | Content |
|---|---|
| `loader.ts` | reads diagnoses, cases and masks from the database (through `db/` functions) |
| `seed.ts` | script: validates `data/seed/*.json` with the insert schemas and upserts by id |
| `picker.ts` | random valid case and mask pair for a block and level |
| `prompt.ts` | builds the instructions from a case and a mask |
| `print-prompt.ts` | script: prints the instructions for one case and one mask |
