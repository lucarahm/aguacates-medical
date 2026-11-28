# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Existing codebase: Vite, React 19, TypeScript, Tailwind CSS 4, shadcn/ui, React Three Fiber with drei, shadcn charts (Recharts). Bun monorepo. Shared types and Zod schemas in `@aguacate/shared` (`packages/aguacate-shared/src/`). Prototypes may run standalone with mock data, but they use these types so the code can move into the app.

## Users

**Primary: medical students before their OSCE.** They sit alone at a laptop, often late in the evening, with a headset. They practise taking a focused history from a patient by voice. Today they get only a few slots with a paid actor, so each slot counts and they arrive nervous. They want practice on demand, as often as they like, with nobody watching. Their job in a session: greet and identify the patient, elicit the relevant facts, respond to the patient's emotions, explain the next steps, and give a working diagnosis.

**Secondary:**

- **Teachers** who build new patients in the patient creator. They know medicine, not JSON. They want to turn a case they already teach into a playable patient quickly.
- **The medical reviewer** who approves each case before it is used.
- **The Aguacate team as admins.** They read raw scores, prompts, state traces and latency numbers to tune the patient.
- **The Avelios judges at hackaTUM 2026.** They watch a live demo on the team's laptop, or try the app on their own laptop for a few minutes. They want "a working patient, not a polished deck".

## Product Purpose

CATE AI (Clinical Anamnesis Training Environment) is a virtual standardized patient for OSCE history-taking practice. It answers the Avelios hackaTUM 2026 challenge "VIP: Virtual Interview Patient".

A patient walks into a white room, sits down at a desk and talks with the student by voice, in real time. The patient reveals facts only when the student asks the right questions, in lay language, with a distinct personality. After the session, the student gets feedback on what they covered, what they missed, how they communicated and how they handled the patient's emotions.

Success means:

- The student practises as often as they want, without an actor or an examiner.
- The patient answers fast, stays in role and never contradicts the case, even after 15 minutes.
- The feedback names the missed facts and quotes the exact lines that helped or hurt, with timestamps.
- A teacher creates a new playable patient in minutes.

## Positioning

- **Objective truth with a personality mask.** Each patient combines a reviewed **case** (the facts) with a **mask** (the behaviour). n cases and m masks give up to n × m distinct patients.
- **Trained like a real standardized patient.** Facts unlock in tiers: volunteered, on ask, on rapport, only on a specific question. A vague answer is a bounded imprecision that the case file states. The patient never lies.
- **Visible, measurable empathy.** The patient tracks anxiety, trust, frustration and understanding. The student's words change these values during the session. The eyes on the patient's LED visor show the change live, and the feedback shows the curve over time.
- **Proof beyond one lucky run.** An evaluation harness tests every case and mask pair and reports pass rates for disclosure, consistency and role rules.

## Operating Context

### Session flow

1. **Select.** The student picks a block (urology or emergency care), a difficulty (Easy, Medium, Hard) and a mode (practice or test). The student never picks a specific case or mask; the system draws a random pair.
2. **Briefing.** A station card in OSCE style: station name, time limit (8 minutes), task ("Take a focused history from the patient."), a microphone check. The browser asks for microphone permission here.
3. **Entrance.** The scene fades in from the student's chair. The patient walks in from the right and sits down at the desk (4 to 5 seconds). The eyes on the visor already show the patient's mood.
4. **Live session.** The microphone goes live and the timer starts. The student speaks first. If the student stays silent for about 10 seconds, the patient opens with a line.
5. **Closing.** The student explains the likely problem and the next steps to the patient out loud, then ends the consultation. In test mode the session ends hard at 8 minutes. If the student is abusive, the patient warns once and then walks out.
6. **Report form.** Working diagnosis, differentials, next steps.
7. **Grading.** Takes several seconds to about 30 seconds. The student sees progress.
8. **Feedback.** See below.

### Modes

| | Practice | Test |
|---|---|---|
| Patient | random pair at the chosen difficulty | random pair at Hard |
| Timer | soft: pause and extend | hard stop at 8 minutes |
| Live transcript | hidden by default, opens from the dock | none |
| Hint button | available | none |
| Feedback | full | full |

A test is a simulation, not a real exam. Both modes are saved to history.

### Use environment

