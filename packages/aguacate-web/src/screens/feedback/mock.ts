import type { StudentFeedback } from '@aguacate/shared';

import type { FeedbackContext, FeedbackData } from './types';

type MockDraft = FeedbackContext & { feedback: Omit<StudentFeedback, 'hints' | 'teacherFeedback' | 'strengths' | 'improvements' | 'context'> };

const s = (minutes: number, seconds: number) => (minutes * 60 + seconds) * 1000;
const id = (n: number) => `00000000-0000-4000-8000-${n.toString().padStart(12, '0')}`;

const fact = {
  onset: id(1),
  exertion: id(2),
  radiation: id(3),
  medication: id(4),
  smoking: id(5),
  family: id(6),
  sweating: id(7),
};

const cue = { worry: id(21), heart: id(22) };

const find = {
  onset: id(101),
  exertion: id(102),
  radiation: id(103),
  medication: id(104),
  smoking: id(105),
  family: id(106),
  sweating: id(107),
  dismissed: id(111),
  named: id(112),
  greeting: id(113),
  summary: id(114),
  diagnosis: id(115),
};

const draft: MockDraft = {
  stationTitle: 'Chest tightness on exertion',
  patient: { name: 'Karl Huber', age: 52, sex: 'male', job: 'Truck driver' },
  session: { block: 'emergency', level: 'medium', mode: 'practice' },
  feedback: {
    sessionId: id(900),
    overallBand: 'borderline',
    overallScore: 6,
    profile: [
      { axis: 'opening', score: 9 },
      { axis: 'gathering', score: 6 },
      { axis: 'structure', score: 7 },
      { axis: 'rapport', score: 5 },
      { axis: 'explaining', score: 6 },
      { axis: 'emotions', score: 6 },
      { axis: 'facts', score: 5 },
      { axis: 'diagnosis', score: 7 },
    ],
    domains: [
      {
        domain: 'history',
        score: 5,
        band: 'borderline',
        summary: 'You covered the presenting complaint well but missed two risk factors and one red flag.',
        evidenceIds: [find.onset, find.exertion, find.radiation, find.medication, find.smoking, find.family, find.sweating],
      },
      {
        domain: 'communication',
        score: 8,
        band: 'pass',
        summary: 'Clear structure and good signposting. The closing was short but complete.',
        evidenceIds: [find.greeting, find.summary],
      },
      {
        domain: 'empathy',
        score: 6,
        band: 'borderline',
        summary: 'You named the worry once, but a dismissive line raised the anxiety and it never came back down.',
        evidenceIds: [find.dismissed, find.named],
      },
      {
        domain: 'reasoning',
        score: 7,
        band: 'pass',
        summary: 'Right working diagnosis and sensible next steps. One key differential is missing.',
        evidenceIds: [find.diagnosis],
      },
      {
        domain: 'global',
        score: 6,
        band: 'borderline',
        summary: 'A solid structure. Ask about risk factors earlier and respond to the patient worry before you reassure.',
        evidenceIds: [],
      },
    ],
    findings: [
      {
        id: find.onset,
        factId: fact.onset,
        cueId: null,
        elicited: true,
        at: s(1, 12),
        quote: 'When did the chest tightness start?',
        reasoning: 'Clear onset question. Found the Tuesday start.',
      },
      {
        id: find.exertion,
        factId: fact.exertion,
        cueId: null,
        elicited: true,
        at: s(2, 50),
        quote: 'Does it come on when you walk or climb stairs?',
        reasoning: 'Linked the pain to exertion.',
      },
      {
        id: find.radiation,
        factId: fact.radiation,
        cueId: null,
        elicited: true,
        at: s(3, 40),
        quote: 'Does it ever go anywhere else?',
        reasoning: 'Good open prompt. Revealed the left arm radiation.',
      },
      {
        id: find.medication,
        factId: fact.medication,
        cueId: null,
        elicited: true,
        at: s(5, 5),
        quote: 'Are you taking any medication?',
        reasoning: 'Found the forgotten blood-pressure tablets.',
      },
      { id: find.smoking, factId: fact.smoking, cueId: null, elicited: false, at: null, quote: null, reasoning: 'You never asked about smoking.' },
      {
        id: find.family,
        factId: fact.family,
        cueId: null,
        elicited: false,
        at: null,
        quote: null,
        reasoning: 'You never asked about heart disease in the family.',
      },
      {
        id: find.sweating,
        factId: fact.sweating,
        cueId: null,
        elicited: false,
        at: null,
        quote: null,
        reasoning: 'You did not ask about sweating or other symptoms with the pain.',
      },
      {
        id: find.dismissed,
        factId: null,
        cueId: cue.worry,
        elicited: false,
        at: s(2, 14),
        quote: "That's nothing serious, I'm sure.",
        reasoning: 'Reassured before the work-up. Anxiety rose by two.',
      },
      {
        id: find.named,
        factId: null,
        cueId: cue.heart,
        elicited: true,
        at: s(4, 30),
        quote: 'It sounds like this has been worrying you.',
        reasoning: 'Named the emotion. Trust rose.',
      },
      {
        id: find.greeting,
        factId: null,
        cueId: null,
        elicited: true,
        at: s(0, 8),
        quote: "Hello, I'm the doctor on duty today. Could you confirm your name for me?",
        reasoning: 'Introduction and identity check.',
      },
      {
        id: find.summary,
        factId: null,
        cueId: null,
        elicited: true,
        at: s(5, 55),
        quote: 'Let me summarise what you told me so far.',
        reasoning: 'Summary before moving on.',
      },
      {
        id: find.diagnosis,
        factId: null,
        cueId: null,
        elicited: true,
        at: s(7, 20),
        quote: 'I think this could be angina. We should do an ECG today.',
        reasoning: 'Matches the expected diagnosis.',
      },
    ],
    patientConsistency: [],
  },
  stateLog: [
    { at: 0, mood: 'neutral', state: { anxiety: 4, trust: 4, frustration: 2, understanding: 3 } },
    { at: s(1, 0), mood: 'neutral', state: { anxiety: 4, trust: 5, frustration: 2, understanding: 4 } },
    { at: s(2, 14), mood: 'worried', state: { anxiety: 6, trust: 4, frustration: 3, understanding: 4 } },
    { at: s(3, 0), mood: 'worried', state: { anxiety: 6, trust: 4, frustration: 4, understanding: 5 } },
    { at: s(4, 30), mood: 'curious', state: { anxiety: 5, trust: 6, frustration: 3, understanding: 6 } },
    { at: s(6, 0), mood: 'neutral', state: { anxiety: 5, trust: 7, frustration: 2, understanding: 7 } },
    { at: s(7, 40), mood: 'neutral', state: { anxiety: 5, trust: 7, frustration: 2, understanding: 8 } },
  ],
  facts: [
    { id: fact.onset, topic: 'Onset of the chest tightness', redFlag: false },
    { id: fact.exertion, topic: 'Triggered by climbing stairs', redFlag: false },
    { id: fact.radiation, topic: 'Radiation into the left arm', redFlag: true },
    { id: fact.medication, topic: 'Blood-pressure tablets, often forgotten', redFlag: false },
    { id: fact.smoking, topic: 'Twenty cigarettes a day for thirty years', redFlag: false },
    { id: fact.family, topic: 'Father had a heart attack at 58', redFlag: false },
    { id: fact.sweating, topic: 'Cold sweat during the last episode', redFlag: true },
  ],
  studentReport: {
    workingDiagnosis: 'Stable angina',
    differentials: ['Musculoskeletal pain', 'Reflux'],
    nextSteps: ['12-lead ECG', 'Troponin', 'Review blood-pressure medication'],
  },
  expected: {
    workingDiagnosis: 'Unstable angina',
    differentials: ['Myocardial infarction', 'Aortic dissection', 'Musculoskeletal pain'],
    nextSteps: ['12-lead ECG', 'Troponin', 'Aspirin', 'Admit for monitoring'],
  },
};

