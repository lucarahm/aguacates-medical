import { useState } from 'react';

import { Field } from '@/components/Field';
import { Segmented } from '@/components/Segmented';

import { NewMaskSchema, type EmotionalState, type NewMask, type Verbosity } from '@aguacate/shared';

import { linesOf, Modal } from './Modal';

type Level = '1' | '2' | '3';

const START: Record<Level, EmotionalState> = {
  '1': { anxiety: 3, trust: 6, frustration: 1, understanding: 5 },
  '2': { anxiety: 5, trust: 4, frustration: 3, understanding: 4 },
  '3': { anxiety: 7, trust: 2, frustration: 5, understanding: 3 },
};
const RAPPORT: Record<Level, number> = { '1': 4, '2': 6, '3': 7 };
const DIMENSIONS: (keyof EmotionalState)[] = ['anxiety', 'trust', 'frustration', 'understanding'];

export interface MaskFormProps {
  onSave: (mask: NewMask) => Promise<void>;
  onClose: () => void;
}

export const MaskForm = ({ onSave, onClose }: MaskFormProps) => {
  const [name, setName] = useState('');
  const [level, setLevel] = useState<Level>('2');
  const [tone, setTone] = useState('');
  const [pace, setPace] = useState('');
  const [verbosity, setVerbosity] = useState<Verbosity>('normal');
  const [quirks, setQuirks] = useState('');
  const [fears, setFears] = useState('');
  const [start, setStart] = useState<EmotionalState>(START['2']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickLevel = (next: Level) => {
    setLevel(next);
    setStart(START[next]);
  };

  const submit = async () => {
    const parsed = NewMaskSchema.safeParse({
      name,
      difficulty: Number(level),
      tone,
      pace,
      verbosity,
      quirks: linesOf(quirks),
      fears: linesOf(fears),
      startState: start,
      anxietySensitivity: 1,
      trustSensitivity: 1,
      frustrationSensitivity: 1,
      understandingSensitivity: 1,
      rapportThreshold: RAPPORT[level],
    });
    if (!parsed.success) {
      setError(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(' · '));
      return;
    }
    setBusy(true);
    try {
      await onSave(parsed.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  return (
    <Modal title='New personality' submitLabel='Add personality' busy={busy} onSubmit={submit} onClose={onClose}>
      <Field id='m-name' label='Name'>
        <input
          id='m-name'
          className='input'
          aria-labelledby='m-name-label'
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder='e.g. Chatty optimist'
        />
      </Field>
      <Field id='m-level' label='Difficulty' hint='Sets the start state and how much trust the patient needs before sensitive facts.'>
        <Segmented
          name='level'
          label='Difficulty'
          describedBy='m-level-hint'
          value={level}
          onChange={pickLevel}
          options={[
            { value: '1', label: 'Cooperative' },
            { value: '2', label: 'Guarded' },
            { value: '3', label: 'Difficult' },
          ]}
        />
      </Field>
      <Field id='m-tone' label='Tone'>
        <input
          id='m-tone'
          className='input'
          aria-labelledby='m-tone-label'
          value={tone}
          onChange={(e) => setTone(e.target.value)}
          placeholder='e.g. warm, a little nervous'
        />
      </Field>
      <Field id='m-pace' label='Pace'>
        <input
          id='m-pace'
          className='input'
          aria-labelledby='m-pace-label'
          value={pace}
          onChange={(e) => setPace(e.target.value)}
          placeholder='e.g. quick, jumps between topics'
        />
      </Field>
      <Field id='m-verbosity' label='Answers'>
        <Segmented
          name='verbosity'
          label='Answers'
          value={verbosity}
          onChange={setVerbosity}
          options={[
            { value: 'terse', label: 'Short' },
            { value: 'normal', label: 'Normal' },
            { value: 'verbose', label: 'Long' },
          ]}
        />
      </Field>
      <Field id='m-quirks' label='Habits' hint='One per line, for example "apologises a lot".'>
        <textarea
          id='m-quirks'
          className='input creator-textarea'
          aria-labelledby='m-quirks-label'
          rows={3}
          value={quirks}
          onChange={(e) => setQuirks(e.target.value)}
        />
      </Field>
      <Field id='m-fears' label='Fears' hint='One per line. Style only: the grader never uses them.'>
        <textarea
          id='m-fears'
          className='input creator-textarea'
          aria-labelledby='m-fears-label'
          rows={2}
          value={fears}
          onChange={(e) => setFears(e.target.value)}
        />
      </Field>
      <details className='start-options'>
        <summary className='start-options__summary'>
          <span className='start-field__label'>Start state</span>
          <span className='start-options__values'>{DIMENSIONS.map((d) => `${d} ${start[d]}`).join(' · ')}</span>
        </summary>
        <div className='start-options__body creator-sliders'>
          {DIMENSIONS.map((d) => (
            <label key={d} className='creator-slider'>
              <span>{d}</span>
              <input
                type='range'
                min={0}
                max={10}
                step={1}
                value={start[d]}
                onChange={(e) => setStart((s) => ({ ...s, [d]: Number(e.target.value) }))}
              />
              <output>{start[d]}</output>
            </label>
          ))}
        </div>
      </details>
      {error && (
        <p className='creator-error' role='alert'>
          {error}
        </p>
      )}
    </Modal>
  );
};
