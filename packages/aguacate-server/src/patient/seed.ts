import { and, eq } from 'drizzle-orm';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

import {
  CaseInsertSchema,
  DEMO_STUDENT,
  ClinicalFeatureInsertSchema,
  DemographicInsertSchema,
  DiagnosisInsertSchema,
  EmotionalCueInsertSchema,
  ExaminationInsertSchema,
  ExamFindingSchema,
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

const { diagnoses, clinicalFeatures, masks, cases, facts, emotionalCues, demographics, patients, examinations, caseFindings, students } = tables;

const SEEDED_AT = '2026-11-28T00:00:00.000Z';
const DEMO_STUDENT_ID = 'de300000-0000-4000-8000-000000000001';

export const DEFAULT_SEED_DIR = env.SEED_DIR || new URL('../../../../data/seed', import.meta.url).pathname;

const DiagnosisFileSchema = z.array(DiagnosisInsertSchema.extend({ features: z.array(ClinicalFeatureInsertSchema.omit({ diagnosisId: true })) }));
const MaskFileSchema = z.array(MaskInsertSchema);
const ExaminationFileSchema = z.array(ExaminationInsertSchema);
const DemographicFileSchema = z.array(DemographicInsertSchema);
const PatientFileSchema = z.array(PatientInsertSchema.omit({ code: true, createdAt: true }));
const CaseFileSchema = CaseInsertSchema.extend({
  facts: z.array(FactInsertSchema.omit({ caseId: true })),
  emotionalCues: z.array(EmotionalCueInsertSchema.omit({ caseId: true })),
  examFindings: z
    .array(
      ExamFindingSchema.extend({
        result: z
          .string()
          .nullish()
          .transform((v) => v ?? null),
      }),
    )
    .default([]),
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
  examinations: number;
  cases: number;
  demographics: number;
  patients: number;
}

/** Validates every seed file, then upserts all rows by id in one transaction. Running it twice changes nothing. */
export const seedDatabase = (db: Db, dir = DEFAULT_SEED_DIR): SeedSummary => {
  const diagnosisRows = readSeedFile(join(dir, 'diagnoses.json'), DiagnosisFileSchema);
  const maskRows = readSeedFile(join(dir, 'masks.json'), MaskFileSchema);
  const examinationRows = readSeedFile(join(dir, 'examinations.json'), ExaminationFileSchema);
  const examinationIds = new Set(examinationRows.map((e) => e.id));
  const casesDir = join(dir, 'cases');
  const caseRows = readdirSync(casesDir)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => {
      const file = join(casesDir, name);
      const item = readSeedFile(file, CaseFileSchema);
      const unknown = item.examFindings.find((f) => !examinationIds.has(f.examinationId));
      if (unknown) {
        throw new SeedError(file, `examFindings names the unknown examination "${unknown.examinationId}"`);
      }
      const listed = item.examFindings.map((f) => f.examinationId);
      const twice = listed.find((examinationId, index) => listed.indexOf(examinationId) !== index);
      if (twice) {
        throw new SeedError(file, `examFindings lists the examination "${twice}" twice`);
      }
      return item;
    });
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
    for (const examination of examinationRows) {
      tx.insert(examinations).values(examination).onConflictDoUpdate({ target: examinations.id, set: examination }).run();
    }
    for (const { facts: caseFacts, emotionalCues: cues, examFindings, ...item } of caseRows) {
      tx.insert(cases).values(item).onConflictDoUpdate({ target: cases.id, set: item }).run();
      for (const fact of caseFacts) {
        const row = { ...fact, caseId: item.id };
        tx.insert(facts).values(row).onConflictDoUpdate({ target: facts.id, set: row }).run();
      }
      for (const cue of cues) {
        const row = { ...cue, caseId: item.id };
        tx.insert(emotionalCues).values(row).onConflictDoUpdate({ target: emotionalCues.id, set: row }).run();
      }
      // The case file is the whole truth for its findings: rows it no longer lists are removed.
      tx.delete(caseFindings).where(eq(caseFindings.caseId, item.id)).run();
      for (const finding of examFindings) {
        tx.insert(caseFindings)
          .values({ ...finding, id: Bun.randomUUIDv5(finding.examinationId, item.id), caseId: item.id })
          .run();
      }
    }
    // The demo account logs in with its name and birth date like any student. An existing account with the same name key only gains the role.
    const demo = { ...DEMO_STUDENT, nameKey: `${DEMO_STUDENT.displayName}|${DEMO_STUDENT.birthDate}` };
    tx.insert(students)
      .values({ id: DEMO_STUDENT_ID, ...demo, createdAt: SEEDED_AT, role: 'admin' })
      .onConflictDoUpdate({ target: students.nameKey, set: { role: 'admin' } })
      .run();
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
    examinations: examinationRows.length,
    cases: caseRows.length,
    demographics: demographicRows.length,
    patients: patientRows.length,
  };
};
