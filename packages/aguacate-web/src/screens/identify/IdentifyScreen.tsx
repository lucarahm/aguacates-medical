import { useEffect, useRef, useState, type FormEvent } from 'react';

import { Icon } from '@/components/Icon';
import { Logo } from '@/components/Logo';
import { formatBirthDate, isValidBirthDate } from '@/lib/student';

import './identify.css';

export interface IdentifyScreenProps {
  onIdentify: (displayName: string, birthDate: string) => Promise<unknown>;
}

const DEMO_VIDEO_URL = 'https://www.youtube.com/watch?v=y6BwE1tskKk';

type ErrorField = 'name' | 'date' | 'failed' | null;

const ERROR_TEXT = {
  name: 'Enter your name.',
  date: 'Enter your birth date as dd-mm-yyyy, for example 07-03-2001.',
  failed: 'Sign-in failed. Check the connection and try again.',
} as const;

export const IdentifyScreen = ({ onIdentify }: IdentifyScreenProps) => {
  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [error, setError] = useState<ErrorField>(null);
  const [leaving, setLeaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);

  useEffect(() => nameRef.current?.focus(), []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError('name');
      nameRef.current?.focus();
      return;
    }
    if (!isValidBirthDate(birthDate)) {
      setError('date');
      dateRef.current?.focus();
      return;
    }
    setError(null);
    setLeaving(true);
    window.setTimeout(() => {
      onIdentify(name, birthDate).catch(() => {
        setLeaving(false);
        setError('failed');
      });
    }, 260);
  };

  return (
    <div className='screen identify'>
      <div className='identify__stage' aria-hidden='true'>
        <img className='identify__scene' src='/scene/queue.webp' alt='' />
      </div>

      <main className={`identify__panel glass ${leaving ? 'is-leaving' : ''}`} aria-labelledby='identify-title'>
        <div className='brand'>
          <Logo className='brand__logo' label='Aguacate Medical logo' />
          <p className='brand__team'>
            Aguacate
            <br />
            Medical
          </p>
        </div>

        <div className='identify__intro'>
          <h1 id='identify-title'>CATE AI</h1>
          <p className='identify__expansion'>Clinical Anamnesis Training Environment</p>
          <p>
            Take a focused history from a virtual patient, by voice. The patient answers like a trained actor and tells you a fact only when you ask
            the right question.
          </p>
          <p className='identify__more'>After each session, you see what you covered, what you missed and the lines that made the difference.</p>
          <a className='identify__video' href={DEMO_VIDEO_URL} target='_blank' rel='noreferrer'>
            Watch the demo video
            <Icon name='arrowRight' size='sm' />
          </a>
        </div>

        <form className='identify__form' noValidate onSubmit={submit}>
          <label className='field'>
            <span className='label'>Name</span>
            <input
              ref={nameRef}
              className='input'
              name='name'
              autoComplete='name'
              placeholder='Alex Meier'
              value={name}
              aria-invalid={error === 'name'}
              aria-describedby={error === 'name' ? 'identify-error' : undefined}
              onChange={(event) => {
                setName(event.target.value);
                if (error === 'name') {
                  setError(null);
                }
              }}
            />
          </label>
          <label className='field'>
            <span className='label'>Birth date</span>
            <input
              ref={dateRef}
              className='input identify__date'
              name='birthDate'
              inputMode='numeric'
              autoComplete='bday'
              placeholder='dd-mm-yyyy'
              maxLength={10}
              value={birthDate}
              aria-invalid={error === 'date'}
              aria-describedby={error === 'date' ? 'identify-error' : 'identify-date-hint'}
              onChange={(event) => {
                setBirthDate(formatBirthDate(event.target.value));
                if (error === 'date') {
                  setError(null);
                }
              }}
            />
            <span className='hint-text' id='identify-date-hint'>
              Your name and birth date find your history again.
            </span>
          </label>
          {error && (
            <p className='error-text' id='identify-error' role='alert'>
              {ERROR_TEXT[error]}
            </p>
          )}
          <button className='btn btn--primary btn--wide identify__submit' type='submit'>
            Continue
            <Icon name='arrowRight' size='sm' />
          </button>
        </form>

        <p className='identify__foot'>Built by Aguacate for the Avelios Medical challenge at hackaTUM 2026.</p>
      </main>
    </div>
  );
};
