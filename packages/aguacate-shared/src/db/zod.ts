import { createInsertSchema, createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';

import {
  BirthDateSchema,
  DemographicsSchema,
  DifficultySchema,
  EmotionalStateSchema,
  GradePayloadSchema,
  IsoDateTimeSchema,
  StateLogEntrySchema,
  StudentReportSchema,
  TranscriptEntrySchema,
  UuidSchema,
} from '../json';
import { cases, clinicalFeatures, diagnoses, emotionalCues, facts, gradeReports, masks, sessions, students } from './schema';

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

const caseRefine = {
  id: UuidSchema,
  difficulty: DifficultySchema,
  demographics: DemographicsSchema,
  primaryDiagnosisId: UuidSchema,
  comorbidityIds: uuids,
  differentialIds: uuids,
  nextSteps: strings,
  challengeQuestions: strings,
  hints: strings,
  excludedMaskIds: uuids,
};
export const CaseSchema = createSelectSchema(cases, caseRefine);
export const CaseInsertSchema = createInsertSchema(cases, caseRefine);

const factRefine = { id: UuidSchema, caseId: UuidSchema, featureId: UuidSchema.nullable() };
export const FactSchema = createSelectSchema(facts, factRefine);
export const FactInsertSchema = createInsertSchema(facts, { ...factRefine, featureId: UuidSchema.nullish() });

const cueRefine = { id: UuidSchema, caseId: UuidSchema };
export const EmotionalCueSchema = createSelectSchema(emotionalCues, cueRefine);
export const EmotionalCueInsertSchema = createInsertSchema(emotionalCues, cueRefine);

const studentRefine = { id: UuidSchema, birthDate: BirthDateSchema, createdAt: IsoDateTimeSchema };
export const StudentSchema = createSelectSchema(students, studentRefine);
export const StudentInsertSchema = createInsertSchema(students, studentRefine);

export const CaseAggregateSchema = CaseSchema.extend({
  facts: z.array(FactSchema),
  emotionalCues: z.array(EmotionalCueSchema),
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
  caseSnapshot: CaseAggregateSchema,
  maskSnapshot: MaskSchema,
  diagnosisSnapshot: z.array(DiagnosisAggregateSchema),
  transcript: z.array(TranscriptEntrySchema),
  stateLog: z.array(StateLogEntrySchema),
  report: StudentReportSchema.nullable(),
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
export type Fact = z.infer<typeof FactSchema>;
export type EmotionalCue = z.infer<typeof EmotionalCueSchema>;
export type Student = z.infer<typeof StudentSchema>;
export type CaseAggregate = z.infer<typeof CaseAggregateSchema>;
export type DiagnosisAggregate = z.infer<typeof DiagnosisAggregateSchema>;
export type Session = z.infer<typeof SessionSchema>;
export type GradeReport = z.infer<typeof GradeReportSchema>;
