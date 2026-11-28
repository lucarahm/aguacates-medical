import type { Block, Level, Mode } from '@aguacate/shared';

export interface StationChoice {
  block: Block;
  level: Level;
  mode: Mode;
}

export const BLOCK_LABEL: Record<Block, string> = { urology: 'Urology', emergency: 'Emergency care' };
export const BLOCK_DESCRIPTION: Record<Block, string> = {
  emergency: 'Acute presentations in the emergency department',
  urology: 'Presentations in the urology outpatient clinic',
};
export const LEVEL_LABEL: Record<Level, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
export const MODE_LABEL: Record<Mode, string> = { practice: 'Practice', test: 'Test' };

export const stationLine = ({ block, level, mode }: StationChoice): string => `${BLOCK_LABEL[block]} · ${LEVEL_LABEL[level]} · ${MODE_LABEL[mode]}`;

/** Shortcut label for the platform: the modifier is Alt (⌥ on a Mac), because ⌘ and Ctrl combinations belong to the browser. */
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);
export const shortcut = (key: string): string => (isMac ? `⌥${key}` : `Alt+${key}`);
