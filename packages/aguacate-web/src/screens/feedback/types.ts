import type { Demographics, StateLogEntry, StudentFeedback, StudentReport } from '@aguacate/shared';

export interface FeedbackFact {
  id: string;
  topic: string;
  redFlag: boolean;
}

export interface ExpectedResult {
  workingDiagnosis: string;
  differentials: string[];
  nextSteps: string[];
}

export type FeedbackPatient = Pick<Demographics, 'name' | 'age' | 'sex' | 'job'>;

/** Context the screen can show next to the feedback. StudentFeedback does not carry it yet, so every field is optional. */
export interface FeedbackContext {
  stationTitle: string;
  patient: FeedbackPatient;
  stateLog: StateLogEntry[];
  facts: FeedbackFact[];
  studentReport: StudentReport;
  expected: ExpectedResult;
}

/** What the screen needs: the derived feedback plus the context to name facts and show the curve. */
export interface FeedbackData extends Partial<FeedbackContext> {
  feedback: StudentFeedback;
}

export type FeedbackFinding = StudentFeedback['findings'][number];
export type FeedbackDomain = StudentFeedback['domains'][number];
