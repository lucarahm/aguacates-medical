import { and, eq } from 'drizzle-orm';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

import {
  CaseInsertSchema,
  ClinicalFeatureInsertSchema,
  DemographicInsertSchema,
  DiagnosisInsertSchema,
  EmotionalCueInsertSchema,
  FactInsertSchema,
  isEligible,
  MaskInsertSchema,
  OPEN_ELIGIBILITY,
  PatientInsertSchema,
} from '@aguacate/shared';
import { tables } from '@aguacate/shared/db';

import { env } from '../env';
import { freeCode } from './code';

import type { Db } from '../db';

const { diagnoses, clinicalFeatures, masks, cases, facts, emotionalCues, demographics, patients } = tables;

const SEEDED_AT = '2026-11-28T00:00:00.000Z';

export const DEFAULT_SEED_DIR = env.SEED_DIR || new URL('../../../../data/seed', import.meta.url).pathname;

const DiagnosisFileSchema = z.array(DiagnosisInsertSchema.extend({ features: z.array(ClinicalFeatureInsertSchema.omit({ diagnosisId: true })) }));
const MaskFileSchema = z.array(MaskInsertSchema);
const DemographicFileSchema = z.array(DemographicInsertSchema);
const PatientFileSchema = z.array(PatientInsertSchema.omit({ code: true, createdAt: true }));
const CaseFileSchema = CaseInsertSchema.extend({
  facts: z.array(FactInsertSchema.omit({ caseId: true })),
  emotionalCues: z.array(EmotionalCueInsertSchema.omit({ caseId: true })),
});

export class SeedError extends Error {
  constructor(file: string, detail: string) {
    super(`seed file ${file} is invalid: ${detail}`);
    this.name = 'SeedError';
  }
}

const readSeedFile = <T>(file: string, schema: z.ZodType<T>): T => {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new SeedError(file, error instanceof Error ? error.message : String(error));
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new SeedError(file, z.prettifyError(parsed.error));
  }
  return parsed.data;
};

export interface SeedSummary {
  diagnoses: number;
  masks: number;
  cases: number;
  demographics: number;
  patients: number;
}

/** Validates every seed file, then upserts all rows by id in one transaction. Running it twice changes nothing. */
export const seedDatabase = (db: Db, dir = DEFAULT_SEED_DIR): SeedSummary => {
  const diagnosisRows = readSeedFile(join(dir, 'diagnoses.json'), DiagnosisFileSchema);
  const maskRows = readSeedFile(join(dir, 'masks.json'), MaskFileSchema);
  const casesDir = join(dir, 'cases');
  const caseRows = readdirSync(casesDir)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => readSeedFile(join(casesDir, name), CaseFileSchema));
  const demographicRows = readSeedFile(join(dir, 'demographics.json'), DemographicFileSchema);
  const patientRows = readSeedFile(join(dir, 'patients.json'), PatientFileSchema);
  for (const patient of patientRows) {
    const item = caseRows.find((c) => c.id === patient.caseId);
    const person = demographicRows.find((d) => d.id === patient.demographicId);
    if (item && person && !isEligible(item.eligibility ?? OPEN_ELIGIBILITY, person)) {
      throw new SeedError('patients.json', `${person.name} does not meet the eligibility of case "${item.title}"`);
    }
  }

  db.transaction((tx) => {
    for (const { features, ...diagnosis } of diagnosisRows) {
      tx.insert(diagnoses).values(diagnosis).onConflictDoUpdate({ target: diagnoses.id, set: diagnosis }).run();
      for (const feature of features) {
        const row = { ...feature, diagnosisId: diagnosis.id };
        tx.insert(clinicalFeatures).values(row).onConflictDoUpdate({ target: clinicalFeatures.id, set: row }).run();
      }
    }
    for (const mask of maskRows) {
      tx.insert(masks).values(mask).onConflictDoUpdate({ target: masks.id, set: mask }).run();
    }
    for (const { facts: caseFacts, emotionalCues: cues, ...item } of caseRows) {
      tx.insert(cases).values(item).onConflictDoUpdate({ target: cases.id, set: item }).run();
      for (const fact of caseFacts) {
        const row = { ...fact, caseId: item.id };
        tx.insert(facts).values(row).onConflictDoUpdate({ target: facts.id, set: row }).run();
      }
      for (const cue of cues) {
        const row = { ...cue, caseId: item.id };
        tx.insert(emotionalCues).values(row).onConflictDoUpdate({ target: emotionalCues.id, set: row }).run();
      }
    }
    for (const person of demographicRows) {
      tx.insert(demographics).values(person).onConflictDoUpdate({ target: demographics.id, set: person }).run();
    }
    // Seed patients are inserted once: a creator's edits survive a restart. A removed seed patient comes back unless its combination exists again.
    for (const patient of patientRows) {
      const same = tx
        .select({ id: patients.id })
        .from(patients)
        .where(and(eq(patients.demographicId, patient.demographicId), eq(patients.caseId, patient.caseId), eq(patients.maskId, patient.maskId)))
        .get();
      if (same && same.id !== patient.id) {
        continue;
      }
      const row = { ...patient, code: freeCode(tx, patient.demographicId, patient.caseId, patient.maskId), createdAt: SEEDED_AT };
      tx.insert(patients).values(row).onConflictDoNothing({ target: patients.id }).run();
    }
  });

  return {
    diagnoses: diagnosisRows.length,
    masks: maskRows.length,
    cases: caseRows.length,
    demographics: demographicRows.length,
    patients: patientRows.length,
  };
};
