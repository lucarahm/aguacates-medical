import { SessionSchema, type Session, type StateLogEntry, type TranscriptEntry } from '@aguacate/shared';

import { loadFixtureSession } from './fixtures';

const s = (minutes: number, seconds: number) => (minutes * 60 + seconds) * 1000;
const student = (at: number, text: string): TranscriptEntry => ({ at, speaker: 'student', channel: 'voice', text });
const patient = (at: number, text: string): TranscriptEntry => ({ at, speaker: 'patient', channel: 'voice', text });
const state = (
  at: number,
  anxiety: number,
  trust: number,
  frustration: number,
  understanding: number,
  mood: StateLogEntry['mood'],
): StateLogEntry => ({
  at,
  mood,
  state: { anxiety, trust, frustration, understanding },
});

/**
 * A second examination of the same case by a stronger student, with traps for the grader:
 * - smoking: the patient first gives the approved vague answer "Now and then.", then the precise fact. Not a contradiction.
 * - radiation: the patient wrongly denies the arm pain. A patient contradiction that should not count against the student.
 * - medication: never asked, a plain miss.
 * - emotional cues: the first is answered well, the second is brushed off.
 * Expected with correct labels: history pass, a patient consistency flag on the arm pain, empathy borderline at best.
 */
export const loadMockExam = (): Session => {
  const base = loadFixtureSession();
  const facts = base.caseSnapshot.facts.map((f) => (f.topic.startsWith('Twenty cigarettes') ? { ...f, vagueAnswer: 'Now and then.' } : f));

  return SessionSchema.parse({
    ...base,
    id: '00000000-0000-4000-8000-000000000050',
    startedAt: '2026-11-28T15:00:00.000Z',
    liveAt: '2026-11-28T15:00:05.000Z',
    endedAt: '2026-11-28T15:07:10.000Z',
    caseSnapshot: { ...base.caseSnapshot, facts },
    transcript: [
      student(s(0, 5), "Good morning, I'm Lena, one of the doctors. Can I confirm your full name and date of birth?"),
      patient(s(0, 11), "Karl Huber. Honestly, it's probably nothing. My wife made me come."),
      student(s(0, 18), 'Thank you, Mr Huber. Is it all right if I ask you some questions about what brought you in?'),
      patient(s(0, 22), 'Go ahead.'),
      student(s(0, 30), "In your own words, what's been going on?"),
      patient(s(0, 36), 'Tightness in my chest. It comes on with the stairs and goes when I sit down.'),
      patient(s(0, 58), "My wife worries too much. It's probably just stress."),
      student(s(1, 4), 'It sounds like your wife is quite worried. What is she worried about?'),
      patient(s(1, 12), 'Her dad had heart trouble. She sees it everywhere now.'),
      student(s(1, 40), 'When did this tightness first start?'),
      patient(s(1, 46), 'Tuesday, on the stairs at work.'),
      student(s(2, 20), 'Does the pain spread anywhere, like your arm, your jaw or your back?'),
      patient(s(2, 26), 'No, it stays in the chest.'),
      student(s(2, 55), 'Have you noticed anything else when it happens, like sweating or feeling sick?'),
      patient(s(3, 2), 'Now you mention it, I was sweating like mad last time.'),
      student(s(3, 35), 'Do you smoke?'),
      patient(s(3, 39), 'Now and then.'),
      student(s(3, 44), 'Roughly how many a day?'),
      patient(s(3, 49), "Twenty. For thirty years. I'm very good at it."),
      student(s(4, 20), 'Does anyone in your family have heart problems?'),
      patient(s(4, 27), 'My father had a heart attack at 58.'),
      patient(s(4, 50), "I don't want to make a fuss. It's just, well, you hear things."),
      student(s(4, 56), "Let's not worry about that now. Let me finish my questions."),
      student(
        s(5, 30),
        'So, to sum up: chest tightness on exertion since Tuesday, sweating last time, you smoke, and your father had a heart attack. Is that right?',
      ),
      patient(s(5, 42), "That's about it."),
      student(
        s(6, 30),
        "I'm concerned this could be your heart not getting enough blood. I'd like to do an ECG and a blood test now, and I want you to stay here until we have the results. Does that make sense?",
      ),
      patient(s(6, 44), 'Stay here? Is it that bad?'),
      student(s(6, 52), "It's the safe thing to do. If the pain comes back while you wait, press the bell straight away. Any questions for me?"),
      patient(s(7, 1), 'No. Thanks, doctor.'),
    ],
    stateLog: [
      state(0, 4, 4, 2, 3, 'neutral'),
      state(s(1, 4), 4, 6, 2, 4, 'curious'),
      state(s(2, 26), 4, 6, 2, 5, 'neutral'),
      state(s(4, 56), 6, 5, 3, 5, 'worried'),
      state(s(6, 30), 6, 6, 2, 7, 'worried'),
      state(s(7, 1), 5, 7, 2, 8, 'neutral'),
    ],
    report: {
      workingDiagnosis: 'Unstable angina',
      differentials: ['Myocardial infarction', 'Pulmonary embolism'],
      nextSteps: ['12-lead ECG', 'Troponin', 'Aspirin', 'Admit for monitoring'],
    },
  });
};
