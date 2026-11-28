import { eq, inArray } from 'drizzle-orm';
import { z } from 'zod';

import {
  CaseDraftResponseSchema,
  CaseInsertSchema,
  EligibilitySchema,
  EmotionalCueInsertSchema,
  FactInsertSchema,
  type CaseDraft,
  type CaseDraftRequest,
  type CaseDraftResponse,
  type Eligibility,
} from '@aguacate/shared';
import { tables } from '@aguacate/shared/db';

import { env } from '../env';
import { callStructured, SpendGuard, type LlmConfig } from '../grader/openai';

import type { Db } from '../db';

const { cases, clinicalFeatures, diagnoses, emotionalCues, facts } = tables;

/** What the model writes. Everything else of the case comes from the request and the catalogue. */
export const ModelDraftSchema = CaseInsertSchema.pick({ title: true, backstory: true, openingLine: true, challengeQuestions: true, hints: true })
  .required()
  .extend({
    facts: z.array(
      FactInsertSchema.pick({
        featureId: true,
        category: true,
        topic: true,
        content: true,
        present: true,
        tier: true,
        redFlag: true,
        vagueAnswer: true,
      }).required(),
    ),
    emotionalCues: z.array(EmotionalCueInsertSchema.pick({ statement: true, expectedResponse: true }).required()),
    suggestedEligibility: EligibilitySchema,
  });
export type ModelDraft = z.infer<typeof ModelDraftSchema>;

export type Drafter = (input: { system: string; user: string }) => Promise<ModelDraft>;

export const DRAFT_SYSTEM = [
  'You write a case script for a standardized patient in an OSCE history-taking station for medical students.',
  'The teacher gives a catalogue diagnosis with its clinical features, who can have the condition, a difficulty and a short brief. Draft the rest.',
  '',
  'Rules:',
  '- Write without identity. Never use a name, an age, a job, a nationality or the sex of a partner. Say "the patient", "their partner", "at work". A separate demographic (name, age, sex, job, country) is merged in later, and many different people must fit this text.',
  '- Use the pronouns he or she only when the condition allows one sex. Otherwise use they.',
  '- Fact content, vague answers, the opening line, emotional cues and challenge questions are the patient\'s own spoken words: first person ("I", "my"), plain lay words, no medical terms, never the diagnosis name. Write "I have to get up three times a night to pee", never "He gets up at night to urinate".',
  '- suggestedEligibility: who can really have this condition, by sex and age, from medical knowledge. Use it to restrict impossible combinations only, for example male only for a prostate or testicular condition. Use null ages when there is no hard limit.',
  '- Write for the sexes in suggestedEligibility when it is narrower than the request.',
  '- Backstory: 3 to 5 sentences about daily life, the reason for coming today and the worries. Third person.',
  '- Facts: 10 to 16. Use the clinical features that fit the brief; set featureId to the id of the feature it is based on, else null. Add free facts for past history, medication, allergies, family history, social history and lifestyle.',
  '- Add 2 to 4 pertinent negatives (present: false) for important differentials. Their content names what is absent, for example "No fever".',
  '- Tiers: volunteer for the main complaint (1 or 2 facts), on_ask for most facts, on_rapport for sensitive facts, never_unless_specific for a hidden detail that needs an exact question.',
  '- redFlag: true only for findings that change urgency.',
  '- vagueAnswer: an imprecise first answer for 1 to 3 facts, else null. It must never contradict the fact.',
  '- Emotional cues: 2 or 3 statements that need an empathic answer, each with the expected response of a good student.',
  '- Challenge questions: 2 or 3 questions the patient asks the student. Hints: 3 short tips for practice mode that name a topic to ask about, never the answer.',
  '- Title: a short label for authors, without a name, for example "Smoker who downplays exertional chest tightness".',
  '- Difficulty 1 is a classic presentation, 2 has some noise, 3 is atypical or has a misleading detail. Never invent facts that change the diagnosis.',
].join('\n');

const describeEligibility = ({ sexes, minAge, maxAge }: Eligibility) =>
  `${sexes.length === 2 ? 'any sex' : `${sexes[0]} only`}, ${minAge === null ? 'no minimum age' : `from ${minAge}`}, ${maxAge === null ? 'no maximum age' : `up to ${maxAge}`}`;

