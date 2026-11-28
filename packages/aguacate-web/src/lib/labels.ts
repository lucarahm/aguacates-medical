import type { Block, Level, Mode, Voice } from '@aguacate/shared';

export interface StationChoice {
  block: Block;
  level: Level;
  mode: Mode;
  /** Show the guided tour of the controls before the timer starts. */
  tutorial?: boolean;
  /** Practice mode only: show the patient's words at the bottom of the screen while they speak. */
  subtitles?: boolean;
  /** Practice mode only; test mode is always 8 minutes. */
  timeLimitSec?: number;
  /** Domain the feedback explains in more depth. Grading does not change. */
  feedbackFocus?: FeedbackFocus;
  /** 8-digit patient code: starts exactly this patient, whose case sets the block. */
  code?: string;
}

export type FeedbackFocus = 'all' | 'history' | 'communication' | 'empathy' | 'reasoning';

export const FEEDBACK_FOCUS_LABEL: Record<FeedbackFocus, string> = {
  all: 'All domains equally',
  history: 'History',
  communication: 'Communication',
  empathy: 'Empathy',
  reasoning: 'Clinical reasoning',
};

export const TEST_TIME_LIMIT_SEC = 8 * 60;

export const BLOCK_LABEL: Record<Block, string> = { urology: 'Urology', emergency: 'Emergency care' };
export const BLOCK_DESCRIPTION: Record<Block, string> = {
  emergency: 'Acute presentations in the emergency department',
  urology: 'Presentations in the urology outpatient clinic',
};
export const VOICE_LABEL: Record<Voice, string> = {
  ugandan_man: 'Ugandan man',
  markus: 'Markus',
  alabama_granny: 'Alabama granny',
  manus_sister: "Manu's sister",
  sarah: 'Sarah',
  brian: 'Brian',
};
export const LEVEL_LABEL: Record<Level, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
export const MODE_LABEL: Record<Mode, string> = { practice: 'Practice', test: 'Test' };

export const stationLine = ({ block, level, mode }: StationChoice): string => `${BLOCK_LABEL[block]} · ${LEVEL_LABEL[level]} · ${MODE_LABEL[mode]}`;

/** Shortcut label for the platform: the modifier is Alt (⌥ on a Mac), because ⌘ and Ctrl combinations belong to the browser. */
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);
export const shortcut = (key: string): string => (isMac ? `⌥${key}` : `Alt+${key}`);
