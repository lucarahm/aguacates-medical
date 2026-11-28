/**
 * Runs one examination through the whole WS4 pipeline and prints every step:
 * seed -> POST finish -> signals -> stage 1 labels -> quote check -> scores -> stage 2 writing -> stored grade -> GET feedback.
 *
 *   bun src/grader/e2e.ts          dry run: steps up to the signals and the cost estimate, no model call
 *   bun src/grader/e2e.ts --live   the full pipeline with two real model calls (about 1.5 US cents)
 *
 * Uses an in-memory database and the real routes. Run from packages/aguacate-server so Bun loads .env.
 */
import { Hono } from 'hono';

import { bandForScore, FinishSessionRequestSchema } from '@aguacate/shared';

import { getGradeReport, identifyStudent, insertSession, openDatabase } from '../db';
import { env } from '../env';
import { GRADER_DEFAULTS, priceFor } from './config';
import { gradeSession, labelTranscript, type GradeOutput } from './grade';
import { createGradeRoutes } from './index';
import { loadMockExam } from './mockExam';
import { SpendGuard } from './openai';
import { buildLabelsPrompt } from './prompts/labels';
import { defaultRubric } from './rubric';
import { gradingInFlight } from './runner';
import { computeSignals } from './signals';

const live = process.argv.includes('--live');
const mmss = (ms: number | null) => (ms === null ? '  -  ' : `${Math.floor(ms / 60000)}:${String(Math.round((ms % 60000) / 1000)).padStart(2, '0')}`);
const step = (n: number, title: string) => console.log(`\n${'='.repeat(78)}\n${n}. ${title}\n${'='.repeat(78)}`);

const exam = loadMockExam();
const rubric = defaultRubric();
const topic = (factId: string) => exam.caseSnapshot.facts.find((f) => f.id === factId)?.topic ?? factId;

step(1, 'Mock examination');
console.log(`case: ${exam.caseSnapshot.title} | patient ${exam.caseSnapshot.demographics.name}, ${exam.caseSnapshot.demographics.age}`);
for (const t of exam.transcript) {
  console.log(`  ${mmss(t.at)} ${t.speaker === 'student' ? 'STUDENT' : 'patient'}: ${t.text}`);
}
console.log(`report: ${JSON.stringify(exam.report)}`);

step(2, 'Seed the database: student and started session');
const db = openDatabase(':memory:');
const studentRow = identifyStudent(db, { displayName: 'Lena Beispiel', birthDate: '01-02-2001' });
insertSession(db, {
  ...exam,
  studentId: studentRow.id,
  status: 'started',
  liveAt: null,
  endedAt: null,
  endReason: null,
  transcript: [],
  stateLog: [],
  report: null,
});
console.log(`student ${studentRow.id}, session ${exam.id} inserted with status started`);

step(3, 'Signals (code, no model)');
const signals = computeSignals(exam);
console.log(signals);

const { system, user } = buildLabelsPrompt({ session: exam, rubric });
const price = priceFor(env.GRADER_MODEL);
const inTokens = Math.ceil((system.length + user.length) / 3);
console.log(
  `\nstage 1 prompt about ${inTokens} tokens; worst case ${((inTokens * price.input + GRADER_DEFAULTS.maxOutputTokens.labels * price.output) / 1e6).toFixed(4)} USD for stage 1 with model ${env.GRADER_MODEL}`,
);

if (!live) {
  console.log('\ndry run ends here. Add --live for the model calls and the rest of the pipeline.');
  process.exit(0);
}
if (!env.OPENAI_API_KEY) {
  console.error('OPENAI_API_KEY is empty. Run from packages/aguacate-server so Bun loads .env.');
  process.exit(1);
}

let captured: GradeOutput | undefined;
const guard = new SpendGuard(env.GRADER_MAX_SPEND_USD);
const logs: string[] = [];
const app = new Hono().route(
  '/api',
  createGradeRoutes(() => ({
    db,
    model: env.GRADER_MODEL,
    log: (line) => logs.push(line),
    grade: async (session) => {
      captured = await gradeSession({ session, rubric, guard, llm: { apiKey: env.OPENAI_API_KEY, model: env.GRADER_MODEL } });
      return captured;
    },
    labelTranscript: (session) => labelTranscript({ session, rubric, guard, llm: { apiKey: env.OPENAI_API_KEY, model: env.GRADER_MODEL } }),
  })),
);

step(4, 'POST /api/sessions/:id/finish');
const record = FinishSessionRequestSchema.parse({
  sessionId: exam.id,
  liveAt: exam.liveAt,
  endedAt: exam.endedAt,
  endReason: 'student',
  transcript: exam.transcript,
  stateLog: exam.stateLog,
  report: exam.report,
});
const started = performance.now();
const finish = await app.request(`/api/sessions/${exam.id}/finish`, {
  method: 'POST',
  body: JSON.stringify(record),
  headers: { 'Content-Type': 'application/json' },
});
console.log(`status ${finish.status}: ${await finish.text()}`);
const poll = await app.request(`/api/sessions/${exam.id}/feedback`);
console.log(`GET feedback right away: status ${poll.status} ${await poll.text()}`);
console.log('grading in the background ...');
await gradingInFlight(exam.id);
const seconds = ((performance.now() - started) / 1000).toFixed(1);

