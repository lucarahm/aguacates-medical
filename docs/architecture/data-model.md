# Data model

This page shows the objects of CATE AI, how they combine, where they are stored and which stream creates, reads or changes them. The type definitions live in the contract package; this page is the map.

## Objects

Three groups of objects exist:

- **Catalogue:** diagnoses and their clinical features. A medical reviewer approves each diagnosis once. Cases reuse them.
- **Content:** demographics, cases, masks and the patients that combine them. They live in SQLite tables. WS3 seeds them from JSON files; the patient creator adds to them. Content from a user with the `creator` role is trusted and joins the random pool at once.
- **Runtime:** students, sessions and grade reports. The app creates them during use and stores them in SQLite.

## Diagnoses, clinical features, facts and findings

A **diagnosis** in the catalogue lists its typical **clinical features** in clinical language, for example "colicky flank pain radiating to the groin". A **case** is one patient: the character, the backstory, the opening line, one primary diagnosis, optional comorbidities and a list of **facts**.

- In the patient creator, the teacher selects a diagnosis. The creator proposes its common clinical features as facts, pre-filled with the lay example. The teacher removes what does not apply and writes the concrete content for this patient, for example "left side, since Tuesday night, in waves, 8 out of 10".
- A fact keeps `featureId`, so the grader can match it to the clinical concept across cases.
- A fact without `featureId` is a free fact: background, past history, medication, allergies, family, social life, a hidden red flag or a red herring.
- `present: false` marks a pertinent negative, for example "no fever". The grader credits the student for asking.
- A comorbidity is a second catalogue diagnosis on the case, with its own facts.
- `vagueAnswer` is the optional first, imprecise answer to a fact ("now and then" before "twenty a day"). The reviewer approves it, and it must never change the diagnosis. The mask decides whether the patient uses it: never at mask difficulty 1, for one fact at difficulty 2, for all at difficulty 3.
- A **finding** is what the grader found in the transcript, backed by a quote and the reasoning. It points to the fact the student uncovered or missed, or to the emotional cue the student responded to. A missed fact has `elicited: false` and no quote. Each domain score lists the findings that justify it in `evidenceIds`, so one finding can back several domains, for example history and empathy.
- A **patient consistency flag** rates the patient, not the student. The grader marks a patient statement that contradicts a fact of the case. The admin always sees the flags. The student sees a flag only when `affectsStudent` is true, and then the grader does not count that fact against the student.
- The **expected result** of a station has no type of its own. The working diagnosis is the primary diagnosis. `differentialIds` and `nextSteps` on the case start as copies from the catalogue, and the teacher may edit them. The student picks the working diagnosis from the catalogue names, so it matches the primary diagnosis by name. Differentials may also be free text, and the grader matches them against the diagnosis names. Red flags are scored under history through the findings, not compared with the report form.
- A differential is a catalogue diagnosis too, but it may have no clinical features: a name and an id are enough. The session's `diagnosisSnapshot` holds the primary diagnosis, the comorbidities and the differentials.
- A fact copies `category`, `topic`, `tier` and `redFlag` from its clinical feature when the teacher adds it. After that, the fact wins.
- The **overall band** of a session is the band of its `global` domain.
- An **examination** is a catalogue entry that the student can request in the live session (see `patient-model.md`). It has a slug id, a category, a cost and a normal result for each sex. A **case finding** links a case to an examination with a case-specific `result` (or `null` for the normal value) and `indicated`. The case snapshot carries the findings as `examFindings`. `sessions.examinations` logs each request as `{ examinationId, at, result }`, with `at` in seconds on the session timer. The client sends it with the request; without it, the server counts from `liveAt`, or from `startedAt` while `liveAt` is not set. `at` is for display only.

A session stores a **snapshot** of its case and mask. If an author edits a case later, the grade and the feedback of old sessions still refer to the version the student talked to. The snapshot includes the diagnoses the case referred to at that time.

## Student identity

There is no login and no password. A student identifies with a **display name** and a **birth date** in the format `dd-mm-yyyy`. The same pair always maps to the same student, so the history comes back on any device.

