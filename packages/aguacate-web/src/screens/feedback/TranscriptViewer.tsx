import { useMemo, useState } from 'react';

import { Segmented } from '@/components/Segmented';

import type { StudentFeedback, TranscriptEntry } from '@aguacate/shared';

import { DOMAIN_LABELS } from './format';
import { Stamp, turnId } from './Stamp';

import type { FeedbackFact } from './types';

type Kind = 'good' | 'bad' | 'note';

interface Note {
  kind: Kind;
  label: string;
  text: string;
}

const TONE_LABELS = {
  empathic: 'Empathic',
  neutral: 'Neutral',
  rushed: 'Rushed',
  dismissive: 'Dismissive',
  premature_reassurance: 'Reassured too early',
  jargon: 'Unexplained jargon',
} as const;

/** The feedback that belongs to each line of the transcript, keyed by the time of the line. */
const notesByTurn = (feedback: StudentFeedback, facts: FeedbackFact[] | undefined): Map<number, Note[]> => {
  const notes = new Map<number, Note[]>();
  const add = (at: number | null, note: Note) => {
    if (at === null) {
      return;
    }
    notes.set(at, [...(notes.get(at) ?? []), note]);
  };

  for (const f of feedback.findings) {
    if (f.at === null || f.quote === null) {
      continue;
    }
    const topic = f.factId ? facts?.find((x) => x.id === f.factId)?.topic : undefined;
    add(f.at, { kind: f.elicited ? 'good' : 'bad', label: topic ?? (f.cueId ? 'Emotional cue' : 'Consultation'), text: f.reasoning });
  }
  for (const t of feedback.tones) {
    if (t.tone !== 'neutral') {
      add(t.at, { kind: t.tone === 'empathic' ? 'good' : 'bad', label: TONE_LABELS[t.tone], text: 'How this line came across.' });
    }
  }
  for (const h of feedback.hints) {
    add(h.at, { kind: 'note', label: `Hint, ${DOMAIN_LABELS[h.domain].toLowerCase()}`, text: h.advice });
  }
  for (const p of feedback.patientConsistency) {
    add(p.at, { kind: 'note', label: 'Patient slip', text: 'The patient contradicted the case here. It is not counted against you.' });
  }
  return notes;
};

const KIND_ORDER: Kind[] = ['bad', 'good', 'note'];

/** The whole consultation, with the feedback shown on the lines it refers to. Every timestamp elsewhere on the page jumps here. */
export const TranscriptViewer = ({
  transcript,
  feedback,
  facts,
}: {
  transcript: TranscriptEntry[];
  feedback: StudentFeedback;
  facts?: FeedbackFact[];
}) => {
  const [view, setView] = useState<'all' | 'feedback'>('all');
  const notes = useMemo(() => notesByTurn(feedback, facts), [feedback, facts]);
  const turns = transcript.toSorted((a, b) => a.at - b.at);
  const shown = view === 'all' ? turns : turns.filter((t) => notes.has(t.at));

  return (
    <div className='feedback-transcript'>
      <div className='feedback-transcript__bar'>
        <Segmented
          name='transcript-view'
          label='Which lines to show'
          value={view}
          options={[
            { value: 'all', label: `All lines (${turns.length})` },
            { value: 'feedback', label: `With feedback (${turns.filter((t) => notes.has(t.at)).length})` },
          ]}
          onChange={setView}
        />
        <ul className='feedback-transcript__key' aria-label='Key'>
          <li data-kind='good'>Went well</li>
          <li data-kind='bad'>Work on</li>
          <li data-kind='note'>Note</li>
        </ul>
      </div>
      <ol className='feedback-transcript__list'>
        {shown.map((turn) => {
          const turnNotes = notes.get(turn.at) ?? [];
          const kind = KIND_ORDER.find((k) => turnNotes.some((n) => n.kind === k));
          return (
            <li key={`${turn.at}-${turn.speaker}`} id={turnId(turn.at)} className='feedback-turn' data-speaker={turn.speaker} data-kind={kind}>
              <Stamp at={turn.at} plain />
              <div className='feedback-turn__body'>
                <p className='feedback-turn__text'>
                  <span className='feedback-turn__who'>{turn.speaker === 'student' ? 'You' : 'Patient'}</span>
                  {turn.text}
                </p>
                {turnNotes.map((n) => (
                  <p key={`${n.label}-${n.text}`} className='feedback-turn__note' data-kind={n.kind}>
                    <b>{n.label}</b> {n.text}
                  </p>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
};
