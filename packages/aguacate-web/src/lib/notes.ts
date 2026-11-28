/** One line from the notetaker in the live session. The report screen shows the same list. */
export interface NoteEntry {
  id: number;
  /** Seconds since the consultation started. */
  at: number;
  text: string;
}

export const noteStamp = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
