import { Color, DirectionalLight, HemisphereLight, Mesh, PerspectiveCamera, Scene } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import roomUrl from './consultation-room.glb?url';

export const loadConsultationRoom = async () => {
  const asset = await new GLTFLoader().loadAsync(roomUrl);
  const camera = asset.cameras[0];
  if (!(camera instanceof PerspectiveCamera)) {
    throw new Error('Missing student camera');
  }

  const chair = asset.scene.getObjectByName('Patient_chair');
  if (!chair) {
    throw new Error('Missing patient chair');
  }
  const parkedZ = chair.position.z;
  const setChairOffset = (z: number) => {
    chair.position.z = parkedZ + z;
  };

  const scene = new Scene();
  scene.background = new Color(0xe9e9eb);
  asset.scene.traverse((object) => {
    if (object instanceof Mesh) {
      object.castShadow = object.parent?.name !== 'Architecture';
      object.receiveShadow = true;
    }
  });
  const fill = new HemisphereLight(0xffffff, 0xf0eff0, 2.55);
  const daylight = new DirectionalLight(0xffffff, 1.7);
  daylight.position.set(-3.6, 6.8, 3.4);
  daylight.target.position.set(-0.55, 1, -0.65);
  daylight.castShadow = true;
  daylight.shadow.mapSize.set(2048, 2048);
  Object.assign(daylight.shadow.camera, { left: -3.8, right: 3.8, top: 3.8, bottom: -3.8, near: 0.5, far: 15 });
  daylight.shadow.camera.updateProjectionMatrix();
  daylight.shadow.intensity = 0.46;
  daylight.shadow.radius = 4;
  daylight.shadow.blurSamples = 6;
  daylight.shadow.normalBias = 0.002;
  daylight.shadow.bias = -0.00012;
  scene.add(asset.scene, fill, daylight, daylight.target);
  return { scene, camera, setChairOffset };
};
