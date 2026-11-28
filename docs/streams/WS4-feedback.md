# WS4: Feedback

**Owner:** Luca
**Integrator contact:** Claude (main session)

## Mission

After the session, the student learns exactly what went well and what went wrong: which facts they found and missed, how they communicated, how they handled the patient's emotions, and whether their diagnosis is right. Each judgement shows the transcript line that caused it. This stream also owns persistence and the deployment.

## Avelios criteria this stream serves

- **Feedback coach** (one of the five ways to win): after the talk, show what the student covered, missed, and how they communicated.
- **Nice to have:** feedback for the student after the talk, structured history extraction from the talk. The fact coverage list of the grader is a structured history extraction; say so in the pitch.
- **Not needed:** login, user management, a polished UI. History and admin stay minimal.

## Goals

### M1 (T+1 to T+6): works alone

| Goal | Done when |
|---|---|
| Database | Queries in `db/` on top of the Drizzle schema (`packages/aguacate-shared/src/db/schema.ts`): identify a student, insert and update sessions, store grade reports, list history. `openDatabase` already applies WAL, foreign keys and migrations. |
| Grader | A function turns a `SessionRecord`, the case, the mask and the `StudentReport` into a `GradeReport`, with OpenAI Structured Outputs. It runs on `grader/fixtures/session.json`. |
| Feedback screen | Shows the radar chart (three rings: fail, borderline, pass; no numbers on the axes), the emotion timeline of the four dimensions, the missed facts and the evidence quotes. Fixture data is fine. |

### M2 (T+6 to T+12): vertical slice

| Goal | Done when |
|---|---|
| Transcript route | `POST /api/sessions/:id/transcript` takes the record without a report when the consultation ends and starts the transcript labels in memory. |
| Finish route | `POST /api/sessions/:id/finish` stores the record and starts the grading. It reuses the transcript labels when the transcript is the same. |
| Feedback route | `GET /api/sessions/:id/feedback` returns `202` while grading and a `StudentFeedback` (bands only) when done. |
| Live feedback | The feedback screen shows the real result of a real session. |

### M3 (T+12 to T+24): complete

| Goal | Done when |
|---|---|
| Patient consistency flags | The grader creates a `PatientConsistencyFlag` for each patient statement that contradicts the case. The admin sees all; the feedback shows only flags with `affectsStudent`, and those facts are not counted against the student. |
| Grading progress | The student sees progress while the grader runs. |
| History | `GET /api/history` and a list screen of past sessions with block, level, mode and overall band. |
| Admin | `GET /api/admin/sessions` behind `ADMIN_PASSWORD`, with raw scores, prompts and state traces. |

### M4 (T+24 to T+32): deploy

| Goal | Done when |
|---|---|
| Domain and VPS | The domain points to the VPS. |
| Containers | Docker Compose runs Caddy and the Bun process. Caddy serves HTTPS. |
| Smoke test | A full session works on the domain in Chrome, Firefox and Safari. |

## Interfaces

- **You provide:** `gradeRoutes`, `historyRoutes`, `adminRoutes` in `packages/aguacate-server/src/`, the feedback, history and admin screens in `packages/aguacate-web/src/screens/`.
- **You consume:** `SessionRecord`, `StudentReport`, `Case`, `Mask`, `GradeReport`, `StudentFeedback`, `bandForScore` from `@aguacate/shared`.
- **Coordinate with WS3:** how the chosen case and mask are stored per session, so the grader can load them.

## Research and brainstorming for humans

Write each result as a short note in this file under "Results".

### 1. Rubric anchors

A score from 0 to 10 means nothing without anchors. For each domain, write what a 2, a 5 and an 8 look like.

- History: which share of the facts, and which red flags?
- Communication: the Calgary-Cambridge items (initiate, gather, structure, relationship, explain and plan, close).
- Empathy: NURSE responses (Name, Understand, Respect, Support, Explore) to the scripted emotional cues, and the exit state compared with the start.
- Clinical reasoning: diagnosis, differentials, next steps.
- Ask the Avelios mentors or the medical reviewer to check the anchors and the cut-offs (0 to 4 fail, 5 to 6 borderline, 7 to 10 pass).
- **Result:** an anchor table per domain.

### 2. Grader design

