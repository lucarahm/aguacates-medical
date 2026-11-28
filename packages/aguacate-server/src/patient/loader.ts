import { eq, inArray } from 'drizzle-orm';

import {
  CaseAggregateSchema,
  DiagnosisAggregateSchema,
  MaskSchema,
  type Block,
  type CaseAggregate,
  type DiagnosisAggregate,
  type Mask,
} from '@aguacate/shared';
import { tables } from '@aguacate/shared/db';

import type { Db } from '../db';

const { diagnoses, clinicalFeatures, masks, cases, facts, emotionalCues } = tables;

/** Cases whose primary diagnosis belongs to the block, with their facts and emotional cues. */
export const listCasesForBlock = (db: Db, block: Block): CaseAggregate[] => {
  const rows = db
    .select({ item: cases })
    .from(cases)
    .innerJoin(diagnoses, eq(diagnoses.id, cases.primaryDiagnosisId))
    .where(eq(diagnoses.block, block))
    .all();
  return rows.map(({ item }) =>
    CaseAggregateSchema.parse({
      ...item,
      facts: db.select().from(facts).where(eq(facts.caseId, item.id)).all(),
      emotionalCues: db.select().from(emotionalCues).where(eq(emotionalCues.caseId, item.id)).all(),
    }),
  );
};

export const listMasks = (db: Db): Mask[] =>
  db
    .select()
    .from(masks)
    .all()
    .map((row) => MaskSchema.parse(row));

/** The diagnoses a session needs for grading: primary, comorbidities and differentials, each with its features. */
export const loadDiagnosesForCase = (db: Db, item: CaseAggregate): DiagnosisAggregate[] => {
  const ids = [...new Set([item.primaryDiagnosisId, ...item.comorbidityIds, ...item.differentialIds])];
  const rows = db.select().from(diagnoses).where(inArray(diagnoses.id, ids)).all();
  const features = db.select().from(clinicalFeatures).where(inArray(clinicalFeatures.diagnosisId, ids)).all();
  return rows.map((row) => DiagnosisAggregateSchema.parse({ ...row, features: features.filter((f) => f.diagnosisId === row.id) }));
};
