# creator

**Owner:** WS0 (Manuel, Claude). Case content rules come from WS3 and `docs/architecture/patient-model.md`.

API for the patient creator, the tool for teachers to build new cases and masks (Avelios "Case creator"). The UI lives in `packages/aguacate-web/src/screens/creator/`.

Every write validates with the insert schemas (`CaseInsertSchema`, `FactInsertSchema`, `MaskInsertSchema`, ...) and writes to the database through `db/` functions. A case from the creator is unreviewed until `reviewedBy` is set.