if (!captured) {
  console.log(`\ngrading failed:\n${logs.join('\n')}`);
  process.exit(1);
}
const out = captured;

step(5, 'Stage 1: labels from the model (after cleaning and the quote check)');
console.log('facts:');
for (const f of out.labels.facts) {
  console.log(`  ${f.elicited ? '[x]' : '[ ]'} ${topic(f.factId).padEnd(42)} ${mmss(f.at)}  ${f.quote ? `"${f.quote}"` : ''}\n      ${f.reasoning}`);
}
console.log('emotional cues:');
for (const c of out.labels.cues) {
  const cue = exam.caseSnapshot.emotionalCues.find((x) => x.id === c.cueId);
  console.log(`  ${c.response.padEnd(8)} cue "${cue?.statement}"\n      ${mmss(c.at)} ${c.quote ? `"${c.quote}"` : ''} | ${c.reasoning}`);
}
console.log('tones of the student:');
for (const t of out.labels.tones) {
  console.log(`  ${mmss(t.at)} ${t.tone.padEnd(22)} "${t.quote}"`);
}
console.log('Calgary-Cambridge:');
for (const c of out.labels.communication) {
  console.log(`  ${c.item.padEnd(13)} ${c.rating}/4  ${c.reasoning}`);
}
console.log(
  `report match: diagnosis ${out.labels.report.diagnosis}; differentials ${JSON.stringify(out.labels.report.differentials)}; next steps ${JSON.stringify(out.labels.report.nextSteps)}\n  ${out.labels.report.reasoning}`,
);
console.log('patient consistency flags:');
for (const c of out.labels.consistency) {
  console.log(`  ${mmss(c.at)} "${c.quote}" contradicts: ${topic(c.factId)} | affects student: ${c.affectsStudent}`);
}
if (out.labels.consistency.length === 0) {
  console.log('  (none)');
}
const quoteNotes = out.warnings.filter((w) => w.startsWith('quote check'));
console.log(`quote check: ${quoteNotes.length === 0 ? 'every quote found in the transcript' : `\n  ${quoteNotes.join('\n  ')}`}`);

step(6, `Scores (code, rubric ${out.scores.rubric.id}@${out.scores.rubric.version})`);
for (const d of out.scores.domains) {
  const parts = Object.entries(d.parts)
    .map(([k, v]) => `${k}=${Number.isInteger(v) ? v : v.toFixed(2)}`)
    .join(' ');
  console.log(`  ${d.domain.padEnd(14)} ${String(d.score).padStart(2)}/10  ${d.score === null ? '' : bandForScore(d.score).padEnd(10)} ${parts}`);
}

step(7, 'Stage 2: written feedback from the model');
const stored = getGradeReport(db, exam.id);
for (const d of stored?.payload.domains ?? []) {
  console.log(`  ${d.domain}: ${d.summary}`);
}
console.log('hints:');
for (const h of out.extras.hints) {
  console.log(`  [${h.domain}] ${h.at === null ? '' : `${mmss(h.at)} `}${h.quote ? `"${h.quote}" -> ` : ''}${h.advice}`);
}
console.log(`teacher feedback:\n  ${out.extras.teacherFeedback}`);
console.log(`what went well:\n  ${(stored?.payload.strengths ?? []).join('\n  ')}`);
console.log(`what to work on:\n  ${(stored?.payload.improvements ?? []).join('\n  ')}`);
console.log(`skill profile: ${(stored?.payload.profile ?? []).map((p) => `${p.axis} ${p.score}`).join(', ')}`);

step(8, 'Stored grade (admin view, numbers allowed)');
console.log(
  `model ${stored?.model}, overall band ${stored?.overallBand}, ${stored?.payload.findings.length} findings, ${stored?.payload.patientConsistency.length} consistency flags`,
);
console.log(`not stored until the contract change: ${out.extras.hints.length} hints, teacher feedback, ${out.extras.tones.length} tones`);

step(9, 'GET /api/sessions/:id/feedback (what the student receives)');
const res = await app.request(`/api/sessions/${exam.id}/feedback`);
const text = await res.text();
const body = JSON.parse(text) as {
  overallBand: string;
  overallScore: number;
  domains: { domain: string; band: string; score: number }[];
  patientConsistency: unknown[];
};
console.log(
  `status ${res.status}; overall ${body.overallBand}; ${body.domains.map((d) => `${d.domain} ${d.band}`).join(', ')}; ${body.patientConsistency.length} consistency notes shown`,
);
console.log(`scores: overall ${body.overallScore}; ${body.domains.map((d) => `${d.domain} ${d.score}`).join(', ')}`);

step(10, 'Cost and time');
console.log(
  `${seconds} s from finish to stored grade; ${out.usage.inputTokens} in / ${out.usage.outputTokens} out tokens; ~${out.usage.costUsd.toFixed(4)} USD`,
);
for (const line of logs) {
  console.log(`log: ${line}`);
}
