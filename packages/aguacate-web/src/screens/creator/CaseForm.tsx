import { useMemo, useState } from 'react';

import { ApiError } from '@/app/api';
import { Field } from '@/components/Field';
import { Icon } from '@/components/Icon';
import { Segmented } from '@/components/Segmented';
import { BLOCK_LABEL } from '@/lib/labels';

import {
  CaseDraftRequestSchema,
  CaseDraftSchema,
  type CaseDraft,
  type CaseDraftResponse,
  type CreatorBoard,
  type DisclosureTier,
  type Eligibility,
} from '@aguacate/shared';

import { linesOf, Modal } from './Modal';
import { eligibilityLabel } from './nodes';

type Who = 'any' | 'female' | 'male';
type Level = '1' | '2' | '3';

const TIER_LABEL: Record<DisclosureTier, string> = {
  volunteer: 'Says it unasked',
  on_ask: 'When asked',
  on_rapport: 'Needs trust',
  never_unless_specific: 'Exact question only',
};

const ageOf = (text: string) => (text === '' ? null : Number(text));
const digits = (text: string) => text.replace(/\D/g, '').slice(0, 3);

const errorText = (err: unknown) => {
  if (err instanceof ApiError) {
    try {
      return (JSON.parse(err.message) as { error?: string }).error ?? err.message;
    } catch {
      return err.message;
    }
  }
  return err instanceof Error ? err.message : String(err);
};

export interface CaseFormProps {
  board: CreatorBoard;
  draft: (request: { diagnosisId: string; brief: string; difficulty: 1 | 2 | 3; eligibility: Eligibility }) => Promise<CaseDraftResponse>;
  onSave: (draft: CaseDraft) => Promise<void>;
  onClose: () => void;
}