- Read the current OpenAI documentation on Structured Outputs. Which JSON schema features are supported? Can `GradeReportSchema` be used as it is?
- Select the model. Measure the grading time and the cost for one session. I suggest a target of under 30 seconds.
- Brainstorm: one grader call for all domains, or one call per domain in parallel?
- **Result:** model, schema approach, time and cost per session.

### 3. What students need from feedback

- Ask medical students you know: what feedback do they get after a real OSCE, and what do they miss?
- Brainstorm how to make feedback actionable: "You said X at 2:14. A better phrase: Y."
- **Result:** three to five feedback principles.

### 4. Feedback screen on paper

- Sketch the screen: radar chart, emotion timeline with markers at key student turns, missed facts, evidence quotes, consistency flags.
- Decide the order: what does the student see first?
- **Result:** one paper sketch.

### 5. Consistency checker

- Brainstorm how to compare each patient statement with the case: one model call over the whole transcript, or one per statement?
- **Result:** the chosen approach.

### 6. Deployment

- Decide the domain name and buy it. Suggestion: something with "cate".
- Select the VPS provider and size. The app is small; the cheapest plan with 2 GB RAM is enough.
- Check that WebRTC works from the VPS domain (the audio goes from the browser to OpenAI, not through the VPS, but the page must be HTTPS).
- **Result:** domain, provider, cost, access for the team.

## Decisions to make

| Decision | My recommendation |
|---|---|
| One grader call or several | one call per domain in parallel: faster, and a failure affects one domain only |
| When grading starts | at once when the record arrives, while the student fills in the report form; grade the form in a second short call |
| History scope | a list with bands and a link to the feedback; no charts over time unless time is left |

## Risks

- The grader takes too long and the demo stalls on a loading screen. Start grading early (see above).
- The grader output does not fit the schema. Validate it with `GradeReportSchema` and retry once.
- Deployment problems on the last day. Deploy a first version already at M2.

## Results

### Status (2026-11-28)

| Goal | State |
|---|---|
| Database queries (M1) | done, tested in `packages/aguacate-server/src/db/queries.test.ts` |
| Feedback screen on mock data (M1) | done, route `#/feedback/<any id>` |
| Grader (M1, M2): signals, scoring, rubric, two model stages, prompts, finish and feedback routes | done and tested, one live run verified; hints and teacher feedback are not stored until the contract change lands |
| History, admin (M3) | not needed for the MVP (decided 2026-11-28); the records stay in the database, queries `listHistory` and `listAdminSessions` exist |
| Deployment (M4) | not started |

### Database queries

Built on the Drizzle schema of `feat/data`. All functions live in `packages/aguacate-server/src/db/queries.ts` and are listed in the folder `README.md`.

- `identifyStudent` matches on the trimmed, lowercased name plus the birth date, and is safe against two simultaneous requests.
- `finishSession` accepts only a `started` session. A second call is an error, not an overwrite. The finish route should answer it with a 409.
- `saveGradeReport` takes the overall band from the `global` domain, stores the grade and marks the session `graded` in one transaction. A second grade replaces the first.
- `listHistory` returns finished sessions only, newest first, with `overallBand` null until graded.
- Not yet used by any route: `getStudent`, `markSessionFailed`, `listAdminSessions`.
- WS3 must pass the case, mask and diagnosis snapshots and the `instructions` string to `insertSession`.

### Feedback screen

Redesign, 2026-11-28: the page follows the dashboard. Head with logo, session line, station title and stat chips; panes with a title bar; a first screen of "Your result" (overall score and the four skills as scoreboard rows with bars and bands), the radar on the 0 to 10 scale, the case file and the teacher feedback; then the timeline, evidence, key moments, patient slips and reasoning. The case file stays visible without a report (walkout).

Feedback lab (`#/feedback-lab`, development builds only): the real feedback page driven by a scenario editor (presets, page states, scores, facts asked, red flags, patient slip, written feedback, which context exists), plus "Real session", which creates a graded session through the server (`POST /api/feedback-lab/sessions`, scripted grader for free or the live model) and opens it through the real route.

Files in `packages/aguacate-web/src/screens/feedback/`. It runs on mock data from `mock.ts`, a chest-pain patient who minimizes. `loadFeedback()` in `FeedbackScreen.tsx` is the single place to swap for `GET /api/sessions/:id/feedback`.

