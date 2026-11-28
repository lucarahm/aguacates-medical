import { useEffect, useState } from 'react';
import { z } from 'zod';

import { ApiError, getJson } from '@/app/api';

import { StudentFeedbackSchema, type StudentFeedback } from '@aguacate/shared';

import { mockFeedback } from './mock';

import type { FeedbackData } from './types';

export const DEMO_SESSION_ID = 'demo';
const POLL_MS = 1000;

// The route answers 202 with this body while the grader runs.
const FeedbackResponseSchema = z.union([StudentFeedbackSchema, z.object({ status: z.literal('grading') })]);

export type FailReason = 'not_finished' | 'not_found' | 'grading_failed' | 'unreachable';

export type FeedbackState = { status: 'grading' } | { status: 'ready'; data: FeedbackData } | { status: 'failed'; reason: FailReason };

/** Spreads the session context of the response into the fields the screen reads. A session without a report shows no reasoning section. */
const toFeedbackData = (feedback: StudentFeedback): FeedbackData => {
  const { stationTitle, block, level, mode, patient, facts, stateLog, transcript, report, expected, examinations, missedIndicated } =
    feedback.context;
  return {
    feedback,
    stationTitle,
    session: { block, level, mode },
    patient,
    facts,
    stateLog,
    transcript,
    studentReport: report ?? undefined,
    expected,
    examinations,
    missedIndicated,
  };
};

const reasonOf = (error: unknown): FailReason => {
  if (!(error instanceof ApiError)) {
    return 'unreachable';
  }
  if (error.status === 409) {
    return 'not_finished';
  }
  if (error.status === 404) {
    return 'not_found';
  }
  return error.status === 500 ? 'grading_failed' : 'unreachable';
};

/** Loads the student feedback and polls every 2 s while the session is still grading. The demo session uses the mock. */
export const useFeedback = (sessionId: string) => {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; state: FeedbackState } | null>(null);
  const key = `${sessionId}#${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const put = (state: FeedbackState) => {
      if (!controller.signal.aborted) {
        setLoaded({ key, state });
      }
    };

    if (sessionId !== DEMO_SESSION_ID) {
      const poll = async () => {
        try {
          const result = await getJson(`/sessions/${encodeURIComponent(sessionId)}/feedback`, FeedbackResponseSchema, { signal: controller.signal });
          if ('status' in result) {
            if (controller.signal.aborted) {
              return;
            }
            put({ status: 'grading' });
            timer = setTimeout(() => void poll(), POLL_MS);
            return;
          }
          put({ status: 'ready', data: toFeedbackData(result) });
        } catch (error) {
          put({ status: 'failed', reason: reasonOf(error) });
        }
      };
      void poll();
    }

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [sessionId, key]);

  // TODO: remove stub
  // The demo session shows the mock at once: no fake grading wait.
  const demo: FeedbackState | null = sessionId === DEMO_SESSION_ID ? { status: 'ready', data: mockFeedback } : null;
  const state: FeedbackState = demo ?? (loaded?.key === key ? loaded.state : { status: 'grading' });
  return { state, retry: () => setAttempt((n) => n + 1) };
};