export const mockFeedback: FeedbackData = {
  ...draft,
  feedback: {
    ...draft.feedback,
    hints: [
      {
        domain: 'empathy',
        at: s(2, 14),
        quote: "That's nothing serious, I'm sure.",
        advice: 'Name the worry before you reassure. For example: "It sounds like this has been on your mind. What worries you most?"',
      },
      {
        domain: 'history',
        at: null,
        quote: null,
        advice: 'Ask about smoking, family history and sweating with the pain early. Two of them are risk factors, one is a red flag.',
      },
      {
        domain: 'reasoning',
        at: null,
        quote: null,
        advice: 'Pain on exertion that is new or getting worse points to unstable angina. Name myocardial infarction as a differential.',
      },
    ],
    teacherFeedback:
      'You opened the consultation well and found the main features of the chest tightness. Your summary helped the patient feel heard. The two things to work on first: respond to worry before you reassure, and ask about risk factors and red flags such as sweating early. Your reasoning was close, keep going.',
    strengths: [
      "You introduced yourself and checked the patient's identity first.",
      'You found the onset, the trigger on exertion and the arm pain.',
      'Your summary helped the patient feel heard.',
    ],
    improvements: [
      'Respond to the worry before you reassure.',
      'Ask about smoking, family history and sweating with the pain.',
      'Name myocardial infarction as a differential.',
    ],
    context: {
      stationTitle: draft.stationTitle,
      block: 'emergency',
      level: 'medium',
      mode: 'practice',
      patient: draft.patient,
      facts: draft.facts.map((f) => ({ ...f, present: true })),
      stateLog: draft.stateLog,
      report: draft.studentReport,
      expected: draft.expected,
    },
  },
};
