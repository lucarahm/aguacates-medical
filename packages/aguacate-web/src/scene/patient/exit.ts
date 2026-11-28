import { MathUtils, Vector3 } from 'three';

import { entranceDuration, standingAtChair } from './entrance';
import { planFootsteps } from './footsteps';

import type { createEntrance } from './entrance';
import type { FootPose } from './rig';

const releaseSeconds = entranceDuration - standingAtChair;
const pivotSeconds = 1.05;
const stepSeconds = 0.52;
const steps = 10;
const walkYaw = -Math.PI / 2;

/** `angry`: the patient was insulted and storms out, faster, with a head shake and the chin down. */
export type ExitStyle = 'calm' | 'angry';
const angrySpeed = 1.45;

export const createExit = (entrance: ReturnType<typeof createEntrance>, fromTime = entranceDuration, style: ExitStyle = 'calm') => {
  const pendingEntrance = Math.max(0, entranceDuration - fromTime);
  const seated = entrance.sample(Math.max(entranceDuration, fromTime));
  const standing = entrance.sample(standingAtChair);
  const { addStep, feetAt } = planFootsteps(standing.feet);
  const duration = pendingEntrance + releaseSeconds + pivotSeconds + steps * stepSeconds;
  const pivotX = standing.hips.x - 0.17;
  const laneZ = standing.hips.z;
  const floor = (side: 0 | 1, x: number, z: number): FootPose => ({
    ankle: new Vector3(x, standing.feet[side].ankle.y, z),
    yaw: walkYaw,
    pitch: 0,
  });

  // The right foot leads the turn. Both feet face left before the patient strides away.
  addStep(1, floor(1, pivotX - 0.13, laneZ - 0.103), 0.06, 0.46, 0.058);
  addStep(0, floor(0, pivotX + 0.13, laneZ + 0.103), 0.55, 0.43, 0.052);
  const walkX = (t: number) => {
    const acceleration = Math.min(t, stepSeconds);
    return pivotX - 0.84 * (acceleration ** 2 / (2 * stepSeconds) + Math.max(0, t - stepSeconds));
  };
  for (let i = 0; i < steps; i += 1) {
    const side = i % 2 === 0 ? 0 : 1;
    const x = walkX((i + 1.5) * stepSeconds);
    addStep(side, floor(side, x, laneZ + (side === 0 ? 0.103 : -0.103)), pivotSeconds + i * stepSeconds + 0.035, stepSeconds - 0.07, 0.067);
  }

  const sampleAt = (elapsed: number) => {
    const t = MathUtils.clamp(elapsed, 0, duration) - pendingEntrance;
    if (t < 0) {
      return entrance.sample(fromTime + elapsed);
    }
    if (t <= releaseSeconds) {
      // Reuse the chair and lap contact poses in reverse, blending out whichever idle was playing.
      const pose = entrance.sample(entranceDuration - t);
      const idle = 1 - MathUtils.smootherstep(t, 0, 0.65);
      pose.breath += seated.breath * idle;
      pose.headPitch += seated.headPitch * idle;
      pose.headYaw += seated.headYaw * idle;
      pose.torsoYaw += seated.torsoYaw * idle;
      pose.torsoRoll += seated.torsoRoll * idle;
      pose.scratch = seated.scratch * idle;
      pose.scratchRub = seated.scratchRub;
      return pose;
    }
    const departure = t - releaseSeconds;
    const pivot = MathUtils.smootherstep(departure, 0, pivotSeconds);
    const walk = Math.max(0, departure - pivotSeconds);
    const weight = MathUtils.smoothstep(walk, 0, stepSeconds);
    const phase = (Math.PI * walk) / stepSeconds;
    const stride = Math.cos(phase) * weight;
    const support = -Math.sin(phase) * weight;
    const turnWeight = Math.sin(pivot * Math.PI);
    return {
      ...standing,
      hips: new Vector3(
        MathUtils.lerp(standing.hips.x, walkX(walk), pivot),
        standing.hips.y - 0.018 * turnWeight + (0.014 * Math.sin(phase) ** 2 - 0.026) * weight,
        laneZ + 0.024 * support,
      ),
      feet: feetAt(departure),
      yaw: walkYaw * pivot,
      headYaw: -0.2 * turnWeight,
      torsoYaw: -0.065 * turnWeight - 0.052 * stride,
      torsoRoll: -0.019 * support,
      hipTwist: 0.05 * stride,
      lean: 0.045 * weight,
      stride,
    };
  };
  if (style === 'calm') {
    return { sample: sampleAt, duration };
  }
  const sample = (elapsed: number) => {
    const scaled = elapsed * angrySpeed;
    const pose = sampleAt(scaled);
    const t = scaled - pendingEntrance;
    // A short head shake while getting up, then the chin stays down on the way out.
    const shake = MathUtils.smoothstep(t, 0, 0.25) * (1 - MathUtils.smoothstep(t, 1.1, 1.5));
    const chinDown = MathUtils.smoothstep(t, releaseSeconds - 0.6, releaseSeconds);
    return {
      ...pose,
      headYaw: pose.headYaw + 0.2 * shake * Math.sin(2 * Math.PI * 2.4 * t),
      headPitch: pose.headPitch + 0.1 * chinDown,
      lean: pose.lean + 0.05 * chinDown,
    };
  };
  return { sample, duration: duration / angrySpeed };
};
