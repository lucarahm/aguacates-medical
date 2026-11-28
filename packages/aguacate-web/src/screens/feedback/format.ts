import type { Band, Domain } from '@aguacate/shared';

export const DOMAIN_LABELS: Record<Domain, string> = {
  history: 'History taking',
  communication: 'Communication',
  empathy: 'Empathy',
  reasoning: 'Clinical reasoning',
  global: 'Overall',
};

export const DOMAIN_HINTS: Record<Domain, string> = {
  history: 'The facts you uncovered',
  communication: 'Structure, clarity and closing',
  empathy: "Responding to the patient's feelings",
  reasoning: 'Diagnosis and next steps',
  global: 'Your whole consultation',
};

export const BAND_LABELS: Record<Band, string> = {
  fail: 'Fail',
  borderline: 'Borderline',
  pass: 'Pass',
};

export const BAND_DOT: Record<Band, string> = {
  fail: '#ff3b30',
  borderline: '#ff9500',
  pass: '#34c759',
};

export const BAND_TEXT: Record<Band, string> = {
  fail: '#c4180d',
  borderline: '#b25000',
  pass: '#1d7a37',
};

export const BAND_TINT: Record<Band, string> = {
  fail: '#ffefee',
  borderline: '#fff3e0',
  pass: '#e8f8ed',
};

export const formatTime = (ms: number): string => {
  const total = Math.round(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};
