import type { PerspectiveCamera } from 'three';

import { studentEye, studentLookAt } from '../room/layout';

export const frameStudentView = (camera: PerspectiveCamera, aspect: number) => {
  camera.position.copy(studentEye);
  camera.lookAt(studentLookAt);
  camera.aspect = aspect;
  // Retain the headroom on narrow screens and cap horizontal framing on ultrawide screens.
  const aspectLimit = Math.max(1, aspect / (16 / 9));
  camera.fov = (2 * Math.atan(Math.tan((44 * Math.PI) / 360) / aspectLimit) * 180) / Math.PI;
  camera.updateProjectionMatrix();
};
