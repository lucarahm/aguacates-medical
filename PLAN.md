# Parallel work plan

Four people work in parallel, each with an AI coding agent (Claude Code or Codex). Each person owns one work stream. The integrator owns the contracts, the merges and the cohesion of the whole.

The rules in this file apply to people and agents alike. Codex reads `AGENTS.md` automatically. Claude Code reads it through `CLAUDE.md`. `AGENTS.md` points here.

## What Avelios judges

Source: `resources/Avelios_Presentation.pdf`. Every stream checks its work against this list.

**Must have:**

- A believable medical background story.
- English speech in and out.
- A distinct personality, with emotion in the voice.
- A flowing conversation that reveals facts only when asked.

**Hard parts named by Avelios:**

1. Latency: time each turn end to end, from the first prototype on.
2. Selective disclosure in lay language ("my chest feels tight", not "angina").
3. Consistency: no invented symptoms and no contradictions, even after 15 minutes.
4. Turn-taking: students interrupt, pause, think aloud and change topic.
5. Evaluation: show that the patient behaves correctly, beyond one lucky demo run.

**Practical advice from Avelios:** use a headset, record a backup video, keep a text fallback, watch API costs (keys are capped), and cut scope early.

**Nice to have:** feedback for the student, structured history extraction, a tool for teachers to create patients, an avatar with facial expressions.

**Not needed:** login, user management, a polished UI, coverage of every specialty, a business plan.

**Consequence for this plan:** the patient (WS2, WS3) is the core and gets priority at every checkpoint. The feedback and the scene are our differentiators. History, admin and UI polish come last.

## Roles

| Stream | Owner | Goal |
|---|---|---|
| WS0 UI and patient creator | Manuel, Claude | All screens around the scene: select, briefing, live session UI, report form, and the patient creator for teachers. |
| WS1 Scene | Manuel, Rodri | The patient walks in, sits down and shows emotion on the visor. |
| WS2 Voice | Alan | The student talks to the patient in real time with the lowest possible latency. |
| WS3 Patient | Manuel, Rodri | Cases and masks become a patient that tells the truth, stays in role and reveals facts in tiers. |
| WS4 Feedback | Luca | Grading, feedback screen, history, admin, persistence and deployment. |
| Integrator | Claude (main session) | Contracts, merges, integration checkpoints, docs. |

## File ownership

Edit only the paths your stream owns. If you need a change outside your paths, ask the owner. If you need a change to a contract, ask the integrator.

| Owner | Paths |
|---|---|
| WS0 | `packages/aguacate-web/src/screens/{session,select,briefing,report,creator}/**`, `packages/aguacate-web/src/components/**`, `packages/aguacate-web/src/lib/**`, `packages/aguacate-web/src/styles/**`, `packages/aguacate-server/src/creator/**` |
| WS1 | `packages/aguacate-web/src/scene/**`, `packages/aguacate-web/public/models/**` |
| WS2 | `packages/aguacate-web/src/session/**`, `packages/aguacate-server/src/realtime/**` |
| WS3 | `packages/aguacate-server/src/{patient,eval}/**`, `data/**` |
| WS4 | `packages/aguacate-web/src/screens/{feedback,history,admin}/**`, `packages/aguacate-server/src/{grader,db,history,admin}/**` |
| Integrator | `packages/aguacate-shared/**`, `packages/aguacate-server/src/{index,env}.ts`, `packages/aguacate-web/src/{App,main}.tsx`, `packages/aguacate-web/src/app/**`, root config files, `docs/architecture/**`, `AGENTS.md`, `PLAN.md`, `TODO.md` |

The full tree with every seam is in `docs/architecture/structure.md`. Each owned folder has a `README.md`.

Each stream adds dependencies only to its own package, with `bun add` inside that package folder.

shadcn/ui components in `packages/aguacate-web/src/components/ui/` are shared. Any stream may add a new component with `bunx shadcn add`. Only WS0 edits an existing one.

## Contracts

The contracts live in `packages/aguacate-shared/src/`. They are the only shared truth between the streams. Build against them from the start, and use mocks until the other side exists.

