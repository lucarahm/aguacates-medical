# grader

**Owner:** WS4 (Luca). Brief: `docs/streams/WS4-feedback.md`. Design: `docs/architecture/feedback.md`.

**Contract:** `index.ts` exports `gradeRoutes`: `POST /api/sessions/:id/finish`, `GET /api/sessions/:id/feedback`.

| File | Content |
|---|---|
| `grade.ts` | `SessionRecord` + case + mask + report to `GradeReport` with OpenAI Structured Outputs |
| `bands.ts` | `GradeReport` to `StudentFeedback` with `bandForScore`; the student never gets numbers |
| `prompts/` | grader prompts per domain |
| `fixtures/` | `session.json` and other test data |
