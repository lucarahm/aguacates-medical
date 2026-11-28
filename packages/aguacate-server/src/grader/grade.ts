import { GradePayloadSchema, type GradePayload, type Hint, type Session } from '@aguacate/shared';

import { GRADER_DEFAULTS } from './config';
import { ReportMatchSchema, TranscriptLabelsSchema, type GradeLabels, type ReportMatch, type TranscriptLabels, type TurnTone } from './labels';
import { callStructured, LlmError, type LlmConfig, type LlmUsage, type SpendGuard } from './openai';
import { skillProfile } from './profile';
import { buildLabelsPrompt, buildReportPrompt } from './prompts/labels';
import { buildWritingPrompt } from './prompts/writing';
import { verifyQuotes } from './quotes';
import { defaultRubric, type Rubric } from './rubric';
import { reportCoverage, scoreSession, type ScoreResult } from './score';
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
  /** The rubric that produced the scores; the skill profile needs to know which items it switched off. */
  rubric?: Rubric;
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
    strengths: writing?.strengths ?? [],
    improvements: writing?.improvements ?? [],
    tones: labels.tones,
    rubric: scores.rubric,
    profile: skillProfile(labels, scores, input.rubric ?? defaultRubric()),
    reportMatch: session.report ? reportCoverage(session, labels) : null,
  });
};

/** The result of stage 1a, which may run before the report exists. */
export interface TranscriptStage {
  labels: TranscriptLabels;
  usage: LlmUsage;
}

const NO_USAGE: LlmUsage = { inputTokens: 0, outputTokens: 0, costUsd: 0 };

/** Stage 1a: labels everything that needs only the transcript. */
export const labelTranscript = async (input: {
  session: Session;
  llm: LlmConfig;
  guard: SpendGuard;
  rubric?: Rubric;
  effort?: string;
}): Promise<TranscriptStage> => {
  const rubric = input.rubric ?? defaultRubric();
  const result = await callStructured({
    config: input.llm,
    guard: input.guard,
    ...buildLabelsPrompt({ session: input.session, rubric }),
    schema: TranscriptLabelsSchema,
    name: 'grade_labels',
    maxOutputTokens: GRADER_DEFAULTS.maxOutputTokens.labels,
    effort: input.effort ?? GRADER_DEFAULTS.reasoningEffort.labels,
  });
  return { labels: result.data, usage: result.usage };
};

const NO_REPORT: ReportMatch = { diagnosis: 'missing', differentials: [], nextSteps: [], reasoning: 'The student did not submit a report.' };

/** Stage 1b: matches the report against the expected result. Without a report there is nothing to ask the model. */
export const matchReport = async (input: {
  session: Session;
  llm: LlmConfig;
  guard: SpendGuard;
}): Promise<{ report: ReportMatch; usage: LlmUsage }> => {
  if (!input.session.report) {
    return { report: NO_REPORT, usage: NO_USAGE };
  }
  const result = await callStructured({
    config: input.llm,
    guard: input.guard,
    ...buildReportPrompt({ session: input.session }),
    schema: ReportMatchSchema,
    name: 'grade_report',
    maxOutputTokens: GRADER_DEFAULTS.maxOutputTokens.report,
  });
  return { report: result.data, usage: result.usage };
};

export interface GradeInput {
  session: Session;
  llm: LlmConfig;
  rubric?: Rubric;
  guard: SpendGuard;
  newId?: () => string;
  /** Stage 1a started when the consultation ended. If it failed, the grade runs it again. */
  early?: Promise<TranscriptStage>;
  /** Catalogue names by examination id, so the writing prompt names the examinations the student requested. */
  examNames?: Record<string, string>;
}

/**
 * Stage 1a: the model labels the transcript. Stage 1b, in parallel: the model matches the report. Code: signals and scores.
 * Stage 2: the model writes hints and feedback from labels and bands.
 * Three model calls per session, each with a token cap and counted against the spend limit.
 */
export const gradeSession = async (input: GradeInput): Promise<GradeOutput> => {
  const { session, llm } = input;
  const rubric = input.rubric ?? defaultRubric();
  const { guard } = input;
  const warnings: string[] = [];
  const usage: LlmUsage = { ...NO_USAGE };
  const add = (u: LlmUsage) => {
    usage.inputTokens += u.inputTokens;
    usage.outputTokens += u.outputTokens;
    usage.costUsd += u.costUsd;
  };

  const fresh = () => labelTranscript({ session, llm, guard, rubric });
  const [stage1a, stage1b] = await Promise.all([input.early ? input.early.catch(fresh) : fresh(), matchReport({ session, llm, guard })]);
  add(stage1a.usage);
  add(stage1b.usage);
  const checked = verifyQuotes(cleanLabels({ ...stage1a.labels, report: stage1b.report }, session, rubric), session);
  const { labels } = checked;
  warnings.push(...checked.notes.map((note) => `quote check: ${note}`));

  const scores = scoreSession({ session, labels, signals: computeSignals(session), rubric });

  let writing: Writing | null = null;
  try {
    const factTopics = Object.fromEntries(session.caseSnapshot.facts.map((f) => [f.id, f.topic]));
    const stage2 = await callStructured({
      config: llm,
      guard,
      ...buildWritingPrompt({ session, signals: computeSignals(session), score: scores, labels, factTopics, examNames: input.examNames }),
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

  const payload = assemblePayload({ session, labels, scores, writing, newId: input.newId, rubric });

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