The first screen holds everything the student needs, split into a factual and an emotional side. The rest is below the fold.

- Summary strip: overall band (the `global` domain), its summary, and the four skill bands. "Global" is shown as "Overall" and "history" as "History taking" in the UI copy only.
- Factual side, the case file (`CaseFile.tsx`): the expected diagnosis next to the student's, then a checklist of what the patient had. Each fact is ticked or open from the findings with a `factId`, with the time asked. Missed red flags are tinted, and missed facts show the grader's reasoning.
- Emotional side: the radar chart (four skills, three rings, no numbers, dots coloured by band) and the emotion timeline of the four dimensions. Dots mark the empathy and communication findings that carry a timestamp and a quote.
- Below the fold: evidence quotes per skill from `evidenceIds`, the key moments list, patient consistency notes (only when the server sends flags; the mock has none), and the student's report next to the expected result.
- Charts use Recharts directly, not the shadcn chart wrapper, because the wrapper needs `lib/utils` (WS0). Restyling later is a local change.
- Not modelled yet: pertinent negatives (`present: false`) in the checklist.

### Grader

Hybrid design, agreed 2026-11-28: the language model reads and labels, code scores. Details and file states are in `packages/aguacate-server/src/grader/README.md`.

- Stage 1a, transcript labels: facts elicited with quote and time, response to each emotional cue (NURSE), tone of each student turn, Calgary-Cambridge items rated 0 to 4 (absent, poor, partly, good, excellent), patient consistency flags. Starts when the consultation ends.
- Stage 1b, report match: the report matched against the expected result. A second short call after the report.
- Code: `signals.ts` (talk share, late start, emotion change), then `score.ts` with weights in `rubric.ts`. Same labels always give the same integer scores.
- Stage 2, writing: improvement hints and a teacher feedback paragraph, from labels and scores only, so the text cannot contradict the bands.
- Done and tested: fixture session, label schemas, signals, scoring, rubric, both model stages, prompts, the assembler to `GradePayload`, `bands.ts`, the background runner, and the finish and feedback routes. Not done: storing hints and teacher feedback (needs the contract change), and an end-to-end run through the real server (needs `POST /api/sessions` from WS3).
- Settings in `.env`: `GRADER_MODEL` (default `gpt-5.4-mini`) and `GRADER_MAX_SPEND_USD` (default 1), added to `src/env.ts`. That file belongs to the integrator; the change is two optional lines with defaults.
- Live check on the fixture session, 2026-11-28, `gpt-5.4-mini` with low reasoning effort: 17 s for both calls, 3350 tokens in and 2376 out, about 1.3 US cents. All 7 facts matched the reference labels and the scores were within one point of the reference. The two emotional cue labels differed from the reference and need a look.
- Cost guards: an output token cap per call, one retry only for answers that do not fit the schema, a spend limit per process (1 USD) that refuses a call whose worst case would pass it, and tests that never touch the network. The key is read only through `src/env.ts`.
- End-to-end script `src/grader/e2e.ts` with a mock exam (`mockExam.ts`): a stronger student, a vague answer on smoking, a patient who wrongly denies the arm pain, a missed medication question, one cue answered well and the fear brushed off. Two live runs, 2026-11-28: about 16 s and 1.3 to 1.4 cents each. The vague answer was never flagged; the bands reached the student without numbers.
- Rubric version 2: empathy must reflect behaviour. Tone counts only turns that carry emotion (empathic against dismissive, rushed or falsely reassuring), a cue counts as dismissed when one of the next two student turns after it is such a line, whatever the model rated it (the cue is placed by the model's time or by where the patient said it), and a dismissed cue caps empathy at 6 (borderline at best, `dismissedCueCap`). In the second live run the mock exam went from empathy pass (8) to fail (4).
- Review fixes, 2026-11-28 (from a teammate's review of the feedback mode): the page now shows what the grader scored for the report instead of comparing text itself. `reportCoverage` in `score.ts` is the one function used by the score, the stored grade (`reportMatch`) and the page, so a paraphrase like "MI" can no longer be credited in the grade while the page says "Differs"; the diagnosis badge has three states (Matches, Related, Differs). The clinical reasoning evidence card shows the report breakdown instead of "No quotes for this domain". Pertinent negatives (`present: false`) are their own "Ruled out" group in the case file. The labels prompt now says that a vague answer without a follow-up does not elicit a fact, and tells the model why the consultation ended (student, timeout or walkout). Not yet taken from the review: more context for the writing stage, behaviour anchors for the 0 to 4 ratings, a stage-specific reasoning effort, real grading progress, the timeline and transcript viewer.

- Review follow-up, 2026-11-28: the student feedback now carries the transcript and the tone of each student turn. New transcript viewer at the bottom of the page with the feedback shown on the lines it refers to; every timestamp on the page (case file, hints, evidence, key moments, timeline dots) jumps to its line. The timeline puts each marker on the dimension the line affects (empathic on trust, dismissive and rushed on frustration, reassured too early on anxiety, jargon on understanding), the tooltip shows the values with their change and the lines in that stretch, and a dot click opens the line. The writing stage also sees what the patient said at each cue, the expected against the written report with what was missed, and plain notes from the conversation signals (the patient had to speak first, who did the talking, how it ended); that adds a few hundred tokens. Grading progress: poll every second, progress steps every 2.5 s, demo delay 0.8 s.
- Reasoning effort per stage, 2026-11-28 (`config.ts`): the labels call runs at medium, the report match and the writing at low. Stability check on the mock exam, 5 runs each: low 4.9 US cents, slowest run 9 s, one communication band flip; medium 9.5 cents, slowest run 25 s, every band stable and the brushed-off fear tagged none in 5 of 5 runs. Cost per session is about 1 cent higher; the extra time is mostly hidden because the labelling starts when the consultation ends. A full live run measured 2.6 cents, 29 s when graded in one go.

- Page structure, 2026-11-28: the first screen is the two summary boxes (your result with the four skills, the skill profile radar) and the timeline, which fits on screens from about 780 px of viewport height; then the case file and the teacher feedback. Everything else (evidence, key moments, patient slips, your reasoning, the transcript) sits behind one "More details" divider that is closed by default and lists what is behind it. Links into it (the Sections menu, any timestamp, a timeline dot) open it by themselves and land on the target. Boxes appear with a 260 ms fade the first time they come into view, nothing moves; with "reduce motion" set they are visible at once. The old slide-and-scale animation of the panes is gone.

- Rubric version 4, 2026-11-28 (history weighting; requested by the team, who felt red flags weighed too much and that a correct diagnosis should not need every symptom). Reading of the literature: weighting key items differently is standard practice in OSCE checklists, but no source we found gives a size for it, so the earlier 3x was our own default. Our seeded cases have 2 to 4 red flags among 9 to 14 present facts, so at 3x the red flags carried up to 71% of the history score. Experts gather less data than novices but reach the diagnosis more often (hypothesis-driven, targeted questioning), and exams that mark history taking tend to use broad domains instead of long itemised checklists, which discriminate poorly in history stations. Changes: red flag weight 3 to 1.5; `diagnosisCredit` (match 0.5, related 0.25) gives a missed ordinary fact part of its weight when the working diagnosis is right, never for a red flag, never for a wrong or missing diagnosis. The "facts found" axis of the radar stays the raw share asked, without the credit. Measured on the real scoring code: one missed red flag costs about 1 point instead of 2; a guess (nothing asked, right diagnosis) scores 2 to 4 and still fails; the same coverage with a wrong diagnosis scores 1 point lower than with a right one. Open: these numbers are still defaults until the medical reviewer confirms them.

- Known issue, labels vary between runs on the same transcript: the patient contradiction was flagged in the first run and missed in the second (history 9, then 6), and one cue moved from good to partial. The labels prompt now states the denial rule explicitly. Before a leaderboard, measure stability by grading the same session several times (about 1.4 cents per run) and consider a higher reasoning effort for stage 1.
- Stability check (`src/grader/stability.ts`, stage 1 and scoring only), mock exam, 5 runs, 2026-11-28, 5.1 cents: all 7 facts and the patient contradiction labelled the same in every run (history 9 x5); the brushed-off fear tagged dismissive x5 (empathy borderline x4, fail x1, never pass); Calgary-Cambridge items flip between 1 and 2 (communication 7 to 8, pass x5); next steps matched varied from 1 to 4 although the student wrote them word for word, which flipped reasoning once. Fix: literal matches between report and expected result are now found in code (`sameItem`), the model only adds paraphrases. Overall 0 to 10 score: 7 x4, 8 x1.

### Trust, standards and tuning

What the grader follows, and what makes a grade checkable:

| Part | Follows | How it shows |
|---|---|---|
| Communication | Calgary-Cambridge guide, six items rated 0 to 4 (rubric version 3) | each rating carries a quote and a reason |
| Empathy | NURSE responses to scripted cues, plus the patient state change and the tone of student turns | the parts behind the score are kept for the admin view |
| History | station checklist with extra weight on red flags | every fact is ticked or open, with the quote and time |
| Reasoning | working diagnosis, differentials and next steps against the case | the expected result comes from the reviewed case snapshot |
| Overall | a weighted blend, like the global rating of an OSCE examiner | the weights are in the rubric |

Tuning: the rubric is a validated file (`grader/rubrics/*.json`, `RubricSchema`). It holds the fact and red flag weights, one weight per Calgary-Cambridge item (0 switches it off), the empathy blend and the tone list, the reasoning weights and the overall weights. A bad rubric fails at load. The pass, borderline and fail cut-offs stay in `@aguacate/shared` because the stored overall band depends on them; a per-rubric cut-off would need an integrator change.

Trust measures, in order of effort:

1. Every score is reproducible: the model never outputs a number, so the same labels give the same scores.
2. Every grade records the rubric id and version. Contract request, small addition to the payload: `rubric: { id: string, version: number }`.
3. The default rubric is a draft (`reviewedBy: null`) until the medical reviewer confirms the weights.
4. Calibration, not built yet: let two people rate the same sessions, compare the labels and scores with the grader, and report the agreement. OSCE practice also derives pass marks from the global rating (borderline group method); we use fixed cut-offs for now.
5. The student feedback could carry a short "How this was graded" note naming the rubric version.

### Contract change (done 2026-11-28)

Implemented on `ws4/feedback` after merging `integration`, with the go-ahead of the team. `GradePayloadSchema` (`json.ts`) gained `hints`, `teacherFeedback`, `tones` and `rubric`, each with a default so grades stored earlier still parse; `getGradeReport` parses stored rows. `StudentFeedbackSchema` (`api.ts`) gained `hints`, `teacherFeedback` and `context` (`FeedbackContextSchema`: station, patient, facts, state log, report, expected result). `TONES` moved to `enums.ts`. The original request follows for reference.

```ts
export const HintSchema = z.object({
  domain: z.enum(DOMAINS),
  at: at.nullable(),
  quote: z.string().nullable(),
  advice: z.string(),
});

export const TurnToneSchema = z.object({
  at,
  tone: z.enum(['empathic', 'neutral', 'rushed', 'dismissive', 'premature_reassurance', 'jargon']),
  quote: z.string(),
});

export const GradePayloadSchema = z.object({
  domains: z.array(DomainScoreSchema),
  findings: z.array(FindingSchema),
  patientConsistency: z.array(PatientConsistencyFlagSchema),
  hints: z.array(HintSchema),
  teacherFeedback: z.string(),
  tones: z.array(TurnToneSchema),
  rubric: z.object({ id: z.string(), version: z.number().int().positive() }),
});
```

`StudentFeedbackSchema` in `api.ts` gets `hints` and `teacherFeedback`. `tones` stays admin only and also drives the timeline markers. `rubric` records which rubric produced the grade. Old rows without the new keys need defaults (`[]` and `''`) when read.

### Contract gap for the integrator

`StudentFeedback` carries bands and findings only. The screen also needs the fact topics and red-flag marks, the patient's name, age and job, the student's report, the expected result and the state log for the timeline. The mock supplies them through `FeedbackData` in `types.ts`.

Proposal: the feedback route returns `{ feedback, patient, stateLog, facts, report, expected }`, built from the session row and its case snapshot. Needs a decision before the route is built.

### Open

- Grader: model, schema approach, timing and cost are still to be measured.
- Rubric anchors, feedback principles and the paper sketch of the screen are not written.
- Deployment: domain, VPS and Compose are not chosen.
- Tooling: in the sandboxed agent shell `node` is not on the PATH, so `bun run script:verify` fails there. Run it in a normal terminal before pushing.
