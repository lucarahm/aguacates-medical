import { and, eq, inArray } from 'drizzle-orm';

import {
  CaseAggregateSchema,
  CaseSnapshotSchema,
  DemographicSchema,
  DiagnosisAggregateSchema,
  MaskSchema,
  PatientSchema,
  type Block,
  type CaseAggregate,
  type CaseSnapshot,
  type Demographic,
  type DiagnosisAggregate,
  type Mask,
  type Patient,
} from '@aguacate/shared';
import { tables } from '@aguacate/shared/db';

import type { Db } from '../db';

const { diagnoses, clinicalFeatures, masks, cases, facts, emotionalCues, demographics, patients, caseFindings } = tables;

const aggregate = (db: Db, item: typeof cases.$inferSelect): CaseAggregate =>
  CaseAggregateSchema.parse({
    ...item,
    facts: db.select().from(facts).where(eq(facts.caseId, item.id)).all(),
    emotionalCues: db.select().from(emotionalCues).where(eq(emotionalCues.caseId, item.id)).all(),
    examFindings: db
      .select({ examinationId: caseFindings.examinationId, result: caseFindings.result, indicated: caseFindings.indicated })
      .from(caseFindings)
      .where(eq(caseFindings.caseId, item.id))
      .all(),
  });

/** Cases whose primary diagnosis belongs to the block, with their facts, emotional cues and examination findings. */
export const listCasesForBlock = (db: Db, block: Block): CaseAggregate[] =>
  db
    .select({ item: cases })
    .from(cases)
    .innerJoin(diagnoses, eq(diagnoses.id, cases.primaryDiagnosisId))
    .where(eq(diagnoses.block, block))
    .all()
    .map(({ item }) => aggregate(db, item));

export const getCase = (db: Db, id: string): CaseAggregate | undefined => {
  const item = db.select().from(cases).where(eq(cases.id, id)).get();
  return item && aggregate(db, item);
};

export const listMasks = (db: Db): Mask[] =>
  db
    .select()
    .from(masks)
    .all()
    .map((row) => MaskSchema.parse(row));

export const listDemographics = (db: Db): Demographic[] =>
  db
    .select()
    .from(demographics)
    .all()
    .map((row) => DemographicSchema.parse(row));

export const listPatients = (db: Db): Patient[] =>
  db
    .select()
    .from(patients)
    .all()
    .map((row) => PatientSchema.parse(row));

/** The case as the student meets it: the case with the demographic merged in. */
export const toSnapshot = (item: CaseAggregate, person: Demographic): CaseSnapshot => {
  const { id: _id, voice, ...identity } = person;
  return CaseSnapshotSchema.parse({ ...item, demographics: identity, voice });
};

export interface LoadedPatient {
  patient: Patient;
  block: Block;
  item: CaseSnapshot;
  mask: Mask;
}

const load = (db: Db, row: typeof patients.$inferSelect): LoadedPatient | undefined => {
  const item = getCase(db, row.caseId);
  const person = db.select().from(demographics).where(eq(demographics.id, row.demographicId)).get();
  const mask = db.select().from(masks).where(eq(masks.id, row.maskId)).get();
  const diagnosis = item && db.select().from(diagnoses).where(eq(diagnoses.id, item.primaryDiagnosisId)).get();
  if (!item || !person || !mask || !diagnosis) {
    return undefined;
  }
  return {
    patient: PatientSchema.parse(row),
    block: diagnosis.block,
    item: toSnapshot(item, DemographicSchema.parse(person)),
    mask: MaskSchema.parse(mask),
  };
};

/** Every playable patient whose case belongs to the block. */
export const listPatientsForBlock = (db: Db, block: Block): LoadedPatient[] =>
  db
    .select({ row: patients })
    .from(patients)
    .innerJoin(cases, eq(cases.id, patients.caseId))
    .innerJoin(diagnoses, and(eq(diagnoses.id, cases.primaryDiagnosisId), eq(diagnoses.block, block)))
    .all()
    .flatMap(({ row }) => load(db, row) ?? []);

export const getPatientByCode = (db: Db, code: string): LoadedPatient | undefined => {
  const row = db.select().from(patients).where(eq(patients.code, code)).get();
  return row && load(db, row);
};

/** The diagnoses a session needs for grading: primary, comorbidities and differentials, each with its features. */
export const loadDiagnosesForCase = (db: Db, item: CaseAggregate): DiagnosisAggregate[] => {
  const ids = [...new Set([item.primaryDiagnosisId, ...item.comorbidityIds, ...item.differentialIds])];
  const rows = db.select().from(diagnoses).where(inArray(diagnoses.id, ids)).all();
  const features = db.select().from(clinicalFeatures).where(inArray(clinicalFeatures.diagnosisId, ids)).all();
  return rows.map((row) => DiagnosisAggregateSchema.parse({ ...row, features: features.filter((f) => f.diagnosisId === row.id) }));
};
