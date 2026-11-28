import { MathUtils, Vector3 } from 'three';

import { chairPullIn, seatCenter } from '../room/layout';
import { planFootsteps } from './footsteps';
import { createRandomSeatedIdle } from './idle';

import type { SeatedIdle } from './idle';
import type { FootPose, PatientPose, PatientRig } from './rig';

const stepSeconds = 0.54;
const stepCount = 4;
const walkingSeconds = stepCount * stepSeconds;
const turnSeconds = 0.97;
const sitSeconds = 1.45;
export const standingAtChair = walkingSeconds + turnSeconds;
const seatedAt = standingAtChair + sitSeconds;
const pullInSeconds = 1.65;
export const entranceDuration = seatedAt + pullInSeconds;

const pulledOutZ = seatCenter.z - chairPullIn;
const approachZ = pulledOutZ + 0.5;
const startX = seatCenter.x + 1.91;
const turnX = seatCenter.x + 0.34;
const walkYaw = -Math.PI / 2;
const smooth = (t: number) => MathUtils.smoothstep(t, 0, 1);

export const createEntrance = (rig: PatientRig, idle: SeatedIdle = createRandomSeatedIdle()) => {
  const floor = (side: number, x: number, z: number, yaw: number): FootPose => ({ ankle: new Vector3(x, rig.ankleHeight[side]!, z), yaw, pitch: 0 });
  const standingY = rig.hipHeight - 0.084 * rig.scale;
  const plantedZ = pulledOutZ + 0.5 * rig.scale;
  // Already moving at the doorway, then brake over the last step before pivoting.
  const brakeStart = walkingSeconds - stepSeconds;
  const walkingX = (time: number) => {
    const t = MathUtils.clamp(time, 0, walkingSeconds);
    const brake = Math.max(0, t - brakeStart);
    const travelled = t - (brake * brake) / (2 * stepSeconds);
    return MathUtils.lerp(startX, turnX, travelled / (walkingSeconds - stepSeconds / 2));
  };
  const initial = [floor(0, startX + 0.19, approachZ + 0.103, walkYaw), floor(1, startX - 0.245, approachZ - 0.103, walkYaw)] as const;
  const seatedFeet = [
    floor(0, seatCenter.x + 0.134 * rig.scale, plantedZ + 0.032, 0.105),
    floor(1, seatCenter.x - 0.126 * rig.scale, plantedZ - 0.022, -0.055),
  ] as const;
  const { addStep, feetAt } = planFootsteps(initial);
  for (let i = 0; i < stepCount; i += 1) {
    const side = i % 2 === 0 ? 0 : 1;
    const start = i * stepSeconds;
    const landing = start + stepSeconds;
    const x = i === stepCount - 1 ? turnX - 0.06 : walkingX(landing + stepSeconds * 0.53);
    addStep(side, floor(side, x, initial[side].ankle.z, walkYaw), start + 0.04, stepSeconds - 0.075, i === stepCount - 1 ? 0.048 : 0.073);
  }
  addStep(0, seatedFeet[0], walkingSeconds + 0.02, 0.41, 0.061);
  addStep(1, seatedFeet[1], walkingSeconds + 0.48, 0.4, 0.055);

  // Take up the distance in two short foot placements as the patient draws the chair in.
  for (const side of [0, 1] as const) {
    const foot = seatedFeet[side];
    addStep(side, floor(side, foot.ankle.x, foot.ankle.z + chairPullIn, foot.yaw), seatedAt + 0.08 + side * 0.76, 0.7, 0.022);
  }

  const sample = (elapsed: number): PatientPose & { chairOffsetZ: number } => {
    const time = Math.max(0, elapsed);
    const walk = Math.min(time, walkingSeconds);
    const turn = smooth((time - walkingSeconds) / turnSeconds);
    const sitProgress = MathUtils.clamp((time - walkingSeconds - turnSeconds) / sitSeconds, 0, 1);
    const descent = smooth((sitProgress - 0.12) / 0.88);
    const seated = smooth(sitProgress);
    const pull = MathUtils.smootherstep(time, seatedAt, entranceDuration - 0.2);
    const pullEffort = Math.sin(Math.PI * pull) ** 2;
    const settling = Math.sin(Math.PI * seated) ** 2;
    const phase = (Math.PI * walk) / stepSeconds;
    const walkingWeight = 1 - smooth((walk - brakeStart) / stepSeconds);
    // Arms oppose the forward foot at heel strike. Weight shifts over the planted leg at midstance.
    const stride = Math.cos(phase) * walkingWeight;
    const support = -Math.sin(phase) * walkingWeight;
    const bob = (0.014 * Math.sin(phase) ** 2 - 0.026) * walkingWeight;
    const hips = new Vector3(
      MathUtils.lerp(walkingX(walk), seatCenter.x, turn) + 0.021 * settling,
      MathUtils.lerp(standingY + bob - 0.029 * Math.sin(turn * Math.PI), seatCenter.y + 0.054 * rig.scale, descent),
      MathUtils.lerp(MathUtils.lerp(approachZ + 0.024 * support, plantedZ - 0.1, turn), pulledOutZ + 0.048 * rig.scale, descent) + chairPullIn * pull,
    );
    const idlePose = idle(Math.max(0, time - entranceDuration));
    const idleWeight = smooth((time - entranceDuration) / 0.65);
    return {
      hips,
      lapLift: 0.035 * Math.sin(Math.PI * pull),
      chairOffsetZ: chairPullIn * (pull - 1),
      yaw: MathUtils.lerp(walkYaw, 0, turn),
      hipTwist: 0.05 * stride,
      feet: feetAt(time),
      stride,
      lean: 0.045 * walkingWeight + 0.38 * Math.sin(Math.PI * sitProgress) ** 2 + 0.115 * descent + 0.055 * pullEffort,
      seated,
      breath: idlePose.breath * idleWeight,
      torsoYaw: idlePose.torsoYaw * idleWeight - 0.052 * stride + 0.058 * settling,
      torsoRoll: idlePose.torsoRoll * idleWeight - 0.019 * support - 0.042 * settling,
      headYaw: idlePose.headYaw * idleWeight,
      headPitch: idlePose.headPitch * idleWeight,
      scratch: idlePose.scratch * idleWeight,
      scratchRub: idlePose.scratchRub,
    };
  };
  return { sample };
};
