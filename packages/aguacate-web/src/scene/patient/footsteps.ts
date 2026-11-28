import { MathUtils } from 'three';

import type { FootPose } from './rig';

interface Step {
  from: FootPose;
  to: FootPose;
  start: number;
  duration: number;
  lift: number;
}
const footAt = (initial: FootPose, steps: Step[], time: number): FootPose => {
  let planted = initial;
  for (const step of steps) {
    if (time < step.start) {
      break;
    }
    const t = (time - step.start) / step.duration;
    if (t < 1) {
      const swing = Math.sin(Math.PI * t);
      const ankle = step.from.ankle.clone().lerp(step.to.ankle, MathUtils.smoothstep(t, 0, 1));
      ankle.y += step.lift * swing ** 2 * (1 + 0.22 * Math.cos(Math.PI * t));
      return {
        ankle,
        yaw: MathUtils.lerp(step.from.yaw, step.to.yaw, MathUtils.smoothstep(t, 0, 1)),
        pitch: 0.15 * Math.sin(2 * Math.PI * t) * swing,
      };
    }
    planted = step.to;
  }
  return planted;
};

export const planFootsteps = (initial: readonly [FootPose, FootPose]) => {
  const steps: [Step[], Step[]] = [[], []];
  const addStep = (side: 0 | 1, to: FootPose, start: number, duration: number, lift: number) => {
    steps[side].push({ from: steps[side].at(-1)?.to ?? initial[side], to, start, duration, lift });
  };
  const feetAt = (time: number) => [footAt(initial[0], steps[0], time), footAt(initial[1], steps[1], time)] as const;
  return { addStep, feetAt };
};
