import { GradePayloadSchema, type GradePayload, type Hint, type Session } from '@aguacate/shared';

import { GRADER_DEFAULTS } from './config';
import { GradeLabelsSchema, type GradeLabels, type TurnTone } from './labels';
import { callStructured, LlmError, type LlmConfig, type LlmUsage, type SpendGuard } from './openai';
import { buildLabelsPrompt } from './prompts/labels';
import { buildWritingPrompt } from './prompts/writing';
import { verifyQuotes } from './quotes';
import { defaultRubric, type Rubric } from './rubric';
import { scoreSession, type ScoreResult } from './score';
import { computeSignals } from './signals';
import { WritingSchema, type Writing } from './writing';

export class GradeError extends Error {}

export interface GradeOutput {
  /** Fits `GradePayloadSchema` today. */
  payload: GradePayload;
  /** Not in the contract yet: see the contract change request in docs/streams/WS4-feedback.md. */
  extras: { hints: Hint[]; teacherFeedback: string; tones: TurnTone[]; rubric: { id: string; version: number } };
  scores: ScoreResult;
  labels: GradeLabels;
  usage: LlmUsage;
  /** Problems that did not stop the grade, for example a failed writing stage. */
  warnings: string[];
}

/** Drops whatever the model made up: unknown ids, duplicates, and communication items the rubric switched off. */
export const cleanLabels = (labels: GradeLabels, session: Session, rubric: Rubric): GradeLabels => {
  const factIds = new Set(session.caseSnapshot.facts.map((f) => f.id));
  const cueIds = new Set(session.caseSnapshot.emotionalCues.map((c) => c.id));
  const unique = <T>(items: T[], key: (item: T) => string): T[] => {
    const seen = new Set<string>();
    return items.filter((item) => {
      const k = key(item);
      if (seen.has(k)) {
        return false;
      }
      seen.add(k);
      return true;
    });
  };

  return {
    ...labels,
    facts: unique(
      labels.facts.filter((f) => factIds.has(f.factId)),
      (f) => f.factId,
    ),
    cues: unique(
      labels.cues.filter((c) => cueIds.has(c.cueId)),
      (c) => c.cueId,
    ),
    communication: unique(
      labels.communication.filter((c) => rubric.communication.itemWeights[c.item] > 0),
      (c) => c.item,
    ),
    consistency: labels.consistency.filter((c) => factIds.has(c.factId)),
  };
};

/** Builds the stored payload from labels, scores and the written feedback. Every missing label becomes an explicit "not found". */
export const assemblePayload = (input: {
  session: Session;
  labels: GradeLabels;
  scores: ScoreResult;
  writing: Writing | null;
  newId?: () => string;
}): GradePayload => {
  const { session, labels, scores, writing } = input;
  const newId = input.newId ?? (() => crypto.randomUUID());

  const factFindings = session.caseSnapshot.facts.map((fact) => {
    const label = labels.facts.find((l) => l.factId === fact.id);
    return {
      id: newId(),
      factId: fact.id,
      cueId: null,
      elicited: label?.elicited ?? false,
      at: label?.at ?? null,
      quote: label?.quote ?? null,
      reasoning: label?.reasoning ?? 'Not mentioned in the consultation.',
    };
  });

  const cueFindings = session.caseSnapshot.emotionalCues.map((cue) => {
    const label = labels.cues.find((l) => l.cueId === cue.id);
    return {
      id: newId(),
      factId: null,
      cueId: cue.id,
      elicited: (label?.response ?? 'none') !== 'none',
      at: label?.at ?? null,
      quote: label?.quote ?? null,
      reasoning: label?.reasoning ?? 'No response to this cue was found.',
    };
  });

  const communicationFindings = labels.communication.map((c) => ({
    id: newId(),
    factId: null,
    cueId: null,
    elicited: c.rating > 0,
    at: c.at,
    quote: c.quote,
    reasoning: c.reasoning,
  }));

  const reportFinding = {
    id: newId(),
    factId: null,
    cueId: null,
    elicited: labels.report.diagnosis === 'match' || labels.report.diagnosis === 'related',
    at: null,
    quote: null,
    reasoning: labels.report.reasoning,
  };

  const evidence = {
    history: factFindings,
    communication: communicationFindings,
    empathy: cueFindings,
    reasoning: [reportFinding],
    global: [],
  };

  const domains = scores.domains.map((d) => {
    if (d.score === null) {
      throw new GradeError(`the ${d.domain} domain could not be scored: the labels held nothing to judge it on`);
    }
    return {
      domain: d.domain,
      score: d.score,
      summary: writing?.summaries.find((s) => s.domain === d.domain)?.summary ?? '',
      evidenceIds: evidence[d.domain].map((f) => f.id),
    };
  });

  return GradePayloadSchema.parse({
    domains,
    findings: [...factFindings, ...cueFindings, ...communicationFindings, reportFinding],
    patientConsistency: labels.consistency.map((flag) => ({
      id: newId(),
      at: flag.at,
      quote: flag.quote,
      factId: flag.factId,
      affectsStudent: flag.affectsStudent,
    })),
    hints: writing?.hints ?? [],
    teacherFeedback: writing?.teacherFeedback ?? '',
    tones: labels.tones,
    rubric: scores.rubric,
  });
};

