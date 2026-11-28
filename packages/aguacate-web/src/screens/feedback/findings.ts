import type { FeedbackDomain, FeedbackFinding } from './types';

export const findingsFor = (domain: FeedbackDomain, findings: FeedbackFinding[]): FeedbackFinding[] =>
  domain.evidenceIds.flatMap((id) => findings.find((f) => f.id === id) ?? []);

export const keyMoments = (domains: FeedbackDomain[], findings: FeedbackFinding[]): FeedbackFinding[] =>
  domains
    .filter((d) => d.domain === 'empathy' || d.domain === 'communication')
    .flatMap((d) => findingsFor(d, findings))
    .filter((f) => f.at !== null && f.quote !== null)
    .toSorted((a, b) => (a.at ?? 0) - (b.at ?? 0));