| File | Content | Producer | Consumers |
|---|---|---|---|
| `db/schema.ts` | Drizzle tables for all content and runtime data | integrator | WS3, WS4, WS0 |
| `db/zod.ts` | select and insert Zod schemas from the tables (drizzle-zod) | integrator | all |
| `json.ts` | Zod for JSON columns: `EmotionalState`, `Demographics`, `TranscriptEntry`, `StateLogEntry`, `SetStateArgs`, `StudentReport`, grade payload | integrator | all |
| `enums.ts`, `rules.ts` | value lists; `levelFor`, `bandForScore`, `activeVagueAnswerCount` | integrator | all |
| `session.ts` | `SessionPhase`, `TranscriptEntry`, `StateLogEntry`, `StudentReport`, `SessionRecord`, `levelForScore` | WS2 | WS4 |
| `api.ts` | HTTP routes and their request and response types | WS3, WS4 | WS2, WS4 |

### Interfaces inside the web app

These interfaces connect the streams inside `@aguacate/web`. Keep their shape. If a shape must change, ask the integrator.

**WS1 exports** from `src/scene/index.ts`:

```tsx
export interface PatientSceneProps {
  phase: SessionPhase; // 'entering' starts the walk-in, 'walkout' starts the exit
  mood: Mood;
  speaking: 'student' | 'patient' | null; // the visor pulses while the patient speaks
  onSeated: () => void; // called once when the sit-down animation ends
}
export const PatientScene: (props: PatientSceneProps) => JSX.Element;
```

**WS2 exports** from `src/session/index.ts`:

```ts
export interface SessionController {
  phase: SessionPhase;
  state: EmotionalState;
  mood: Mood;
  speaking: 'student' | 'patient' | null;
  transcript: TranscriptEntry[];
  timeLeftSec: number;
  connect: (start: StartSessionResponse) => Promise<void>; // opens WebRTC during the walk-in
  goLive: () => void; // called from onSeated: mic on, timer on
  end: (reason: 'student' | 'timeout' | 'walkout') => SessionRecord; // closes WebRTC, returns the record
}
export const useSession: () => SessionController;
```

**WS0 composes** both in `src/screens/session/` and calls `POST /api/sessions`. WS4 builds the feedback, history and admin screens and calls the remaining routes.

### Interfaces inside the server

Each stream exports one Hono sub-app. The integrator mounts it in `packages/aguacate-server/src/index.ts`.

| Stream | Export | Routes |
|---|---|---|
| WS2 | `realtime/index.ts`: `mintEphemeralKey({ voice, instructions }): Promise<{ key, model }>` | none (a function that WS3 calls) |
| WS3 | `patient/index.ts`: `patientRoutes` | `POST /api/sessions` |
| WS4 | `grader/index.ts`: `gradeRoutes`; `history/index.ts`: `historyRoutes`; `admin/index.ts`: `adminRoutes` | `POST /api/sessions/:id/transcript`, `POST /api/sessions/:id/finish`, `GET /api/sessions/:id/feedback`, `GET /api/history`, `GET /api/admin/sessions` |

## Mocks so nobody waits

| Stream | Mock until the real thing exists |
|---|---|
| WS1 | A dev panel in the scene: keys 1 to 7 set the mood, a button starts the walk-in. |
| WS2 | A fixed instructions string in `src/realtime/fixture.ts` and a dev route `GET /api/dev/realtime-key`. |
| WS3 | A script that prints the instructions for one case and one mask. Test it through the WS2 client or the OpenAI playground. |
| WS4 | `grader/fixtures/session.json` (a `SessionRecord`) for the grader, and a fixture `StudentFeedback` for the feedback screen. |

## Milestones

T+0 is the moment the plan is merged. Each milestone ends with an integration checkpoint: everybody merges, and the integrator runs the full flow on `main`.

### M0: setup (T+0 to T+1)

- All: clone, `bun install`, `bun run dev`, read `AGENTS.md`, `PLAN.md` and the docs page of your stream.
- All: create `packages/aguacate-server/.env` with these keys: `OPENAI_API_KEY` (your own key), `PORT=8787`, `ADMIN_PASSWORD`, `DATABASE_PATH=./cate.db`. Never commit this file.
- Integrator: contracts on `main`.

### M1: each stream works alone (T+1 to T+6)