- Desktop first: Chrome, Firefox, Safari on laptops. The interface also works on phones from 390 px wide: one window at a time, the dock at the bottom, inputs at 16 px. The demo and the judges use laptops.
- Headset or laptop microphone. The demo room is loud.
- The student looks at the patient most of the time. Text on screen during the session competes with the conversation.

## Surfaces

Each surface lists its job, its content and its states. The data shapes come from `@aguacate/shared`.

### 0. Identify (first visit on a device)

- **Job:** get the student into the app in seconds, without an account.
- **Content:** display name, birth date in `dd-mm-yyyy`, continue. Returning students type the same pair and get their history back.
- **States:** empty, invalid date format, identifying, identified (then the select screen).
- **Rules:** no password. After identification, never show the birth date again. The browser remembers the student id.
- **Data:** `POST /api/students/identify` with `{ displayName, birthDate }` returns `Student`.

### 1. Select (`#/`)

- **Job:** start a session in under 10 seconds.
- **Content:** block choice (urology, emergency care), difficulty (Easy, Medium, Hard), mode (practice, test), time limit (practice only: 5, 8 or 12 minutes; test is always 8), feedback focus (one domain the feedback explains in more depth; grading does not change), a tutorial switch (a guided tour of the session controls before the timer starts), a start action, a link to history.
- **States:** default; test mode chosen (difficulty is fixed to Hard).
- **Data:** `StartSessionRequest` (`block`, `level`, `mode`, `studentId`).

### 2. Briefing

- **Job:** set the exam mood and check the microphone before the patient enters.
- **Content:** station name, block, time limit, task text, mode, microphone level meter, "Enter" action.
- **States:** microphone permission pending, granted with live level, denied (explain how to allow it), session start failed.
- **Data:** `StartSessionResponse.briefing` (`station`, `task`), `timeLimitSec`.

### 3. Live session (the core surface)

- **Job:** a conversation that feels like a person in the room. The patient is the interface.
- **Content:** the full-screen 3D scene (white room, low-poly mannequin, LED visor eyes); a timer; an "End consultation" action; a speaking indicator (who talks now); in practice mode a hideable live transcript, a hint action and a text input as a fallback for loud rooms.
- **States:** connecting (hidden behind the entrance), live, patient speaking, student speaking, silence, timer warning (last minute), connection lost, walkout.
- **Data:** `SessionController` from `packages/aguacate-web/src/session/` (`phase`, `state`, `mood`, `speaking`, `transcript`, `timeLeftSec`), `Mood` (neutral, happy, tired, angry, worried, confused, curious).

### 4. Report form

- **Job:** capture the clinical reasoning quickly after the conversation.
- **Content:** working diagnosis (one line), differentials (a short list), next steps (a short list), submit.
- **States:** empty, filled, submitting.
- **Data:** `StudentReport`.

### 5. Feedback (`#/feedback/:id`)

- **Job:** show the student exactly what to do better next time, with evidence.
- **Content:**
  - A result per domain: history, communication, empathy, clinical reasoning, global. Shown as a score from 0 to 10 together with **pass, borderline or fail**.
  - A radar chart on the 0 to 10 scale, with rings at the band limits.
  - An emotion timeline: anxiety, trust, frustration and understanding over the session, with markers at key student lines ("2:14 'that's nothing serious': anxiety up").
  - Findings: the facts the student uncovered and the facts they missed; missed red flags stand out.
  - Evidence quotes with timestamps per domain.
  - Patient consistency flags, only when they affected the result: the patient contradicted the case, and that fact was not counted against the student (rare).
  - The expected result (diagnosis, differentials, next steps) compared with the student's report.
- **States:** grading in progress, ready, grading failed.
- **Data:** `StudentFeedback`, `SessionRecord.stateLog`, `SessionRecord.transcript`.

### 6. History (`#/history`)

- **Job:** see past attempts and progress.
- **Content:** a list of sessions with date, block, difficulty, mode and overall band; each opens its feedback.
- **States:** empty (first visit), list.
- **Data:** `HistoryItem[]`.

### 7. Patient creator (`#/creator`)