- The server trims the display name and compares it without case. "Anna Muster" and "anna muster " are the same student.
- The birth date must match `dd-mm-yyyy` and be a real date. Other formats are rejected, not converted.
- `POST /api/students/identify` with `{ displayName, birthDate }` returns the existing student or creates a new one.
- The browser keeps the returned `studentId` in local storage, so the student identifies once per device.

This is identification, not security. Anybody who knows a student's name and birth date can open that student's history. That is acceptable for a practice tool with no grades of record. The birth date is personal data: never show it in the UI after identification, and never log it.

```mermaid
classDiagram
  direction LR

  namespace Enums {
    class Block {
      <<enumeration>>
      urology
      emergency
    }
    class DisclosureTier {
      <<enumeration>>
      volunteer
      on_ask
      on_rapport
      never_unless_specific
    }
    class FactCategory {
      <<enumeration>>
      complaint
      symptom
      history
      medication
      allergy
      family
      social
      lifestyle
    }
    class Prevalence {
      <<enumeration>>
      common
      occasional
      rare
    }
    class Voice {
      <<enumeration>>
      Stored patient voice choices
    }
    class Sex {
      <<enumeration>>
      female
      male
    }
    class Verbosity {
      <<enumeration>>
      terse
      normal
      verbose
    }
    class Level {
      <<enumeration>>
      easy
      medium
      hard
    }
    class Mode {
      <<enumeration>>
      practice
      test
    }
    class SessionStatus {
      <<enumeration>>
      started
      finished
      graded
      failed
    }
    class EndReason {
      <<enumeration>>
      student
      timeout
      walkout
    }
    class Mood {
      <<enumeration>>
      neutral
      happy
      tired
      angry
      worried
      confused
      curious
    }
    class Speaker {
      <<enumeration>>
      student
      patient
    }
    class Channel {
      <<enumeration>>
      voice
      text
    }
    class Domain {
      <<enumeration>>
      history
      communication
      empathy
      reasoning
      global
    }
  }

  namespace Catalogue {
    class Diagnosis {
      id: uuid
      name: string
      icd10: string?
      block: Block
      features: ClinicalFeature[]
      differentials: uuid[]
      nextSteps: string[]
      reviewedBy: string?
    }
    class ClinicalFeature {
      id: uuid
      category: FactCategory
      topic: string
      clinical: string
      layExample: string
      prevalence: Prevalence
      redFlag: boolean
      defaultTier: DisclosureTier
    }
  }

  namespace Content {
    class Case {
      id: uuid
      title: string
      difficulty: Difficulty
      eligibility: Eligibility
      backstory: string
      openingLine: string
      primaryDiagnosisId: uuid
      comorbidityIds: uuid[]
      facts: Fact[]
      emotionalCues: EmotionalCue[]
      challengeQuestions: string[]
      hints: string[]
      differentialIds: uuid[]
      nextSteps: string[]
      reviewedBy: string?
    }
    class Demographic {
      id: uuid
      name: string
      age: int
      sex: Sex
      job: string
      country: CountryCode
      voice: Voice?
    }
    class Eligibility {
      sexes: Sex[]
      minAge: int?
      maxAge: int?
    }
    class Patient {
      id: uuid
      code: string
      demographicId: uuid
      caseId: uuid
      maskId: uuid
      createdAt: datetime
    }
    class Fact {
      id: uuid
      featureId: uuid?
      category: FactCategory
      topic: string
      content: string
      present: boolean
      tier: DisclosureTier
      redFlag: boolean
      vagueAnswer: string?
    }
    class EmotionalCue {
      id: uuid
      statement: string
      expectedResponse: string
    }
    class Mask {
      id: uuid
      name: string
      difficulty: Difficulty
      tone: string
      pace: string
      verbosity: Verbosity
      quirks: string[]
      fears: string[]
      startState: EmotionalState
      anxietySensitivity: number
      trustSensitivity: number
      frustrationSensitivity: number
      understandingSensitivity: number
      rapportThreshold: number
    }
  }

  namespace Runtime {
    class Student {
      id: uuid
      displayName: string
      birthDate: string
      createdAt: datetime
      role: Role
    }
    class Session {
      id: uuid
      studentId: uuid
      caseId: uuid
      maskId: uuid
      demographicId: uuid?
      patientId: uuid?
      viaCode: boolean
      block: Block
      level: Level
      mode: Mode
      status: SessionStatus
      startedAt: datetime
      liveAt: datetime?
      endedAt: datetime?
      endReason: EndReason?
      caseSnapshot: Case
      maskSnapshot: Mask
      diagnosisSnapshot: Diagnosis[]
      instructions: string
      schemaVersion: int
      transcript: TranscriptEntry[]
      stateLog: StateLogEntry[]
      report: StudentReport?
      examinations: ExamRequest[]
    }
    class TranscriptEntry {
      at: int
      speaker: Speaker
      channel: Channel
      text: string
    }
    class StateLogEntry {
      at: int
      state: EmotionalState
      mood: Mood
    }
    class ExamRequest {
      examinationId: string
      at: int
      result: string
    }
    class StudentReport {
      workingDiagnosis: string
      differentials: string[]
      nextSteps: string[]
    }
    class GradeReport {
      id: uuid
      sessionId: uuid
      model: string
      createdAt: datetime
      domains: DomainScore[]
      findings: Finding[]
      patientConsistency: PatientConsistencyFlag[]
      hints: Hint[]
      teacherFeedback: string
      tones: TurnTone[]
      rubric: RubricRef?
      profile: ProfileScore[]
      reportMatch: ReportMatch?
    }
    class DomainScore {
      domain: Domain
      score: int
      summary: string
      evidenceIds: uuid[]
    }
    class Finding {
      id: uuid
      factId: uuid?
      cueId: uuid?
      elicited: boolean
      at: int?
      quote: string?
      reasoning: string
    }
    class PatientConsistencyFlag {
      id: uuid
      at: int
      quote: string
      factId: uuid
      affectsStudent: boolean
    }
  }

  class EmotionalState {
    anxiety: number
    trust: number
    frustration: number
    understanding: number
  }

  Diagnosis *-- "0..*" ClinicalFeature
  Diagnosis --> "*" Diagnosis : differentials
  Case --> "1" Diagnosis : primary
  Case --> "*" Diagnosis : comorbidities
  Case *-- Eligibility
  Patient --> "1" Demographic
  Patient --> "1" Case
  Patient --> "1" Mask
  Case *-- "1..*" Fact
  Case *-- "*" EmotionalCue
  Case --> "*" Diagnosis : differentials
  Fact --> "0..1" ClinicalFeature : based on
  Mask *-- EmotionalState : startState

  Student "1" --> "*" Session
  Session "*" --> "0..1" Patient : started from
  Session "*" --> "1" Case : snapshot of, with the demographic merged in
  Session "*" --> "1" Mask : snapshot of
  Session *-- "*" TranscriptEntry
  Session *-- "*" StateLogEntry
  Session *-- "0..1" StudentReport
  StateLogEntry *-- EmotionalState
  Session "1" --> "0..1" GradeReport

  GradeReport *-- "5" DomainScore
  DomainScore --> "*" Finding : evidence
  GradeReport *-- "*" Finding
  GradeReport *-- "*" PatientConsistencyFlag
  PatientConsistencyFlag --> Fact : contradicts
  Finding --> "0..1" Fact : uncovers
  Finding --> "0..1" EmotionalCue : responds to
```