| Stream | Done when |
|---|---|
| WS0 | UI prototypes chosen. The select, briefing, session and report screens exist with mock data. The creator lists and edits cases. |
| WS1 | The Mixamo mannequin walks in from the right, sits down and idles. The RoboEyes port shows all moods on the visor. Mouse pan works. |
| WS2 | The browser talks to a fixed patient over WebRTC with an ephemeral key. The transcript and the `set_state` calls are logged. **The latency check in `TODO.md` is done, with numbers.** |
| WS3 | Seed script: `data/seed/*.json` validated with the insert schemas and upserted into the database. One urology case and two masks exist. The prompt builder turns a case and a mask into instructions, including voice style instructions for emotion in the voice. The picker selects a valid pair per block and level. |
| WS4 | Queries in `db/` for students, sessions and grade reports on top of the Drizzle schema. The grader turns the fixture session into a `GradeReport` with Structured Outputs. The feedback screen shows the radar chart and the emotion timeline from fixtures. |

### M2: vertical slice (T+6 to T+12)

One full session runs end to end on `main`: briefing, walk-in, voice with a real case, end, report form, grading, feedback. This is the minimum demo. The integrator leads the merge. All streams fix integration bugs first, before any new feature.

### M3: complete product (T+12 to T+24)

| Stream | Scope |
|---|---|
| WS0 | Live transcript panel, timer display, hint button and text input in the session screen. Patient creator with validation and the free-text draft. |
| WS1 | Walkout animation, speaking pulse on the visor, lighting and contact shadows, performance check. |
| WS2 | Latency improvements, interruptions (the patient stops talking when the student talks), silence timeout with the opening line, timer modes (soft for practice, hard for test), text input as a fallback for a loud room. |
| WS3 | All cases from the Turnusärzte script, all five masks, role rules, abuse walkout, the hint content. **Patient evaluation harness:** a script runs scripted student conversations in text mode against each case and mask pair, and checks disclosure tiers, consistency, lay language and role rules. It prints a pass rate per check. This answers the Avelios "Evaluation" criterion. |
| WS4 | History, admin view, patient consistency flags, grading progress state. |

### M4: deploy and demo (T+24 to T+32)

- WS4 with the integrator: VPS, domain, Caddy, Docker Compose.
- All: test the domain on Chrome, Firefox and Safari with a headset.
- All: record the backup video. Rehearse the pitch.

### Freeze (T+32 until the deadline)

Bug fixes only. Each fix goes through the integrator.

## Git workflow

1. Branch from `main` with the name `ws<n>/<topic>`, for example `ws1/robo-eyes`.
2. Commit small and often, at least once per hour.
3. Before a pull request, rebase on `main` and run `bun run script:verify`. It must pass.
4. Open a pull request to `main`. Keep it small: one topic, ideally under 400 changed lines.
5. The integrator reviews and merges. Nobody else merges to `main`.
6. Never force-push to `main`.
7. If `bun.lock` conflicts, take the version on `main` and run `bun install` again.

## Rules for the AI agents

Give your agent this prompt at the start of each session, with your stream filled in:

> You work on stream WS<n> of CATE AI. Read `AGENTS.md`, then `PLAN.md`, then the docs page for this stream. Edit only the paths that `PLAN.md` gives to WS<n>. Use the types from `@aguacate/shared` and do not change them; if a contract does not fit, stop and describe the change you need. Run `bun run script:verify` before you say a task is done. Do not commit to `main` directly.

| Stream | Docs pages |
|---|---|
| WS0 | `packages/aguacate-web/PRODUCT.md`, `docs/streams/WS3-patient.md` (creator research) |
| WS1 | `docs/streams/WS1-scene.md`, `docs/architecture/scene.md` |
| WS2 | `docs/streams/WS2-voice.md`, `docs/architecture/overview.md` (Voice), `TODO.md` |
| WS3 | `docs/streams/WS3-patient.md`, `docs/architecture/patient-model.md` |
| WS4 | `docs/streams/WS4-feedback.md`, `docs/architecture/feedback.md`, `docs/architecture/deployment.md` |

## Contract changes

1. The stream owner describes the change and the reason to the integrator.
2. The integrator changes `packages/aguacate-shared`, updates the docs and merges to `main`.
3. The integrator tells all streams to rebase.

No stream edits `packages/aguacate-shared` directly.
