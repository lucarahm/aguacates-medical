import { and, asc, desc, eq, gte, isNotNull } from 'drizzle-orm';

import {
  bandForScore,
  countsForScoreboard,
  isDemoStudent,
  OVERALL_WEIGHTS,
  GradePayloadSchema,
  GradeReportSchema,
  IdentifyRequestSchema,
  SessionInsertSchema,
  SessionSchema,
  StudentSchema,
  type FinishSessionRequest,
  type GradePayloadInput,
  type GradeReport,
  type HistoryItem,
  type Session,
  type ScoreboardPeriod,
  type ScoreboardRow,
  type Student,
} from '@aguacate/shared';
import { tables } from '@aguacate/shared/db';

import type { Db } from './index';

const { students, sessions, gradeReports, diagnoses } = tables;

const nameKey = (displayName: string, birthDate: string) => `${displayName.trim().toLowerCase()}|${birthDate}`;

export const identifyStudent = (db: Db, input: unknown): Student => {
  const { displayName, birthDate } = IdentifyRequestSchema.parse(input);
  const key = nameKey(displayName, birthDate);
  db.insert(students)
    .values({ id: crypto.randomUUID(), displayName, nameKey: key, birthDate, createdAt: new Date().toISOString() })
    .onConflictDoNothing({ target: students.nameKey })
    .run();
  const row = db.select().from(students).where(eq(students.nameKey, key)).get();
  return StudentSchema.parse(row);
};

/** An anonymous student for a shared patient link. The name key holds a random id, so no sign-in ever matches it. */
export const createGuest = (db: Db): Student => {
  const id = crypto.randomUUID();
  const row = {
    id,
    displayName: 'Guest',
    nameKey: `guest|${id}`,
    birthDate: '01-01-2000',
    createdAt: new Date().toISOString(),
    role: 'guest' as const,
  };
  db.insert(students).values(row).run();
  return StudentSchema.parse(row);
};

export const getStudent = (db: Db, id: string): Student | undefined => {
  const row = db.select().from(students).where(eq(students.id, id)).get();
  return row && StudentSchema.parse(row);
};

/** Called by WS3 when a session starts. The row carries the case and mask snapshots. */
export const insertSession = (db: Db, input: unknown): Session => {
  const values = SessionInsertSchema.parse(input);
  db.insert(sessions).values(values).run();
  return requireSession(db, values.id);
};

export const getSession = (db: Db, id: string): Session | undefined => {
  const row = db.select().from(sessions).where(eq(sessions.id, id)).get();
  return row && SessionSchema.parse(row);
};

const requireSession = (db: Db, id: string): Session => {
  const session = getSession(db, id);
  if (!session) {
    throw new Error(`session ${id} not found`);
  }
  return session;
};

/** Stores what the client sends at the end of a session. Only a started session can finish. */
export const finishSession = (db: Db, record: FinishSessionRequest): Session => {
  const current = requireSession(db, record.sessionId);
  if (current.status !== 'started') {
    throw new Error(`session ${record.sessionId} is already ${current.status}`);
  }
  db.update(sessions)
    .set({
      status: 'finished',
      liveAt: record.liveAt,
      endedAt: record.endedAt,
      endReason: record.endReason,
      transcript: record.transcript,
      stateLog: record.stateLog,
      report: record.report,
    })
    .where(eq(sessions.id, record.sessionId))
    .run();
  return requireSession(db, record.sessionId);
};

export const markSessionFailed = (db: Db, id: string): void => {
  db.update(sessions).set({ status: 'failed' }).where(eq(sessions.id, id)).run();
};

/** Stores the grade and marks the session graded in one transaction. The overall band is the band of the global domain. */
export const saveGradeReport = (db: Db, input: { sessionId: string; model: string; payload: GradePayloadInput }) => {
  const payload = GradePayloadSchema.parse(input.payload);
  const global = payload.domains.find((d) => d.domain === 'global');
  if (!global) {
    throw new Error('grade payload has no global domain');
  }
  const row = {
    id: crypto.randomUUID(),
    sessionId: input.sessionId,
    model: input.model,
    createdAt: new Date().toISOString(),
    overallBand: bandForScore(global.score),
    payload,
  };
  db.transaction((tx) => {
    tx.insert(gradeReports).values(row).onConflictDoUpdate({ target: gradeReports.sessionId, set: row }).run();
    tx.update(sessions).set({ status: 'graded' }).where(eq(sessions.id, input.sessionId)).run();
  });
  return row;
};

/** Parses the stored row, so grades saved before newer payload fields existed get their defaults. */
export const getGradeReport = (db: Db, sessionId: string): GradeReport | undefined => {
  const row = db.select().from(gradeReports).where(eq(gradeReports.sessionId, sessionId)).get();
  return row && GradeReportSchema.parse(row);
};

const PERIOD_DAYS: Record<ScoreboardPeriod, number | null> = { week: 7, month: 30, all: null };
const ANCHORS = ['history', 'communication', 'empathy', 'reasoning'] as const;

