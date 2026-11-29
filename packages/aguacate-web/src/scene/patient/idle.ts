import { MathUtils } from 'three';

export interface SeatedIdleOffsets {
  breath: number;
  torsoYaw: number;
  torsoRoll: number;
  headYaw: number;
  headPitch: number;
  scratch: number;
  scratchRub: number;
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
  scratch: 0,
  scratchRub: 0,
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

const headScratch: SeatedIdle = (seconds) => {
  const t = seconds % cycleSeconds;
  const raise = hold(t, 0.65, 2.2, 3.95, 5.6);
  const rubbing = hold(t, 2.2, 2.5, 3.6, 3.9);
  // The head tilts into the hand while the fingers rub back and forth.
  return {
    ...breathing(t),
    scratch: raise,
    scratchRub: rubbing * Math.sin(2 * Math.PI * 2.1 * (t - 2.2)),
    headPitch: -0.016 * breathAt(t) + 0.09 * raise,
    headYaw: 0.06 * raise,
    torsoRoll: 0.05 * raise,
    torsoYaw: 0.04 * raise,
  };
};

export const seatedIdles = { breathing, weightShift, lookAround, headScratch };
const clips = [breathing, weightShift, lookAround, headScratch];

// Every clip starts and ends in the same seated pose and shares the same breath phase,
// so any order joins cleanly. Each cycle picks a random clip, never the one before it.
export const createRandomSeatedIdle = (random: () => number = Math.random): SeatedIdle => {
  const picks: number[] = [];
  return (seconds) => {
    const cycle = Math.floor(seconds / cycleSeconds);
    while (picks.length <= cycle) {
      const previous = picks.at(-1);
      const options = clips.map((_, index) => index).filter((index) => index !== previous);
      picks.push(options[Math.floor(random() * options.length)]!);
    }
    return clips[picks[cycle]!]!(seconds % cycleSeconds);
  };
};
