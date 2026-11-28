import type { Session } from '@aguacate/shared';

import { getSession, markSessionFailed, saveGradeReport, type Db } from '../db';

import type { GradeOutput } from './grade';

export interface GradeDeps {
  db: Db;
  /** The model name stored with the grade. */
  model: string;
  grade: (session: Session) => Promise<GradeOutput>;
  log: (line: string) => void;
}

const inFlight = new Map<string, Promise<void>>();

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
      const out = await deps.grade(session);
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
