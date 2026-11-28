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

/** What the screen needs: the derived feedback plus the context to name facts and show the curve. */
export interface FeedbackData {
  stationTitle: string;
  patient: Pick<Demographics, 'name' | 'age' | 'sex' | 'job'>;
  feedback: StudentFeedback;
  stateLog: StateLogEntry[];
  facts: FeedbackFact[];
  studentReport: StudentReport;
  expected: ExpectedResult;
}

export type FeedbackFinding = StudentFeedback['findings'][number];
export type FeedbackDomain = StudentFeedback['domains'][number];
