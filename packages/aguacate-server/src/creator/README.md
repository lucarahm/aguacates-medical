# creator

**Owner:** WS0 (Manuel, Claude). Case content rules come from WS3 and `docs/architecture/patient-model.md`.

API for the patient creator, the tool for medical teachers to build demographics, cases and personalities (masks) and to combine them into patients (Avelios "Case creator"). The UI lives in `packages/aguacate-web/src/screens/creator/`.

- Every route needs the header `X-Student-Id`. The server reads the role of that student from the database on each call and answers 403 unless it is `creator`. Set the role by hand: `UPDATE students SET role = 'creator' WHERE display_name = '...';`
- Every write validates with the insert schemas (`DemographicInsertSchema`, `MaskInsertSchema`, `PatientInsertSchema`, ...).
- A new patient is refused with 422 when the demographic does not meet the case `eligibility` (`isEligible` in `@aguacate/shared`).
- Content from a creator is trusted: a new patient joins the random pool of its block at once, and its 8-digit code starts it directly.