### Type conventions

| Type | Meaning |
|---|---|
| `string`, `number`, `int`, `boolean` | JSON primitives; `int` is a whole number |
| `uuid` | UUID v4 string. Every id is a UUID. The server or the patient creator creates it; hand-written JSON uses `bun run script:uuid` |
| `CountryCode` | ISO 3166-1 alpha-2, pattern `^[A-Z]{2}$`, for example `AT`, `IE`, `US`. The prompt uses it for dialect and phrasing; the patient still speaks English |
| `Voice` | optional stored patient voice choice. The server picks a default and maps the choice to an ElevenLabs voice ID |
| `datetime` | ISO 8601 string in UTC, for example `2026-11-28T14:30:00Z` |
| `Difficulty` | `1`, `2` or `3` |
| `X[]` | array of `X` |
| `X?` | In insert payloads and seed files: the key may be missing (drizzle-zod insert schema, OpenAPI: not required). In rows read from the database and in API responses: the key is always present and the value may be `null` (select schema, OpenAPI: required, nullable) |
| `at: int` | milliseconds since the session went live |
| `EmotionalState` fields | 0 to 10 |
| `*Sensitivity` fields on `Mask` | 0 to 3 |
| `DomainScore.score` | 0 to 10; the student sees it next to the band |
| `Student.birthDate` | `dd-mm-yyyy`, pattern `^\d{2}-\d{2}-\d{4}$`, plus a server check for a real calendar date, for example `07-03-2001` |
| `at: int` and `liveAt` | `at` counts milliseconds from `Session.liveAt`, the moment the patient sat down and the microphone went live; `startedAt` is the earlier moment the session was created |
| `schemaVersion` | integer on `Session`; old snapshots are read with the schema version they were written with |
| `rapportThreshold` | 0 to 10, same scale as `trust` |

