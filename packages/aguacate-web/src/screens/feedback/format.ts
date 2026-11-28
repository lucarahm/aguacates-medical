import type { Band, Domain } from '@aguacate/shared';

export const DOMAIN_LABELS: Record<Domain, string> = {
  history: 'History',
  communication: 'Communication',
  empathy: 'Empathy',
  reasoning: 'Clinical reasoning',
  global: 'Global',
};

export const BAND_LABELS: Record<Band, string> = {
  fail: 'Fail',
  borderline: 'Borderline',
  pass: 'Pass',
};

export const BAND_COLORS: Record<Band, string> = {
  fail: '#b91c1c',
  borderline: '#b45309',
  pass: '#047857',
};

export const formatTime = (ms: number): string => {
  const total = Math.round(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};
