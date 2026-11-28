import type { ReactNode } from 'react';

import type { Band } from '@aguacate/shared';

import { findingsFor } from './findings';
import { BAND_COLORS, BAND_LABELS, DOMAIN_LABELS, formatTime } from './format';

import type { FeedbackData, FeedbackDomain } from './types';

export const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className='border-t border-neutral-200 py-8'>
    <h2 className='mb-5 text-lg font-semibold text-neutral-900'>{title}</h2>
    {children}
  </section>
);

export const BandPill = ({ band }: { band: Band }) => (
  <span
    className='inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium'
    style={{ color: BAND_COLORS[band], borderColor: BAND_COLORS[band] }}>
    {BAND_LABELS[band]}
  </span>
);

export const DomainRow = ({ domain }: { domain: FeedbackDomain }) => (
  <div className='grid grid-cols-[8.5rem_1fr] items-start gap-x-4 py-3'>
    <div className='flex flex-col items-start gap-1.5'>
      <span className='font-medium text-neutral-900'>{DOMAIN_LABELS[domain.domain]}</span>
      <BandPill band={domain.band} />
    </div>
    <p className='text-sm text-neutral-600'>{domain.summary}</p>
  </div>
);

export const DomainCard = ({ domain, data }: { domain: FeedbackDomain; data: FeedbackData }) => {
  const evidence = findingsFor(domain, data.feedback.findings).filter((f) => f.quote !== null);

  return (
    <article className='py-4'>
      <header className='flex items-center justify-between gap-4'>
        <h3 className='font-medium text-neutral-900'>{DOMAIN_LABELS[domain.domain]}</h3>
        <BandPill band={domain.band} />
      </header>
      {evidence.length > 0 && (
        <ul className='mt-3 space-y-2 border-l-2 border-neutral-200 pl-4 text-sm'>
          {evidence.map((f) => (
            <li key={f.id}>
              {f.at !== null && <span className='mr-2 font-mono text-neutral-500'>{formatTime(f.at)}</span>}
              <span className='text-neutral-900'>&ldquo;{f.quote}&rdquo;</span>
              <span className='block text-neutral-600'>{f.reasoning}</span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
};

export const FactCoverage = ({ data }: { data: FeedbackData }) => {
  const byFact = data.feedback.findings.flatMap((f) => {
    const fact = data.facts.find((x) => x.id === f.factId);
    return fact ? [{ finding: f, fact }] : [];
  });
  const missed = byFact.filter((x) => !x.finding.elicited);
  const found = byFact.filter((x) => x.finding.elicited);

  return (
    <div className='grid gap-8 md:grid-cols-2'>
      <div>
        <h3 className='mb-3 text-sm font-medium text-neutral-500'>
          Missed ({missed.length} of {byFact.length})
        </h3>
        <ul className='space-y-3'>
          {missed.map(({ finding, fact }) => (
            <li key={finding.id} className='text-sm'>
              <span className='flex items-start gap-2 text-neutral-900'>
                {fact.topic}
                {fact.redFlag && <span className='rounded bg-red-50 px-1.5 py-0.5 text-xs font-medium text-red-700'>Red flag</span>}
              </span>
              <span className='block text-neutral-600'>{finding.reasoning}</span>
            </li>
          ))}
          {missed.length === 0 && <li className='text-sm text-neutral-600'>You found every fact.</li>}
        </ul>
      </div>
      <div>
        <h3 className='mb-3 text-sm font-medium text-neutral-500'>Found</h3>
        <ul className='space-y-2'>
          {found.map(({ finding, fact }) => (
            <li key={finding.id} className='flex items-baseline justify-between gap-3 text-sm'>
              <span className='text-neutral-900'>{fact.topic}</span>
              {finding.at !== null && <span className='font-mono text-neutral-500'>{formatTime(finding.at)}</span>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export const ConsistencyNotes = ({ data }: { data: FeedbackData }) => (
  <ul className='space-y-3 text-sm'>
    {data.feedback.patientConsistency.map((flag) => {
      const topic = data.facts.find((f) => f.id === flag.factId)?.topic ?? 'a fact of the case';
      return (
        <li key={flag.id}>
          <span className='mr-2 font-mono text-neutral-500'>{formatTime(flag.at)}</span>
          <span className='text-neutral-900'>&ldquo;{flag.quote}&rdquo;</span>
          <span className='block text-neutral-600'>The patient contradicted: {topic}. This fact was not counted against you.</span>
        </li>
      );
    })}
  </ul>
);

const Compare = ({ label, student, expected }: { label: string; student: string[]; expected: string[] }) => (
  <div className='grid gap-2 py-3 text-sm md:grid-cols-[10rem_1fr_1fr] md:gap-6'>
    <span className='font-medium text-neutral-500'>{label}</span>
    <ul className='space-y-1'>
      {student.map((s) => (
        <li key={s} className='text-neutral-900'>
          {s}
        </li>
      ))}
    </ul>
    <ul className='space-y-1'>
      {expected.map((e) => (
        <li key={e} className={student.some((s) => s.toLowerCase() === e.toLowerCase()) ? 'text-emerald-700' : 'text-neutral-900'}>
          {e}
        </li>
      ))}
    </ul>
  </div>
);

export const ReasoningCompare = ({ data }: { data: FeedbackData }) => (
  <div className='divide-y divide-neutral-100'>
    <div className='hidden gap-6 pb-2 text-xs font-medium text-neutral-500 md:grid md:grid-cols-[10rem_1fr_1fr]'>
      <span />
      <span>Your answer</span>
      <span>Expected</span>
    </div>
    <Compare label='Working diagnosis' student={[data.studentReport.workingDiagnosis]} expected={[data.expected.workingDiagnosis]} />
    <Compare label='Differentials' student={data.studentReport.differentials} expected={data.expected.differentials} />
    <Compare label='Next steps' student={data.studentReport.nextSteps} expected={data.expected.nextSteps} />
  </div>
);
