# data

**Owner:** WS3 (Manuel, Rodri).

Content lives in SQLite tables (see `docs/architecture/data-model.md`). This folder holds the input that fills them.

| Folder | Content | Validated with |
|---|---|---|
| `seed/` | JSON seed files for diagnoses (with clinical features), cases (with facts and emotional cues) and masks | the insert schemas from `@aguacate/shared` (`DiagnosisInsertSchema`, `CaseInsertSchema`, `FactInsertSchema`, `MaskInsertSchema`, ...) |
| `eval/scenarios/` | scripted student conversations for the evaluation harness | defined by WS3 |

Seed layout:

- `seed/diagnoses.json`: diagnoses, each with its clinical features in `features`.
- `seed/masks.json`: masks.
- `seed/cases/*.json`: one file per case, with its `facts` and `emotionalCues`.

The server runs the seed loader (`packages/aguacate-server/src/patient/seed.ts`) at startup. The loader validates every file first; a broken file stops the server with an error that names the file. It upserts by id, so running it twice changes nothing. Every differential and comorbidity of a case must exist as a diagnosis, because the grader reads their names from the session snapshot. Every id is a UUID. The medical reviewer approves each diagnosis once and each case before it is used in a demo.