- **Job:** a teacher turns a case they know into a playable patient in minutes.
- **Content:** a list of cases and masks; a case editor: the teacher selects a primary diagnosis (and optional comorbidities) from the catalogue, gets its common findings proposed as facts, removes what does not apply and writes the concrete content in lay words; free facts for background, history, medication and social life; demographics with country, backstory, opening line, disclosure tier and red-flag mark per fact, pertinent negatives, vague answers, emotional cues, challenge questions and the differentials and next steps (pre-filled from the diagnosis); a mask editor with style, start state and sensitivity; a review status (unreviewed until a reviewer is set). The creator gives the diagnosis, eligibility, difficulty and a brief; a model drafts the rest and the creator accepts or edits each part. Demographics, cases and personalities are combined on a drag-and-connect board into patients with 8-digit codes.
- **States:** list, editing, validation errors, saved, unreviewed, reviewed.
- **Data:** `Diagnosis`, `Case`, `Mask`.

### 8. Admin (`#/admin`)

- **Job:** let the team tune the patient.
- **Content:** all sessions with raw 0 to 10 scores, prompts, state traces, all patient consistency flags.
- **States:** password prompt, list, detail.
- **Data:** `GradeReport`, `SessionRecord`.

## Capabilities and Constraints

- English only, for speech and for the interface.
- Voice runs through Eleven Realtime over a same-origin WebSocket relay. Low latency is graded. Nothing in the interface may delay the voice.
- The scoreboard shows each student's average test scores (0 to 10) per domain over the chosen period. The feedback for a single session shows bands only.
- The patient's emotion is shown only through the visor eyes and the voice. The interface does not show the live emotion values to the student during the session.
- Terminology, used the same way everywhere: **diagnosis**, **clinical feature**, **fact** (objective truth), **finding** (what the student uncovered), **case**, **mask**, **block**, **station**, **difficulty** (Easy, Medium, Hard), **mode** (practice, test), **disclosure tier**, **vague answer**, **pertinent negative**, **emotional state**, **pass / borderline / fail**, **patient creator**.
- Undecided: examination results on request (vitals and examination during the session), note taking during the session.
- Full design and decisions: `AGENTS.md` and `docs/architecture/*.md` at the repo root.

## Brand Commitments

- **Name:** CATE AI. CATE stands for Clinical Anamnesis Training Environment. The team is called Aguacate.
- **Visual system (glassmorphism, from the inspiration book demo):** frosted mint-tinted glass windows in a macOS desktop metaphor: a menu bar, a dock and windows that minimize into it. One desaturated blue-green hue (`#395467` and its tints) for the interface, red (`#e83c2e`) only for the patient and the brand. Logo: a low-poly avocado half with a red pit (`src/components/Logo.tsx`). Fonts: Inter for all text, JetBrains Mono only for the timer and timestamps. Tokens: `src/styles/theme.css`.
- **Binding scene constraints set by the team:**
  - A pure white room with little to no texture. The patient and the interaction are the only focus.
  - A flat-shaded low-poly mannequin, inspired by the look of the game Superhot. Do not copy its characters or assets.
  - The patient wears an LED visor mask, like the mask of the musician Boy With Uke. RoboEyes-style eyes on the visor show the patient's emotion.
  - A fixed first-person view from the student's chair, with a small camera pan for immersion.
- **Voice of the interface copy:** calm, clinical, professional and short, like an OSCE station card. No jokes, no exclamation marks, no medical jargon toward the patient side.

## Evidence on Hand

- **Challenge brief:** `resources/Avelios_Presentation.pdf`.
- **Example patient from the brief** (illustrative, use it for mock data): a man who downplays everything. "Honestly, it's probably nothing. My wife made me come." Chest tightness on the stairs since Tuesday, sometimes into the left arm ("I blame the steering wheel"). Blood-pressure tablets, often forgotten. Twenty cigarettes a day for thirty years, mentioned only when asked ("I'm very good at it").
- **Cases:** none in the repo yet. The team will convert cases from the Austrian Turnusärzte training script; a medical professional reviews each one.
- No users, testimonials, study results or benchmarks exist. Do not invent any.

## Product Principles

1. **The patient is the interface.** During a session, everything outside the patient and the conversation recedes.
2. **Never a lie.** Every patient statement traces back to the reviewed case.
3. **Feedback shows its evidence.** Each judgement cites the line that caused it.
4. **Train like the real exam.** Timing, structure, rubric and bands follow real OSCE practice.
5. **Speed is part of realism.** Latency outranks visual detail.

## Accessibility & Inclusion

Best effort for the hackathon prototype. No formal standard. The live transcript in practice mode doubles as captions for the patient's voice.
