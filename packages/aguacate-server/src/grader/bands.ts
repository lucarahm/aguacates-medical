import { bandForScore, StudentFeedbackSchema, type GradePayload, type StudentFeedback } from '@aguacate/shared';

interface StoredGrade {
  sessionId: string;
  overallBand: StudentFeedback['overallBand'];
  payload: GradePayload;
}

/** The student view of a grade: bands instead of numbers, and only the patient slips that affected the student. */
export const toStudentFeedback = (grade: StoredGrade): StudentFeedback =>
  StudentFeedbackSchema.parse({
    sessionId: grade.sessionId,
    overallBand: grade.overallBand,
    domains: grade.payload.domains.map((d) => ({
      domain: d.domain,
      band: bandForScore(d.score),
      summary: d.summary,
      evidenceIds: d.evidenceIds,
    })),
    findings: grade.payload.findings,
    patientConsistency: grade.payload.patientConsistency.filter((flag) => flag.affectsStudent),
  });
