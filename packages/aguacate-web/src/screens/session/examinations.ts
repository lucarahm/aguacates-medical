import { z } from 'zod';

import { ApiError, getJson, postJson } from '@/app/api';

import { EXAM_BUDGET_EXHAUSTED, ExaminationOptionSchema, ExamResultSchema, type ExamResult, type RequestExamination } from '@aguacate/shared';

/** A result the student requested in the live session, with the session time of the answer in seconds. */
export interface RequestedExam extends ExamResult {
  at: number;
}

export const fetchExaminations = () => getJson('/examinations', z.array(ExaminationOptionSchema));

export const requestExamination = (sessionId: string, examinationId: string, at: number) => {
  const body: RequestExamination = { examinationId, at: Math.max(0, Math.floor(at)) };
  return postJson(`/sessions/${encodeURIComponent(sessionId)}/examinations`, body, ExamResultSchema);
};

/** The text for a failed request. A 409 is either the spent budget or a session that has already ended. */
export const examErrorText = (error: unknown): string => {
  if (error instanceof ApiError && error.status === 409) {
    return error.message.includes(EXAM_BUDGET_EXHAUSTED)
      ? 'Not enough examination points left.'
      : 'The consultation has ended. No more examinations.';
  }
  return 'The examination could not be requested. Try again.';
};
