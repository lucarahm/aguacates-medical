import type { Block, Demographics, Level, Mode, StateLogEntry, StudentFeedback, StudentReport, TranscriptEntry } from '@aguacate/shared';

export interface FeedbackFact {
  id: string;
  topic: string;
  redFlag: boolean;
  /** False for a pertinent negative: something the patient does not have, such as "no fever". Asking about it still counts. */
  present: boolean;
}

export interface ExpectedResult {
  workingDiagnosis: string;
  differentials: string[];
  nextSteps: string[];
}

export type FeedbackPatient = Pick<Demographics, 'name' | 'age' | 'sex' | 'job'>;

/** Context the screen shows next to the feedback. The route sends it in `StudentFeedback.context`; demo and lab data may leave parts out, so every field is optional in `FeedbackData`. */
export interface FeedbackContext {
  stationTitle: string;
  session: { block: Block; level: Level; mode: Mode };
  patient: FeedbackPatient;
  stateLog: StateLogEntry[];
  transcript: TranscriptEntry[];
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
