import type { Session, TranscriptEntry } from '@aguacate/shared';

import type { GradeLabels } from './labels';

type Speaker = TranscriptEntry['speaker'];

const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/[‘’“”"']/g, '')
    .replace(/[.,!?;:]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Finds the transcript line a quote comes from. Prefers the line at the given time; otherwise the first line that contains the quote.
 * Returns null when the quote appears nowhere, which means the model invented it.
 */
const locate = (transcript: TranscriptEntry[], quote: string, at: number | null, speaker?: Speaker): TranscriptEntry | null => {
  const needle = normalize(quote);
  if (!needle) {
    return null;
  }
  const candidates = transcript.filter((t) => (!speaker || t.speaker === speaker) && normalize(t.text).includes(needle));
  return candidates.find((t) => t.at === at) ?? candidates[0] ?? null;
};

export interface QuoteCheck {
  labels: GradeLabels;
  /** Admin and debug only: what was repaired or dropped. */
  notes: string[];
}

/**
 * Every quote must exist in the transcript. A quote with a wrong time gets the right time. A quote that does not exist is removed:
 * from a finding only the quote goes, a tone or a patient consistency flag without a real line goes entirely.
 */
export const verifyQuotes = (labels: GradeLabels, session: Pick<Session, 'transcript'>): QuoteCheck => {
  const { transcript } = session;
  const notes: string[] = [];

  const evidence = <T extends { at: number | null; quote: string | null }>(kind: string, item: T): T => {
    if (item.quote === null) {
      return item;
    }
    const line = locate(transcript, item.quote, item.at);
    if (!line) {
      notes.push(`${kind}: quote not in the transcript, removed: "${item.quote}"`);
      return { ...item, quote: null, at: null };
    }
    if (line.at !== item.at) {
      notes.push(`${kind}: time corrected from ${item.at} to ${line.at}`);
    }
    return { ...item, at: line.at };
  };

  const tones = labels.tones.flatMap((t) => {
    const line = locate(transcript, t.quote, t.at, 'student');
    if (!line) {
      notes.push(`tone: not a student line, dropped: "${t.quote}"`);
      return [];
    }
    return [{ ...t, at: line.at }];
  });

  const consistency = labels.consistency.flatMap((c) => {
    const line = locate(transcript, c.quote, c.at, 'patient');
    if (!line) {
      notes.push(`consistency: not a patient line, flag dropped: "${c.quote}"`);
      return [];
    }
    return [{ ...c, at: line.at }];
  });

  return {
    labels: {
      ...labels,
      facts: labels.facts.map((f) => evidence('fact', f)),
      cues: labels.cues.map((c) => evidence('cue', c)),
      communication: labels.communication.map((c) => evidence('communication', c)),
      tones,
      consistency,
    },
    notes,
  };
};
