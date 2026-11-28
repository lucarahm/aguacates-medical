import { useEffect, useState } from 'react';

import { navigate } from '@/app/router';

import { BandRadar } from './BandRadar';
import { CaseFile } from './CaseFile';
import { EmotionTimeline } from './EmotionTimeline';
import { keyMoments } from './findings';
import { BAND_DOT, BAND_LABELS, BAND_TEXT } from './format';
import { mockFeedback } from './mock';
import { CARD, ConsistencyNotes, DomainChip, DomainEvidence, KeyMoments, ReasoningCompare, Section } from './Sections';

import type { FeedbackData } from './types';

export interface FeedbackScreenProps {
  sessionId: string;
}

type LoadState = { sessionId: string } & ({ status: 'ready'; data: FeedbackData } | { status: 'failed' });

// TODO: replace with GET /api/sessions/:id/feedback once the grader route exists
const loadFeedback = (): Promise<FeedbackData> => new Promise((resolve) => setTimeout(() => resolve(mockFeedback), 600));

const SECTIONS = [
  { id: 'summary', label: 'Summary' },
  { id: 'evidence', label: 'Evidence' },
  { id: 'moments', label: 'Key moments' },
  { id: 'reasoning', label: 'Reasoning' },
];

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

const Message = ({ children }: { children: string }) => (
  <main className='grid min-h-screen place-items-center bg-neutral-50 px-6 text-neutral-600'>{children}</main>
);

const Toolbar = ({ station }: { station: string }) => (
  <header className='sticky top-0 z-10 border-b border-black/5 bg-white'>
    <div className='mx-auto flex h-14 max-w-6xl items-center gap-6 px-6'>
      <div className='min-w-0'>
        <h1 className='text-[15px] leading-tight font-semibold text-neutral-900'>Feedback</h1>
        <p className='truncate text-xs leading-tight text-neutral-500'>{station}</p>
      </div>
      <nav className='ml-auto hidden items-center gap-1 md:flex' aria-label='Sections'>
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type='button'
            onClick={() => scrollTo(s.id)}
            className='rounded-md px-3 py-1.5 text-sm text-neutral-600 transition hover:bg-black/5 hover:text-neutral-900'>
            {s.label}
          </button>
        ))}
      </nav>
      <button
        type='button'
        onClick={() => navigate({ name: 'session' })}
        className='rounded-md bg-neutral-900 px-3.5 py-1.5 text-sm font-medium text-white transition hover:bg-neutral-700 max-md:ml-auto'>
        Done
      </button>
    </div>
  </header>
);

export const FeedbackScreen = ({ sessionId }: FeedbackScreenProps) => {
  const [loaded, setLoaded] = useState<LoadState | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadFeedback().then(
      (data) => !cancelled && setLoaded({ sessionId, status: 'ready', data }),
      () => !cancelled && setLoaded({ sessionId, status: 'failed' }),
    );
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const state = loaded?.sessionId === sessionId ? loaded : null;

  if (!state) {
    return <Message>Grading your consultation.</Message>;
  }
  if (state.status === 'failed') {
    return <Message>Grading failed. Please try again.</Message>;
  }

  const { data } = state;
  const overall = data.feedback.domains.find((d) => d.domain === 'global');
  const skills = data.feedback.domains.filter((d) => d.domain !== 'global');
  const moments = keyMoments(data.feedback.domains, data.feedback.findings);
  const band = data.feedback.overallBand;

  return (
    <main className='min-h-screen bg-neutral-50 text-neutral-900'>
      <Toolbar station={data.stationTitle} />

      <div className='mx-auto max-w-6xl px-6'>
        <section id='summary' className='flex min-h-[680px] flex-col gap-4 py-4 lg:h-[calc(100vh-3.5rem)]'>
          <div className={`${CARD} grid items-center gap-x-8 gap-y-3 px-5 py-4 lg:grid-cols-[11rem_minmax(0,1fr)_minmax(0,20rem)]`}>
            <div>
              <p className='text-xs font-medium text-neutral-500'>Overall result</p>
              <p className='mt-0.5 flex items-center gap-2 text-2xl font-semibold' style={{ color: BAND_TEXT[band] }}>
                <span className='h-2.5 w-2.5 rounded-full' style={{ backgroundColor: BAND_DOT[band] }} />
                {BAND_LABELS[band]}
              </p>
            </div>
            {overall && <p className='text-sm leading-relaxed text-neutral-700'>{overall.summary}</p>}
            <div className='grid grid-cols-1 gap-y-1.5'>
              {skills.map((d) => (
                <DomainChip key={d.domain} domain={d} />
              ))}
            </div>
          </div>

          <div className='grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]'>
            <CaseFile data={data} />
            <div className='flex min-h-0 flex-col gap-4'>
              <div className={`${CARD} flex min-h-[260px] flex-[3] flex-col p-4`}>
                <h2 className='text-sm font-semibold text-neutral-900'>Your skills</h2>
                <div className='min-h-0 flex-1'>
                  <BandRadar domains={data.feedback.domains} />
                </div>
              </div>
              <div className={`${CARD} flex min-h-[220px] flex-[2] flex-col p-4`}>
                <h2 className='mb-2 text-sm font-semibold text-neutral-900'>How the patient felt</h2>
                <div className='min-h-0 flex-1'>
                  <EmotionTimeline stateLog={data.stateLog} moments={moments} />
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className='flex flex-col gap-5 pb-16'>
          <Section id='evidence' title='Evidence' hint='The lines of your consultation behind each result.'>
            <div className='grid gap-x-10 gap-y-8 md:grid-cols-2'>
              {skills.map((d) => (
                <DomainEvidence key={d.domain} domain={d} data={data} />
              ))}
            </div>
          </Section>

          <Section id='moments' title='Key moments' hint='The dots on the timeline: lines that changed how the patient felt.'>
            <KeyMoments moments={moments} />
          </Section>

          {data.feedback.patientConsistency.length > 0 && (
            <Section id='slips' title='Where the patient slipped'>
              <ConsistencyNotes data={data} />
            </Section>
          )}

          <Section id='reasoning' title='Your reasoning' hint='Your report next to the expected result.'>
            <ReasoningCompare data={data} />
          </Section>
        </div>
      </div>
    </main>
  );
};
