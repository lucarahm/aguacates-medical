# data

**Owner:** WS3 (Manuel, Rodri).

Content lives in SQLite tables (see `docs/architecture/data-model.md`). This folder holds the input that fills them.

| Folder | Content | Validated with |
|---|---|---|
| `seed/` | JSON seed files for diagnoses (with clinical features), cases (with facts and emotional cues) and masks | the insert schemas from `@aguacate/shared` (`DiagnosisInsertSchema`, `CaseInsertSchema`, `FactInsertSchema`, `MaskInsertSchema`, ...) |
| `eval/scenarios/` | scripted student conversations for the evaluation harness | defined by WS3 |

The seed script upserts by id, so running it twice changes nothing. Every id is a UUID. The medical reviewer approves each diagnosis once and each case before it is used in a demo.
