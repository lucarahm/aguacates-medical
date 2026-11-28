# creator

**Owner:** WS3 (Manuel, Rodri).

API for the patient creator, the tool for teachers to build new cases and masks (Avelios "Case creator"). The UI lives in `packages/aguacate-web/src/screens/creator/`.

Every write validates with `CaseSchema` or `MaskSchema` and saves JSON to `data/`. A case from the creator is unreviewed until `reviewedBy` is set.
