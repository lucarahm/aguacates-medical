import type { Domain, ProfileScore } from '@aguacate/shared';

import { RATING_MAX, type CalgaryItem, type GradeLabels } from './labels';

import type { Rubric } from './rubric';
import type { ScoreResult } from './score';

const toScore = (value: number | null): number | null => (value === null ? null : Math.min(10, Math.max(0, Math.round(value * 10))));

/**
 * The skill profile behind the four domain scores: five Calgary-Cambridge axes from the item ratings, and the empathy,
 * history and reasoning scores as the other three. Computed in code, no model call.
 * An item the student never did is 0, which is feedback too; an item the model did not rate counts the same way, like a
 * fact it did not label. Only an item the rubric switched off has no value, and its axis is left out.
 */
export const skillProfile = (labels: GradeLabels, scores: ScoreResult, rubric: Rubric): ProfileScore[] => {
  const item = (name: CalgaryItem): number | null => {
    if (rubric.communication.itemWeights[name] === 0) {
      return null;
    }
    return (labels.communication.find((c) => c.item === name)?.rating ?? 0) / RATING_MAX;
  };
  const mean = (values: (number | null)[]): number | null => {
    const present = values.filter((v): v is number => v !== null);
    return present.length === 0 ? null : present.reduce((a, b) => a + b, 0) / present.length;
  };
  const domain = (name: Domain): number | null => scores.domains.find((d) => d.domain === name)?.score ?? null;

  return [
    { axis: 'opening', score: toScore(item('initiate')) },
    { axis: 'gathering', score: toScore(item('gather')) },
    { axis: 'structure', score: toScore(item('structure')) },
    { axis: 'rapport', score: toScore(item('relationship')) },
    { axis: 'explaining', score: toScore(mean([item('explain'), item('close')])) },
    { axis: 'emotions', score: domain('empathy') },
    // The facts axis shows what was asked: the share found before the diagnosis credit of the history score.
    { axis: 'facts', score: toScore(scores.domains.find((d) => d.domain === 'history')?.parts.rawCoverage ?? null) },
    { axis: 'diagnosis', score: domain('reasoning') },
  ];
};
