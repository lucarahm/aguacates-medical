import { MathUtils } from 'three';

import type { PerspectiveCamera } from 'three';

import { studentEye, studentLookAt } from '../room/layout';

export const frameStudentView = (camera: PerspectiveCamera, aspect: number) => {
  camera.position.copy(studentEye);
  camera.lookAt(studentLookAt);
  // Preserve the subject's vertical framing on wide screens and shoulder room on narrow screens.
  const verticalTangent = Math.tan(MathUtils.degToRad(43 / 2)) * Math.max(1, 0.9 / aspect);
  camera.aspect = aspect;
  camera.fov = MathUtils.radToDeg(2 * Math.atan(verticalTangent));
  camera.updateProjectionMatrix();
};
