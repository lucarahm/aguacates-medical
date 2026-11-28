import { bandForScore, StudentFeedbackSchema, type FeedbackContext, type GradePayload, type Session, type StudentFeedback } from '@aguacate/shared';

import { expectedResult } from './expected';

interface StoredGrade {
  sessionId: string;
  overallBand: StudentFeedback['overallBand'];
  payload: GradePayload;
}

/** A readable name when the catalogue does not know the id. */
export const examinationLabel = (id: string, names: Record<string, string>) => {
  const words = id.replaceAll('_', ' ');
  return names[id] ?? words.charAt(0).toUpperCase() + words.slice(1);
};

/** The requested examinations with their indicated flag, and the names of the indicated ones the student did not request. */
export const examinationLog = (session: Session, names: Record<string, string> = {}) => {
  const findings = session.caseSnapshot.examFindings;
  const requested = new Set(session.examinations.map((e) => e.examinationId));
  return {
    examinations: session.examinations.map((e) => ({
      examinationId: e.examinationId,
      name: examinationLabel(e.examinationId, names),
      result: e.result,
      indicated: findings.some((f) => f.examinationId === e.examinationId && f.indicated),
      at: e.at,
    })),
    missedIndicated: findings.filter((f) => f.indicated && !requested.has(f.examinationId)).map((f) => examinationLabel(f.examinationId, names)),
  };
};

/** What the screen shows next to the grade, taken from the session and its case snapshot. `names` maps examination ids to catalogue names. */
export const feedbackContext = (session: Session, names: Record<string, string> = {}): FeedbackContext => {
  const { caseSnapshot } = session;
  const expected = expectedResult(session);
  const { name, age, sex, job } = caseSnapshot.demographics;
  return {
    stationTitle: caseSnapshot.title,
    block: session.block,
    level: session.level,
    mode: session.mode,
    patient: { name, age, sex, job },
    facts: caseSnapshot.facts.map((f) => ({ id: f.id, topic: f.topic, redFlag: f.redFlag, present: f.present })),
    stateLog: session.stateLog,
    transcript: session.transcript,
    report: session.report,
    expected: { workingDiagnosis: expected.diagnosis, differentials: expected.differentials, nextSteps: expected.nextSteps },
    ...examinationLog(session, names),
  };
};

/** The student view of a grade: scores with their bands, only the patient slips that affected the student, and the session context. */
export const toStudentFeedback = (grade: StoredGrade, session: Session, names: Record<string, string> = {}): StudentFeedback =>
  StudentFeedbackSchema.parse({
    sessionId: grade.sessionId,
    overallBand: grade.overallBand,
    overallScore: grade.payload.domains.find((d) => d.domain === 'global')?.score ?? 0,
    domains: grade.payload.domains.map((d) => ({
      domain: d.domain,
      score: d.score,
      band: bandForScore(d.score),
      summary: d.summary,
      evidenceIds: d.evidenceIds,
    })),
    findings: grade.payload.findings,
    patientConsistency: grade.payload.patientConsistency.filter((flag) => flag.affectsStudent),
    hints: grade.payload.hints,
    teacherFeedback: grade.payload.teacherFeedback,
    strengths: grade.payload.strengths,
    improvements: grade.payload.improvements,
    context: feedbackContext(session, names),
    profile: grade.payload.profile,
    tones: grade.payload.tones,
    reportMatch: grade.payload.reportMatch,
  });
