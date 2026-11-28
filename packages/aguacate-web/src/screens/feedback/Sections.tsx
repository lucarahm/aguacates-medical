import type { ReactNode } from 'react';

import type { Band } from '@aguacate/shared';

import { findingsFor } from './findings';
import { BAND_DOT, BAND_LABELS, BAND_TEXT, BAND_TINT, DOMAIN_LABELS, formatTime } from './format';

import type { FeedbackData, FeedbackDomain, FeedbackFinding } from './types';

export const CARD = 'rounded-lg border border-neutral-200 bg-white';

export const Section = ({ id, title, hint, children }: { id: string; title: string; hint?: string; children: ReactNode }) => (
  <section id={id} className={`${CARD} scroll-mt-20 p-5`}>
    <h2 className='text-base font-semibold text-neutral-900'>{title}</h2>
    {hint && <p className='mt-1 text-sm text-neutral-500'>{hint}</p>}
    <div className='mt-4'>{children}</div>
  </section>
);

export const BandPill = ({ band }: { band: Band }) => (
  <span
    className='inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium'
    style={{ color: BAND_TEXT[band], backgroundColor: BAND_TINT[band] }}>
    <span className='h-1.5 w-1.5 rounded-full' style={{ backgroundColor: BAND_DOT[band] }} />
    {BAND_LABELS[band]}
  </span>
);

export const DomainEvidence = ({ domain, data }: { domain: FeedbackDomain; data: FeedbackData }) => {
  const evidence = findingsFor(domain, data.feedback.findings).filter((f) => f.quote !== null);

  return (
    <article>
      <header className='flex items-center justify-between gap-4'>
        <h3 className='font-medium text-neutral-900'>{DOMAIN_LABELS[domain.domain]}</h3>
        <BandPill band={domain.band} />
      </header>
      <p className='mt-1 text-sm text-neutral-600'>{domain.summary}</p>
      <ul className='mt-3 space-y-3'>
        {evidence.map((f) => (
          <li key={f.id} className='rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2.5 text-sm'>
            <p className='text-neutral-900'>
              {f.at !== null && (
                <span className='mr-2 rounded-md bg-neutral-200/70 px-1.5 py-0.5 font-mono text-xs text-neutral-600'>{formatTime(f.at)}</span>
              )}
              &ldquo;{f.quote}&rdquo;
            </p>
            <p className='mt-1 text-neutral-600'>{f.reasoning}</p>
          </li>
        ))}
        {evidence.length === 0 && <li className='text-sm text-neutral-500'>No quotes for this domain.</li>}
      </ul>
    </article>
  );
};

export const ConsistencyNotes = ({ data }: { data: FeedbackData }) => (
  <ul className='space-y-3 text-sm'>
    {data.feedback.patientConsistency.map((flag) => {
      const topic = data.facts.find((f) => f.id === flag.factId)?.topic ?? 'a fact of the case';
      return (
        <li key={flag.id} className='rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2.5'>
          <p className='text-neutral-900'>
            <span className='mr-2 rounded-md bg-neutral-200/70 px-1.5 py-0.5 font-mono text-xs text-neutral-600'>{formatTime(flag.at)}</span>
            &ldquo;{flag.quote}&rdquo;
          </p>
          <p className='mt-1 text-neutral-600'>The patient contradicted: {topic}. This fact was not counted against you.</p>
        </li>
      );
    })}
  </ul>
);

const Compare = ({ label, student, expected }: { label: string; student: string[]; expected: string[] }) => (
  <div className='grid gap-2 py-4 text-sm md:grid-cols-[9rem_1fr_1fr] md:gap-6'>
    <span className='font-medium text-neutral-500'>{label}</span>
    <ul className='space-y-1'>
      {student.map((s) => (
        <li key={s} className='text-neutral-900'>
          {s}
        </li>
      ))}
    </ul>
    <ul className='space-y-1'>
      {expected.map((e) => {
        const matched = student.some((s) => s.toLowerCase() === e.toLowerCase());
        return (
          <li key={e} className={matched ? 'font-medium' : 'text-neutral-900'} style={matched ? { color: BAND_TEXT.pass } : undefined}>
            {e}
          </li>
        );
      })}
    </ul>
  </div>
);

export const ReasoningCompare = ({ data }: { data: FeedbackData }) => (
  <div className='divide-y divide-neutral-100'>
    <div className='hidden gap-6 pb-3 text-xs font-medium tracking-wide text-neutral-400 uppercase md:grid md:grid-cols-[9rem_1fr_1fr]'>
      <span />
      <span>Your answer</span>
      <span>Expected</span>
    </div>
    <Compare label='Working diagnosis' student={[data.studentReport.workingDiagnosis]} expected={[data.expected.workingDiagnosis]} />
    <Compare label='Differentials' student={data.studentReport.differentials} expected={data.expected.differentials} />
    <Compare label='Next steps' student={data.studentReport.nextSteps} expected={data.expected.nextSteps} />
  </div>
);

export const DomainChip = ({ domain }: { domain: FeedbackDomain }) => (
  <div className='flex items-center justify-between gap-3'>
    <span className='text-sm text-neutral-700'>{DOMAIN_LABELS[domain.domain]}</span>
    <BandPill band={domain.band} />
  </div>
);

export const KeyMoments = ({ moments }: { moments: FeedbackFinding[] }) => (
  <ol className='space-y-2 text-sm'>
    {moments.map((m) => (
      <li key={m.id} className='flex gap-3 rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2.5'>
        <span className='w-10 shrink-0 pt-0.5 font-mono text-xs text-neutral-500'>{m.at === null ? '' : formatTime(m.at)}</span>
        <span>
          <span className='text-neutral-900'>&ldquo;{m.quote}&rdquo;</span>
          <span className='block text-neutral-600'>{m.reasoning}</span>
        </span>
      </li>
    ))}
  </ol>
);
