import { Hono } from 'hono';
import { z } from 'zod';

import { BLOCKS, LEVELS, MODES, StartSessionResponseSchema, type Session, type TranscriptEntry } from '@aguacate/shared';

import { finishSession, getSession, identifyStudent, type Db } from '../db';
import { createPatientRoutes } from '../patient';
import { expectedResult } from './expected';
import { assemblePayload, type GradeOutput, type TranscriptStage } from './grade';
import { defaultRubric } from './rubric';
import { startGrading, type GradeDeps } from './runner';
import { scoreSession } from './score';
import { computeSignals } from './signals';

import type { GradeLabels, Tone } from './labels';
import type { Writing } from './writing';

/** How the scripted student behaves. Each setting maps to transcript lines and, for the scripted grader, to labels. */
export const LabRequestSchema = z.object({
  block: z.enum(BLOCKS),
  level: z.enum(LEVELS).default('medium'),
  mode: z.enum(MODES).default('practice'),
  /** Share of the facts that are not red flags the student asks about, 0 to 1. */
  factsAsked: z.number().min(0).max(1),
  redFlags: z.boolean(),
  cues: z.enum(['none', 'partial', 'good']),
  communication: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  report: z.enum(['match', 'related', 'wrong', 'missing']),
  /** The patient wrongly denies the first red flag the student asks about. */
  patientSlip: z.boolean(),
  /** `scripted` derives the labels from these settings and costs nothing. `live` runs the real model, about 1.5 US cents. */
  grader: z.enum(['scripted', 'live']),
});
export type LabRequest = z.infer<typeof LabRequestSchema>;

const CUE_REPLY: Record<LabRequest['cues'], { text: string; tone: Tone }> = {
  good: { text: 'That sounds worrying. What worries you most about it?', tone: 'empathic' },
  partial: { text: 'I understand. Let us go on.', tone: 'neutral' },
  none: { text: "Let's not worry about that now. Let me finish my questions.", tone: 'dismissive' },
};

interface Script {
  transcript: TranscriptEntry[];
  report: Session['report'];
  labels: GradeLabels;
}

/** Writes a consultation from the case's own facts and cues, and the labels a correct grader would give it. */
export const scriptConsultation = (session: Session, request: LabRequest, openingLine: string): Script => {
  const { caseSnapshot } = session;
  const expected = expectedResult(session);
  const plain = caseSnapshot.facts.filter((f) => !f.redFlag);
  const red = caseSnapshot.facts.filter((f) => f.redFlag);
  const asked = [...plain.slice(0, Math.round(request.factsAsked * plain.length)), ...(request.redFlags ? red : [])];
  const slipped = request.patientSlip ? (red.find((f) => asked.includes(f)) ?? asked[0]) : undefined;

  const transcript: TranscriptEntry[] = [];
  const labels: GradeLabels = {
    facts: [],
    cues: [],
    tones: [],
    communication: (['initiate', 'gather', 'structure', 'relationship', 'explain', 'close'] as const).map((item) => ({
      item,
      rating: (request.communication * 2) as 0 | 2 | 4,
      at: null,
      quote: null,
      reasoning: 'Lab setting.',
    })),
    report: { diagnosis: request.report, differentials: [], nextSteps: [], reasoning: 'Lab setting.' },
    consistency: [],
  };
  let at = 5000;
  /** Adds one line and returns its time. */
  const say = (speaker: TranscriptEntry['speaker'], text: string, tone?: Tone): number => {
    const now = at;
    transcript.push({ at: now, speaker, channel: 'voice', text });
    if (speaker === 'student') {
      labels.tones.push({ at: now, tone: tone ?? 'neutral', quote: text });
    }
    at += speaker === 'student' ? 6000 : 14000;
    return now;
  };

  say('student', "Hello, I'm the doctor on duty today. Can you confirm your name for me?");
  say('patient', openingLine);

  for (const fact of caseSnapshot.facts) {
    if (!asked.includes(fact)) {
      labels.facts.push({ factId: fact.id, elicited: false, at: null, quote: null, reasoning: 'Not asked in the lab script.' });
      continue;
    }
    const question = `Can you tell me about ${fact.topic.toLowerCase()}?`;
    const questionAt = say('student', question);
    if (fact === slipped) {
      const denial = 'No, nothing like that.';
      const denialAt = say('patient', denial);
      labels.facts.push({ factId: fact.id, elicited: false, at: null, quote: null, reasoning: 'Asked, but the patient wrongly denied it.' });
      labels.consistency.push({ at: denialAt, quote: denial, factId: fact.id, affectsStudent: true });
    } else {
      say('patient', fact.content);
      labels.facts.push({ factId: fact.id, elicited: true, at: questionAt, quote: question, reasoning: 'Asked directly in the lab script.' });
    }
  }

  for (const cue of caseSnapshot.emotionalCues) {
    say('patient', cue.statement);
    const reply = CUE_REPLY[request.cues];
    const replyAt = say('student', reply.text, reply.tone);
    labels.cues.push({ cueId: cue.id, response: request.cues, at: replyAt, quote: reply.text, reasoning: 'Lab setting.' });
  }

  say('student', `I think this could be ${expected.diagnosis.toLowerCase()}. We will start with ${expected.nextSteps[0] ?? 'some tests'}.`);

  const report: Session['report'] = {
    match: { workingDiagnosis: expected.diagnosis, differentials: expected.differentials.slice(0, 2), nextSteps: expected.nextSteps.slice(0, 3) },
    related: { workingDiagnosis: expected.differentials[0] ?? 'Something related', differentials: [], nextSteps: expected.nextSteps.slice(0, 1) },
    wrong: { workingDiagnosis: 'Anxiety', differentials: ['Stress'], nextSteps: ['Reassure and send home'] },
    missing: null,
  }[request.report];
  if (report) {
    labels.report.differentials = report.differentials.filter((d) => expected.differentials.includes(d));
    labels.report.nextSteps = report.nextSteps.filter((s) => expected.nextSteps.includes(s));
  }
  return { transcript, report, labels };
};

