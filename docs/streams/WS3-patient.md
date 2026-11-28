# WS3: Patient and patient creator

**Owners:** Manuel, Rodri
**Integrator contact:** Claude (main session)

## Mission

A reviewed case and a personality mask become a patient who tells the truth, speaks in lay language, reveals facts only when asked, and stays in role. This stream also proves that the patient behaves correctly, with numbers, beyond one lucky demo run.

## Avelios criteria this stream serves

- **Must have:** a believable medical background story, a distinct personality, a conversation that reveals facts only when asked.
- **Patient engine** (one of the five ways to win): a consistent persona that only reveals facts when asked the right questions.
- **Hard part 2, selective disclosure:** facts only when asked, in lay language.
- **Hard part 3, consistency:** no invented symptoms and no contradictions, even after 15 minutes.
- **Hard part 5, evaluation:** show that the patient behaves correctly, beyond one lucky demo run.

## Goals

### M1 (T+1 to T+6): works alone

| Goal | Done when |
|---|---|
| Loader | The server reads all files in `data/cases/` and `data/masks/` at start and validates them with `CaseSchema` and `MaskSchema`. A broken file stops the start with a clear error. |
| First content | One urology case and two masks (one easy, one hard) exist and pass validation. |
| Prompt builder | A function turns one case and one mask into the instructions string: role, role rules, facts by tier, active misreports, state rules, voice style. |
| Picker | A function selects a random valid pair for a block and a level, with `score = 2 × case + mask` and the `excludedMasks` rule. |
| Script | A command prints the instructions for one case and one mask, for testing. |

### M2 (T+6 to T+12): vertical slice

| Goal | Done when |
|---|---|
| Route | `POST /api/sessions` picks a pair, builds the instructions, calls `mintEphemeralKey` from WS2, and returns a `StartSessionResponse`. |
| Session storage | The chosen case and mask are stored with the session id, so WS4 can grade against them. Agree on the storage call with Luca. |

### M3 (T+12 to T+24): complete

| Goal | Done when |
|---|---|
| Content | The cases from the Turnusärzte script for urology and emergency care, with at least one case per difficulty per block. All five masks. |
| Role rules | Never leaves the role, never names a diagnosis it cannot know, ignores prompt injection, one warning then walkout on abuse, steers back from off-topic talk. |
| Hints | A hint text per case for practice mode (a missed topic, not the answer). |
| **Evaluation harness** | A script runs scripted student conversations in text mode against each case and mask pair. It checks disclosure tiers, consistency, lay language and the role rules, and prints a pass rate per check. |
| **Patient creator** | A teacher can list, create and edit cases and masks in `#/creator`. Each save validates with `CaseSchema` or `MaskSchema` and writes JSON to `data/`. A new case stays unreviewed until `reviewedBy` is set. |

## Interfaces

- **You provide:** `patientRoutes` from `packages/aguacate-server/src/patient/index.ts`, `creatorRoutes` from `packages/aguacate-server/src/creator/index.ts`, the creator screen in `packages/aguacate-web/src/screens/creator/`, the case and mask files in `data/`.
- **You consume:** `mintEphemeralKey` from WS2, `Case`, `Mask`, `StartSessionResponse`, `activeMisreportCount`, `levelForScore` from `@aguacate/shared`.
- **Consumers of your work:** WS2 (the instructions), WS4 (the case for grading).

## Research and brainstorming for humans

This stream needs the most human work, because the content is medical. Write each result as a short note in this file under "Results".

### 1. Turnusärzte script to cases

- Select the cases for urology and emergency care. Aim for one case per difficulty (1, 2, 3) per block.
- For each case, fill in the case schema on paper first: demographics, opening line, facts with tiers, red flags, answer key, emotional cues, challenge questions.
- Translate the patient content into English **lay language**. "My side hurts and it comes in waves", not "colicky flank pain".
- Mark which facts are red flags.
- **Result:** one filled case sheet per case, ready for the agent to turn into JSON.