### Copies made when the teacher selects a diagnosis

The patient creator copies `differentials` and `nextSteps` of the primary diagnosis into `Case.differentialIds` and `Case.nextSteps`, and copies the fields of each selected clinical feature into a new fact. These are stored copies; the teacher edits them freely.

### Derived views

These objects are computed and never stored:

| View | Computed from | Rule |
|---|---|---|
| `StudentFeedback` | `GradeReport` + `Session` | each `score` becomes a `band` with `bandForScore`; numbers are removed; only patient slips with `affectsStudent`; adds `hints`, `teacherFeedback`, `strengths`, `improvements`, `profile`, `reportMatch`, `tones` and `context` (station, session settings, patient, facts, state log, transcript, report, expected result from the snapshot) |
| `HistoryItem` | `Session` + `GradeReport` | one line per session with the overall band |
| `ScoreboardRow` | `Session` + `GradeReport` + `Student` | graded sessions that pass `countsForScoreboard` and ended in the period (7 days, 30 days or all); mean domain score per student, overall weighted with `OVERALL_WEIGHTS`; name shortened to first name and last initial; no student id |
| `SetStateArgs` | `EmotionalState` + `Mood` | the arguments of the `set_state` tool |
| difficulty level | `Case.difficulty`, `Mask.difficulty` | `2 × case + mask`: 3 to 4 easy, 5 to 6 medium, 7 to 9 hard |
| active vague answers | `Fact.vagueAnswer`, `Mask.difficulty` | none, one or all, by mask difficulty |
| proposed facts | `Diagnosis.features` | common clinical features preselected in the patient creator |
| expected result | `primaryDiagnosisId`, `differentialIds`, `nextSteps` | what the grader compares the student's report with |
| overall band | `GradeReport` domain `global` | `bandForScore` of the global score |
| missed red flags | `GradeReport.findings`, `Fact.redFlag` | findings with `elicited: false` whose fact has `redFlag: true` |

## One session, end to end