/** Two steps: the teacher gives the essentials, the model drafts the rest, the teacher accepts or edits each part. */
export const CaseForm = ({ board, draft, onSave, onClose }: CaseFormProps) => {
  const [diagnosisId, setDiagnosisId] = useState(board.diagnoses[0]?.id ?? '');
  const [who, setWho] = useState<Who>('any');
  const [minAge, setMinAge] = useState('18');
  const [maxAge, setMaxAge] = useState('');
  const [level, setLevel] = useState<Level>('2');
  const [brief, setBrief] = useState('');
  const [result, setResult] = useState<CaseDraft | null>(null);
  const [suggested, setSuggested] = useState<Eligibility | null>(null);
  const [keepFacts, setKeepFacts] = useState<boolean[]>([]);
  const [keepCues, setKeepCues] = useState<boolean[]>([]);
  const [keys, setKeys] = useState<{ facts: string[]; cues: string[] }>({ facts: [], cues: [] });
  const [busy, setBusy] = useState<false | string>(false);
  const [error, setError] = useState<string | null>(null);

  const eligibility: Eligibility = { sexes: who === 'any' ? ['female', 'male'] : [who], minAge: ageOf(minAge), maxAge: ageOf(maxAge) };
  const grouped = useMemo(
    () =>
      (['urology', 'emergency'] as const).map((block) => ({
        block,
        items: board.diagnoses.filter((d) => d.block === block).sort((a, b) => a.name.localeCompare(b.name)),
      })),
    [board.diagnoses],
  );

  const requestDraft = async () => {
    const parsed = CaseDraftRequestSchema.safeParse({ diagnosisId, brief, difficulty: Number(level), eligibility });
    if (!parsed.success) {
      setError(
        parsed.error.issues
          .map((i) => (i.path[0] === 'brief' ? 'Write at least a sentence in the brief.' : `${i.path.join('.')}: ${i.message}`))
          .join(' · '),
      );
      return;
    }
    setError(null);
    setBusy('Drafting…');
    try {
      const { draft: next, suggestedEligibility } = await draft(parsed.data);
      setResult(next);
      setSuggested(suggestedEligibility);
      setKeepFacts(next.facts.map(() => true));
      setKeepCues(next.emotionalCues.map(() => true));
      setKeys({ facts: next.facts.map(() => crypto.randomUUID()), cues: next.emotionalCues.map(() => crypto.randomUUID()) });
    } catch (err) {
      setError(errorText(err));
    }
    setBusy(false);
  };

  const applySuggestion = (next: Eligibility) => {
    setWho(next.sexes.length === 2 ? 'any' : (next.sexes[0] ?? 'any'));
    setMinAge(next.minAge === null ? '' : String(next.minAge));
    setMaxAge(next.maxAge === null ? '' : String(next.maxAge));
    setResult((r) => (r ? { ...r, eligibility: next } : r));
  };

  const edit = (patch: Partial<CaseDraft>) => setResult((r) => (r ? { ...r, ...patch } : r));
  const editFact = (index: number, patch: Partial<CaseDraft['facts'][number]>) =>
    setResult((r) => (r ? { ...r, facts: r.facts.map((f, i) => (i === index ? { ...f, ...patch } : f)) } : r));
  const editCue = (index: number, patch: Partial<CaseDraft['emotionalCues'][number]>) =>
    setResult((r) => (r ? { ...r, emotionalCues: r.emotionalCues.map((c, i) => (i === index ? { ...c, ...patch } : c)) } : r));

  const save = async () => {
    if (!result) {
      return;
    }
    const parsed = CaseDraftSchema.safeParse({
      ...result,
      facts: result.facts.filter((_, i) => keepFacts[i]),
      emotionalCues: result.emotionalCues.filter((_, i) => keepCues[i]),
    });
    if (!parsed.success) {
      setError(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(' · '));
      return;
    }
    setBusy('Saving…');
    try {
      await onSave(parsed.data);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  const errorLine = error && (
    <p className='creator-error' role='alert'>
      {error}
    </p>
  );

  if (!result) {
    return (
      <Modal title='New case' submitLabel='Draft with AI' busy={busy} onSubmit={() => void requestDraft()} onClose={onClose}>
        <Field id='k-diagnosis' label='Diagnosis' hint='From the reviewed catalogue. Its clinical features become the proposed facts.'>
          <span className='select-wrap'>
            <select
              id='k-diagnosis'
              className='input'
              aria-labelledby='k-diagnosis-label'
              aria-describedby='k-diagnosis-hint'
              value={diagnosisId}
              onChange={(e) => setDiagnosisId(e.target.value)}>
              {grouped.map(({ block, items }) => (
                <optgroup key={block} label={BLOCK_LABEL[block]}>
                  {items.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <Icon name='chevDown' size='sm' />
          </span>
        </Field>
        <Field id='k-who' label='Who can have it' hint='Demographics outside these limits cannot be linked to the case.'>
          <Segmented
            name='who'
            label='Who can have it'
            describedBy='k-who-hint'
            value={who}
            onChange={setWho}
            options={[
              { value: 'any', label: 'Any sex' },
              { value: 'female', label: 'Female only' },
              { value: 'male', label: 'Male only' },
            ]}
          />
          <span className='creator-ages'>
            <label>
              From
              <input
                className='input creator-input--short'
                inputMode='numeric'
                value={minAge}
                onChange={(e) => setMinAge(digits(e.target.value))}
                placeholder='any'
              />
            </label>
            <label>
              to
              <input
                className='input creator-input--short'
                inputMode='numeric'
                value={maxAge}
                onChange={(e) => setMaxAge(digits(e.target.value))}
                placeholder='any'
              />
            </label>
            years
          </span>
        </Field>
        <Field id='k-level' label='Difficulty'>
          <Segmented
            name='case-level'
            label='Difficulty'
            value={level}
            onChange={setLevel}
            options={[
              { value: '1', label: 'Classic' },
              { value: '2', label: 'Some noise' },
              { value: '3', label: 'Atypical' },
            ]}
          />
        </Field>
        <Field
          id='k-brief'
          label='Brief'
          hint='The essentials in your words: course, key findings, worries, a red herring. The model drafts the rest, and you check every part.'>
          <textarea
            id='k-brief'
            className='input creator-textarea'
            aria-labelledby='k-brief-label'
            aria-describedby='k-brief-hint'
            rows={5}
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder='e.g. Long-haul flight 3 days ago, left calf swollen since yesterday, on the pill, worried about missing a work trip.'
          />
        </Field>
        {busy && <p className='creator-busy'>The model is drafting the case. This takes up to a minute.</p>}
        {errorLine}
      </Modal>
    );
  }

  return (
    <Modal
      title='Review the draft'
      submitLabel='Save case'
      busy={busy}
      wide
      secondary={{ label: 'Back', onClick: () => setResult(null) }}
      onSubmit={() => void save()}
      onClose={onClose}>
      <p className='creator-review__note'>
        <Icon name='sparkle' size='sm' />
        Drafted by AI. Untick what does not apply and correct the wording. The patient never lies, so every fact must be true for this case.
      </p>
      <Field id='r-who' label='Who can have it'>
        <p className='creator-review__who'>
          <span>{eligibilityLabel(result.eligibility)}</span>
          {suggested && eligibilityLabel(suggested) !== eligibilityLabel(result.eligibility) && (
            <span className='creator-suggest'>
              <Icon name='sparkle' size='xs' />
              AI suggests {eligibilityLabel(suggested)}
              <button type='button' className='btn creator-suggest__apply' onClick={() => applySuggestion(suggested)}>
                Apply
              </button>
            </span>
          )}
        </p>
      </Field>
      <Field id='r-title' label='Title'>
        <input
          id='r-title'
          className='input'
          aria-labelledby='r-title-label'
          value={result.title}
          onChange={(e) => edit({ title: e.target.value })}
        />
      </Field>
      <Field id='r-story' label='Backstory' hint='No name, age or job: the demographic adds those.'>
        <textarea
          id='r-story'
          className='input creator-textarea'
          aria-labelledby='r-story-label'
          rows={4}
          value={result.backstory}
          onChange={(e) => edit({ backstory: e.target.value })}
        />
      </Field>
      <Field id='r-opening' label='Opening line'>
        <input
          id='r-opening'
          className='input'
          aria-labelledby='r-opening-label'
          value={result.openingLine}
          onChange={(e) => edit({ openingLine: e.target.value })}
        />
      </Field>

      <section className='creator-review__group' aria-labelledby='r-facts'>
        <h3 id='r-facts' className='creator-review__title'>
          Facts{' '}
          <span>
            {keepFacts.filter(Boolean).length} of {result.facts.length}
          </span>
        </h3>
        <ul className='creator-review__list'>
          {result.facts.map((fact, i) => (
            <li key={keys.facts[i]} className={`creator-fact ${keepFacts[i] ? '' : 'is-off'}`}>
              <input
                type='checkbox'
                aria-label={`Keep fact: ${fact.topic}`}
                checked={keepFacts[i] ?? false}
                onChange={(e) => setKeepFacts((k) => k.map((v, j) => (j === i ? e.target.checked : v)))}
              />
              <div className='creator-fact__body'>
                <div className='creator-fact__meta'>
                  <span className='creator-chip'>{fact.category}</span>
                  <strong>{fact.topic}</strong>
                  {!fact.present && <span className='creator-chip creator-chip--neg'>absent</span>}
                  {fact.redFlag && <span className='creator-chip creator-chip--flag'>red flag</span>}
                  {fact.featureId && <span className='creator-chip'>catalogue</span>}
                  <span className='select-wrap creator-fact__tier'>
                    <select
                      className='input'
                      aria-label='When the patient tells it'
                      value={fact.tier}
                      onChange={(e) => editFact(i, { tier: e.target.value as DisclosureTier })}>
                      {(Object.keys(TIER_LABEL) as DisclosureTier[]).map((t) => (
                        <option key={t} value={t}>
                          {TIER_LABEL[t]}
                        </option>
                      ))}
                    </select>
                    <Icon name='chevDown' size='xs' />
                  </span>
                </div>
                <textarea
                  className='input creator-textarea'
                  aria-label={`Fact: ${fact.topic}`}
                  rows={2}
                  value={fact.content}
                  onChange={(e) => editFact(i, { content: e.target.value })}
                />
                {fact.vagueAnswer !== null && fact.vagueAnswer !== undefined && (
                  <input
                    className='input creator-fact__vague'
                    aria-label='Vague first answer'
                    value={fact.vagueAnswer}
                    onChange={(e) => editFact(i, { vagueAnswer: e.target.value || null })}
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className='creator-review__group' aria-labelledby='r-cues'>
        <h3 id='r-cues' className='creator-review__title'>
          Emotional cues{' '}
          <span>
            {keepCues.filter(Boolean).length} of {result.emotionalCues.length}
          </span>
        </h3>
        <ul className='creator-review__list'>
          {result.emotionalCues.map((cue, i) => (
            <li key={keys.cues[i]} className={`creator-fact ${keepCues[i] ? '' : 'is-off'}`}>
              <input
                type='checkbox'
                aria-label='Keep this cue'
                checked={keepCues[i] ?? false}
                onChange={(e) => setKeepCues((k) => k.map((v, j) => (j === i ? e.target.checked : v)))}
              />
              <div className='creator-fact__body'>
                <input
                  className='input'
                  aria-label='What the patient says'
                  value={cue.statement}
                  onChange={(e) => editCue(i, { statement: e.target.value })}
                />
                <input
                  className='input creator-fact__vague'
                  aria-label='Expected response'
                  value={cue.expectedResponse}
                  onChange={(e) => editCue(i, { expectedResponse: e.target.value })}
                />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <Field id='r-questions' label='Patient questions' hint='One per line.'>
        <textarea
          id='r-questions'
          className='input creator-textarea'
          aria-labelledby='r-questions-label'
          rows={3}
          value={result.challengeQuestions.join('\n')}
          onChange={(e) => edit({ challengeQuestions: e.target.value.split('\n') })}
          onBlur={(e) => edit({ challengeQuestions: linesOf(e.target.value) })}
        />
      </Field>
      <Field id='r-hints' label='Hints' hint='Practice mode only. One per line.'>
        <textarea
          id='r-hints'
          className='input creator-textarea'
          aria-labelledby='r-hints-label'
          rows={3}
          value={result.hints.join('\n')}
          onChange={(e) => edit({ hints: e.target.value.split('\n') })}
          onBlur={(e) => edit({ hints: linesOf(e.target.value) })}
        />
      </Field>
      {errorLine}
    </Modal>
  );
};
