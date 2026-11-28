import { useMemo, useState, type ReactNode } from 'react';
import { z } from 'zod';

import { ApiError, postJson } from '@/app/api';
import { navigate } from '@/app/router';
import { Icon } from '@/components/Icon';
import { Segmented } from '@/components/Segmented';

import { bandForScore, type Block } from '@aguacate/shared';

import { FeedbackPage } from '../FeedbackScreen';
import { BAND_LABELS } from '../format';
import { buildState, DEFAULT_SCENARIO, overallOf, PRESETS, SKILLS, type Scenario } from './scenario';

import './lab.css';

const LabSessionSchema = z.object({ sessionId: z.string(), caseTitle: z.string(), grader: z.enum(['scripted', 'live']) });

interface Performance {
  block: Block;
  factsAsked: number;
  redFlags: boolean;
  cues: 'none' | 'partial' | 'good';
  communication: '0' | '1' | '2';
  report: 'match' | 'related' | 'wrong' | 'missing';
  patientSlip: boolean;
  grader: 'scripted' | 'live';
}

const DEFAULT_PERFORMANCE: Performance = {
  block: 'emergency',
  factsAsked: 70,
  redFlags: false,
  cues: 'partial',
  communication: '1',
  report: 'related',
  patientSlip: false,
  grader: 'scripted',
};

const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <div className='lab-field'>
    <span className='lab-field__label'>{label}</span>
    {children}
    {hint && <span className='lab-field__hint'>{hint}</span>}
  </div>
);

const Slider = ({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = '',
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (v: number) => void;
}) => (
  <label className='lab-slider'>
    <span>{label}</span>
    <input type='range' min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    <output>
      {value}
      {suffix}
    </output>
  </label>
);

const Toggle = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) => (
  <label className='lab-toggle'>
    <input type='checkbox' checked={checked} onChange={(e) => onChange(e.target.checked)} />
    <span>{label}</span>
  </label>
);

const Select = <T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) => (
  <select className='lab-select' aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)}>
    {options.map((o) => (
      <option key={o.value} value={o.value}>
        {o.label}
      </option>
    ))}
  </select>
);

const PreviewSetup = ({ scenario, onChange }: { scenario: Scenario; onChange: (s: Scenario) => void }) => {
  const set = <K extends keyof Scenario>(key: K, value: Scenario[K]) => onChange({ ...scenario, [key]: value });
  const overall = overallOf(scenario);

  return (
    <>
      <Field label='Preset'>
        <Select
          label='Preset'
          value={PRESETS.find((p) => p.scenario === scenario)?.id ?? 'custom'}
          options={[...PRESETS.map((p) => ({ value: p.id, label: p.label })), { value: 'custom', label: 'Custom' }]}
          onChange={(id) => {
            const preset = PRESETS.find((p) => p.id === id);
            if (preset) {
              onChange(preset.scenario);
            }
          }}
        />
      </Field>
      <Field label='Page state'>
        <Segmented
          name='lab-state'
          label='Page state'
          value={scenario.state}
          options={[
            { value: 'ready', label: 'Ready' },
            { value: 'grading', label: 'Grading' },
            { value: 'failed', label: 'Failed' },
          ]}
          onChange={(v) => set('state', v)}
        />
      </Field>
      {scenario.state === 'failed' && (
        <Field label='Failure'>
          <Select
            label='Failure'
            value={scenario.failReason}
            options={[
              { value: 'grading_failed', label: 'Grading failed' },
              { value: 'not_finished', label: 'Session not finished' },
              { value: 'not_found', label: 'Session not found' },
              { value: 'unreachable', label: 'Server unreachable' },
            ]}
            onChange={(v) => set('failReason', v)}
          />
        </Field>
      )}
      <Field
        label='Scores'
        hint={`Overall ${overall}, ${BAND_LABELS[bandForScore(overall)].toLowerCase()}${scenario.overall === null ? ', from the rubric weights' : ''}`}>
        {SKILLS.map(({ key, label }) => (
          <Slider
            key={key}
            label={label}
            value={scenario.scores[key]}
            min={0}
            max={10}
            onChange={(v) => set('scores', { ...scenario.scores, [key]: v })}
          />
        ))}
        <Toggle label='Set the overall score by hand' checked={scenario.overall !== null} onChange={(on) => set('overall', on ? overall : null)} />
        {scenario.overall !== null && <Slider label='Overall' value={scenario.overall} min={0} max={10} onChange={(v) => set('overall', v)} />}
      </Field>
      <Field label='History'>
        <Slider label='Facts asked' value={scenario.factsAsked} min={0} max={5} suffix=' of 5' onChange={(v) => set('factsAsked', v)} />
        <Slider
          label='Red flags asked'
          value={scenario.redFlagsAsked}
          min={0}
          max={2}
          suffix=' of 2'
          onChange={(v) => set('redFlagsAsked', v as 0 | 1 | 2)}
        />
        <Toggle label='Patient wrongly denies a red flag' checked={scenario.patientSlip} onChange={(v) => set('patientSlip', v)} />
      </Field>
      <Field label='Written feedback'>
        <Toggle label='Teacher feedback' checked={scenario.teacherFeedback} onChange={(v) => set('teacherFeedback', v)} />
        <Slider label='Hints' value={scenario.hints} min={0} max={5} onChange={(v) => set('hints', v)} />
      </Field>
      <Field label='Context'>
        <Toggle label='Report submitted' checked={scenario.report} onChange={(v) => set('report', v)} />
        <Toggle label='Case file' checked={scenario.caseFile} onChange={(v) => set('caseFile', v)} />
        <Toggle label='Emotion timeline' checked={scenario.timeline} onChange={(v) => set('timeline', v)} />
      </Field>
    </>
  );
};