export const buildDraftPrompt = (db: Db, request: CaseDraftRequest) => {
  const diagnosis = db.select().from(diagnoses).where(eq(diagnoses.id, request.diagnosisId)).get();
  if (!diagnosis) {
    return null;
  }
  const features = db.select().from(clinicalFeatures).where(eq(clinicalFeatures.diagnosisId, diagnosis.id)).all();
  const user = [
    `Diagnosis: ${diagnosis.name}${diagnosis.icd10 ? ` (${diagnosis.icd10})` : ''}, block ${diagnosis.block}.`,
    `Who can have it: ${describeEligibility(request.eligibility)}.`,
    `Difficulty: ${request.difficulty}.`,
    '',
    'Clinical features (id | category | topic | clinical | lay example | prevalence | red flag | default tier):',
    ...features.map(
      (f) => `${f.id} | ${f.category} | ${f.topic} | ${f.clinical} | ${f.layExample} | ${f.prevalence} | ${f.redFlag} | ${f.defaultTier}`,
    ),
    '',
    'Brief from the teacher:',
    request.brief,
  ].join('\n');
  return { diagnosis, features, system: DRAFT_SYSTEM, user };
};

/** The model draft completed from the request and the catalogue. Feature ids the model invented become free facts. */
export const completeDraft = (
  request: CaseDraftRequest,
  diagnosis: typeof diagnoses.$inferSelect,
  featureIds: Set<string>,
  { suggestedEligibility, ...model }: ModelDraft,
): CaseDraftResponse =>
  CaseDraftResponseSchema.parse({
    suggestedEligibility,
    draft: {
      ...model,
      difficulty: request.difficulty,
      eligibility: request.eligibility,
      primaryDiagnosisId: diagnosis.id,
      comorbidityIds: [],
      differentialIds: diagnosis.differentialIds,
      nextSteps: diagnosis.nextSteps,
      facts: model.facts.map((f) => ({ ...f, featureId: f.featureId && featureIds.has(f.featureId) ? f.featureId : null })),
    },
  });

const guard = new SpendGuard(env.GRADER_MAX_SPEND_USD);

export const openAiDrafter =
  (config: LlmConfig): Drafter =>
  async ({ system, user }) => {
    const result = await callStructured({ config, guard, system, user, schema: ModelDraftSchema, name: 'case_draft', maxOutputTokens: 8000 });
    return result.data;
  };

export class DraftError extends Error {}

/** Stores a draft the creator accepted as a new case with its facts and cues, all with new ids. */
export const saveCase = (db: Db, draft: CaseDraft, reviewedBy: string): string => {
  const ids = [draft.primaryDiagnosisId, ...draft.comorbidityIds];
  const known = db.select({ id: diagnoses.id }).from(diagnoses).where(inArray(diagnoses.id, ids)).all();
  if (known.length !== new Set(ids).size) {
    throw new DraftError('unknown diagnosis');
  }
  const featureIds = new Set(
    db
      .select({ id: clinicalFeatures.id })
      .from(clinicalFeatures)
      .where(inArray(clinicalFeatures.diagnosisId, ids))
      .all()
      .map((f) => f.id),
  );
  const caseId = crypto.randomUUID();
  const { facts: draftFacts, emotionalCues: draftCues, ...item } = draft;
  // A creator is a medical professional, so the case counts as reviewed by them.
  const row = CaseInsertSchema.parse({ ...item, id: caseId, reviewedBy });
  db.transaction((tx) => {
    tx.insert(cases).values(row).run();
    for (const fact of draftFacts) {
      const featureId = fact.featureId && featureIds.has(fact.featureId) ? fact.featureId : null;
      tx.insert(facts)
        .values(FactInsertSchema.parse({ ...fact, featureId, id: crypto.randomUUID(), caseId }))
        .run();
    }
    for (const cue of draftCues) {
      tx.insert(emotionalCues)
        .values(EmotionalCueInsertSchema.parse({ ...cue, id: crypto.randomUUID(), caseId }))
        .run();
    }
  });
  return caseId;
};
