# Overview

Team Aguacate builds CATE AI (Clinical Anamnesis Training Environment), a virtual standardized patient for OSCE history-taking practice. A medical student sits in a fixed position in a white room. A patient walks in, sits down at a desk and answers the student by voice. After the session, the student gets feedback on factual correctness, communication and empathy.

The project is a hackaTUM 2026 prototype for the Avelios challenge "VIP: Virtual Interview Patient". The time budget is 24 to 48 hours. The patient speaks English only.

## Scope of the first version

- Blocks: urology and emergency care.
- Cases come from the Turnusärzte script that the team provides. The team writes the cases, and a medical professional reviews them.
- Masks (personality overlays): Calm/forthcoming, Stoic minimizer, Embarrassed/guarded, Cyberchondriac, Irritated/impatient.
- Modes: practice and test.

## Modes

The student selects a block, a difficulty and a mode. The server draws a random patient (one demographic, one case, one mask) from the block. A student may instead enter the 8-digit code of one patient in a separate block at the bottom of the New session pane, or open a shared link `#/p/<code>`. Both start practice mode and never count for the scoreboard. A visitor without an account gets an anonymous guest account for the link.

| Feature | Practice | Test |
|---|---|---|
| Patient | random patient of the block, or the patient of an 8-digit code | random patient of the block at Hard, or a code (then it does not count for the scoreboard) |
| Timer | soft, the student can pause or extend it | hard stop after 8 minutes |
| Live transcript | shown by default, the student can hide it | not shown |
| Hint button | optional, suggests a missed topic | not available |
| Feedback | full report | full report |
| History | saved | saved |

A test is a simulation. It does not examine the student formally.

## Session flow

1. The student selects block, difficulty and mode. A briefing card shows the station, the time limit and the task. The browser asks for microphone permission here.
2. The student clicks "Enter". The scene fades in. The client opens the ElevenLabs voice connection in the background.
3. The patient walks in from the right and sits down (4 to 5 seconds). RoboEyes show the start mood of the mask.
4. When the patient sits, the microphone goes live and the timer starts. The student speaks first.
5. If the student is silent for about 10 seconds, the patient says the opening line. The grader records the late start.
6. At the end, the student gives a verbal closing to the patient. Then the student fills in a form: working diagnosis, differentials and next steps.
7. The grader runs and the feedback screen appears.

## Demo mode

If the server has no `ELEVENLABS_API_KEY`, or the voice connection fails, the client runs demo mode. A scripted patient answers instead of the Realtime model. The briefing card shows a notice, or a toast appears when the voice connection fails. In demo mode the client does not send the session to the server. The feedback screen shows fixed sample data with the note "Sample feedback: demo mode, not graded".

## Voice

The browser streams voice through a same-origin WebSocket to Eleven Realtime. The server keeps the case prompt and ElevenLabs credential private and gives the browser a short-lived ticket. The patient model calls `set_state` with each reply. This call drives RoboEyes and the disclosure gates. If the student keeps insulting the patient after one warning, the model calls `leave_consultation` and the patient storms out (see `patient-model.md`). The client sends the full transcript to the server at session end. Latency optimisation is a separate work item.

## Stack

| Layer | Choice |
|---|---|
| Runtime and package manager | Bun workspaces, Turborepo |
| Frontend | Vite, React, TypeScript, Tailwind CSS, shadcn/ui |
| 3D | React Three Fiber and drei on Three.js |
| Charts | shadcn charts (Recharts) |
| Backend | Bun, Hono |
| Database | SQLite (`bun:sqlite`, WAL) with Drizzle; Zod from drizzle-zod |
| Validation | Zod schemas for cases, masks and grader output |
| Grader | OpenAI reasoning model with Structured Outputs |

## Repository layout

| Package | Name | Content |
|---|---|---|
| `packages/aguacate-web` | `@aguacate/web` | browser app: scene, session, feedback, history, admin |
| `packages/aguacate-server` | `@aguacate/server` | Hono API: ephemeral keys, cases, sessions, grader, admin |
| `packages/aguacate-shared` | `@aguacate/shared` | types and Zod schemas used by both sides |
| `data/` | | seed JSON for diagnoses, cases and masks; evaluation scenarios |

The full tree is in [structure.md](structure.md).

## Open items

- Latency optimisation for the voice pipeline. Check whether `set_state` adds a round trip (see `TODO.md`).
- UI for the report form and note taking.
- Findings on request (vitals and examination findings).
- Import of the Turnusärzte script into the case schema.

## Decisions

| Decision | Why | Rejected |
|---|---|---|
| Eleven Realtime over a same-origin WebSocket relay | server controls the patient prompt and forwards voice and conversation events; the relay also cancels the second reply that Eleven Realtime starts after a tool output | browser-to-provider WebSocket with provider session access |
| WebSocket transport for the patient voice, with one server hop | Eleven Realtime documents no WebRTC transport; the extra hop replaces the earlier choice of direct WebRTC to OpenAI. Latency: see `TODO.md` | OpenAI Realtime over WebRTC |
| Student speaks first | OSCEs score the opening (greeting, introduction, ID check, consent) | patient opens at once |
| Voice connection opens during the walk-in | the walk-in hides the connection setup time | connect after the patient sits |
| Student selects block and difficulty, never case or mask | the student cannot prepare for a known case | free case selection |
| Full feedback in both modes | a test is a simulation; the student learns from every attempt | reduced feedback in test mode |
| Demo mode with a scripted patient when voice is unavailable | the demo runs without an API key or network to ElevenLabs; the sample feedback is marked as not graded | an error screen only |
| Bun workspaces with Turborepo | team choice; the platform repo tooling transfers except Yarn constraints and corepack | Yarn 4 with Node 26 |
| `packages/aguacate-*` layout | follows the layout of the platform monorepo | `apps/*` plus `packages/*` |
