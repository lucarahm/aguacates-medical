import { Euler, MathUtils, Matrix4, Quaternion, SkinnedMesh, Vector3 } from 'three';

import type { Bone, Object3D } from 'three';

export interface FootPose {
  ankle: Vector3;
  yaw: number;
  pitch: number;
}

export interface PatientPose {
  hips: Vector3;
  lapLift: number;
  yaw: number;
  feet: readonly [FootPose, FootPose];
  hipTwist: number;
  stride: number;
  lean: number;
  seated: number;
  breath: number;
  torsoYaw: number;
  torsoRoll: number;
  headYaw: number;
  headPitch: number;
  scratch: number;
  scratchRub: number;
}

const up = new Vector3(0, 1, 0);
const rigUpright = new Quaternion().setFromEuler(new Euler(-0.275, 0, 0));
const jointPrefix = (bone: Bone) => bone.name.replace(/_\d+$/, '');

const rotationFromAxes = (lengthwise: Vector3, crosswise: Vector3) => {
  const y = lengthwise.normalize();
  const x = crosswise.addScaledVector(y, -crosswise.dot(y)).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y)));
};

export const createPatientRig = (model: Object3D, patientScale: number) => {
  const meshes: SkinnedMesh[] = [];
  model.traverse((obj) => {
    if (obj instanceof SkinnedMesh) {
      meshes.push(obj);
      obj.frustumCulled = false;
    }
  });
  const skeleton = meshes[0]?.skeleton;
  if (!skeleton) {
    throw new Error('Patient asset is missing its skeleton');
  }

  const binds = new Map(
    skeleton.bones.map((bone, index) => {
      const matrix = skeleton.boneInverses[index]!.clone().invert();
      return [bone, { position: new Vector3().setFromMatrixPosition(matrix), rotation: new Quaternion().setFromRotationMatrix(matrix) }];
    }),
  );
  const get = (name: string) => {
    const bone = skeleton.bones.find((candidate) => jointPrefix(candidate) === name);
    if (!bone) {
      throw new Error(`Patient asset is missing the ${name} bone`);
    }
    return bone;
  };
  const hips = get('spine');
  const root = hips.parent!;
  const lowerSpine = get('spine001');
  const middleSpine = get('spine002');
  const chest = get('spine003');
  const head = get('spine006');
  const chains = (['L', 'R'] as const).map((side) => {
    const foot = get(`foot${side}`);
    const toe = get(`toe${side}`);
    const heel = get(`heel02${side}`);
    return {
      thigh: get(`thigh${side}`),
      shin: get(`shin${side}`),
      foot,
      toe,
      heel,
      collarbone: get(`shoulder${side}`),
      upperArm: get(`upper_arm${side}`),
      forearm: get(`forearm${side}`),
      hand: get(`hand${side}`),
    };
  });

  // Restore the inverse bind transforms. The source GLBs open on a frame of their dance clip.
  for (const [bone, bind] of binds) {
    const parent = binds.get(bone.parent as Bone);
    const inverse = parent?.rotation.clone().invert() ?? new Quaternion();
    bone.position.copy(bind.position);
    if (parent) {
      bone.position.sub(parent.position).applyQuaternion(inverse);
    }
    bone.quaternion.copy(inverse.multiply(bind.rotation));
    bone.scale.setScalar(1);
  }
  model.updateMatrixWorld(true);
  root.parent!.updateWorldMatrix(true, false);
  root.matrix.copy(root.parent!.matrixWorld).invert();
  root.matrix.decompose(root.position, root.quaternion, root.scale);
  root.updateMatrixWorld(true);

  // Apply scale after resetting the asset's authored root transform. Targets stay in room metres.
  model.scale.multiplyScalar(patientScale);
  model.updateMatrixWorld(true);
  const collarRest = chains.map(({ collarbone }) => collarbone.quaternion.clone());

  const worldRotation = (bone: Bone, rotation: Quaternion) => {
    bone.quaternion.copy(bone.parent!.getWorldQuaternion(new Quaternion()).invert().multiply(rotation));
    bone.updateMatrixWorld(true);
  };
  const aimedRotation = (child: Bone, direction: Vector3, reference: Quaternion) => {
    const naturalDirection = child.position.clone().normalize().applyQuaternion(reference);
    return new Quaternion().setFromUnitVectors(naturalDirection, direction.clone().normalize()).multiply(reference);
  };
  const aim = (bone: Bone, child: Bone, direction: Vector3, reference: Quaternion) => {
    worldRotation(bone, aimedRotation(child, direction, reference));
  };
  const bonePosition = (bone: Bone) => bone.getWorldPosition(new Vector3());
  const orientedBind = (bone: Bone, rotation: Quaternion) => rotation.clone().multiply(binds.get(bone)!.rotation);

  const chainDirections = (first: Bone, second: Bone, end: Bone, target: Vector3, pole: Vector3) => {
    const origin = bonePosition(first);
    const goal = target.clone().sub(origin);
    const a = second.position.length() * patientScale;
    const b = end.position.length() * patientScale;
    const distance = Math.min(a + b - 0.0001, Math.max(Math.abs(a - b) + 0.0001, goal.length()));
    const direction = goal.normalize();
    const axis = pole.clone().addScaledVector(direction, -pole.dot(direction)).normalize();
    const along = (a * a - b * b + distance * distance) / (2 * distance);
    const bend = origin
      .clone()
      .addScaledVector(direction, along)
      .addScaledVector(axis, Math.sqrt(Math.max(0, a * a - along * along)));
    return [bend.clone().sub(origin), origin.addScaledVector(direction, distance).sub(bend)] as const;
  };
  const solveChain = (first: Bone, second: Bone, end: Bone, target: Vector3, pole: Vector3, facing: Quaternion) => {
    const [upper, lower] = chainDirections(first, second, end, target, pole);
    aim(first, second, upper, orientedBind(first, facing));
    aim(second, end, lower, orientedBind(second, facing));
  };

  const rootInverse = root.matrixWorld.clone().invert();
  const hipHeight = (Math.min(...chains.map(({ shin, foot }) => shin.position.length() + foot.position.length())) + 0.09) * patientScale;
  const footCorrection = chains.map(({ foot, toe, heel }) => {
    const sole = binds.get(toe)!.position.clone().sub(binds.get(heel)!.position);
    const pitch = Math.atan2(sole.y, sole.z);
    const pitchRotation = new Quaternion().setFromEuler(new Euler(pitch, 0, 0));
    return orientedBind(foot, pitchRotation);
  });
  const ankleHeight = chains.map(({ foot, toe, heel }, side) => {
    let sole = 0;
    // Measure ankle height from vertices influenced by this foot, with the sole level.
    const ids = [foot, toe, get(side === 0 ? 'toeL_end' : 'toeR_end'), heel].map((bone) => skeleton.bones.indexOf(bone));
    const inverseBind = skeleton.boneInverses[skeleton.bones.indexOf(foot)]!;
    for (const mesh of meshes) {
      const positions = mesh.geometry.getAttribute('position');
      const joints = mesh.geometry.getAttribute('skinIndex');
      const weights = mesh.geometry.getAttribute('skinWeight');
      for (let i = 0; i < positions.count; i += 1) {
        const influence = [0, 1, 2, 3].reduce((sum, j) => sum + (ids.includes(joints.getComponent(i, j)) ? weights.getComponent(i, j) : 0), 0);
        if (influence > 0.85) {
          const point = new Vector3().fromBufferAttribute(positions, i).applyMatrix4(inverseBind).applyQuaternion(footCorrection[side]!);
          sole = Math.min(sole, point.y);
        }
      }
    }
    return -sole * patientScale + 0.003;
  });

  const apply = (pose: PatientPose) => {
    const heading = new Quaternion().setFromAxisAngle(up, pose.yaw);
    const facing = heading.clone().multiply(rigUpright);
    const forward = new Vector3(0, 0, 1).applyQuaternion(heading);
    hips.position.copy(pose.hips).applyMatrix4(rootInverse);
    const pelvis = heading.clone().multiply(new Quaternion().setFromAxisAngle(up, pose.hipTwist)).multiply(rigUpright);
    worldRotation(hips, orientedBind(hips, pelvis));

    for (const [bone, portion] of [
      [lowerSpine, 0.43],
      [middleSpine, 0.74],
      [chest, 1],
    ] as const) {
      const tilt = new Quaternion().setFromEuler(
        new Euler((pose.lean + pose.breath * 0.019) * portion, pose.torsoYaw * portion, pose.torsoRoll * portion),
      );
      worldRotation(bone, orientedBind(bone, heading.clone().multiply(tilt).multiply(rigUpright)));
    }
    const gaze = new Quaternion().setFromEuler(new Euler(pose.headPitch + pose.lean * 0.18, pose.headYaw + pose.torsoYaw, pose.torsoRoll * 0.32));
    worldRotation(head, orientedBind(head, heading.clone().multiply(gaze).multiply(rigUpright)));

    for (const [side, chain] of chains.entries()) {
      const step = pose.feet[side]!;
      solveChain(chain.thigh, chain.shin, chain.foot, step.ankle, forward, facing);
      worldRotation(chain.foot, new Quaternion().setFromEuler(new Euler(step.pitch, step.yaw, 0, 'YXZ')).multiply(footCorrection[side]!));

      const sign = side === 0 ? 1 : -1;
      chain.collarbone.quaternion.copy(collarRest[side]!);
      chain.collarbone.updateMatrixWorld(true);
      const collarOrigin = bonePosition(chain.collarbone);
      const collarVector = bonePosition(chain.upperArm).sub(collarOrigin);
      const open = new Vector3(sign * 0.055, -0.008, 0.017).applyQuaternion(heading).multiplyScalar(pose.seated);
      aim(chain.collarbone, chain.upperArm, collarVector.add(open), chain.collarbone.getWorldQuaternion(new Quaternion()));

      const shoulder = bonePosition(chain.upperArm);
      const armLength = (chain.forearm.position.length() + chain.hand.position.length()) * patientScale;
      const relaxed = shoulder
        .clone()
        .add(
          new Vector3(
            sign * 0.113 * patientScale,
            -0.92 * armLength + 0.024 * Math.max(0, sign * pose.stride),
            0.018 + sign * pose.stride * 0.16,
          ).applyQuaternion(heading),
        );
      const thighStart = bonePosition(chain.thigh);
      const knee = bonePosition(chain.shin);
      const thighDirection = knee.clone().sub(thighStart).normalize();
      // Place the wrist near the middle of the thigh. The fingers follow its slope, with the palm down.
      const lap = thighStart
        .clone()
        .lerp(knee, side === 0 ? 0.56 : 0.48)
        .add(new Vector3(sign * 0.042, (side === 0 ? 0.11 : 0.128) * patientScale, 0));
      // Each wrist clears the flank on an outward arc before coming in over its thigh.
      const reach = side === 0 ? MathUtils.smoothstep(pose.seated, 0, 0.88) : MathUtils.smoothstep(pose.seated, 0.08, 1);
      const arc = 4 * reach * (1 - reach) * patientScale;
      const handTarget = relaxed.lerp(lap, reach).add(new Vector3(sign * 0.083, 0.071, 0.075).applyQuaternion(heading).multiplyScalar(arc));
      // Keep the palm above the rising knee until the pelvis has settled.
      handTarget.y += patientScale * (0.05 * Math.sin(Math.PI * pose.seated) + pose.lapLift);
      const elbows = new Vector3(sign * (0.42 + 0.98 * reach), -0.21, -0.8 + 0.44 * reach).applyQuaternion(heading);

      const hanging = rotationFromAxes(new Vector3(0, -1, 0.15), new Vector3(-1, 0, 0)).premultiply(heading);
      const palmDown = rotationFromAxes(thighDirection.add(new Vector3(-sign * 0.15, 0.08, 0)), new Vector3(-sign * 0.12, -sign, 0));
      const handRotation = hanging.slerp(palmDown, reach);

      const scratch = side === 1 ? pose.scratch : 0;
      if (scratch > 0) {
        const headRotation = head.getWorldQuaternion(new Quaternion());
        // Set the contact pose in head space and scale it to the character's reach.
        const forearmLength = chain.hand.position.length() * patientScale;
        const scalpWrist = new Vector3(-0.527, 0.08 + 0.022 * pose.scratchRub, -0.175)
          .applyQuaternion(headRotation)
          .multiplyScalar(forearmLength)
          .add(bonePosition(head));
        // The wrist passes in front of the shoulder on its way to the side of the scalp.
        const liftArc = new Vector3(-0.135, 0.06, 0.09).applyQuaternion(heading).multiplyScalar(4 * scratch * (1 - scratch) * patientScale);
        handTarget.lerp(scalpWrist, scratch).add(liftArc);
        const liftBlend = MathUtils.smoothstep(scratch, 0, 0.36);
        elbows.lerp(new Vector3(-1, -0.32, -0.18).applyQuaternion(heading), liftBlend);
        const [upper, lower] = chainDirections(chain.upperArm, chain.forearm, chain.hand, handTarget, elbows);
        upper.normalize();
        lower.normalize();

        // Use the bend plane as the elbow hinge. Roll the forearm around its own axis
        // so the palm turns inward without making the wrist swivel independently.
        const hinge = new Vector3().crossVectors(upper, lower).normalize();
        const upperRotation = aimedRotation(chain.forearm, upper, orientedBind(chain.upperArm, facing));
        worldRotation(chain.upperArm, upperRotation.slerp(rotationFromAxes(upper.clone(), hinge.clone()), liftBlend));
        const forearmRoll = new Quaternion().setFromAxisAngle(up, 1.15 * scratch);
        const rolledForearm = rotationFromAxes(lower.clone(), hinge).multiply(forearmRoll);
        const forearmRotation = aimedRotation(chain.hand, lower, orientedBind(chain.forearm, facing));
        worldRotation(chain.forearm, forearmRotation.slerp(rolledForearm, liftBlend));

        const fingers = new Vector3(0.44, 0.9, -0.06).normalize().applyQuaternion(headRotation);
        const wristLimit = MathUtils.degToRad(45) * MathUtils.smoothstep(scratch, 0.25, 0.9);
        const wristBend = new Quaternion().rotateTowards(new Quaternion().setFromUnitVectors(lower, fingers), wristLimit);
        handRotation.slerp(wristBend.multiply(rolledForearm), liftBlend);
      } else {
        solveChain(chain.upperArm, chain.forearm, chain.hand, handTarget, elbows, facing);
      }
      worldRotation(chain.hand, handRotation);
    }
    model.updateMatrixWorld(true);
  };

  return { scale: patientScale, hipHeight, ankleHeight, apply };
};

export type PatientRig = ReturnType<typeof createPatientRig>;