const SessionSetup = () => {
  const [p, setP] = useState(DEFAULT_PERFORMANCE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof Performance>(key: K, value: Performance[K]) => setP({ ...p, [key]: value });

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const created = await postJson(
        '/feedback-lab/sessions',
        { ...p, factsAsked: p.factsAsked / 100, communication: Number(p.communication) },
        LabSessionSchema,
      );
      navigate({ name: 'feedback', sessionId: created.sessionId });
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 404
          ? 'The lab route is missing. Run the server in development mode.'
          : 'The session could not be created. Is the server running?',
      );
      setBusy(false);
    }
  };

  return (
    <>
      <p className='lab-note'>
        Creates a real session in the development database, scripts a consultation from a seeded case with this performance, grades it and opens its
        feedback through the real route.
      </p>
      <Field label='Block' hint='The case is picked at random within the block, like a real session.'>
        <Segmented
          name='lab-block'
          label='Block'
          value={p.block}
          options={[
            { value: 'emergency', label: 'Emergency' },
            { value: 'urology', label: 'Urology' },
          ]}
          onChange={(v) => set('block', v)}
        />
      </Field>
      <Field label='History'>
        <Slider label='Facts asked' value={p.factsAsked} min={0} max={100} step={10} suffix='%' onChange={(v) => set('factsAsked', v)} />
        <Toggle label='Asks about the red flags' checked={p.redFlags} onChange={(v) => set('redFlags', v)} />
        <Toggle label='Patient wrongly denies one' checked={p.patientSlip} onChange={(v) => set('patientSlip', v)} />
      </Field>
      <Field label='Emotional cues'>
        <Segmented
          name='lab-cues'
          label='Emotional cues'
          value={p.cues}
          options={[
            { value: 'good', label: 'Explores' },
            { value: 'partial', label: 'Acknowledges' },
            { value: 'none', label: 'Brushes off' },
          ]}
          onChange={(v) => set('cues', v)}
        />
      </Field>
      <Field label='Communication items'>
        <Segmented
          name='lab-comm'
          label='Communication items'
          value={p.communication}
          options={[
            { value: '0', label: 'Absent' },
            { value: '1', label: 'Partly' },
            { value: '2', label: 'Well' },
          ]}
          onChange={(v) => set('communication', v)}
        />
      </Field>
      <Field label='Report'>
        <Select
          label='Report'
          value={p.report}
          options={[
            { value: 'match', label: 'Right diagnosis' },
            { value: 'related', label: 'Related diagnosis' },
            { value: 'wrong', label: 'Wrong diagnosis' },
            { value: 'missing', label: 'No report (walkout)' },
          ]}
          onChange={(v) => set('report', v)}
        />
      </Field>
      <Field
        label='Grader'
        hint={
          p.grader === 'live'
            ? 'Two real model calls with the server key, about 1.5 US cents.'
            : 'Labels come from these settings; real scoring, no cost.'
        }>
        <Segmented
          name='lab-grader'
          label='Grader'
          value={p.grader}
          options={[
            { value: 'scripted', label: 'Scripted, free' },
            { value: 'live', label: 'Live model' },
          ]}
          onChange={(v) => set('grader', v)}
        />
      </Field>
      {error && (
        <p className='lab-error' role='alert'>
          {error}
        </p>
      )}
      <button className='btn btn--primary lab-create' type='button' onClick={() => void create()} disabled={busy}>
        {busy ? 'Creating' : 'Create graded session'}
        <Icon name='arrowRight' size='sm' />
      </button>
    </>
  );
};

/** Development only (`#/feedback-lab`): the real feedback page driven by a scenario, plus a way to create real graded sessions. */
export const FeedbackLab = () => {
  const [scenario, setScenario] = useState(DEFAULT_SCENARIO);
  const [open, setOpen] = useState(true);
  const [tab, setTab] = useState<'preview' | 'session'>('preview');
  const state = useMemo(() => buildState(scenario), [scenario]);

  return (
    <div className='feedback-lab'>
      <FeedbackPage
        state={state}
        onRetry={() => setScenario({ ...scenario, state: 'grading' })}
        note='Feedback lab: built from a scenario, not from a graded session.'
        toolbar={
          <button className='menu__trigger' type='button' role='menuitem' aria-expanded={open} onClick={() => setOpen(!open)}>
            <Icon name='keys' size='xs' />
            Lab setup
          </button>
        }
      />
      {open && (
        <aside className='lab-panel glass glass--frost' aria-label='Feedback lab setup'>
          <header className='lab-panel__head'>
            <h2>Feedback lab</h2>
            <button className='lab-panel__close' type='button' aria-label='Close the lab setup' onClick={() => setOpen(false)}>
              <Icon name='close' size='xs' />
            </button>
          </header>
          <Segmented
            name='lab-tab'
            label='Lab mode'
            value={tab}
            options={[
              { value: 'preview', label: 'Preview' },
              { value: 'session', label: 'Real session' },
            ]}
            onChange={setTab}
          />
          <div className='lab-panel__body'>{tab === 'preview' ? <PreviewSetup scenario={scenario} onChange={setScenario} /> : <SessionSetup />}</div>
        </aside>
      )}
    </div>
  );
};
