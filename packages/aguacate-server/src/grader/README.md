# grader

**Owner:** WS4 (Luca). Brief: `docs/streams/WS4-feedback.md`. Design: `docs/architecture/feedback.md`.

**Contract:** `index.ts` exports `gradeRoutes`: `POST /api/sessions/:id/transcript`, `POST /api/sessions/:id/finish`, `GET /api/sessions/:id/feedback`.

## Pipeline

The language model reads and labels. Code scores. The model never outputs a number.

```text
Session row (transcript, state log, report, snapshots)
  |-- signals.ts   numbers without a model: talk share, late start, emotion change
  |-- Stage 1a     model labels from the transcript: facts, cue responses, tones, Calgary-Cambridge items, consistency
  |                (starts when the consultation ends, before the report exists)
  |-- Stage 1b     model matches the report against the expected result (after the report, parallel to 1a if 1a did not run yet)
  |-- score.ts     labels + signals -> integer 0 to 10 per domain (weights in rubric.ts)
  |-- Stage 2      model writes: improvement hints and teacher feedback, from labels and scores only
```

| File | Content | State |
|---|---|---|
| `labels.ts` | Zod schemas of everything stage 1 extracts | done |
| `signals.ts` | `computeSignals`: numbers from transcript and state log | done |
| `expected.ts` | `expectedResult`: diagnosis, differentials and next steps from the snapshot | done |
| `rubric.ts` | `RubricSchema`, `loadRubric`, `defaultRubric`: the rubric as validated data | done |
| `rubrics/default.json` | the default rubric (Calgary-Cambridge, NURSE), `reviewedBy: null` until a reviewer confirms it | done |
| `score.ts` | `scoreSession`: labels and signals to domain scores, with the parts behind each score | done |
| `fixtures/session.json` | one full `Session` row (unstable angina patient), parsed with `SessionSchema` in tests | done |
| `fixtures.ts` | `loadFixtureSession` and `fixtureLabels`, what a correct model run would extract | done |
| `grader.test.ts` | tests for signals and scoring with hand-computed expectations | done |
| `grade.ts` | `labelTranscript` (stage 1a), `matchReport` (stage 1b), `gradeSession`: both stages, code scoring, stage 2 writing, and `assemblePayload` | done, one live run verified before the split |
| `openai.ts` | `callStructured` over the Responses API, `SpendGuard`, strict JSON schema from Zod | done |
| `config.ts` | model, token caps, retry count, spend limit and price table | done |
| `dev.ts` | dry run by default, `--live` for one real grade on the fixture | done |
| `bands.ts` | `toStudentFeedback`: stored grade to `StudentFeedback`, bands only, patient slips only when they affected the student | done |
| `runner.ts` | `startEarlyLabels`: stage 1a when the consultation ends, once per session, kept 30 min; `startGrading`: background grade after finish, one at a time per session, failed sessions are never retried by polling | done |
| `index.ts` | `gradeRoutes`: `POST /sessions/:id/transcript` (202, 200 without a student turn, 409 after finish), `POST /sessions/:id/finish` (202), `GET /sessions/:id/feedback` (202 grading, 200 feedback, 409 not finished, 500 failed) | done |
| `routes.test.ts` | route tests with an in-memory database and a fake grader | done |
| `lab.ts` | development only: `POST /api/feedback-lab/sessions` creates a real session through the patient route, scripts a consultation with a chosen performance, finishes and grades it (scripted for free, or live). Used by `#/feedback-lab` | done |
| `prompts/` | `labels.ts` (stage 1a and 1b) and `writing.ts` (stage 2) | done |

Rules:

- Tune the grader only in a rubric file, never in the scoring code. Bump `version` on every change and extend `grader.test.ts`. Every grade records the rubric id and version that produced it.
- A domain score is `null` when the session gives nothing to judge it on. The assembler decides what to show.
- A fact that the patient contradicted (`affectsStudent`) is left out of history scoring.

## Configuration

From `packages/aguacate-server/.env`, read through `src/env.ts`:

| Variable | Default | Meaning |
|---|---|---|
| `OPENAI_API_KEY` | none | required for grading; without it every grade fails with a clear message |
| `GRADER_MODEL` | `gpt-5.4-mini` | model for both stages; add its price to `config.ts`, or the spend guard treats it as expensive |
| `GRADER_MAX_SPEND_USD` | `1` | spend limit of one server process; a call whose worst case would pass it is refused |

Try the grader without the server: `bun src/grader/dev.ts` (dry run) or `bun src/grader/dev.ts --live` (one real grade, about 1 to 2 US cents), run from `packages/aguacate-server` so Bun loads `.env`.
