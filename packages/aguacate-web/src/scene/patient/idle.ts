import { MathUtils } from 'three';

export interface SeatedIdleOffsets {
  breath: number;
  torsoYaw: number;
  torsoRoll: number;
  headYaw: number;
  headPitch: number;
}

export type SeatedIdle = (seconds: number) => SeatedIdleOffsets;

const cycleSeconds = 8;
const breathAt = (t: number) => Math.sin((Math.PI * t) / 2);
const hold = (t: number, start: number, arrived: number, release: number, end: number) =>
  MathUtils.smootherstep(t, start, arrived) - MathUtils.smootherstep(t, release, end);

const breathing: SeatedIdle = (t) => ({
  breath: breathAt(t),
  torsoYaw: 0,
  torsoRoll: 0,
  headYaw: 0,
  headPitch: -0.016 * breathAt(t),
});

const weightShift: SeatedIdle = (seconds) => {
  const t = seconds % cycleSeconds;
  const shift = hold(t, 0.45, 2.1, 3.5, 5.2) - 0.4 * hold(t, 4.4, 5.8, 6.1, 7.8);
  return { ...breathing(t), torsoRoll: 0.105 * shift, torsoYaw: 0.085 * shift, headPitch: -0.035 * shift };
};

const lookAround: SeatedIdle = (seconds) => {
  const t = seconds % cycleSeconds;
  const left = hold(t, 0.35, 1.2, 2.25, 3.6);
  const right = hold(t, 2.65, 3.95, 5.45, 6.85);
  // The chest follows the glance a fraction later. Each hold lets the visor read in profile.
  const follow = hold(t, 0.65, 1.65, 2.4, 3.85) - hold(t, 3.0, 4.45, 5.65, 7.2);
  return { ...breathing(t), headYaw: 0.52 * left - 0.63 * right, headPitch: -0.07 * left + 0.06 * right, torsoYaw: 0.11 * follow };
};

export const seatedIdles = { breathing, weightShift, lookAround };
const sequence = [breathing, weightShift, lookAround];

// Every clip starts and ends in the same seated pose and shares the same breath phase.
export const seatedIdleSequence: SeatedIdle = (seconds) => sequence[Math.floor(seconds / cycleSeconds) % sequence.length]!(seconds % cycleSeconds);
