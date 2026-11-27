# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Primary:** medical students who prepare for an OSCE (Objective Structured Clinical Examination). They sit at a laptop with a microphone or headset and take a focused history from a virtual patient by voice. Their job is to elicit the relevant facts, treat the patient with empathy and professionalism, explain the next steps, and give a working diagnosis.

**Secondary:**

- The Aguacate team as admins. They read raw scores, debug logs, prompts and state traces in the admin view to tune cases, masks and prompts.
- The medical professional who reviews each case and mask before it goes live.
- The judges from Avelios at hackaTUM 2026. They watch a live demo on the team's laptop or try the app on their own laptop.

## Product Purpose

CATE AI is a virtual standardized patient. A patient walks into a white room, sits down at a desk and answers the student by voice in real time. After the session, the student gets feedback on history coverage, communication, empathy and clinical reasoning.

Success means three things:

- The student practises history taking as often as they want, without an actor or an examiner.
- The patient answers fast and stays in role, so the conversation feels real.
- The feedback tells the student exactly which facts they missed and which statements helped or hurt the patient, with transcript evidence.

## Positioning

- **Objective truth with a personality mask.** Each patient combines a reviewed case (the facts) with a mask (the behaviour). n cases and m masks give up to n × m patients.
- **Trained like a real standardized patient.** Facts unlock in tiers: volunteered, on ask, on rapport, only on a specific question. A misreport is a bounded imprecision that the case file states. The patient never lies.
- **Measurable empathy.** The patient tracks anxiety, trust, frustration and understanding during the session. The student's words change these values, and the eyes on the patient's visor show the change. The feedback compares the exit state with the start state and checks the student's responses against scripted emotional cues (NURSE).

## Operating Context

- Desktop browsers only (Chrome, Firefox, Safari on laptops and desktops). Phones and tablets are out of scope.
- The student selects a block (urology or emergency care), a difficulty (Easy, Medium, Hard) and a mode (practice or test). The student never selects a specific case or mask.
- An OSCE history station lasts 8 minutes. The student speaks first: greeting, introduction, ID check, consent.
- The session ends with a verbal closing to the patient and a form: working diagnosis, differentials, next steps.
- Practice mode shows a live transcript (hideable) and an optional hint button. Test mode simulates an exam with a hard time limit and no help. Both modes give the full feedback and are saved to history.
- Feedback follows the Calgary-Cambridge guide for communication and NURSE for empathy. The student sees pass, borderline or fail per domain. Numeric scores (0 to 10) stay in the admin view.
- Demo context: a pitch room with background noise, a laptop, a headset, and the production domain over HTTPS.

## Capabilities and Constraints

- English only.
- Voice through the OpenAI Realtime API over WebRTC. Low latency is a graded criterion.
- The 3D scene uses Three.js through React Three Fiber. The UI uses React, Tailwind CSS and shadcn/ui. Charts use shadcn charts (Recharts).
- Terminology: **case** (objective truth), **mask** (personality overlay), **block** (urology, emergency care), **station** (one session), **disclosure tier**, **misreport**, **emotional state**, **pass / borderline / fail**.
- Undecided: the UI for the report form and note taking, findings on request (vitals and examination), latency optimisation. See `docs/architecture/overview.md`.
- Full product and architecture decisions: `AGENTS.md` and `docs/architecture/*.md` at the repo root.

## Brand Commitments

- **Name:** CATE AI. CATE stands for Clinical Anamnesis Training Environment. The team is called Aguacate; the package scope `@aguacate/*` keeps the team name. No logo, colours or fonts exist yet.
- **Binding scene constraints set by the team:**
  - A pure white room with little to no texture. The patient and the interaction are the only focus.
  - A flat-shaded low-poly mannequin, in the style of the game Superhot. The scene is inspired by that look and does not copy its characters or assets.
  - The patient wears an LED visor mask, like the mask of the musician Boy With Uke. RoboEyes-style eyes on the visor show the patient's emotion.
  - A fixed first-person view from the student's chair, with a small camera pan for immersion.
- **Voice of the interface copy:** calm, clinical and professional, as in an OSCE station briefing.

## Evidence on Hand

- No cases exist yet. The team will provide a case script from the Austrian Turnusärzte training, and a medical professional reviews every case.
- No users, testimonials, study results or benchmarks exist. Future work must not invent any of them.

## Product Principles

1. **The patient is the interface.** During a session, everything outside the patient and the conversation recedes.
2. **Never a lie.** Every patient statement traces back to the reviewed case. Imprecision is allowed only where the case states it.
3. **Feedback shows its evidence.** Each judgement cites the transcript line that caused it.
4. **Train like the real exam.** Timing, structure, rubric and pass/borderline/fail bands follow real OSCE practice.
5. **Speed is part of realism.** Any delay in the patient's reply breaks the illusion; latency outranks visual detail.

## Accessibility & Inclusion

Best effort for the hackathon prototype. No formal standard is required. The live transcript in practice mode doubles as captions for the patient's voice.