```mermaid
sequenceDiagram
  autonumber
  actor S as Student
  participant UI as Web UI (WS0)
  participant SC as Scene (WS1)
  participant VS as useSession (WS2)
  participant API as Server
  participant PT as patient/ (WS3)
  participant RT as realtime/ (WS2)
  participant DB as db/ (WS4)
  participant GR as grader/ (WS4)
  participant EL as ElevenLabs
  participant OA as OpenAI grader

  S->>UI: display name + birth date (first visit)
  UI->>API: POST /api/students/identify
  API->>DB: find or create Student
  API-->>UI: Student
  S->>UI: choose block, level, mode
  UI->>API: POST /api/sessions
  API->>PT: pick case and mask, build instructions
  PT->>RT: mintEphemeralKey(voice, instructions)
  RT->>EL: create client secret with the case and mask instructions
  EL-->>RT: provider client secret
  PT->>DB: insert Session (status started, snapshots)
  API-->>UI: StartSessionResponse
  UI->>SC: phase = entering
  UI->>VS: connect(start)
  VS->>RT: open WebSocket with session ticket
  RT->>EL: open Realtime connection
  SC-->>UI: onSeated
  UI->>VS: goLive()
  loop each turn
    S->>VS: speech or text
    VS->>RT: audio or text
    RT->>EL: conversation input
    EL-->>RT: audio, transcript and set_state
    RT-->>VS: audio, transcript and set_state
    VS-->>SC: mood, speaking
    VS->>VS: log transcript and state
  end
  S->>UI: End consultation
  UI->>VS: end(reason)
  VS-->>UI: SessionRecord
  UI->>API: POST /api/sessions/:id/transcript (record, no report)
  API->>GR: label transcript (in memory)
  GR->>OA: Structured Outputs, stage 1a
  S->>UI: report
  UI->>API: POST /api/sessions/:id/finish (record + report)
  API->>DB: update Session (status finished)
  API->>GR: grade(session, snapshots, early labels)
  GR->>OA: Structured Outputs, report match and writing
  OA-->>GR: GradeReport
  GR->>DB: insert GradeReport (status graded)
  UI->>API: GET /api/sessions/:id/feedback
  API-->>UI: 202 while grading, then StudentFeedback
```

## Who touches what

C = creates, R = reads, U = updates. A dash means the stream never touches the object.

| Object | WS0 UI and creator | WS1 Scene | WS2 Voice | WS3 Patient | WS4 Feedback |
|---|---|---|---|---|---|
| Diagnosis, ClinicalFeature (files) | R (creator) | - | - | C R U (authoring), R (prompt) | R (snapshot) |
| Case, Mask (files) | C R U (creator) | - | - | C R U (authoring), R (prompt) | R (snapshot) |
| Student | C (identify screen and route) | - | - | R (session start) | R |
| Session row | R | - | - | C (start) | U (finish), R |
| Transcript, state log | R (live transcript) | - | C | - | R (grading) |
| Mood, speaking | R | R | C | - | - |
| StudentReport | C (report form) | - | - | - | R |
| GradeReport | - | - | - | - | C R |
| StudentFeedback | R | - | - | - | C (derived) |
| HistoryItem | R | - | - | - | C (derived) |
| Eval results | - | - | - | C R | - |

## Storage

All data lives in one SQLite file at `DATABASE_PATH`, in WAL mode with foreign keys on. The tables are defined with Drizzle in `packages/aguacate-shared/src/db/schema.ts`. The Zod schemas come from these tables through drizzle-zod (`packages/aguacate-shared/src/db/zod.ts`); JSON columns and value ranges get explicit Zod overrides.

| Data | Where | Owner |
|---|---|---|
| Diagnoses, clinical features | tables `diagnoses`, `clinical_features` | WS3 (content, reviewed), WS0 (creator) |
| Cases, facts, emotional cues | tables `cases`, `facts`, `emotional_cues` | WS3 (content), WS0 (creator writes) |
| Examination catalogue, case findings | tables `examinations`, `case_findings` | WS3 (content) |
| Masks | table `masks` | WS3 (content), WS0 (creator writes) |
| Students, sessions, grade reports | tables `students`, `sessions`, `grade_reports` | WS4 |
| Seed content | `data/seed/*.json`, loaded by an idempotent seed script | WS3 |
| Eval scenarios | `data/eval/scenarios/` | WS3 |

**Authoring path.** WS3 writes content as JSON seed files before the patient creator exists. The seed script validates each record with the insert schemas and upserts it by id, so running it twice changes nothing. After that, the patient creator writes to the tables directly.

**Migrations.** `bun run script:db:generate` in `packages/aguacate-server` writes SQL migrations to `packages/aguacate-server/drizzle/`. The server applies them at start. Commit the schema change and the migration together. Never edit a migration by hand.

### Tables

