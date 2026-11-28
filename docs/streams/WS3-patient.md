# WS3: Patient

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
| Loader | A seed script validates `data/seed/*.json` with the insert schemas and upserts diagnoses, cases and masks into the database. A broken seed file stops the seed with a clear error. The server reads the content from the database. |
| First content | One urology case and two masks (one easy, one hard) exist and pass validation. |
| Prompt builder | A function turns one case and one mask into the instructions string: role, role rules, backstory, facts by tier, active vague answers, state rules, voice style. |
| Picker | A function selects a random row of `patients` (demographic, case, mask) for a block and a level, with `score = 2 × case + mask`. Case `eligibility` replaces the old `excludedMasks` rule; it limits demographics, not masks. |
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

## Interfaces

- **You provide:** `patientRoutes` from `packages/aguacate-server/src/patient/index.ts`, the seed files in `data/seed/`.
- **You consume:** `mintEphemeralKey` from WS2, `Case`, `Mask`, `StartSessionResponse`, `levelForScore` from `@aguacate/shared`.
- **Consumers of your work:** WS2 (the instructions), WS4 (the case for grading).

## Research and brainstorming for humans

This stream needs the most human work, because the content is medical. Write each result as a short note in this file under "Results".

### 1. Turnusärzte script to cases

- Select the cases for urology and emergency care. Aim for one case per difficulty (1, 2, 3) per block.
- For each case, fill in the case schema on paper first: demographics, opening line, facts with tiers, red flags, differentials, next steps, emotional cues, challenge questions.
- Translate the patient content into English **lay language**. "My side hurts and it comes in waves", not "colicky flank pain".
- Mark which facts are red flags.
- **Result:** one filled case sheet per case, ready for the agent to turn into JSON.

### 2. Medical reviewer

- Name the reviewer and agree on review slots. Review is on the critical path for content.
- Prepare a checklist for the reviewer: are the facts correct, are the diagnosis, differentials and next steps correct, are the vague answers harmless, are the red flags complete?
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

### 8. Patient creator content rules

The patient creator belongs to WS0 (Manuel, Claude). WS3 supplies the content rules it enforces.

- Ask a teacher or the medical reviewer: what is the fastest way for them to describe a patient? A form, a free text that a model turns into a case, or a pasted case script?
- Decide what the creator must check before a case can be used: schema valid, at least one `volunteer` fact, a primary diagnosis with differentials and next steps, reviewer set.
- **Result:** the list of checks. WS0 builds them into the creator.

## Decisions to make

| Decision | My recommendation |
|---|---|
| **Vague answer rule.** The Avelios examples downplay more than our no-lie rule allows ("Nothing special" for forgotten blood-pressure tablets, "Now and then" for 20 cigarettes a day). | Ask the Avelios mentors. If they accept downplaying that a follow-up question corrects, allow it only for flagged facts, with reviewer approval. |
| Number of cases for the demo | 3 per block is enough; quality over quantity |
| Model judge for the evaluation harness | a strong text model with Structured Outputs; it runs offline, so latency does not matter |

## Risks

- The model leaks `on_ask` facts early. The evaluation harness must catch this.
- The model invents symptoms when the student asks about something not in the case.
- The medical review comes too late. Book the reviewer first.
- Manuel and Rodri also own WS1. Plan your time: content work (research 1 to 5) can run while the agents build WS1.

## Results

_Write your research results here._
