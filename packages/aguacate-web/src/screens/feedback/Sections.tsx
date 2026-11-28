import type { ReactNode } from 'react';

import type { Band } from '@aguacate/shared';

import { findingsFor } from './findings';
import { BAND_DOT, BAND_LABELS, BAND_TEXT, BAND_TINT, DOMAIN_HINTS, DOMAIN_LABELS, formatTime } from './format';

import type { FeedbackData, FeedbackDomain } from './types';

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

export const DomainRow = ({ domain }: { domain: FeedbackDomain }) => (
  <div className='grid flex-[1_0_auto] grid-cols-[minmax(0,1fr)_auto] content-center gap-x-4 px-6 py-4'>
    <div>
      <p className='font-medium text-neutral-900'>{DOMAIN_LABELS[domain.domain]}</p>
      <p className='text-xs text-neutral-500'>{DOMAIN_HINTS[domain.domain]}</p>
    </div>
    <BandPill band={domain.band} />
    <p className='col-span-2 mt-2 text-sm leading-relaxed text-neutral-600'>{domain.summary}</p>
  </div>
);

export const DomainEvidence = ({ domain, data }: { domain: FeedbackDomain; data: FeedbackData }) => {
  const evidence = findingsFor(domain, data.feedback.findings).filter((f) => f.quote !== null);

  return (
    <article>
      <header className='flex items-center justify-between gap-4'>
        <h3 className='font-medium text-neutral-900'>{DOMAIN_LABELS[domain.domain]}</h3>
        <BandPill band={domain.band} />
      </header>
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

export const FactCoverage = ({ data }: { data: FeedbackData }) => {
  const byFact = data.feedback.findings.flatMap((f) => {
    const fact = data.facts.find((x) => x.id === f.factId);
    return fact ? [{ finding: f, fact }] : [];
  });
  const missed = byFact.filter((x) => !x.finding.elicited).toSorted((a, b) => Number(b.fact.redFlag) - Number(a.fact.redFlag));
  const found = byFact.filter((x) => x.finding.elicited);

  return (
    <div className='grid gap-8 md:grid-cols-2'>
      <div>
        <h3 className='mb-3 text-sm font-medium text-neutral-500'>
          Missed, {missed.length} of {byFact.length}
        </h3>
        <ul className='space-y-2'>
          {missed.map(({ finding, fact }) => (
            <li key={finding.id} className='rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2.5 text-sm'>
              <p className='flex flex-wrap items-center gap-2 text-neutral-900'>
                {fact.topic}
                {fact.redFlag && (
                  <span className='rounded px-1.5 py-0.5 text-xs font-medium' style={{ color: BAND_TEXT.fail, backgroundColor: BAND_TINT.fail }}>
                    Red flag
                  </span>
                )}
              </p>
              <p className='mt-1 text-neutral-600'>{finding.reasoning}</p>
            </li>
          ))}
          {missed.length === 0 && <li className='text-sm text-neutral-600'>You found every fact.</li>}
        </ul>
      </div>
      <div>
        <h3 className='mb-3 text-sm font-medium text-neutral-500'>Found</h3>
        <ul className='divide-y divide-neutral-100'>
          {found.map(({ finding, fact }) => (
            <li key={finding.id} className='flex items-baseline justify-between gap-3 py-2.5 text-sm'>
              <span className='text-neutral-900'>{fact.topic}</span>
              {finding.at !== null && <span className='font-mono text-xs text-neutral-500'>{formatTime(finding.at)}</span>}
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