Content uses child tables for rows that other rows reference by id (clinical features, facts, emotional cues). Lists of ids that no flow queries from the other side (comorbidities, differentials, excluded masks) are JSON columns. The client sends a whole session once at the end, so transcript, state log, report, snapshots and grade payload are JSON columns too. Timestamps are ISO 8601 text.

```mermaid
erDiagram
  diagnoses ||--o{ clinical_features : has
  diagnoses ||--o{ cases : "primary of"
  cases ||--o{ facts : has
  cases ||--o{ emotional_cues : has
  cases ||--o{ case_findings : has
  examinations ||--o{ case_findings : "result of"
  demographics ||--o{ patients : "person of"
  cases ||--o{ patients : "condition of"
  masks ||--o{ patients : "behaviour of"
  clinical_features |o--o{ facts : "based on"
  students ||--o{ sessions : has
  sessions ||--o| grade_reports : graded_by

  diagnoses {
    text id PK
    text name
    text icd10
    text block
    json differential_ids
    json next_steps
    text reviewed_by
  }
  clinical_features {
    text id PK
    text diagnosis_id FK
    text category
    text topic
    text clinical
    text lay_example
    text prevalence
    integer red_flag
    text default_tier
  }
  masks {
    text id PK
    text name
    integer difficulty
    text tone
    text pace
    text verbosity
    json quirks
    json fears
    json start_state
    real anxiety_sensitivity
    real trust_sensitivity
    real frustration_sensitivity
    real understanding_sensitivity
    real rapport_threshold
  }
  cases {
    text id PK
    text title
    integer difficulty
    json eligibility
    text backstory
    text opening_line
    text primary_diagnosis_id FK
    json comorbidity_ids
    json differential_ids
    json next_steps
    json challenge_questions
    json hints
    text reviewed_by
  }
  facts {
    text id PK
    text case_id FK
    text feature_id FK
    text category
    text topic
    text content
    integer present
    text tier
    integer red_flag
    text vague_answer
  }
  emotional_cues {
    text id PK
    text case_id FK
    text statement
    text expected_response
  }
  examinations {
    text id PK "slug, for example blood_pressure"
    text name
    text category "vitals, physical, bedside, lab or imaging"
    integer cost "2 for imaging, else 1"
    text normal_male
    text normal_female
  }
  case_findings {
    text id PK "uuid v5 of examination id in the case id namespace"
    text case_id FK
    text examination_id FK
    text result "null: normal value for the sex"
    integer indicated
  }
  demographics {
    text id PK
    text name
    integer age
    text sex
    text job
    text country
    text voice
  }
  patients {
    text id PK
    text code UK "8 digits"
    text demographic_id FK
    text case_id FK
    text mask_id FK
    text created_at
  }
  students {
    text id PK
    text display_name
    text name_key UK "lower(trim(display_name)) + birth_date"
    text birth_date "dd-mm-yyyy"
    text created_at
    text role "student, creator, guest or admin"
  }
  sessions {
    text id PK
    text student_id FK
    text case_id
    text mask_id
    text demographic_id
    text patient_id
    integer via_code "started with a patient code"
    text block
    text level
    text mode
    text status
    text started_at
    text live_at
    text ended_at
    text end_reason
    integer schema_version
    json case_snapshot
    json mask_snapshot
    json diagnosis_snapshot
    text instructions
    json transcript
    json state_log
    json report
    json examinations "requested examinations, default []"
  }
  grade_reports {
    text id PK
    text session_id FK
    text model
    text created_at
    text overall_band "copy of the global band, for the history list"
    json payload "domains, findings, patientConsistency, hints, teacherFeedback, tones, rubric"
  }
```

## Decisions

