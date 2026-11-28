# grader

**Owner:** WS4 (Luca). Brief: `docs/streams/WS4-feedback.md`. Design: `docs/architecture/feedback.md`.

**Contract:** `index.ts` exports `gradeRoutes`: `POST /api/sessions/:id/finish`, `GET /api/sessions/:id/feedback`.

## Pipeline

The language model reads and labels. Code scores. The model never outputs a number.

```text
Session row (transcript, state log, report, snapshots)
  |-- signals.ts   numbers without a model: talk share, late start, emotion change
  |-- Stage 1      model labels: facts, cue responses, tones, Calgary-Cambridge items, report match, consistency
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
| `grade.ts` | `gradeSession`: stage 1 labels, code scoring, stage 2 writing, and `assemblePayload` | done, one live run verified |
| `openai.ts` | `callStructured` over the Responses API, `SpendGuard`, strict JSON schema from Zod | done |
| `config.ts` | model, token caps, retry count, spend limit and price table | done |
| `dev.ts` | dry run by default, `--live` for one real grade on the fixture | done |
| `bands.ts` | grade payload to `StudentFeedback` with `bandForScore`; the student never gets numbers | todo |
| `prompts/` | `labels.ts` and `writing.ts`, the prompts of both stages | done |

Rules:

- Tune the grader only in a rubric file, never in the scoring code. Bump `version` on every change and extend `grader.test.ts`. Every grade records the rubric id and version that produced it.
- A domain score is `null` when the session gives nothing to judge it on. The assembler decides what to show.
- A fact that the patient contradicted (`affectsStudent`) is left out of history scoring.
