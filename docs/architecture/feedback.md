# Feedback

After the session, a grader scores the student. The grader is a separate call to an OpenAI reasoning model with Structured Outputs. It runs after the session, so it adds no latency to the conversation.

## Timing

The grading starts in two steps, so the student waits less for the feedback.

1. The consultation ends and the patient walks out. The client sends the transcript and the state log without a report (`POST /api/sessions/:id/transcript`). The server starts stage 1a: the model labels facts, cues, tones, communication items and patient consistency.
2. The student submits the report (`POST /api/sessions/:id/finish`). The server starts stage 1b, the report match, and takes the stage 1a result. Then code scores, and stage 2 writes the hints and the feedback.

The stage 1a result lives in server memory for 30 minutes. If it is missing, failed or was made from another transcript, the grade runs stage 1a again. A failure of the early step never marks the session failed.

## Inputs

- The transcript with timestamps.
- The `set_state` log (emotional state over time).
- The case (facts, vague answers, emotional cues, differentials, next steps) and its diagnoses.
- The mask.
- The student's form: working diagnosis, differentials, next steps.

## Rubric

| Domain | Source | Method |
|---|---|---|
| History coverage | transcript, report | checklist from the case facts; each fact is elicited or missed; a red flag weighs 1.5 times an ordinary fact; when the working diagnosis is right, missed ordinary facts earn part of their weight (red flags never do), because expert clinicians gather less data than novices but reach the diagnosis more often |
| Communication | transcript, verbal closing | Calgary-Cambridge domains: initiate, gather information, give structure, build the relationship, explain and plan, close |
| Empathy | transcript, state log | NURSE (Name, Understand, Respect, Support, Explore) against the scripted emotional cues; exit state compared with the start state |
| Clinical reasoning | form, examination log | working diagnosis, differentials and next steps compared with the expected result: primary diagnosis, `differentialIds`, `nextSteps`; plus the requested examinations against the ones the case marks as indicated |
| Global rating | all | one overall score, as an OSCE examiner gives |

The form is scored for factual correctness. The verbal closing is scored for communication and empathy.

Each score cites the transcript lines that justify it, with quote and timestamp.

## Scores

- Each domain gets a score from 0 to 10.
- The student sees each domain score from 0 to 10 next to its band, the overall score, and the skill profile behind them. Anything that helps learning is shown; only internals (prompts, raw model output, token usage, state traces) stay in the admin view and the debug logs. The scoreboard shows averages over a period (week, month, all time) per domain, test mode only. A session started with a patient code, or by a guest from a shared link, never counts (`countsForScoreboard` in `@aguacate/shared`).
- The student sees a band per domain: 0 to 4 is fail, 5 to 6 is borderline, 7 to 10 is pass. These cut-offs are a default until the medical reviewer confirms them.

## Charts

- Radar chart: the skill profile, eight axes on the 0 to 10 scale in consultation order: opening, gathering, structure, rapport, explaining (explain and close), emotions (the empathy score), facts found (the history score), diagnosis (the reasoning score). Rings mark the band limits. The five communication axes come from the Calgary-Cambridge item ratings, computed in code when the session is graded and stored with the grade (`profile`). A grade without a profile falls back to the four domains.
- Emotion timeline: a line chart of the four dimensions over time, with markers at key student turns (for example "At 2:14 you said 'that's nothing serious', anxiety +2").

## Consistency check

The grader compares each patient statement with the case and creates a `PatientConsistencyFlag` for each statement that contradicts a fact. This mirrors the quality assurance of actors in a real OSCE.

- The admin view always shows the flags. The team uses them to tune the prompts.
- The student sees a flag only when it affects their result (`affectsStudent`). Example: "At 3:10 the patient wrongly denied blood in the urine, so this fact was not counted against you."
- The grader never counts a fact as missed if the patient contradicted it.

## Written feedback

After scoring, a second, short model call writes a summary per domain, up to five improvement hints and a teacher feedback paragraph. It sees the findings and the bands, never the transcript and never numbers, so the text cannot contradict the result. The student sees the hints and the teacher feedback; the tone label of each student turn drives the timeline markers and the highlights of the transcript viewer, and the rubric version stays in the stored grade. Details: `packages/aguacate-server/src/grader/README.md`.

## Examinations

The feedback page has an "Examinations" section under More details. It lists each requested examination with its time, result and an "Indicated" or "Low yield" tag. Below that, it lists the indicated examinations the student did not request (`StudentFeedback.context.examinations` and `missedIndicated`). The written feedback prompt gets the same log as context.

The log also feeds the clinical reasoning score (rubric version 5). The part `investigations` counts each requested examination that the case marks as indicated as one hit. Each other request takes away `lowYieldPenalty` (0.5) of a hit. The result is divided by the smaller of the budget (3) and the number of indicated examinations, and kept between 0 and 1. It weighs 0.15 within clinical reasoning; diagnosis weighs 0.45, differentials and next steps 0.2 each. A case that marks no examination as indicated gives no value, so the other parts carry the score as before. These numbers are defaults until the medical reviewer confirms them.

## Admin view

One route behind a shared password. It lists all sessions, the raw 0 to 10 scores, the debug logs, the prompts and the state traces.

## Decisions

| Decision | Why | Rejected |
|---|---|---|
| Score examination choices inside clinical reasoning: indicated hits up to the budget, half a hit off per low-yield request, weight 0.15 | rewards targeted ordering as real stations do; shotgun ordering and no ordering both cost points | a separate domain; recall only (rewards ordering everything); no score at all |
| Calgary-Cambridge for communication | standard communication model in European OSCE teaching | free-form sentiment analysis |
| NURSE against scripted cues | empathy is measured against defined cues, not guessed | a sentiment score only |
| 0 to 10 for the student, next to the band | finer than three bands, so progress between sessions shows; consistent with the scoreboard (changed 2026-11-28) | bands only |
| Radar of an eight-axis skill profile, 0 to 10, with band rings | with four axes the radar only repeated the domain bars as a distorted square; eight sub-skills show where a domain was won or lost (changed 2026-11-28) | a radar of the four domains; no radar |
| Scoreboard shows period averages as numbers | the team wants a visible ranking across domains; averages over many sessions say less about one attempt than a single score | bands on the scoreboard |
| Grader after the session | no live latency | live scoring per turn |
| Transcript labels start when the consultation ends, the report match after the report | the student waits for the short report call only; an abandoned session costs one labels call | one labels call after the report; live labelling during the consultation |
| Evidence quotes per score | the student and the judges can check each score | scores without evidence |