export interface GradeInput {
  session: Session;
  llm: LlmConfig;
  rubric?: Rubric;
  guard: SpendGuard;
  newId?: () => string;
}

/**
 * Stage 1: the model labels. Code: signals and scores. Stage 2: the model writes hints and feedback from labels and bands.
 * Two model calls per session, each with a token cap and counted against the spend limit.
 */
export const gradeSession = async (input: GradeInput): Promise<GradeOutput> => {
  const { session, llm } = input;
  const rubric = input.rubric ?? defaultRubric();
  const { guard } = input;
  const warnings: string[] = [];
  const usage: LlmUsage = { inputTokens: 0, outputTokens: 0, costUsd: 0 };
  const add = (u: LlmUsage) => {
    usage.inputTokens += u.inputTokens;
    usage.outputTokens += u.outputTokens;
    usage.costUsd += u.costUsd;
  };

  const stage1 = await callStructured({
    config: llm,
    guard,
    ...buildLabelsPrompt({ session, rubric }),
    schema: GradeLabelsSchema,
    name: 'grade_labels',
    maxOutputTokens: GRADER_DEFAULTS.maxOutputTokens.labels,
  });
  add(stage1.usage);
  const checked = verifyQuotes(cleanLabels(stage1.data, session, rubric), session);
  const { labels } = checked;
  warnings.push(...checked.notes.map((note) => `quote check: ${note}`));

  const scores = scoreSession({ session, labels, signals: computeSignals(session), rubric });

  let writing: Writing | null = null;
  try {
    const factTopics = Object.fromEntries(session.caseSnapshot.facts.map((f) => [f.id, f.topic]));
    const stage2 = await callStructured({
      config: llm,
      guard,
      ...buildWritingPrompt({ score: scores, labels, factTopics }),
      schema: WritingSchema,
      name: 'grade_writing',
      maxOutputTokens: GRADER_DEFAULTS.maxOutputTokens.writing,
    });
    add(stage2.usage);
    writing = stage2.data;
  } catch (error) {
    if (!(error instanceof LlmError)) {
      throw error;
    }
    warnings.push(`writing stage failed, the grade has scores but no written feedback: ${error.message}`);
  }

  const payload = assemblePayload({ session, labels, scores, writing, newId: input.newId });

  return {
    payload,
    extras: {
      hints: writing?.hints ?? [],
      teacherFeedback: writing?.teacherFeedback ?? '',
      tones: labels.tones,
      rubric: scores.rubric,
    },
    scores,
    labels,
    usage,
    warnings,
  };
};