/** "Anna Maria Muster" becomes "Anna M.", so the board does not show full names. */
const shortName = (displayName: string) => {
  const parts = displayName.trim().split(/\s+/);
  const last = parts.length > 1 ? parts.at(-1)! : '';
  return last ? `${parts[0]} ${last[0]!.toUpperCase()}.` : (parts[0] ?? '');
};

const round1 = (value: number) => Math.round(value * 10) / 10;

/** Students ranked by their mean weighted score over graded test sessions that ended in the period. */
export const listScoreboard = (db: Db, period: ScoreboardPeriod, studentId?: string): ScoreboardRow[] => {
  const days = PERIOD_DAYS[period];
  const since = days === null ? null : new Date(Date.now() - days * 86_400_000).toISOString();
  const rows = db
    .select({
      studentId: sessions.studentId,
      displayName: students.displayName,
      birthDate: students.birthDate,
      role: students.role,
      mode: sessions.mode,
      viaCode: sessions.viaCode,
      payload: gradeReports.payload,
    })
    .from(sessions)
    .innerJoin(gradeReports, eq(gradeReports.sessionId, sessions.id))
    .innerJoin(students, eq(students.id, sessions.studentId))
    .where(and(isNotNull(sessions.endedAt), since ? gte(sessions.endedAt, since) : undefined))
    .all()
    .filter((r) => countsForScoreboard(r, r) && !isDemoStudent(r));

  const byStudent = new Map<string, { name: string; tests: number; sums: Record<(typeof ANCHORS)[number], number> }>();
  for (const row of rows) {
    const entry = byStudent.get(row.studentId) ?? {
      name: row.displayName,
      tests: 0,
      sums: { history: 0, communication: 0, empathy: 0, reasoning: 0 },
    };
    entry.tests += 1;
    for (const anchor of ANCHORS) {
      entry.sums[anchor] += row.payload.domains.find((d) => d.domain === anchor)?.score ?? 0;
    }
    byStudent.set(row.studentId, entry);
  }

  return [...byStudent.entries()]
    .map(([id, { name, tests, sums }]) => {
      const scores = {
        history: sums.history / tests,
        communication: sums.communication / tests,
        empathy: sums.empathy / tests,
        reasoning: sums.reasoning / tests,
      };
      const overall = ANCHORS.reduce((sum, a) => sum + scores[a] * OVERALL_WEIGHTS[a], 0);
      return {
        name: shortName(name),
        isYou: id === studentId,
        tests,
        scores: {
          history: round1(scores.history),
          communication: round1(scores.communication),
          empathy: round1(scores.empathy),
          reasoning: round1(scores.reasoning),
        },
        overall: round1(overall),
      };
    })
    .sort((a, b) => b.overall - a.overall || b.tests - a.tests || a.name.localeCompare(b.name))
    .map((row, index) => Object.assign(row, { rank: index + 1 }));
};

/** Finished sessions of one student, newest first. `overallBand` and `scores` are null until graded. */
export const listHistory = (db: Db, studentId: string): HistoryItem[] =>
  db
    .select({
      sessionId: sessions.id,
      block: sessions.block,
      level: sessions.level,
      mode: sessions.mode,
      caseSnapshot: sessions.caseSnapshot,
      endedAt: sessions.endedAt,
      overallBand: gradeReports.overallBand,
      payload: gradeReports.payload,
    })
    .from(sessions)
    .leftJoin(gradeReports, eq(gradeReports.sessionId, sessions.id))
    .where(eq(sessions.studentId, studentId))
    .orderBy(desc(sessions.startedAt))
    .all()
    .filter((r) => r.endedAt !== null)
    .map((row) => {
      const { payload } = row;
      const score = (anchor: (typeof ANCHORS)[number]) => payload?.domains.find((d) => d.domain === anchor)?.score ?? 0;
      const scores = payload
        ? {
            history: score('history'),
            communication: score('communication'),
            empathy: score('empathy'),
            reasoning: score('reasoning'),
            overall: round1(ANCHORS.reduce((sum, a) => sum + score(a) * OVERALL_WEIGHTS[a], 0)),
          }
        : null;
      return {
        sessionId: row.sessionId,
        block: row.block,
        level: row.level,
        mode: row.mode,
        title: row.caseSnapshot.title,
        endedAt: row.endedAt,
        overallBand: row.overallBand,
        scores,
      };
    });

/** Every session with its grade, for the admin view. */
export const listAdminSessions = (db: Db) =>
  db
    .select({ session: sessions, grade: gradeReports })
    .from(sessions)
    .leftJoin(gradeReports, eq(gradeReports.sessionId, sessions.id))
    .orderBy(desc(sessions.startedAt))
    .all();

/** Distinct diagnosis names of the catalogue, sorted, for the report suggestions. */
export const listDiagnosisNames = (db: Db): string[] => [
  ...new Set(
    db
      .selectDistinct({ name: diagnoses.name })
      .from(diagnoses)
      .orderBy(asc(diagnoses.name))
      .all()
      .map((r) => r.name),
  ),
];
