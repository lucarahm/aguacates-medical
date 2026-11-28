import type { Session } from '@aguacate/shared';

import { getSession, markSessionFailed, saveGradeReport, type Db } from '../db';

import type { GradeOutput, TranscriptStage } from './grade';

export interface GradeDeps {
  db: Db;
  /** The model name stored with the grade. */
  model: string;
  grade: (session: Session, early?: Promise<TranscriptStage>) => Promise<GradeOutput>;
  /** Stage 1a alone, started when the consultation ends and before the report exists. */
  labelTranscript: (session: Session) => Promise<TranscriptStage>;
  log: (line: string) => void;
}

const inFlight = new Map<string, Promise<void>>();

/** An abandoned session never submits a report, so its early labels expire. */
const EARLY_TTL_MS = 30 * 60 * 1000;

const early = new Map<string, { transcript: string; labels: Promise<TranscriptStage> }>();

const transcriptKey = (session: Session) => JSON.stringify(session.transcript);

/**
 * Starts stage 1a for a session whose consultation ended but whose report is not in yet.
 * Runs at most once per session. A failure only drops the entry: the full grade runs stage 1a again.
 */
export const startEarlyLabels = (deps: GradeDeps, session: Session): boolean => {
  if (early.has(session.id)) {
    return false;
  }
  const labels = deps.labelTranscript(session);
  early.set(session.id, { transcript: transcriptKey(session), labels });
  labels.catch((error: unknown) => {
    early.delete(session.id);
    deps.log(`grader: session ${session.id} early labels failed: ${error instanceof Error ? error.message : String(error)}`);
  });
  setTimeout(() => early.delete(session.id), EARLY_TTL_MS).unref?.();
  return true;
};

/** The early labels of a session, only if they were made from the same transcript. Each entry is used once. */
const takeEarlyLabels = (session: Session): Promise<TranscriptStage> | undefined => {
  const entry = early.get(session.id);
  early.delete(session.id);
  return entry?.transcript === transcriptKey(session) ? entry.labels : undefined;
};

/** Tests await the early labels of a session. */
export const earlyLabelsInFlight = (sessionId: string): Promise<TranscriptStage> | undefined => early.get(sessionId)?.labels;

/** The running grade of a session, if there is one. Tests await it. */
export const gradingInFlight = (sessionId: string): Promise<void> | undefined => inFlight.get(sessionId);

/**
 * Grades a finished session in the background and stores the result.
 * A session is graded at most once at a time, and only while its status is `finished`.
 * On any error the session becomes `failed`, so a broken grade never triggers another paid call by itself.
 */
export const startGrading = (deps: GradeDeps, sessionId: string): Promise<void> => {
  const running = inFlight.get(sessionId);
  if (running) {
    return running;
  }

  const job = Promise.resolve().then(async () => {
    const started = performance.now();
    try {
      const session = getSession(deps.db, sessionId);
      if (!session || session.status !== 'finished') {
        return;
      }
      const out = await deps.grade(session, takeEarlyLabels(session));
      saveGradeReport(deps.db, { sessionId, model: deps.model, payload: out.payload });
      const seconds = ((performance.now() - started) / 1000).toFixed(1);
      const scores = out.scores.domains.map((d) => `${d.domain}=${d.score}`).join(' ');
      deps.log(
        `grader: session ${sessionId} graded in ${seconds} s, ${out.usage.inputTokens} in / ${out.usage.outputTokens} out tokens, ~${out.usage.costUsd.toFixed(4)} USD, rubric ${out.extras.rubric.id}@${out.extras.rubric.version}, ${scores}`,
      );
      for (const warning of out.warnings) {
        deps.log(`grader: session ${sessionId} warning: ${warning}`);
      }
    } catch (error) {
      markSessionFailed(deps.db, sessionId);
      deps.log(`grader: session ${sessionId} failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      inFlight.delete(sessionId);
    }
  });

  inFlight.set(sessionId, job);
  return job;
};
