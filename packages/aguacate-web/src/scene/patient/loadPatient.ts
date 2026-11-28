import { Mesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import feminineUrl from './patient-fem.glb?url';
import masculineUrl from './patient.glb?url';
import { createPatientRig } from './rig';

export type PatientModel = 'masculine' | 'feminine';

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
  return { scene, visor, rig: createPatientRig(scene, model === 'masculine' ? 1.26 : 1.18) };
};
