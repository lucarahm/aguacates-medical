import { MathUtils, type PerspectiveCamera, type Vector3 } from 'three';

/** Maximum look-around angles in radians: a glance, not free movement. */
const MAX_YAW = MathUtils.degToRad(6);
const MAX_PITCH = MathUtils.degToRad(1.8);
/** After the mouse rests this long, the view drifts back to the default. */
const IDLE_MS = 900;
const FOLLOW = 3.2;
const RETURN = 1.1;

export interface LookAround {
  /** Advances the smoothing and aims the camera; call once per frame after the base framing. */
  update: (camera: PerspectiveCamera, lookAt: Vector3, dt: number, now: number) => void;
  setEnabled: (on: boolean) => void;
  dispose: () => void;
}

/**
 * Mouse look-around for the student's chair. The pointer's horizontal position turns the head a few degrees,
 * the vertical position a little less. When the mouse rests or leaves the view, a soft spring pulls the
 * camera back to the default framing.
 */
export const createLookAround = (element: HTMLElement): LookAround => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let enabled = !reduceMotion;
  const target = { x: 0, y: 0 };
  const current = { x: 0, y: 0 };
  let lastMove = 0;

  const onMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') {
      return;
    }
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return;
    }
    target.x = MathUtils.clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
    target.y = MathUtils.clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
    lastMove = performance.now();
  };
  const onLeave = () => {
    target.x = 0;
    target.y = 0;
  };

  window.addEventListener('pointermove', onMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', onLeave);
  window.addEventListener('blur', onLeave);

  return {
    update: (camera, lookAt, dt, now) => {
      if (!enabled) {
        target.x = 0;
        target.y = 0;
      } else if (now - lastMove > IDLE_MS) {
        const pull = 1 - Math.exp(-dt * RETURN);
        target.x -= target.x * pull;
        target.y -= target.y * pull;
      }
      const follow = 1 - Math.exp(-dt * FOLLOW);
      current.x += (target.x - current.x) * follow;
      current.y += (target.y - current.y) * follow;

      camera.lookAt(lookAt);
      // Ease the edges so the last degrees need more mouse travel, like turning a neck.
      camera.rotateY(-Math.sin((current.x * Math.PI) / 2) * MAX_YAW);
      camera.rotateX(-Math.sin((current.y * Math.PI) / 2) * MAX_PITCH);
    },
    setEnabled: (on) => {
      enabled = on && !reduceMotion;
    },
    dispose: () => {
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('blur', onLeave);
    },
  };
};
