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

/** Hex copies of the --pass, --borderline and --fail tokens: SVG attributes in the charts need plain colours. */
export const BAND_DOT: Record<Band, string> = {
  fail: '#b8382d',
  borderline: '#c9893d',
  pass: '#3d8a7a',
};

export const formatTime = (ms: number): string => {
  const total = Math.round(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};
