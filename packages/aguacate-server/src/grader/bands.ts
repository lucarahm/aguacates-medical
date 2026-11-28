import { bandForScore, StudentFeedbackSchema, type FeedbackContext, type GradePayload, type Session, type StudentFeedback } from '@aguacate/shared';

import { expectedResult } from './expected';

interface StoredGrade {
  sessionId: string;
  overallBand: StudentFeedback['overallBand'];
  payload: GradePayload;
}

/** What the screen shows next to the grade, taken from the session and its case snapshot. */
export const feedbackContext = (session: Session): FeedbackContext => {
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
  };
};

/** The student view of a grade: scores with their bands, only the patient slips that affected the student, and the session context. */
export const toStudentFeedback = (grade: StoredGrade, session: Session): StudentFeedback =>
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
    context: feedbackContext(session),
    profile: grade.payload.profile,
    tones: grade.payload.tones,
    reportMatch: grade.payload.reportMatch,
  });
