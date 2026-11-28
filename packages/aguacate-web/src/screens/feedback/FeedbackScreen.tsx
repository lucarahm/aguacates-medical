import { useEffect, useState } from 'react';

import { navigate } from '@/app/router';

import { BandRadar } from './BandRadar';
import { EmotionTimeline } from './EmotionTimeline';
import { keyMoments } from './findings';
import { BAND_DOT, BAND_TEXT, BAND_LABELS } from './format';
import { mockFeedback } from './mock';
import { CARD, ConsistencyNotes, DomainEvidence, DomainRow, FactCoverage, ReasoningCompare, Section } from './Sections';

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
  { id: 'emotions', label: 'Patient emotions' },
  { id: 'facts', label: 'Facts' },
  { id: 'reasoning', label: 'Reasoning' },
];

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

const Message = ({ children }: { children: string }) => (
  <main className='grid min-h-screen place-items-center bg-[#f5f5f7] px-6 text-neutral-600'>{children}</main>
);

const Toolbar = ({ station }: { station: string }) => (
  <header className='sticky top-0 z-10 border-b border-black/5 bg-white/75 backdrop-blur-xl'>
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
        className='rounded-full bg-[#0071e3] px-4 py-1.5 text-sm font-medium text-white transition hover:bg-[#0077ed] max-md:ml-auto'>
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
    <main className='min-h-screen bg-[#f5f5f7] text-neutral-900'>
      <Toolbar station={data.stationTitle} />

      <div className='mx-auto max-w-6xl px-6'>
        <section
          id='summary'
          className='grid min-h-[600px] grid-rows-[minmax(0,1fr)] gap-5 py-5 lg:h-[calc(100vh-3.5rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]'>
          <div className='flex min-h-0 flex-col gap-5'>
            <div className={`${CARD} p-7`}>
              <p className='text-sm font-medium text-neutral-500'>Overall result</p>
              <p className='mt-1 flex items-center gap-3 text-5xl font-semibold tracking-tight' style={{ color: BAND_TEXT[band] }}>
                <span className='h-3.5 w-3.5 rounded-full' style={{ backgroundColor: BAND_DOT[band] }} />
                {BAND_LABELS[band]}
              </p>
              {overall && <p className='mt-4 max-w-xl leading-relaxed text-neutral-700'>{overall.summary}</p>}
            </div>
            <div className={`${CARD} flex min-h-0 flex-1 flex-col divide-y divide-neutral-100 overflow-auto`}>
              {skills.map((d) => (
                <DomainRow key={d.domain} domain={d} />
              ))}
            </div>
          </div>
          <div className={`${CARD} min-h-[420px] p-4`}>
            <BandRadar domains={data.feedback.domains} />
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

          <Section id='emotions' title='How the patient felt' hint='The patient state during the consultation. Dots mark the lines that mattered.'>
            <EmotionTimeline stateLog={data.stateLog} moments={moments} />
          </Section>

          <Section id='facts' title='Facts you found and missed' hint='Red flags are listed first.'>
            <FactCoverage data={data} />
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
