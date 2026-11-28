import { useState } from 'react';

import { Field } from '@/components/Field';
import { Segmented } from '@/components/Segmented';
import { VOICE_LABEL } from '@/lib/labels';

import { NewDemographicSchema, VOICES, type NewDemographic, type Sex, type Voice } from '@aguacate/shared';

import { Modal } from './Modal';

type VoiceChoice = Voice | 'auto';

export interface DemographicFormProps {
  onSave: (demographic: NewDemographic) => Promise<void>;
  onClose: () => void;
}

export const DemographicForm = ({ onSave, onClose }: DemographicFormProps) => {
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [sex, setSex] = useState<Sex>('female');
  const [job, setJob] = useState('');
  const [country, setCountry] = useState('DE');
  const [voice, setVoice] = useState<VoiceChoice>('auto');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const parsed = NewDemographicSchema.safeParse({ name, age: Number(age), sex, job, country, voice: voice === 'auto' ? null : voice });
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
    <Modal title='New demographic' submitLabel='Add demographic' busy={busy} onSubmit={submit} onClose={onClose}>
      <Field id='d-name' label='Name'>
        <input
          id='d-name'
          className='input'
          aria-labelledby='d-name-label'
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder='Full name'
        />
      </Field>
      <Field id='d-age' label='Age'>
        <input
          id='d-age'
          className='input creator-input--short'
          aria-labelledby='d-age-label'
          inputMode='numeric'
          value={age}
          onChange={(e) => setAge(e.target.value.replace(/\D/g, '').slice(0, 3))}
          placeholder='Years'
        />
      </Field>
      <Field id='d-sex' label='Sex' hint='Cases can be limited to one sex, for example a testicular lump.'>
        <Segmented
          name='sex'
          label='Sex'
          describedBy='d-sex-hint'
          value={sex}
          onChange={setSex}
          options={[
            { value: 'female', label: 'Female' },
            { value: 'male', label: 'Male' },
          ]}
        />
      </Field>
      <Field id='d-job' label='Job'>
        <input
          id='d-job'
          className='input'
          aria-labelledby='d-job-label'
          value={job}
          onChange={(e) => setJob(e.target.value)}
          placeholder='e.g. primary school teacher'
        />
      </Field>
      <Field id='d-country' label='Country' hint='ISO code, for dialect and phrasing. The patient speaks English.'>
        <input
          id='d-country'
          className='input creator-input--short'
          aria-labelledby='d-country-label'
          aria-describedby='d-country-hint'
          value={country}
          onChange={(e) =>
            setCountry(
              e.target.value
                .replace(/[^a-z]/gi, '')
                .toUpperCase()
                .slice(0, 2),
            )
          }
        />
      </Field>
      <Field id='d-voice' label='Voice' hint='Auto picks a voice that fits the sex.'>
        <select
          className='input'
          aria-labelledby='d-voice-label'
          aria-describedby='d-voice-hint'
          value={voice}
          onChange={(e) => setVoice(e.target.value as VoiceChoice)}>
          <option value='auto'>Auto</option>
          {VOICES.map((v) => (
            <option key={v} value={v}>
              {VOICE_LABEL[v]}
            </option>
          ))}
        </select>
      </Field>
      {error && (
        <p className='creator-error' role='alert'>
          {error}
        </p>
      )}
    </Modal>
  );
};
