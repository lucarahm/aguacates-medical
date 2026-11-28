# creator

**Owner:** WS0 (Manuel, Claude). Case content rules come from WS3 and `docs/architecture/patient-model.md`.

API for the patient creator, the tool for medical teachers to build demographics, cases and personalities (masks) and to combine them into patients (Avelios "Case creator"). The UI lives in `packages/aguacate-web/src/screens/creator/`.

- Every route needs the header `X-Student-Id`. The server reads the role of that student from the database on each call and answers 403 unless it is `creator`. Set the role by hand: `UPDATE students SET role = 'creator' WHERE display_name = '...';`
- Every write validates with the insert schemas (`DemographicInsertSchema`, `MaskInsertSchema`, `PatientInsertSchema`, ...).
- A new patient is refused with 422 when the demographic does not meet the case `eligibility` (`isEligible` in `@aguacate/shared`).
- Content from a creator is trusted: a new patient joins the random pool of its block at once, and its 8-digit code starts it directly.

## AI-assisted case

1. The creator picks a catalogue diagnosis, who can have the condition (sexes and age range), a difficulty and a short brief.
2. `POST /creator/cases/draft` sends the diagnosis, its clinical features and the brief to the grader model (`GRADER_MODEL`, structured output, spend guard). The model writes identity-free text, first-person facts that reference catalogue feature ids, emotional cues, questions, hints and a `suggestedEligibility`. Feature ids the model invents become free facts. Differentials and next steps come from the catalogue.
3. The creator unticks or edits each part, may apply the suggested eligibility, and saves. `POST /creator/cases` stores the case with new ids and `reviewedBy` set to the creator's name.