const scriptedWriting = (labels: GradeLabels, session: Session): Writing => {
  const missed = labels.facts.filter((f) => !f.elicited && !labels.consistency.some((c) => c.factId === f.factId));
  const topic = (id: string) => session.caseSnapshot.facts.find((f) => f.id === id)?.topic.toLowerCase() ?? 'a fact';
  const dismissive = labels.tones.find((t) => t.tone === 'dismissive');
  return {
    summaries: (['history', 'communication', 'empathy', 'reasoning', 'global'] as const).map((domain) => ({
      domain,
      summary: `Lab summary for ${domain}.`,
    })),
    hints: [
      ...(dismissive
        ? [{ domain: 'empathy' as const, at: dismissive.at, quote: dismissive.quote, advice: 'Explore the worry before you move on.' }]
        : []),
      ...missed.slice(0, 3).map((f) => ({ domain: 'history' as const, at: null, quote: null, advice: `Ask about ${topic(f.factId)}.` })),
    ],
    teacherFeedback: 'Lab feedback: this text comes from the scripted grader, not from the model.',
    strengths: labels.facts.some((f) => f.elicited) ? ['You asked about the main complaint.'] : [],
    improvements: missed.slice(0, 3).map((f) => `Ask about ${topic(f.factId)}.`),
  };
};

/** A grade made from the script's labels with the real scoring and assembly. No model call. */
const scriptedGrade =
  (labels: GradeLabels) =>
  async (session: Session): Promise<GradeOutput> => {
    const scores = scoreSession({ session, labels, signals: computeSignals(session), rubric: defaultRubric() });
    const writing = scriptedWriting(labels, session);
    return {
      payload: assemblePayload({ session, labels, scores, writing }),
      extras: { hints: writing.hints, teacherFeedback: writing.teacherFeedback, tones: labels.tones, rubric: scores.rubric },
      scores,
      labels,
      usage: { inputTokens: 0, outputTokens: 0, costUsd: 0 },
      warnings: [],
    };
  };

export interface LabDeps {
  db: Db;
  /** The production grader, for live grades. */
  live: () => GradeDeps;
  log: (line: string) => void;
}

/**
 * Development only: creates a real session in the database, scripts a consultation with the chosen performance, finishes it
 * and grades it, so `#/feedback/<id>` can be tested through the real routes without a voice session.
 */
export const createFeedbackLabRoutes = (resolve: () => LabDeps) =>
  new Hono().post('/feedback-lab/sessions', async (c) => {
    const deps = resolve();
    const parsed = LabRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: 'invalid lab request', issues: parsed.error.issues.slice(0, 5) }, 400);
    }
    const request = parsed.data;
    const student = identifyStudent(deps.db, { displayName: 'Feedback Lab', birthDate: '01-01-2000' });

    const patient = createPatientRoutes(() => ({ db: deps.db, apiKey: 'lab', mint: async () => ({ key: 'lab', model: 'lab' }) }));
    const started = await patient.request('/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId: student.id, block: request.block, level: request.level, mode: request.mode }),
    });
    const start = StartSessionResponseSchema.safeParse(await started.json());
    if (!start.success) {
      return c.json({ error: 'the patient route could not start a session' }, 500);
    }
    const session = getSession(deps.db, start.data.sessionId);
    if (!session) {
      return c.json({ error: 'session not stored' }, 500);
    }

    const script = scriptConsultation(session, request, start.data.openingLine);
    const end = script.transcript.at(-1)?.at ?? 0;
    const mood = session.maskSnapshot.startState;
    const kind = CUE_REPLY[request.cues].tone;
    const exit = {
      anxiety: Math.max(0, Math.min(10, mood.anxiety + (kind === 'dismissive' ? 2 : -1))),
      trust: Math.max(0, Math.min(10, mood.trust + (kind === 'empathic' ? 3 : kind === 'dismissive' ? -2 : 1))),
      frustration: Math.max(0, Math.min(10, mood.frustration + (kind === 'dismissive' ? 2 : 0))),
      understanding: Math.max(0, Math.min(10, mood.understanding + 2)),
    };
    finishSession(deps.db, {
      sessionId: session.id,
      liveAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      endReason: 'student',
      transcript: script.transcript,
      stateLog: [
        { at: 0, mood: 'neutral', state: mood },
        { at: end, mood: kind === 'dismissive' ? 'worried' : 'neutral', state: exit },
      ],
      report: script.report,
    });

    const gradeDeps: GradeDeps =
      request.grader === 'live'
        ? deps.live()
        : {
            db: deps.db,
            model: 'lab-scripted',
            log: deps.log,
            grade: scriptedGrade(script.labels),
            labelTranscript: async (): Promise<TranscriptStage> => {
              throw new Error('the scripted lab grader has no early stage');
            },
          };
    void startGrading(gradeDeps, session.id);
    deps.log(`feedback lab: session ${session.id} (${session.caseSnapshot.title}) finished, ${request.grader} grading started`);
    return c.json({ sessionId: session.id, caseTitle: session.caseSnapshot.title, grader: request.grader }, 202);
  });
