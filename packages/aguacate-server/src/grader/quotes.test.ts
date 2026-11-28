import { describe, expect, test } from 'bun:test';

import { fixtureLabels, loadFixtureSession } from './fixtures';
import { buildLabelsPrompt } from './prompts/labels';
import { buildWritingPrompt } from './prompts/writing';
import { verifyQuotes } from './quotes';
import { defaultRubric } from './rubric';
import { scoreSession } from './score';
import { computeSignals } from './signals';

const session = loadFixtureSession();
const patientLine = session.transcript.find((t) => t.speaker === 'patient' && t.text.includes('left arm'));

describe('verifyQuotes', () => {
  test('the reference labels pass unchanged', () => {
    const { labels, notes } = verifyQuotes(fixtureLabels(), session);
    expect(notes).toEqual([]);
    expect(labels).toEqual(fixtureLabels());
  });

  test('an invented quote is removed from the finding, the label itself stays', () => {
    const input = fixtureLabels();
    input.facts[0] = { ...input.facts[0]!, quote: 'Do you have any chest pain at night?' };
    const { labels, notes } = verifyQuotes(input, session);
    expect(labels.facts[0]?.quote).toBeNull();
    expect(labels.facts[0]?.at).toBeNull();
    expect(labels.facts[0]?.elicited).toBe(true);
    expect(notes[0]).toContain('not in the transcript');
  });

  test('a real quote with a wrong time gets the right time', () => {
    const input = fixtureLabels();
    input.facts[0] = { ...input.facts[0]!, at: 999 };
    const { labels, notes } = verifyQuotes(input, session);
    expect(labels.facts[0]?.at).toBe(72000);
    expect(notes[0]).toContain('time corrected');
  });

  test('quotes match despite case, curly quotes and trailing punctuation', () => {
    const input = fixtureLabels();
    input.cues[0] = { ...input.cues[0]!, quote: 'THAT’S NOTHING SERIOUS, I’M SURE' };
    const { notes } = verifyQuotes(input, session);
    expect(notes).toEqual([]);
  });

  test('a patient consistency flag must quote a real patient line', () => {
    const input = fixtureLabels();
    input.consistency = [
      { at: patientLine!.at, quote: 'into my left arm', factId: '00000000-0000-4000-8000-000000000103', affectsStudent: false },
      { at: 72000, quote: 'When did the chest tightness start?', factId: '00000000-0000-4000-8000-000000000101', affectsStudent: true },
      { at: 1, quote: 'I have never smoked in my life.', factId: '00000000-0000-4000-8000-000000000105', affectsStudent: true },
    ];
    const { labels, notes } = verifyQuotes(input, session);
    expect(labels.consistency).toHaveLength(1);
    expect(labels.consistency[0]?.at).toBe(patientLine!.at);
    expect(notes.filter((n) => n.includes('flag dropped'))).toHaveLength(2);
  });

  test('a tone must quote a real student line', () => {
    const input = fixtureLabels();
    input.tones.push({ at: 5, tone: 'dismissive', quote: 'Stop complaining.' });
    const { labels } = verifyQuotes(input, session);
    expect(labels.tones).toHaveLength(fixtureLabels().tones.length);
  });
});

describe('vague answers', () => {
  test('the prompt lists an approved vague answer as not a contradiction', () => {
    const withVague = loadFixtureSession();
    withVague.caseSnapshot.facts[4] = { ...withVague.caseSnapshot.facts[4]!, vagueAnswer: 'Now and then.' };
    const { user, system } = buildLabelsPrompt({ session: withVague, rubric: defaultRubric() });
    expect(user).toContain('approved vague answer, NOT a contradiction: "Now and then."');
    expect(system).toContain('A vague or imprecise answer is not a contradiction');
  });
});

describe('writing prompt and patient errors', () => {
  test('a fact the patient wrongly denied is not presented as a miss to the writing stage', () => {
    const labels = fixtureLabels();
    labels.consistency = [{ at: 226000, quote: 'Sometimes into my left arm.', factId: '00000000-0000-4000-8000-000000000105', affectsStudent: true }];
    const score = scoreSession({ session, labels, signals: computeSignals(session), rubric: defaultRubric() });
    const { user } = buildWritingPrompt({
      session,
      signals: computeSignals(session),
      score,
      labels,
      factTopics: { '00000000-0000-4000-8000-000000000105': 'Smoking' },
    });
    expect(user).toContain('Smoking | the student asked, but the patient wrongly denied it');
    expect(user).not.toContain('Smoking | not asked');
  });
});

describe('labels prompt context', () => {
  test('tells the model that a vague answer without a follow-up does not elicit the fact', () => {
    const { system } = buildLabelsPrompt({ session, rubric: defaultRubric() });
    expect(system).toContain('never followed up to get the precise fact');
  });

  test('tells the model why the consultation ended', () => {
    const base = loadFixtureSession();
    const prompt = (endReason: 'student' | 'timeout' | 'walkout') =>
      buildLabelsPrompt({ session: { ...base, endReason }, rubric: defaultRubric() }).user;
    expect(prompt('student')).toContain('The student ended the consultation.');
    expect(prompt('timeout')).toContain('The time ran out');
    expect(prompt('walkout')).toContain('The patient walked out');
  });
});

describe('richer writing context', () => {
  const prompt = (mutate?: (s: typeof session) => void) => {
    const s = structuredClone(session);
    mutate?.(s);
    const labels = fixtureLabels();
    const score = scoreSession({ session: s, labels, signals: computeSignals(s), rubric: defaultRubric() });
    return buildWritingPrompt({ session: s, signals: computeSignals(s), score, labels, factTopics: {} }).user;
  };

  test('names what the patient actually said at each emotional cue', () => {
    expect(prompt()).toContain('the patient said: "My wife worries too much. It\'s probably just stress."');
  });

  test('lists the expected and the written report with what was missed', () => {
    const user = prompt();
    expect(user).toContain('Expected diagnosis: Unstable angina. The student wrote: Stable angina.');
    expect(user).toContain('Missed: Myocardial infarction; Aortic dissection');
    expect(user).toContain('Missed: Aspirin; Admit for monitoring');
  });

  test('says so when there is no report', () => {
    expect(prompt((s) => (s.report = null))).toContain('The student did not submit a report.');
  });

  test('turns conversation signals into plain notes without numbers', () => {
    const user = prompt((s) => {
      s.endReason = 'walkout';
      s.transcript = [{ at: 1000, speaker: 'patient', channel: 'voice', text: 'Hello?' }, ...s.transcript];
    });
    expect(user).toContain('The student did not open the consultation, so the patient had to speak first.');
    expect(user).toContain('The patient walked out.');
  });
});