| Decision | Why | Rejected |
|---|---|---|
| Snapshot of case and mask per session | old feedback stays correct after a case is edited | reference by id only |
| Arrays as JSON columns | the client sends the session once at the end; no query needs single transcript lines | one table per array |
| Content in SQLite tables, seeded from JSON | the patient creator writes directly; one storage for everything; seed files keep WS3 unblocked | content as JSON files in git |
| Drizzle tables are the source; Zod comes from drizzle-zod, OpenAPI from Zod | one schema source from database to web SDK | hand-written Zod; hand-written `openapi.yaml` |
| Child tables only for rows referenced by id; id lists as JSON | integrity where findings and facts point; fewer joins elsewhere | join tables for every relation |
| `StudentFeedback` and `HistoryItem` derived, not stored | one source of truth; the student view is computed from the grade and the session snapshot | storing the student view |
| No session events in the model | hints, warnings, pauses and connection drops are debug log lines, like latency | a `SessionEvent` type stored per session |
| Identity by display name and birth date, no password | Avelios lists login as not needed; students still get their history back on any device | accounts with passwords; anonymous local id only |
| Diagnosis catalogue with clinical features; cases select and adapt them | fast patient creator, one review per diagnosis, comparable grading across cases | free facts per case only |
| Free facts beside catalogue facts | background story, history, medication, social life and hidden red flags belong to the person, not the disease | catalogue facts only |
| `vagueAnswer` on `Fact`, no `Misreport` type | keeps approved imprecision in the data with one optional field | a separate `Misreport` type; no imprecision at all |
| Mask style and sensitivity as flat fields | one object to edit in the creator | nested `MaskStyle` and `Sensitivity` |
| Names: `ClinicalFeature` (catalogue), `Fact` (objective truth of one patient), `Finding` (what the student uncovered) | a finding is what a student finds; facts stay the truth | `Finding` for the catalogue entry; `FactCoverage` |
| No `AnswerKey` type; expected result derived from the case | working diagnosis and red flags already exist on the case; one source of truth | an `AnswerKey` with copied strings |
| No latency data in the model | latency goes to the debug log, not stored per session | `LatencySample` on every session |
| Findings are the evidence for domain scores; no `Evidence` type | one object per observed moment, reused across domains, with its quote and reasoning | a separate `Evidence` list per domain |
| `PatientConsistencyFlag` in the grade report, shown to the student only when it affects them | like actor QA in a real OSCE: backstage by default, but the student is never marked down for a patient error | always visible; a separate patient check |
| `X?` means optional in insert payloads, nullable in database rows and API responses | OpenAPI and Zod treat optional and nullable differently; one rule per object kind keeps the generated types predictable | one meaning for both |
| Fears are style only; graded empathy uses emotional cues | a graded reference must be fixed in the case | grading the mask fears |
| Differentials are catalogue diagnoses that may have no clinical features | authoring stays fast; the grader still matches names | free-text differentials; full catalogue entries for each |
| Overall band = band of the `global` domain, cached in `overall_band` | one definition; the history list needs no payload parsing | a separate overall score |
| `DomainScore.score` is an integer | every score maps to exactly one band | decimals |
| `liveAt` and `schemaVersion` on the session | `at` needs a clear zero; old snapshots must stay readable | `startedAt` as zero; validating old rows with the newest schema |
| Patients as explicit rows with an 8-digit code | one exact combination is reproducible and shareable; the random pool is the table | links from demographics to cases and from cases to masks, combined at random |
| A session started with a patient code never counts for the scoreboard (`countsForScoreboard`) | a student could practise a known patient, share its code and then score it in test mode | codes in practice mode only; no codes at all |
| Shared patient links start as an anonymous `guest` student that the browser does not keep | a link works without sign-in, and the session still has a student row for grading and feedback | links that need a sign-in; sessions without a student |
| `role` on `students`, set by hand in the database | the creator needs a gate, and the demo has no accounts | an admin password; a separate users table |
| A seeded demo account `demo_user` (birth date `11-11-2001`, role `admin`) that always gets generated history and scoreboard data (`history/demo.ts`) and never appears on the real scoreboard | a demo shows a full history and a lively scoreboard on any database, and real students see only real data | seeding fake sessions and classmates into the real tables |
| Every id is a UUID | one id format; the creator generates them | readable slugs |
| `channel` on `TranscriptEntry` | text fallback lines must be visible in feedback and admin | a separate text log |
