import { sql } from 'drizzle-orm';
import { integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import {
  BANDS,
  BLOCKS,
  DISCLOSURE_TIERS,
  END_REASONS,
  EXAM_CATEGORIES,
  FACT_CATEGORIES,
  LEVELS,
  MODES,
  PREVALENCES,
  ROLES,
  SESSION_STATUSES,
  SEXES,
  VERBOSITIES,
  VOICES,
} from '../enums';

import type {
  Demographics,
  Eligibility,
  EmotionalState,
  GradePayload,
  SessionExamination,
  StateLogEntry,
  StudentReport,
  TranscriptEntry,
} from '../json';

const id = () => text('id').primaryKey();
const json = <T>(name: string) => text(name, { mode: 'json' }).$type<T>();
const flag = (name: string) => integer(name, { mode: 'boolean' });

export const diagnoses = sqliteTable('diagnoses', {
  id: id(),
  name: text('name').notNull(),
  icd10: text('icd10'),
  block: text('block', { enum: BLOCKS }).notNull(),
  differentialIds: json<string[]>('differential_ids').notNull(),
  nextSteps: json<string[]>('next_steps').notNull(),
  reviewedBy: text('reviewed_by'),
});

export const clinicalFeatures = sqliteTable('clinical_features', {
  id: id(),
  diagnosisId: text('diagnosis_id')
    .notNull()
    .references(() => diagnoses.id, { onDelete: 'cascade' }),
  category: text('category', { enum: FACT_CATEGORIES }).notNull(),
  topic: text('topic').notNull(),
  clinical: text('clinical').notNull(),
  layExample: text('lay_example').notNull(),
  prevalence: text('prevalence', { enum: PREVALENCES }).notNull(),
  redFlag: flag('red_flag').notNull(),
  defaultTier: text('default_tier', { enum: DISCLOSURE_TIERS }).notNull(),
});

export const masks = sqliteTable('masks', {
  id: id(),
  name: text('name').notNull(),
  difficulty: integer('difficulty').notNull(),
  tone: text('tone').notNull(),
  pace: text('pace').notNull(),
  verbosity: text('verbosity', { enum: VERBOSITIES }).notNull(),
  quirks: json<string[]>('quirks').notNull(),
  fears: json<string[]>('fears').notNull(),
  startState: json<EmotionalState>('start_state').notNull(),
  anxietySensitivity: real('anxiety_sensitivity').notNull(),
  trustSensitivity: real('trust_sensitivity').notNull(),
  frustrationSensitivity: real('frustration_sensitivity').notNull(),
  understandingSensitivity: real('understanding_sensitivity').notNull(),
  rapportThreshold: real('rapport_threshold').notNull(),
  /** How the voice should sound: rhythm, pitch, breath, emphasis. Read by the realtime voice model. */
  delivery: text('delivery'),
  /** Example lines in the patient's spoken style, for the voice model to imitate. */
  sampleLines: json<string[]>('sample_lines'),
  /** Always 1.0 (team decision: other speeds sound unnatural). Kept for older snapshots. */
  speechSpeed: real('speech_speed'),
});

/** The person: who the patient is. Any demographic can be linked to any case whose eligibility it meets. */
export const demographics = sqliteTable('demographics', {
  id: id(),
  name: text('name').notNull(),
  age: integer('age').notNull(),
  sex: text('sex', { enum: SEXES }).notNull(),
  job: text('job').notNull(),
  country: text('country').notNull(),
  voice: text('voice', { enum: VOICES }),
});

export const cases = sqliteTable('cases', {
  id: id(),
  title: text('title').notNull(),
  difficulty: integer('difficulty').notNull(),
  /** Sexes and ages that can have this condition. Written without identity, so many demographics fit one case. */
  eligibility: json<Eligibility>('eligibility')
    .notNull()
    .default(sql`'{"sexes":["female","male"],"minAge":null,"maxAge":null}'`),
  backstory: text('backstory').notNull(),
  openingLine: text('opening_line').notNull(),
  primaryDiagnosisId: text('primary_diagnosis_id')
    .notNull()
    .references(() => diagnoses.id),
  comorbidityIds: json<string[]>('comorbidity_ids').notNull(),
  differentialIds: json<string[]>('differential_ids').notNull(),
  nextSteps: json<string[]>('next_steps').notNull(),
  challengeQuestions: json<string[]>('challenge_questions').notNull(),
  hints: json<string[]>('hints').notNull(),
  reviewedBy: text('reviewed_by'),
});

export const facts = sqliteTable('facts', {
  id: id(),
  caseId: text('case_id')
    .notNull()
    .references(() => cases.id, { onDelete: 'cascade' }),
  featureId: text('feature_id').references(() => clinicalFeatures.id, { onDelete: 'set null' }),
  category: text('category', { enum: FACT_CATEGORIES }).notNull(),
  topic: text('topic').notNull(),
  content: text('content').notNull(),
  present: flag('present').notNull(),
  tier: text('tier', { enum: DISCLOSURE_TIERS }).notNull(),
  redFlag: flag('red_flag').notNull(),
  vagueAnswer: text('vague_answer'),
});

export const emotionalCues = sqliteTable('emotional_cues', {
  id: id(),
  caseId: text('case_id')
    .notNull()
    .references(() => cases.id, { onDelete: 'cascade' }),
  statement: text('statement').notNull(),
  expectedResponse: text('expected_response').notNull(),
});

/** The catalogue of examinations a student can request, with the normal result for each sex. The id is a readable slug. */
export const examinations = sqliteTable('examinations', {
  id: id(),
  name: text('name').notNull(),
  category: text('category', { enum: EXAM_CATEGORIES }).notNull(),
  cost: integer('cost').notNull(),
  normalMale: text('normal_male').notNull(),
  normalFemale: text('normal_female').notNull(),
});

/** A case-specific examination result. A null result means the catalogue normal value for the patient's sex. */
export const caseFindings = sqliteTable('case_findings', {
  id: id(),
  caseId: text('case_id')
    .notNull()
    .references(() => cases.id, { onDelete: 'cascade' }),
  examinationId: text('examination_id')
    .notNull()
    .references(() => examinations.id),
  result: text('result'),
  /** True when a good clinician would order this examination for the presentation, also when the result is normal. */
  indicated: flag('indicated').notNull(),
});

export const students = sqliteTable('students', {
  id: id(),
  displayName: text('display_name').notNull(),
  nameKey: text('name_key').notNull().unique(),
  birthDate: text('birth_date').notNull(),
  createdAt: text('created_at').notNull(),
  /** `creator` opens the patient creator; `admin` has the same rights. Set by hand in the database, except the seeded demo account. */
  role: text('role', { enum: ROLES }).notNull().default('student'),
});

/** One playable patient: an exact demographic, case and personality, started directly by its 8-digit code. */
export const patients = sqliteTable(
  'patients',
  {
    id: id(),
    code: text('code').notNull().unique(),
    demographicId: text('demographic_id')
      .notNull()
      .references(() => demographics.id, { onDelete: 'cascade' }),
    caseId: text('case_id')
      .notNull()
      .references(() => cases.id, { onDelete: 'cascade' }),
    maskId: text('mask_id')
      .notNull()
      .references(() => masks.id, { onDelete: 'cascade' }),
    createdAt: text('created_at').notNull(),
  },
  (t) => [uniqueIndex('patients_combination').on(t.demographicId, t.caseId, t.maskId)],
);

export type CaseAggregate = typeof cases.$inferSelect & {
  facts: (typeof facts.$inferSelect)[];
  emotionalCues: (typeof emotionalCues.$inferSelect)[];
  examFindings: Pick<typeof caseFindings.$inferSelect, 'examinationId' | 'result' | 'indicated'>[];
};

/** The case as the student met it: the case with the demographic of the session merged in. */
export type CaseSnapshot = CaseAggregate & { demographics: Demographics; voice: (typeof VOICES)[number] | null };

export type DiagnosisAggregate = typeof diagnoses.$inferSelect & {
  features: (typeof clinicalFeatures.$inferSelect)[];
};

export const sessions = sqliteTable('sessions', {
  id: id(),
  studentId: text('student_id')
    .notNull()
    .references(() => students.id),
  caseId: text('case_id').notNull(),
  maskId: text('mask_id').notNull(),
  demographicId: text('demographic_id'),
  patientId: text('patient_id'),
  /** Started with an 8-digit patient code. Such a session never counts for the scoreboard. */
  viaCode: flag('via_code').notNull().default(false),
  block: text('block', { enum: BLOCKS }).notNull(),
  level: text('level', { enum: LEVELS }).notNull(),
  mode: text('mode', { enum: MODES }).notNull(),
  status: text('status', { enum: SESSION_STATUSES }).notNull(),
  startedAt: text('started_at').notNull(),
  liveAt: text('live_at'),
  endedAt: text('ended_at'),
  endReason: text('end_reason', { enum: END_REASONS }),
  schemaVersion: integer('schema_version').notNull(),
  caseSnapshot: json<CaseSnapshot>('case_snapshot').notNull(),
  maskSnapshot: json<typeof masks.$inferSelect>('mask_snapshot').notNull(),
  diagnosisSnapshot: json<DiagnosisAggregate[]>('diagnosis_snapshot').notNull(),
  instructions: text('instructions').notNull(),
  transcript: json<TranscriptEntry[]>('transcript').notNull(),
  stateLog: json<StateLogEntry[]>('state_log').notNull(),
  report: json<StudentReport>('report'),
  /** The examinations the student requested during the session, with the result shown. */
  examinations: json<SessionExamination[]>('examinations')
    .notNull()
    .default(sql`'[]'`),
});

export const gradeReports = sqliteTable('grade_reports', {
  id: id(),
  sessionId: text('session_id')
    .notNull()
    .unique()
    .references(() => sessions.id, { onDelete: 'cascade' }),
  model: text('model').notNull(),
  createdAt: text('created_at').notNull(),
  overallBand: text('overall_band', { enum: BANDS }).notNull(),
  payload: json<GradePayload>('payload').notNull(),
});
