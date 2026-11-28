import { Euler, Quaternion, SkinnedMesh, Vector3 } from 'three';

import type { Bone, Object3D } from 'three';

export interface FootPose {
  ankle: Vector3;
  yaw: number;
  pitch: number;
}

export interface PatientPose {
  hips: Vector3;
  yaw: number;
  feet: readonly [FootPose, FootPose];
  stride: number;
  lean: number;
  seated: number;
  breath: number;
  torsoYaw: number;
  headYaw: number;
  headPitch: number;
}

const up = new Vector3(0, 1, 0);
const rigUpright = new Quaternion().setFromEuler(new Euler(-0.275, 0, 0));
const jointPrefix = (bone: Bone) => bone.name.replace(/_\d+$/, '');

export const createPatientRig = (model: Object3D) => {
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
      upperArm: get(`upper_arm${side}`),
      forearm: get(`forearm${side}`),
      hand: get(`hand${side}`),
      fingers: get(`hand${side}_end`),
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

  const worldRotation = (bone: Bone, rotation: Quaternion) => {
    bone.quaternion.copy(bone.parent!.getWorldQuaternion(new Quaternion()).invert().multiply(rotation));
    bone.updateMatrixWorld(true);
  };
  const aim = (bone: Bone, child: Bone, direction: Vector3, reference: Quaternion) => {
    const naturalDirection = child.position.clone().normalize().applyQuaternion(reference);
    worldRotation(bone, new Quaternion().setFromUnitVectors(naturalDirection, direction.clone().normalize()).multiply(reference));
  };
  const bonePosition = (bone: Bone) => bone.getWorldPosition(new Vector3());
  const orientedBind = (bone: Bone, rotation: Quaternion) => rotation.clone().multiply(binds.get(bone)!.rotation);

  const solveChain = (first: Bone, second: Bone, end: Bone, target: Vector3, pole: Vector3, facing: Quaternion) => {
    const origin = bonePosition(first);
    const goal = target.clone().sub(origin);
    const a = second.position.length();
    const b = end.position.length();
    const distance = Math.min(a + b - 0.0001, Math.max(Math.abs(a - b) + 0.0001, goal.length()));
    const direction = goal.normalize();
    const axis = pole.clone().addScaledVector(direction, -pole.dot(direction)).normalize();
    const along = (a * a - b * b + distance * distance) / (2 * distance);
    const bend = origin
      .clone()
      .addScaledVector(direction, along)
      .addScaledVector(axis, Math.sqrt(Math.max(0, a * a - along * along)));
    aim(first, second, bend.clone().sub(origin), orientedBind(first, facing));
    aim(second, end, origin.addScaledVector(direction, distance).sub(bend), orientedBind(second, facing));
  };

  const rootInverse = root.matrixWorld.clone().invert();
  const hipHeight = Math.min(...chains.map(({ shin, foot }) => shin.position.length() + foot.position.length())) + 0.09;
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
    return -sole + 0.003;
  });

  const apply = (pose: PatientPose) => {
    const heading = new Quaternion().setFromAxisAngle(up, pose.yaw);
    const facing = heading.clone().multiply(rigUpright);
    const forward = new Vector3(0, 0, 1).applyQuaternion(heading);
    hips.position.copy(pose.hips).applyMatrix4(rootInverse);
    worldRotation(hips, orientedBind(hips, facing));

    for (const [bone, portion] of [
      [lowerSpine, 0.43],
      [middleSpine, 0.74],
      [chest, 1],
    ] as const) {
      const tilt = new Quaternion().setFromEuler(new Euler((pose.lean + pose.breath * 0.019) * portion, pose.torsoYaw * portion, 0));
      worldRotation(bone, orientedBind(bone, heading.clone().multiply(tilt).multiply(rigUpright)));
    }
    const gaze = new Quaternion().setFromEuler(new Euler(pose.headPitch + pose.lean * 0.18, pose.headYaw + pose.torsoYaw, 0));
    worldRotation(head, orientedBind(head, heading.clone().multiply(gaze).multiply(rigUpright)));

    for (const [side, chain] of chains.entries()) {
      const step = pose.feet[side]!;
      solveChain(chain.thigh, chain.shin, chain.foot, step.ankle, forward, facing);
      worldRotation(chain.foot, new Quaternion().setFromEuler(new Euler(step.pitch, step.yaw, 0, 'YXZ')).multiply(footCorrection[side]!));

      const sign = side === 0 ? 1 : -1;
      const shoulder = bonePosition(chain.upperArm);
      const ankle = step.ankle;
      const relaxed = shoulder.clone().add(new Vector3(sign * 0.055, -0.445, 0.026 + sign * pose.stride * 0.105).applyQuaternion(heading));
      const lap = new Vector3(pose.hips.x + sign * 0.14, pose.hips.y - 0.016, ankle.z - 0.155);
      const handTarget = relaxed.lerp(lap, pose.seated);
      const elbows = new Vector3(sign * 0.6, -0.13, -0.77).applyQuaternion(heading);
      solveChain(chain.upperArm, chain.forearm, chain.hand, handTarget, elbows, facing);
      const handDirection = new Vector3(sign * -0.08, -1 + pose.seated * 0.73, 0.07 + pose.seated * 0.93).applyQuaternion(heading);
      aim(chain.hand, chain.fingers, handDirection, orientedBind(chain.hand, facing));
    }
    model.updateMatrixWorld(true);
  };

  return { hipHeight, ankleHeight, apply };
};

export type PatientRig = ReturnType<typeof createPatientRig>;
