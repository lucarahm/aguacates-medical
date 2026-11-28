import { MathUtils, Vector3 } from 'three';

import { seatCenter } from '../room/layout';
import { attentiveIdle } from './idle';

import type { SeatedIdle } from './idle';
import type { FootPose, PatientPose, PatientRig } from './rig';

const stepSeconds = 0.49;
const stepCount = 4;
const walkingSeconds = stepCount * stepSeconds;
const turnSeconds = 0.84;
const sitSeconds = 1.28;
export const entranceDuration = walkingSeconds + turnSeconds + sitSeconds;

const approachZ = seatCenter.z + 0.57;
const startX = seatCenter.x + 1.91;
const turnX = seatCenter.x + 0.34;
const walkYaw = -Math.PI / 2;
const smooth = (t: number) => MathUtils.smoothstep(t, 0, 1);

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
      const ankle = step.from.ankle.clone().lerp(step.to.ankle, smooth(t));
      ankle.y += step.lift * swing;
      return { ankle, yaw: MathUtils.lerp(step.from.yaw, step.to.yaw, smooth(t)), pitch: Math.sin(2 * Math.PI * t) * 0.17 * swing };
    }
    planted = step.to;
  }
  return planted;
};

export const createEntrance = (rig: PatientRig, idle: SeatedIdle = attentiveIdle) => {
  const floor = (side: number, x: number, z: number, yaw: number): FootPose => ({ ankle: new Vector3(x, rig.ankleHeight[side]!, z), yaw, pitch: 0 });
  const standingY = rig.hipHeight - 0.079;
  const walkingX = (t: number) => MathUtils.lerp(startX, turnX, MathUtils.clamp(t / walkingSeconds, 0, 1));
  const initial = [floor(0, startX + 0.11, approachZ + 0.103, walkYaw), floor(1, startX - 0.11, approachZ - 0.103, walkYaw)] as const;
  const seatedFeet = [floor(0, seatCenter.x + 0.128, seatCenter.z + 0.5, 0.075), floor(1, seatCenter.x - 0.128, seatCenter.z + 0.5, -0.075)] as const;
  const steps: [Step[], Step[]] = [[], []];
  const addStep = (side: 0 | 1, to: FootPose, start: number, duration: number, lift: number) => {
    steps[side].push({ from: steps[side].at(-1)?.to ?? initial[side], to, start, duration, lift });
  };
  for (let i = 0; i < stepCount; i += 1) {
    const side = i % 2 === 0 ? 0 : 1;
    const start = i * stepSeconds;
    const x = walkingX(start + stepSeconds) - 0.172;
    addStep(side, floor(side, x, initial[side].ankle.z, walkYaw), start, stepSeconds * 0.94, 0.085);
  }
  addStep(0, seatedFeet[0], walkingSeconds + 0.01, 0.36, 0.061);
  addStep(1, seatedFeet[1], walkingSeconds + 0.39, 0.35, 0.055);

  const sample = (elapsed: number): PatientPose => {
    const time = Math.max(0, elapsed);
    const walk = Math.min(time, walkingSeconds);
    const turn = smooth((time - walkingSeconds) / turnSeconds);
    const sitProgress = MathUtils.clamp((time - walkingSeconds - turnSeconds) / sitSeconds, 0, 1);
    const descent = smooth((sitProgress - 0.12) / 0.88);
    const seated = smooth(sitProgress);
    const stride = Math.sin((Math.PI * walk) / stepSeconds) * (1 - turn);
    const bob = -0.024 * Math.sin((Math.PI * walk) / stepSeconds) ** 2;
    const hips = new Vector3(
      MathUtils.lerp(walkingX(walk), seatCenter.x, turn) + 0.012 * stride,
      MathUtils.lerp(standingY + bob - 0.029 * Math.sin(turn * Math.PI), seatCenter.y + 0.054, descent),
      MathUtils.lerp(MathUtils.lerp(approachZ, seatCenter.z + 0.5, turn), seatCenter.z + 0.048, descent),
    );
    const idlePose = idle(Math.max(0, time - entranceDuration));
    const idleWeight = smooth((time - entranceDuration) / 0.65);
    return {
      hips,
      yaw: MathUtils.lerp(walkYaw, 0, turn),
      feet: [footAt(initial[0], steps[0], time), footAt(initial[1], steps[1], time)],
      stride,
      lean: 0.052 * (1 - turn) + 0.43 * Math.sin(Math.PI * sitProgress) ** 2 + 0.047 * descent,
      seated,
      breath: idlePose.breath * idleWeight,
      torsoYaw: idlePose.torsoYaw * idleWeight - 0.036 * stride,
      headYaw: idlePose.headYaw * idleWeight,
      headPitch: idlePose.headPitch * idleWeight,
    };
  };
  return { sample };
};
