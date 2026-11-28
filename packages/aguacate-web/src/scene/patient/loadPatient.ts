import { Box3, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import feminineUrl from './patient-fem.glb?url';
import masculineUrl from './patient.glb?url';
import { createPatientRig } from './rig';

export type PatientModel = 'masculine' | 'feminine';

/** The visor in the GLB is a slim band. Scaled up around its own centre so the eyes read from the student's chair. */
export const VISOR_SCALE = new Vector3(1.1, 1.5, 1.1);

const enlargeVisor = (mount: Mesh['parent'], frame: Mesh) => {
  if (!mount) {
    return;
  }
  frame.geometry.computeBoundingBox();
  const centre = (frame.geometry.boundingBox ?? new Box3()).getCenter(new Vector3());
  mount.scale.multiply(VISOR_SCALE);
  mount.position.add(centre.multiply(new Vector3(1, 1, 1).sub(VISOR_SCALE)));
};

export const loadPatient = async (model: PatientModel) => {
  const { scene } = await new GLTFLoader().loadAsync(model === 'feminine' ? feminineUrl : masculineUrl);
  scene.traverse((object) => {
    if (object instanceof Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  const visor = scene.getObjectByName('VisorDisplay');
  if (!(visor instanceof Mesh)) {
    throw new Error(`The ${model} patient has no VisorDisplay mesh`);
  }
  const frame = scene.getObjectByName('VisorFrame');
  if (frame instanceof Mesh) {
    enlargeVisor(visor.parent, frame);
  }
  return { scene, visor, rig: createPatientRig(scene, model === 'masculine' ? 1.26 : 1.18) };
};
