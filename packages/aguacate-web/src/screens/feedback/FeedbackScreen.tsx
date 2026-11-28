import { useEffect, useState } from 'react';

import { BandRadar } from './BandRadar';
import { EmotionTimeline } from './EmotionTimeline';
import { keyMoments } from './findings';
import { mockFeedback } from './mock';
import { BandPill, ConsistencyNotes, DomainCard, DomainRow, FactCoverage, ReasoningCompare, Section } from './Sections';

import type { FeedbackData } from './types';

export interface FeedbackScreenProps {
  sessionId: string;
}

type LoadState = { sessionId: string } & ({ status: 'ready'; data: FeedbackData } | { status: 'failed' });

// TODO: replace with GET /api/sessions/:id/feedback once the grader route exists
const loadFeedback = (): Promise<FeedbackData> => new Promise((resolve) => setTimeout(() => resolve(mockFeedback), 600));

const Message = ({ children }: { children: string }) => (
  <main className='grid min-h-screen place-items-center bg-white px-6 text-neutral-600'>{children}</main>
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
  const global = data.feedback.domains.find((d) => d.domain === 'global');
  const moments = keyMoments(data.feedback.domains, data.feedback.findings);

  return (
    <main className='bg-white text-neutral-900'>
      <section className='mx-auto flex h-screen min-h-[640px] max-w-6xl flex-col px-8 py-8'>
        <p className='text-sm text-neutral-500'>Feedback</p>
        <div className='grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,5fr)]'>
          <div className='self-center'>
            <h1 className='text-3xl font-semibold'>{data.stationTitle}</h1>
            <div className='mt-3 flex items-center gap-3'>
              <BandPill band={data.feedback.overallBand} />
              <span className='text-sm text-neutral-500'>overall</span>
            </div>
            {global && <p className='mt-4 max-w-xl text-neutral-700'>{global.summary}</p>}
            <div className='mt-6 divide-y divide-neutral-100 border-y border-neutral-100'>
              {data.feedback.domains
                .filter((d) => d.domain !== 'global')
                .map((d) => (
                  <DomainRow key={d.domain} domain={d} />
                ))}
            </div>
          </div>
          <div className='min-h-[360px]'>
            <BandRadar domains={data.feedback.domains} />
          </div>
        </div>
        <p className='pt-4 text-center text-sm text-neutral-500'>Scroll for the evidence and the details</p>
      </section>

      <div className='mx-auto max-w-4xl px-6 pb-16'>
        <Section title='Evidence by domain'>
          <div className='grid gap-x-10 gap-y-2 md:grid-cols-2'>
            {data.feedback.domains
              .filter((d) => d.domain !== 'global')
              .map((d) => (
                <DomainCard key={d.domain} domain={d} data={data} />
              ))}
          </div>
        </Section>

        <Section title='How the patient felt'>
          <EmotionTimeline stateLog={data.stateLog} moments={moments} />
        </Section>

        <Section title='Facts you found and missed'>
          <FactCoverage data={data} />
        </Section>

        {data.feedback.patientConsistency.length > 0 && (
          <Section title='Where the patient slipped'>
            <ConsistencyNotes data={data} />
          </Section>
        )}

        <Section title='Your reasoning against the expected result'>
          <ReasoningCompare data={data} />
        </Section>
      </div>
    </main>
  );
};
