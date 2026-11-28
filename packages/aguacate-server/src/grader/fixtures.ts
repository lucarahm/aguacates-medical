import { readFileSync } from 'node:fs';

import { SessionSchema, type Session } from '@aguacate/shared';

import type { GradeLabels } from './labels';

/** The fixture session, parsed with the real schema. Used by tests and by the grader dev script. */
export const loadFixtureSession = (): Session =>
  SessionSchema.parse(JSON.parse(readFileSync(new URL('./fixtures/session.json', import.meta.url), 'utf8')));

const id = (n: number) => `00000000-0000-4000-8000-${n.toString().padStart(12, '0')}`;
const s = (minutes: number, seconds: number) => (minutes * 60 + seconds) * 1000;

/** What a correct model run would extract from the fixture session. */
export const fixtureLabels = (): GradeLabels => ({
  facts: [
    { factId: id(101), elicited: true, at: s(1, 12), quote: 'When did the chest tightness start?', reasoning: 'Clear onset question.' },
    {
      factId: id(102),
      elicited: true,
      at: s(2, 50),
      quote: 'Does it come on when you walk or climb stairs?',
      reasoning: 'Linked the pain to exertion.',
    },
    { factId: id(103), elicited: true, at: s(3, 40), quote: 'Does it ever go anywhere else?', reasoning: 'Open prompt that revealed the arm pain.' },
    { factId: id(104), elicited: true, at: s(5, 5), quote: 'Are you taking any medication?', reasoning: 'Found the forgotten tablets.' },
    { factId: id(105), elicited: false, at: null, quote: null, reasoning: 'Never asked about smoking.' },
    { factId: id(106), elicited: false, at: null, quote: null, reasoning: 'Never asked about the family history.' },
    { factId: id(107), elicited: false, at: null, quote: null, reasoning: 'Never asked about sweating.' },
  ],
  cues: [
    { cueId: id(201), response: 'none', at: s(2, 14), quote: "That's nothing serious, I'm sure.", reasoning: 'Dismissed the worry.' },
    { cueId: id(202), response: 'good', at: s(4, 30), quote: 'It sounds like this has been worrying you.', reasoning: 'Named the emotion.' },
  ],
  tones: [
    { at: s(0, 8), tone: 'neutral', quote: "Hello, I'm the doctor on duty today." },
    { at: s(1, 12), tone: 'neutral', quote: 'When did the chest tightness start?' },
    { at: s(2, 14), tone: 'premature_reassurance', quote: "That's nothing serious, I'm sure." },
    { at: s(4, 30), tone: 'empathic', quote: 'It sounds like this has been worrying you.' },
    { at: s(5, 55), tone: 'neutral', quote: 'Let me summarise what you told me so far.' },
    { at: s(7, 34), tone: 'empathic', quote: 'I will stay with you through the tests.' },
  ],
  communication: [
    { item: 'initiate', rating: 4, at: s(0, 8), quote: "Hello, I'm the doctor on duty today.", reasoning: 'Introduced and checked identity.' },
    { item: 'gather', rating: 2, at: s(1, 12), quote: null, reasoning: 'Mostly closed questions.' },
    { item: 'structure', rating: 2, at: s(5, 55), quote: 'Let me summarise what you told me so far.', reasoning: 'One summary, little signposting.' },
    { item: 'relationship', rating: 2, at: s(4, 30), quote: null, reasoning: 'Warm once, dismissive once.' },
    { item: 'explain', rating: 2, at: s(7, 20), quote: 'I think this could be angina.', reasoning: 'Named the problem, thin plan.' },
    { item: 'close', rating: 4, at: s(7, 34), quote: 'I will stay with you through the tests.', reasoning: 'Clear and reassuring close.' },
  ],
  report: {
    diagnosis: 'related',
    differentials: ['Musculoskeletal pain'],
    nextSteps: ['12-lead ECG', 'Troponin'],
    reasoning: 'Stable instead of unstable angina. Right family, wrong urgency.',
  },
  consistency: [],
});
