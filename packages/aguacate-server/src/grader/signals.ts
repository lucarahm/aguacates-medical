import type { EmotionalState, Session } from '@aguacate/shared';

export interface Signals {
  studentTurns: number;
  patientTurns: number;
  studentWords: number;
  patientWords: number;
  /** Share of all spoken words that came from the student, 0 to 1. */
  talkShare: number;
  /** Milliseconds from going live to the first student turn, null if the student never spoke. */
  firstStudentAt: number | null;
  /** True when the patient spoke before the student did, so the student started late. */
  patientOpened: boolean;
  durationMs: number;
  textTurns: number;
  emotionStart: EmotionalState | null;
  emotionExit: EmotionalState | null;
  /** Exit state minus start state. Positive anxiety or frustration is worse, positive trust or understanding is better. */
  emotionDelta: EmotionalState | null;
}

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

const delta = (start: EmotionalState, exit: EmotionalState): EmotionalState => ({
  anxiety: exit.anxiety - start.anxiety,
  trust: exit.trust - start.trust,
  frustration: exit.frustration - start.frustration,
  understanding: exit.understanding - start.understanding,
});

/** Numbers that need no language model. */
export const computeSignals = (session: Pick<Session, 'transcript' | 'stateLog'>): Signals => {
  const { transcript, stateLog } = session;
  const student = transcript.filter((t) => t.speaker === 'student');
  const patient = transcript.filter((t) => t.speaker === 'patient');
  const studentWords = student.reduce((sum, t) => sum + words(t.text), 0);
  const patientWords = patient.reduce((sum, t) => sum + words(t.text), 0);
  const totalWords = studentWords + patientWords;

  const firstStudentAt = student.length === 0 ? null : Math.min(...student.map((t) => t.at));
  const firstPatientAt = patient.length === 0 ? null : Math.min(...patient.map((t) => t.at));
  const sorted = stateLog.toSorted((a, b) => a.at - b.at);
  const first = sorted.at(0);
  const last = sorted.at(-1);
  const twoPoints = sorted.length >= 2 && first && last;

  return {
    studentTurns: student.length,
    patientTurns: patient.length,
    studentWords,
    patientWords,
    talkShare: totalWords === 0 ? 0 : studentWords / totalWords,
    firstStudentAt,
    patientOpened: firstPatientAt !== null && (firstStudentAt === null || firstPatientAt < firstStudentAt),
    durationMs: Math.max(0, ...transcript.map((t) => t.at), ...stateLog.map((e) => e.at)),
    textTurns: transcript.filter((t) => t.channel === 'text').length,
    emotionStart: twoPoints ? first.state : null,
    emotionExit: twoPoints ? last.state : null,
    emotionDelta: twoPoints ? delta(first.state, last.state) : null,
  };
};
