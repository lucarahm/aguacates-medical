import { bandForScore, type Domain } from '@aguacate/shared';

import { RATING_LABELS, type GradeLabels } from '../labels';

import type { ScoreResult } from '../score';

export const WRITING_SYSTEM = `You are a supportive OSCE teacher. You write feedback for a medical student after a practice consultation.
You receive what the examiner found and the result per domain. You do not see the transcript.

Rules:
- Write in second person ("You asked ..."). Plain, warm, specific. English only.
- Never mention numbers or scores. You may use the words pass, borderline and fail.
- Do not contradict a result. Praise what went well in a pass domain, give concrete advice in a borderline or fail domain.
- Use only quotes and times that appear in the findings below. Never invent a quote.
- A hint names one concrete thing to do differently, and when a finding supports it, points to that line: what the student said and a better phrase.
- Write at most 5 hints, the most useful first. Write one summary per domain, one or two sentences each.
- The teacher feedback is one paragraph of 80 to 120 words: what went well, the one or two things to work on first, and encouragement.
- Also list two to four strengths and two to four improvements. Each is one short line a student can scan, concrete and tied to this consultation, for example "You checked the patient's identity before you started" or "Ask about risk factors such as smoking and family history". Order each list by importance.`;

const mmss = (ms: number) => {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${(total % 60).toString().padStart(2, '0')}`;
};

/** Stage 2 sees the labels and the bands, never the transcript and never raw numbers. */
export const buildWritingPrompt = (input: {
  score: ScoreResult;
  labels: GradeLabels;
  factTopics: Record<string, string>;
}): { system: string; user: string } => {
  const { score, labels, factTopics } = input;

  const bands = score.domains.map((d) => `- ${d.domain}: ${d.score === null ? 'not assessable' : bandForScore(d.score)}`).join('\n');
  const line = (at: number | null, quote: string | null) => (quote && at !== null ? ` | ${mmss(at)} | at=${at} | "${quote}"` : '');

  const contradicted = new Set(labels.consistency.filter((c) => c.affectsStudent).map((c) => c.factId));
  const status = (factId: string, elicited: boolean) => {
    if (contradicted.has(factId)) {
      return 'the student asked, but the patient wrongly denied it: not the student’s fault, never advise asking about it';
    }
    return elicited ? 'asked' : 'not asked';
  };
  const facts = labels.facts
    .map((f) => `- ${factTopics[f.factId] ?? 'a fact'} | ${status(f.factId, f.elicited)}${line(f.at, f.quote)} | ${f.reasoning}`)
    .join('\n');
  const cues = labels.cues.map((c) => `- response ${c.response}${line(c.at, c.quote)} | ${c.reasoning}`).join('\n');
  const tones = labels.tones
    .filter((t) => t.tone !== 'neutral')
    .map((t) => `- ${t.tone} | ${mmss(t.at)} | at=${t.at} | "${t.quote}"`)
    .join('\n');
  const communication = labels.communication.map((c) => `- ${c.item} | ${RATING_LABELS[c.rating]}${line(c.at, c.quote)} | ${c.reasoning}`).join('\n');

  const domains: Domain[] = score.domains.map((d) => d.domain);

  const user = `RESULT PER DOMAIN
${bands}

HISTORY FINDINGS
${facts}

EMOTIONAL CUE FINDINGS
${cues || '(none)'}

NOTABLE TONES OF THE STUDENT
${tones || '(none)'}

COMMUNICATION FINDINGS
${communication}

REPORT FINDING
Diagnosis ${labels.report.diagnosis}. ${labels.report.reasoning}

Write summaries for these domains: ${domains.join(', ')}.`;

  return { system: WRITING_SYSTEM, user };
};