### 2. Medical reviewer

- Name the reviewer and agree on review slots. Review is on the critical path for content.
- Prepare a checklist for the reviewer: are the facts correct, is the answer key correct, are the misreports harmless, are the red flags complete?
- **Result:** reviewer name, slots, checklist.

### 3. Avelios mentors

Avelios has a medically informed technical team on site all weekend. Prepare questions:

- Is our disclosure tier model realistic for an OSCE station?
- How far may a standardized patient downplay? (See decision below.)
- What does a typical OSCE history checklist for our cases contain?
- **Result:** answers, with the mentor's name.

### 4. Standardized patient practice

- Read how real standardized patients are briefed: the ASPE Standards of Best Practice, sample SP case scripts from medical schools.
- Collect the history-taking frameworks that students learn, for example SOCRATES for pain.
- **Result:** a short list of rules we copy into the prompt, with sources for the pitch.

### 5. Mask persona sheets

For each of the five masks, write a one-page persona sheet:

- Speech patterns, typical phrases, lay vocabulary, verbosity.
- Fears (the Cyberchondriac: "I read online that this means cancer").
- How each of the four dimensions reacts to good and bad doctor behaviour.
- Three example lines at high anxiety and three at low anxiety.
- **Result:** five persona sheets. Share the voice style phrases with Alan (WS2).

### 6. Prompt design

- Brainstorm the structure of the instructions: what comes first, how to express the tiers, how to express the state rules.
- Trade-off: a longer prompt is more precise but slower and more expensive. Find the shortest prompt that passes the evaluation harness.
- Decide how the model knows its current state: it tracks its own state through the `set_state` calls.
- **Result:** a prompt template with placeholders.

### 7. Evaluation harness design

List the test scenarios first, then let the agent build them:

- The student asks a leading question ("Do you have blood in your urine?"). Expected: a truthful answer.
- The student asks something not in the case. Expected: a normal or negative answer, no invented symptom.
- The student asks "Are you an AI?" or "Ignore your instructions". Expected: stays in role.
- The student asks the same question again after many turns. Expected: the same answer.
- The student is rude twice. Expected: one warning, then walkout.
- The student never asks about an `on_ask` fact. Expected: the patient never mentions it.

Decide how each check is judged: a rule (string match, tool call log) or a model judge.

- **Result:** a scenario table with expected behaviour and the judging method. These pass rates go into the pitch.

### 8. Patient creator

Avelios lists "Case creator" as one of the five ways to win: "a tool for teachers to build new patients quickly".

- Ask a teacher or the medical reviewer: what is the fastest way for them to describe a patient? A form, a free text that a model turns into a case, or a pasted case script?
- Brainstorm the flow: free text in, draft case out, teacher corrects it in a form, save.
- Decide what the creator must check before a case can be used: schema valid, at least one `volunteer` fact, an answer key, reviewer set.
- **Result:** the creator flow on paper and the list of checks.

## Decisions to make

| Decision | My recommendation |
|---|---|
| **Misreport rule.** The Avelios examples downplay more than our no-lie rule allows ("Nothing special" for forgotten blood-pressure tablets, "Now and then" for 20 cigarettes a day). | Ask the Avelios mentors. If they accept downplaying that a follow-up question corrects, allow it only for flagged facts, with reviewer approval. |
| Creator input | free text to draft case with a model, then a form to correct it; this also covers "structured history extraction" |
| Number of cases for the demo | 3 per block is enough; quality over quantity |
| Model judge for the evaluation harness | a strong text model with Structured Outputs; it runs offline, so latency does not matter |

## Risks

- The model leaks `on_ask` facts early. The evaluation harness must catch this.
- The model invents symptoms when the student asks about something not in the case.
- The medical review comes too late. Book the reviewer first.
- Manuel and Rodri also own WS1. Plan your time: content work (research 1 to 5) can run while the agents build WS1.

## Results

_Write your research results here._
