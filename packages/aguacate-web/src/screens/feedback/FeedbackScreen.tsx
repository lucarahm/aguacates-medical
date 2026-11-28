import { useEffect, useState } from 'react';

import { BandRadar } from './BandRadar';
import { EmotionTimeline } from './EmotionTimeline';
import { keyMoments } from './findings';
import { mockFeedback } from './mock';
import { BandPill, ConsistencyNotes, DomainCard, FactCoverage, ReasoningCompare, Section } from './Sections';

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
    <main className='min-h-screen bg-white text-neutral-900'>
      <div className='mx-auto max-w-4xl px-6 py-10'>
        <header className='mb-8'>
          <p className='text-sm text-neutral-500'>Feedback</p>
          <h1 className='mt-1 flex flex-wrap items-center gap-3 text-2xl font-semibold'>
            {data.stationTitle}
            <BandPill band={data.feedback.overallBand} />
          </h1>
          {global && <p className='mt-2 max-w-2xl text-neutral-600'>{global.summary}</p>}
        </header>

        <Section title='Your result'>
          <div className='grid items-center gap-8 md:grid-cols-[1fr_1fr]'>
            <BandRadar domains={data.feedback.domains} />
            <div className='divide-y divide-neutral-100'>
              {data.feedback.domains
                .filter((d) => d.domain !== 'global')
                .map((d) => (
                  <DomainCard key={d.domain} domain={d} data={data} />
                ))}
            </div>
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
