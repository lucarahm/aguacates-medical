import { Box3, Mesh, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import type { Object3D } from 'three';

/**
 * A headset in the style of a modern VR visor: a rounded shell with a flat front, held by the strap of the GLB visor.
 * Sizes are in `VisorMount` space, which is the head bone space of the GLB (about metres before the rig scale).
 */
export const HEADSET = {
  width: 0.18,
  height: 0.075,
  depth: 0.05,
  /** Corner radius of the shell. */
  radius: 0.02,
  /** How far the back of the shell sinks behind the front of the GLB visor, so it sits on the face. */
  inset: 0.03,
  /** Margin between the shell edge and the display panel. */
  margin: 0.009,
  /** The strap keeps this fraction of the GLB band height. */
  strapHeight: 0.8,
};

export interface Headset {
  /** The flat front panel. Its UVs span the whole panel, so the eye canvas maps straight onto it. */
  display: Mesh;
  /** Display aspect ratio, width over height. */
  aspect: number;
}

const slimStrap = (strap: Mesh) => {
  strap.geometry.computeBoundingBox();
  const centre = (strap.geometry.boundingBox ?? new Box3()).getCenter(new Vector3());
  strap.geometry.translate(0, -centre.y, 0);
  strap.geometry.scale(1, HEADSET.strapHeight, 1);
  strap.geometry.translate(0, centre.y, 0);
};

/** Replaces the GLB visor display with a headset shell and a flat display, and slims the GLB band into a strap. */
export const buildHeadset = (mount: Object3D, glbDisplay: Mesh, strap: Mesh | undefined): Headset => {
  glbDisplay.geometry.computeBoundingBox();
  const box = glbDisplay.geometry.boundingBox ?? new Box3();
  const centreY = (box.min.y + box.max.y) / 2;
  const backZ = box.max.z - HEADSET.inset;

  glbDisplay.removeFromParent();
  glbDisplay.geometry.dispose();
  ([] as { dispose: () => void }[]).concat(glbDisplay.material).forEach((material) => material.dispose());
  if (strap) {
    slimStrap(strap);
  }

  const shell = new Mesh(
    new RoundedBoxGeometry(HEADSET.width, HEADSET.height, HEADSET.depth, 4, HEADSET.radius),
    new MeshStandardMaterial({ name: 'Headset shell', color: 0x1b1e22, metalness: 0.2, roughness: 0.35 }),
  );
  shell.name = 'HeadsetShell';
  shell.position.set(0, centreY, backZ + HEADSET.depth / 2);
  shell.castShadow = true;
  shell.receiveShadow = true;

  const panelWidth = HEADSET.width - 2 * HEADSET.margin;
  const panelHeight = HEADSET.height - 2 * HEADSET.margin;
  const panel = new PlaneGeometry(panelWidth, panelHeight);
  // The eye canvas uses flipY = false, so v must run from the top edge down.
  const uv = panel.getAttribute('uv');
  for (let i = 0; i < uv.count; i += 1) {
    uv.setY(i, 1 - uv.getY(i));
  }
  const display = new Mesh(panel, new MeshStandardMaterial());
  display.name = 'HeadsetDisplay';
  display.position.set(0, centreY, backZ + HEADSET.depth + 0.0005);

  mount.add(shell, display);
  return { display, aspect: panelWidth / panelHeight };
};
