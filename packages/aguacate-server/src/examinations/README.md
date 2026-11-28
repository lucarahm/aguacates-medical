# examinations

**Owner:** WS3 (Manuel, Rodri). Catalogue: `data/seed/examinations.json`. Case findings: `examFindings` in each case file.

**Contract:** `index.ts` exports `examinationRoutes`:

- `GET /api/examinations` returns `ExaminationOption[]`. The options have no normal values and no case data.
- `POST /api/sessions/:id/examinations` takes `RequestExamination` and returns `ExamResult`.

The result is the case finding from the frozen case snapshot. If the finding has no result, or the case has no finding, the result is the catalogue normal value for the sex of the patient. The browser never gets a result before the request.

The budget is `EXAM_BUDGET` minus the cost of the examinations the session already requested. Imaging costs 2, every other examination costs 1. A repeated request returns the stored entry and costs nothing. Each new request is stored in `sessions.examinations`. `at` is the number of seconds since `liveAt`, or 0 while `liveAt` is not set.

| Status | When |
|---|---|
| 400 | invalid body or unknown examination |
| 404 | unknown session |
| 409 `{ error: 'budget_exhausted' }` | the examination costs more than the points left |
| 409 | the session status is not `started`, or `endedAt` is set |

| File | Content |
|---|---|
| `index.ts` | the routes, `listExaminations`, `examinationNames` (for the feedback context) and `examinationResult` |
| `examinations.test.ts` | route tests with a seeded in-memory database, and the feedback context of the requests |

The grader adds the request log to `StudentFeedback.context` (`examinations`, `missedIndicated`, in `grader/bands.ts`) and to the writing prompt as context only. No score uses it.
