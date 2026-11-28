/**
 * Grades the mock exam several times and shows how much the labels, scores and bands move between runs.
 * Only stage 1 (transcript labels and report match) and the code scoring run: the writing stage does not change scores.
 *
 *   bun src/grader/stability.ts                              dry run: cost estimate only
 *   bun src/grader/stability.ts --live                       5 runs, about 1 US cent each
 *   bun src/grader/stability.ts --live --runs 8 --effort medium
 *
 * Run from packages/aguacate-server so Bun loads .env.
 */
import { bandForScore } from '@aguacate/shared';

import { env } from '../env';
import { GRADER_DEFAULTS, priceFor } from './config';
import { cleanLabels, labelTranscript, matchReport } from './grade';
import { loadMockExam } from './mockExam';
import { SpendGuard, type LlmUsage } from './openai';
import { buildLabelsPrompt, buildReportPrompt } from './prompts/labels';
import { verifyQuotes } from './quotes';
import { defaultRubric } from './rubric';
import { scoreSession, type ScoreResult } from './score';
import { computeSignals } from './signals';

import type { GradeLabels } from './labels';

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const live = args.includes('--live');
const runs = Math.min(10, Math.max(2, Number(flag('--runs') ?? 5)));
const effort = flag('--effort') ?? GRADER_DEFAULTS.reasoningEffort.labels;

const exam = loadMockExam();
const rubric = defaultRubric();
const prompts = [buildLabelsPrompt({ session: exam, rubric }), buildReportPrompt({ session: exam })];
const promptChars = prompts.reduce((sum, p) => sum + p.system.length + p.user.length, 0);
const price = priceFor(env.GRADER_MODEL);
const outputCap = GRADER_DEFAULTS.maxOutputTokens.labels + GRADER_DEFAULTS.maxOutputTokens.report;
const perRunWorstCase = (Math.ceil(promptChars / 3) * price.input + outputCap * price.output) / 1e6;

console.log(`model ${env.GRADER_MODEL}, effort ${effort}, ${runs} runs, worst case ${(perRunWorstCase * runs).toFixed(3)} USD in total`);
if (!live) {
  console.log('dry run. Add --live to make the calls.');
  process.exit(0);
}
if (!env.OPENAI_API_KEY) {
  console.error('OPENAI_API_KEY is empty. Run from packages/aguacate-server so Bun loads .env.');
  process.exit(1);
}

const guard = new SpendGuard(env.GRADER_MAX_SPEND_USD);
const signals = computeSignals(exam);

interface Run {
  labels: GradeLabels;
  scores: ScoreResult;
  usage: LlmUsage;
  seconds: number;
}

const one = async (): Promise<Run> => {
  const started = performance.now();
  const llm = { apiKey: env.OPENAI_API_KEY, model: env.GRADER_MODEL };
  const [transcript, report] = await Promise.all([
    labelTranscript({ session: exam, llm, guard, rubric, effort }),
    matchReport({ session: exam, llm, guard }),
  ]);
  const { labels } = verifyQuotes(cleanLabels({ ...transcript.labels, report: report.report }, exam, rubric), exam);
  return {
    labels,
    scores: scoreSession({ session: exam, labels, signals, rubric }),
    usage: {
      inputTokens: transcript.usage.inputTokens + report.usage.inputTokens,
      outputTokens: transcript.usage.outputTokens + report.usage.outputTokens,
      costUsd: transcript.usage.costUsd + report.usage.costUsd,
    },
    seconds: (performance.now() - started) / 1000,
  };
};

const settled = await Promise.allSettled(Array.from({ length: runs }, one));
const done = settled.flatMap((s) => (s.status === 'fulfilled' ? [s.value] : []));
for (const s of settled) {
  if (s.status === 'rejected') {
    console.log(`run failed: ${s.reason instanceof Error ? s.reason.message : String(s.reason)}`);
  }
}
if (done.length === 0) {
  process.exit(1);
}

const cell = (values: string[]) => {
  const counts = new Map<string, number>();
  for (const v of values) {
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  const stable = counts.size === 1;
  return `${stable ? 'stable  ' : 'VARIES  '} ${[...counts.entries()].map(([v, n]) => `${v} x${n}`).join(', ')}`;
};

console.log(
  `\n${done.length} runs, ${done.reduce((s, r) => s + r.usage.costUsd, 0).toFixed(4)} USD, ${Math.max(...done.map((r) => r.seconds)).toFixed(1)} s for the slowest run\n`,
);

console.log('FACTS (elicited?)');
for (const fact of exam.caseSnapshot.facts) {
  console.log(`  ${fact.topic.padEnd(42)} ${cell(done.map((r) => String(r.labels.facts.find((l) => l.factId === fact.id)?.elicited ?? 'missing')))}`);
}
console.log('EMOTIONAL CUES');
for (const cue of exam.caseSnapshot.emotionalCues) {
  console.log(
    `  ${cue.statement.slice(0, 42).padEnd(42)} ${cell(done.map((r) => r.labels.cues.find((l) => l.cueId === cue.id)?.response ?? 'missing'))}`,
  );
}
console.log('PATIENT CONSISTENCY');
console.log(
  `  ${'arm pain denial flagged'.padEnd(42)} ${cell(done.map((r) => String(r.labels.consistency.some((c) => exam.caseSnapshot.facts.find((f) => f.id === c.factId)?.topic.startsWith('Radiation')))))}`,
);
console.log(
  `  ${'any other flag'.padEnd(42)} ${cell(done.map((r) => String(r.labels.consistency.some((c) => !exam.caseSnapshot.facts.find((f) => f.id === c.factId)?.topic.startsWith('Radiation')))))}`,
);
console.log('NEGATIVE TONES');
console.log(
  `  ${'4:56 "Let\'s not worry about that now"'.padEnd(42)} ${cell(done.map((r) => r.labels.tones.find((t) => t.at === 296000)?.tone ?? 'missing'))}`,
);
console.log('COMMUNICATION');
for (const item of ['initiate', 'gather', 'structure', 'relationship', 'explain', 'close'] as const) {
  console.log(`  ${item.padEnd(42)} ${cell(done.map((r) => String(r.labels.communication.find((c) => c.item === item)?.rating ?? 'missing')))}`);
}
console.log('REPORT');
console.log(`  ${'diagnosis'.padEnd(42)} ${cell(done.map((r) => r.labels.report.diagnosis))}`);
console.log(`  ${'differentials matched'.padEnd(42)} ${cell(done.map((r) => String(r.labels.report.differentials.length)))}`);
console.log(`  ${'next steps matched'.padEnd(42)} ${cell(done.map((r) => String(r.labels.report.nextSteps.length)))}`);

console.log('\nSCORES AND BANDS');
for (const domain of ['history', 'communication', 'empathy', 'reasoning', 'global'] as const) {
  const scores = done.map((r) => r.scores.domains.find((d) => d.domain === domain)?.score ?? null);
  const bands = scores.map((s) => (s === null ? 'none' : bandForScore(s)));
  console.log(`  ${domain.padEnd(14)} scores ${scores.join(' ').padEnd(16)} bands ${cell(bands)}`);
}
