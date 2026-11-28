/**
 * Dry run or live run of the grader on the fixture session.
 *
 *   bun src/grader/dev.ts                         dry run: prints the size of both prompts and the worst case cost, calls nothing
 *   bun src/grader/dev.ts --live                  one real grade: two model calls, prints usage, cost and agreement with fixtureLabels()
 *   bun src/grader/dev.ts --live --model <name>   same with another model, to compare models on the same session
 *
 * The key never leaves the server process and is never printed.
 */
import { env } from '../env';
import { GRADER_DEFAULTS, priceFor } from './config';
import { fixtureLabels, loadFixtureSession } from './fixtures';
import { gradeSession } from './grade';
import { SpendGuard } from './openai';
import { buildLabelsPrompt } from './prompts/labels';
import { defaultRubric } from './rubric';

const args = process.argv.slice(2);
const live = args.includes('--live');
const modelFlag = args.indexOf('--model');
const model = modelFlag >= 0 ? (args[modelFlag + 1] ?? env.GRADER_MODEL) : env.GRADER_MODEL;
const guard = new SpendGuard(env.GRADER_MAX_SPEND_USD);

const session = loadFixtureSession();
const rubric = defaultRubric();
const { system, user } = buildLabelsPrompt({ session, rubric });
const price = priceFor(model);
const inputTokens = Math.ceil((system.length + user.length) / 3);
const worstCase = (inputTokens * price.input + GRADER_DEFAULTS.maxOutputTokens.labels * price.output) / 1_000_000;

console.log(`model: ${model}  (price per 1M tokens: ${price.input} in, ${price.output} out)`);
console.log(`stage 1 prompt: ${system.length + user.length} characters, about ${inputTokens} tokens`);
console.log(`stage 1 worst case: ${worstCase.toFixed(4)} USD with the ${GRADER_DEFAULTS.maxOutputTokens.labels} token output cap`);
console.log(`spend limit for this run: ${guard.maxUsd} USD (GRADER_MAX_SPEND_USD)`);

if (!live) {
  console.log('\ndry run, nothing was sent. Add --live to make the real calls.');
  process.exit(0);
}

if (!env.OPENAI_API_KEY) {
  console.error('\nOPENAI_API_KEY is empty. Put it in packages/aguacate-server/.env and run the script from that folder.');
  process.exit(1);
}

const started = performance.now();
const out = await gradeSession({ session, rubric, guard, llm: { apiKey: env.OPENAI_API_KEY, model } });
const seconds = (performance.now() - started) / 1000;

const reference = fixtureLabels();
const factAgreement = reference.facts.filter((r) => out.labels.facts.find((l) => l.factId === r.factId)?.elicited === r.elicited).length;
const cueAgreement = reference.cues.filter((r) => out.labels.cues.find((l) => l.cueId === r.cueId)?.response === r.response).length;

console.log(`\ntime: ${seconds.toFixed(1)} s`);
console.log(`tokens: ${out.usage.inputTokens} in, ${out.usage.outputTokens} out, estimated cost ${out.usage.costUsd.toFixed(4)} USD`);
console.log(
  `scores: ${out.scores.domains.map((d) => `${d.domain} ${d.score}`).join(', ')}  (reference run: history 5, communication 7, empathy 7, reasoning 5, global 6)`,
);
console.log(
  `agreement with the reference labels: facts ${factAgreement} of ${reference.facts.length}, cues ${cueAgreement} of ${reference.cues.length}, report diagnosis ${out.labels.report.diagnosis} (reference ${reference.report.diagnosis})`,
);
console.log(`student turns labelled with a tone: ${out.labels.tones.length} of ${session.transcript.filter((t) => t.speaker === 'student').length}`);
console.log(`hints: ${out.extras.hints.length}`);
console.log(`\nteacher feedback:\n${out.extras.teacherFeedback || '(none)'}`);
for (const warning of out.warnings) {
  console.log(`warning: ${warning}`);
}

for (const r of reference.cues) {
  const got = out.labels.cues.find((l) => l.cueId === r.cueId);
  if (got?.response !== r.response) {
    console.log(
      `\ncue disagreement: reference ${r.response}, model ${got?.response ?? 'missing'}\n  model quote: ${got?.quote ?? '(none)'}\n  model reason: ${got?.reasoning ?? '(none)'}`,
    );
  }
}
