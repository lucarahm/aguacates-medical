import { createInsertSchema, createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';

import { VOICES } from '../enums';
import {
  BirthDateSchema,
  DemographicsSchema,
  DifficultySchema,
  EligibilitySchema,
  EmotionalStateSchema,
  GradePayloadSchema,
  IsoDateTimeSchema,
  OPEN_ELIGIBILITY,
  PatientCodeSchema,
  SessionExaminationSchema,
  StateLogEntrySchema,
  StudentReportSchema,
  TranscriptEntrySchema,
  UuidSchema,
} from '../json';
import {
  caseFindings,
  cases,
  clinicalFeatures,
  demographics,
  diagnoses,
  emotionalCues,
  examinations,
  facts,
  gradeReports,
  masks,
  patients,
  sessions,
  students,
} from './schema';

const uuids = z.array(UuidSchema);
const strings = z.array(z.string());
const level = z.number().min(0).max(10);
const sensitivity = z.number().min(0).max(3);

const diagnosisRefine = { id: UuidSchema, differentialIds: uuids, nextSteps: strings };
export const DiagnosisSchema = createSelectSchema(diagnoses, diagnosisRefine);
export const DiagnosisInsertSchema = createInsertSchema(diagnoses, diagnosisRefine);

const featureRefine = { id: UuidSchema, diagnosisId: UuidSchema };
export const ClinicalFeatureSchema = createSelectSchema(clinicalFeatures, featureRefine);
export const ClinicalFeatureInsertSchema = createInsertSchema(clinicalFeatures, featureRefine);

const maskRefine = {
  id: UuidSchema,
  difficulty: DifficultySchema,
  quirks: strings,
  fears: strings,
  startState: EmotionalStateSchema,
  anxietySensitivity: sensitivity,
  trustSensitivity: sensitivity,
  frustrationSensitivity: sensitivity,
  understandingSensitivity: sensitivity,
  rapportThreshold: level,
  // Optional: snapshots stored before these fields existed must still parse.
  delivery: z
    .string()
    .nullish()
    .transform((v) => v ?? null),
  sampleLines: strings.nullish().transform((v) => v ?? null),
  // Team decision: every patient speaks at 1.0. Older snapshots with other values parse as 1.
  speechSpeed: z
    .number()
    .nullish()
    .transform((v) => (v == null ? null : 1)),
};
export const MaskSchema = createSelectSchema(masks, maskRefine);
export const MaskInsertSchema = createInsertSchema(masks, maskRefine);

const demographicRefine = {
  id: UuidSchema,
  name: z.string().trim().min(1),
  age: z.number().int().min(0).max(120),
  job: z.string().trim().min(1),
  country: DemographicsSchema.shape.country,
};
export const DemographicSchema = createSelectSchema(demographics, demographicRefine);
export const DemographicInsertSchema = createInsertSchema(demographics, demographicRefine);

const caseRefine = {
  id: UuidSchema,
  difficulty: DifficultySchema,
  eligibility: EligibilitySchema,
  primaryDiagnosisId: UuidSchema,
  comorbidityIds: uuids,
  differentialIds: uuids,
  nextSteps: strings,
  challengeQuestions: strings,
  hints: strings,
};
export const CaseSchema = createSelectSchema(cases, caseRefine);
export const CaseInsertSchema = createInsertSchema(cases, caseRefine);

const factRefine = { id: UuidSchema, caseId: UuidSchema, featureId: UuidSchema.nullable() };
export const FactSchema = createSelectSchema(facts, factRefine);
export const FactInsertSchema = createInsertSchema(facts, { ...factRefine, featureId: UuidSchema.nullish() });

const cueRefine = { id: UuidSchema, caseId: UuidSchema };
export const EmotionalCueSchema = createSelectSchema(emotionalCues, cueRefine);
export const EmotionalCueInsertSchema = createInsertSchema(emotionalCues, cueRefine);

export const ExaminationIdSchema = z.string().regex(/^[a-z0-9_]+$/);

const examinationRefine = {
  id: ExaminationIdSchema,
  name: z.string().trim().min(1),
  cost: z.union([z.literal(1), z.literal(2)]),
  normalMale: z.string().trim().min(1),
  normalFemale: z.string().trim().min(1),
};
export const ExaminationSchema = createSelectSchema(examinations, examinationRefine);
export const ExaminationInsertSchema = createInsertSchema(examinations, examinationRefine);

const caseFindingRefine = { id: UuidSchema, caseId: UuidSchema, examinationId: ExaminationIdSchema };
export const CaseFindingSchema = createSelectSchema(caseFindings, caseFindingRefine);
export const CaseFindingInsertSchema = createInsertSchema(caseFindings, caseFindingRefine);

/** A case finding without its row ids, as the case aggregate and the case seed files carry it. */
export const ExamFindingSchema = CaseFindingSchema.pick({ examinationId: true, result: true, indicated: true });

const studentRefine = { id: UuidSchema, birthDate: BirthDateSchema, createdAt: IsoDateTimeSchema };
export const StudentSchema = createSelectSchema(students, studentRefine);
export const StudentInsertSchema = createInsertSchema(students, studentRefine);

export const CaseAggregateSchema = CaseSchema.extend({
  facts: z.array(FactSchema),
  emotionalCues: z.array(EmotionalCueSchema),
  // Snapshots stored before examinations existed have no findings.
  examFindings: z.array(ExamFindingSchema).default([]),
});

const patientRefine = {
  id: UuidSchema,
  code: PatientCodeSchema,
  demographicId: UuidSchema,
  caseId: UuidSchema,
  maskId: UuidSchema,
  createdAt: IsoDateTimeSchema,
};
export const PatientSchema = createSelectSchema(patients, patientRefine);
export const PatientInsertSchema = createInsertSchema(patients, patientRefine);

/**
 * The case as the student met it, with the demographic merged in.
 * Snapshots from before demographics had their own table carry the same fields, and old ones still hold `excludedMaskIds`, which is dropped.
 */
export const CaseSnapshotSchema = CaseAggregateSchema.extend({
  eligibility: EligibilitySchema.optional().transform((v) => v ?? OPEN_ELIGIBILITY),
  demographics: DemographicsSchema,
  // Older snapshots name voices that were retired since; they parse as no voice.
  voice: z
    .enum(VOICES)
    .nullish()
    .catch(null)
    .transform((v) => v ?? null),
});

export const DiagnosisAggregateSchema = DiagnosisSchema.extend({
  features: z.array(ClinicalFeatureSchema),
});

const sessionRefine = {
  id: UuidSchema,
  studentId: UuidSchema,
  caseId: UuidSchema,
  maskId: UuidSchema,
  startedAt: IsoDateTimeSchema,
  liveAt: IsoDateTimeSchema.nullable(),
  endedAt: IsoDateTimeSchema.nullable(),
  schemaVersion: z.number().int().positive(),
  demographicId: UuidSchema.nullish().transform((v) => v ?? null),
  patientId: UuidSchema.nullish().transform((v) => v ?? null),
  viaCode: z
    .boolean()
    .optional()
    .transform((v) => v ?? false),
  caseSnapshot: CaseSnapshotSchema,
  maskSnapshot: MaskSchema,
  diagnosisSnapshot: z.array(DiagnosisAggregateSchema),
  transcript: z.array(TranscriptEntrySchema),
  stateLog: z.array(StateLogEntrySchema),
  report: StudentReportSchema.nullable(),
  examinations: z.array(SessionExaminationSchema).default([]),
};
export const SessionSchema = createSelectSchema(sessions, sessionRefine);
export const SessionInsertSchema = createInsertSchema(sessions, {
  ...sessionRefine,
  liveAt: IsoDateTimeSchema.nullish(),
  endedAt: IsoDateTimeSchema.nullish(),
  report: StudentReportSchema.nullish(),
});

const gradeRefine = { id: UuidSchema, sessionId: UuidSchema, createdAt: IsoDateTimeSchema, payload: GradePayloadSchema };
export const GradeReportSchema = createSelectSchema(gradeReports, gradeRefine);
export const GradeReportInsertSchema = createInsertSchema(gradeReports, gradeRefine);

export type Diagnosis = z.infer<typeof DiagnosisSchema>;
export type ClinicalFeature = z.infer<typeof ClinicalFeatureSchema>;
export type Mask = z.infer<typeof MaskSchema>;
export type Case = z.infer<typeof CaseSchema>;
export type Demographic = z.infer<typeof DemographicSchema>;
export type Patient = z.infer<typeof PatientSchema>;
export type CaseSnapshot = z.infer<typeof CaseSnapshotSchema>;
export type Fact = z.infer<typeof FactSchema>;
export type EmotionalCue = z.infer<typeof EmotionalCueSchema>;
export type Examination = z.infer<typeof ExaminationSchema>;
export type CaseFinding = z.infer<typeof CaseFindingSchema>;
export type ExamFinding = z.infer<typeof ExamFindingSchema>;
export type Student = z.infer<typeof StudentSchema>;
export type CaseAggregate = z.infer<typeof CaseAggregateSchema>;
export type DiagnosisAggregate = z.infer<typeof DiagnosisAggregateSchema>;
export type Session = z.infer<typeof SessionSchema>;
export type GradeReport = z.infer<typeof GradeReportSchema>;
