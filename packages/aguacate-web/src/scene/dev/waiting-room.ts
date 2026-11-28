import {
  Box3,
  BoxGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Vector3,
  PCFShadowMap,
  WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import type { BufferGeometry, Material, Object3D } from 'three';

import type { Mood } from '@aguacate/shared';

import { createRoboEyes, VISOR_LAYOUTS } from '../eyes/roboEyes';
import { createEntrance, entranceDuration } from '../patient/entrance';
import { seatedIdles } from '../patient/idle';
import { loadPatient } from '../patient/loadPatient';
import { loadConsultationRoom } from '../room/index';

import type { PatientModel } from '../patient/loadPatient';
import type { FootPose } from '../patient/rig';

/**
 * The sign-in background (`public/scene/queue.webp`): a waiting room in the style of the consultation room.
 * The page renders one still frame at `?w=` × `?h=` (default 2880 × 1800) and then sets `data-ready` on `<html>`.
 * `render-waiting-room.sh` captures it with headless Chromium.
 */

const params = new URLSearchParams(location.search);
const width = Number(params.get('w')) || 2880;
const height = Number(params.get('h')) || 1800;

/** The back wall of the room GLB faces +Z at this depth. */
const wallZ = -1.7;
/** Moves the GLB patient chair from the desk to the back wall. */
const chairShiftZ = -2.2;
const chairSpacing = 0.82;
const firstChairX = -2.3;
const doorX = 3.65;
const signRed = 0xe2412d;

interface Seat {
  model: PatientModel | null;
  idle: keyof typeof seatedIdles;
  /** Seconds into the idle clip. */
  phase: number;
  headYaw: number;
  headPitch: number;
  mood: Mood;
}

const seats: Seat[] = [
  { model: 'masculine', idle: 'weightShift', phase: 2.6, headYaw: 0.12, headPitch: 0.05, mood: 'tired' },
  { model: 'feminine', idle: 'lookAround', phase: 1.6, headYaw: -0.15, headPitch: 0, mood: 'curious' },
  { model: 'masculine', idle: 'breathing', phase: 0.4, headYaw: 0.08, headPitch: -0.02, mood: 'neutral' },
  { model: null, idle: 'breathing', phase: 0, headYaw: 0, headPitch: 0, mood: 'neutral' },
  { model: 'feminine', idle: 'headScratch', phase: 3.4, headYaw: -0.1, headPitch: 0, mood: 'worried' },
  { model: 'masculine', idle: 'lookAround', phase: 1.5, headYaw: 0.18, headPitch: 0.02, mood: 'happy' },
];

const status = document.querySelector('p')!;

const roomMaterials = (root: Object3D) => {
  const found = new Map<string, MeshStandardMaterial>();
  root.traverse((object) => {
    if (object instanceof Mesh) {
      ([] as Material[]).concat(object.material).forEach((material) => {
        if (material instanceof MeshStandardMaterial) {
          found.set(material.name, material);
        }
      });
    }
  });
  // New geometry has no baked vertex colours, so the clones must not read them.
  return (name: string) => {
    const source = found.get(name);
    if (!source) {
      throw new Error(`The room has no ${name} material`);
    }
    const material = source.clone();
    material.vertexColors = false;
    return material;
  };
};

const part = (geometry: BufferGeometry, material: Material, x: number, y: number, z: number) => {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
};

/**
 * Re-anchors a baked GLB prop at the origin of the returned group, so the group can move and scale it.
 * `floor` anchors the centre of its base. `wall` anchors the centre of its back face.
 */
const reanchor = (source: Object3D, anchor: 'floor' | 'wall') => {
  const prop = source.clone();
  const box = new Box3().setFromObject(prop);
  const base = box.getCenter(new Vector3());
  if (anchor === 'floor') {
    base.y = box.min.y;
  } else {
    base.z = box.min.z;
  }
  prop.position.sub(base);
  const group = new Group();
  group.add(prop);
  return group;
};

const buildDoor = (material: (name: string) => MeshStandardMaterial) => {
  const door = new Group();
  const chalk = material('chalk');
  const opening = { width: 1.02, height: 2.14 };
  const trim = 0.075;
  const front = wallZ + 0.025;
  door.add(
    part(new BoxGeometry(trim, opening.height + trim, 0.05), chalk, -(opening.width + trim) / 2, (opening.height + trim) / 2, front),
    part(new BoxGeometry(trim, opening.height + trim, 0.05), chalk, (opening.width + trim) / 2, (opening.height + trim) / 2, front),
    part(new BoxGeometry(opening.width + 2 * trim, trim, 0.05), chalk, 0, opening.height + trim / 2, front),
  );
  const leaf = part(new BoxGeometry(opening.width, opening.height, 0.035), material('linen'), 0, opening.height / 2, wallZ + 0.0175);
  const handle = new Group();
  const metal = material('inset');
  handle.add(
    part(new RoundedBoxGeometry(0.05, 0.16, 0.012, 2, 0.005), metal, 0, 0, 0),
    part(new RoundedBoxGeometry(0.14, 0.022, 0.022, 2, 0.008), metal, -0.055, 0.03, 0.025),
  );
  handle.position.set(opening.width / 2 - 0.1, 1.02, wallZ + 0.041);
  const kick = part(new BoxGeometry(opening.width - 0.08, 0.22, 0.004), material('baseboard'), 0, 0.15, wallZ + 0.037);
  door.add(leaf, handle, kick);

  // A lit sign above the door keeps the red cross of the brand.
  const sign = new Group();
  sign.add(part(new RoundedBoxGeometry(0.44, 0.44, 0.05, 3, 0.03), material('paper'), 0, 0, 0));
  const red = new MeshStandardMaterial({ name: 'Sign cross', color: signRed, emissive: signRed, emissiveIntensity: 0.35, roughness: 0.5 });
  sign.add(part(new BoxGeometry(0.3, 0.1, 0.02), red, 0, 0, 0.03), part(new BoxGeometry(0.1, 0.3, 0.02), red, 0, 0, 0.03));
  sign.position.set(0, opening.height + 0.42, wallZ + 0.025);
  door.add(sign);
  door.position.x = doorX;
  return door;
};

const buildClock = (material: (name: string) => MeshStandardMaterial) => {
  const clock = new Group();
  const rim = part(new CylinderGeometry(0.2, 0.2, 0.045, 48), material('chalk'), 0, 0, 0);
  rim.rotation.x = Math.PI / 2;
  const face = part(new CylinderGeometry(0.175, 0.175, 0.05, 48), material('paper'), 0, 0, 0.002);
  face.rotation.x = Math.PI / 2;
  clock.add(rim, face);
  const dark = material('art dark');
  for (let hour = 0; hour < 12; hour += 1) {
    const angle = (hour / 12) * Math.PI * 2;
    const tick = part(new BoxGeometry(0.01, hour % 3 === 0 ? 0.035 : 0.02, 0.004), dark, Math.sin(angle) * 0.145, Math.cos(angle) * 0.145, 0.028);
    tick.rotation.z = -angle;
    clock.add(tick);
  }
  const hand = (length: number, thickness: number, angle: number, z: number) => {
    const pivot = new Group();
    pivot.add(part(new BoxGeometry(thickness, length, 0.004), dark, 0, length / 2 - 0.015, 0));
    pivot.rotation.z = -angle;
    pivot.position.z = z;
    return pivot;
  };
  // Ten past ten, as in every catalogue.
  clock.add(hand(0.1, 0.014, (10.17 / 12) * Math.PI * 2, 0.031), hand(0.14, 0.009, (2 / 12) * Math.PI * 2, 0.035));
  return clock;
};

const buildNoticeBoard = (material: (name: string) => MeshStandardMaterial) => {
  const board = new Group();
  board.add(
    part(new RoundedBoxGeometry(0.86, 0.6, 0.03, 2, 0.008), material('chalk'), 0, 0, 0),
    part(new BoxGeometry(0.8, 0.54, 0.01), material('linen'), 0, 0, 0.012),
  );
  const paper = material('paper');
  const pin = new MeshStandardMaterial({ name: 'Pin', color: signRed, roughness: 0.4 });
  for (const [x, y, w, h, tilt] of [
    [-0.24, 0.08, 0.2, 0.28, 0.03],
    [0.02, 0.1, 0.22, 0.16, -0.04],
    [0.26, 0.05, 0.16, 0.22, 0.05],
    [0.06, -0.15, 0.26, 0.14, 0.02],
    [-0.25, -0.17, 0.14, 0.1, -0.06],
  ] as const) {
    const sheet = part(new BoxGeometry(w, h, 0.003), paper, x, y, 0.019);
    sheet.rotation.z = tilt;
    board.add(sheet, part(new CylinderGeometry(0.009, 0.009, 0.012, 12).rotateX(Math.PI / 2), pin, x, y + h / 2 - 0.02, 0.024));
  }
  return board;
};

const buildSideTable = (material: (name: string) => MeshStandardMaterial) => {
  const table = new Group();
  const chalk = material('chalk');
  table.add(part(new RoundedBoxGeometry(0.5, 0.035, 0.42, 2, 0.01), material('desktop'), 0, 0.46, 0));
  for (const [x, z] of [
    [-0.21, -0.17],
    [0.21, -0.17],
    [-0.21, 0.17],
    [0.21, 0.17],
  ] as const) {
    table.add(part(new BoxGeometry(0.03, 0.445, 0.03), chalk, x, 0.2225, z));
  }
  const paper = material('paper');
  const magazineA = part(new BoxGeometry(0.21, 0.012, 0.28), paper, -0.06, 0.484, 0.02);
  magazineA.rotation.y = 0.22;
  const magazineB = part(new BoxGeometry(0.21, 0.012, 0.28), material('art mid'), -0.04, 0.496, 0.03);
  magazineB.rotation.y = -0.12;
  table.add(magazineA, magazineB);
  return table;
};

const start = async () => {
  const [{ scene }, ...patients] = await Promise.all([
    loadConsultationRoom(),
    ...seats.map((seat) => (seat.model ? loadPatient(seat.model) : Promise.resolve(null))),
  ]);
  const material = roomMaterials(scene);

  const template = scene.getObjectByName('Patient_chair')!;
  const print = scene.getObjectByName('Framed_geometric_print')!;
  const broadleaf = scene.getObjectByName('Shelf_broadleaf_plant')!;
  const succulent = scene.getObjectByName('Shelf_succulent')!;
  const props = [reanchor(broadleaf, 'floor'), reanchor(succulent, 'floor'), reanchor(print, 'wall')];
  for (const name of [
    'Desk',
    'Bookcase',
    'Archive_boxes',
    'First_aid_kit',
    'Medicine_bottles',
    'Plants',
    'Shelf_succulent',
    'Shelf_broadleaf_plant',
    'Framed_geometric_print',
  ]) {
    scene.getObjectByName(name)?.removeFromParent();
  }
  template.removeFromParent();

  // A row of waiting chairs along the back wall, each a copy of the consultation chair.
  seats.forEach((_, index) => {
    const chair = template.clone();
    chair.position.set(firstChairX + index * chairSpacing, 0, chairShiftZ);
    scene.add(chair);
  });

  const [floorPlant, tablePlant, framedPrint] = props;
  // The framed print hangs above the left half of the row.
  framedPrint!.scale.setScalar(0.62);
  framedPrint!.position.set(firstChairX + 0.75, 2.2, wallZ);
  floorPlant!.scale.setScalar(2.8);
  floorPlant!.position.set(firstChairX - 0.8, 0, wallZ + 0.36);
  floorPlant!.rotation.y = 0.6;
  const table = buildSideTable(material);
  table.position.set(firstChairX + seats.length * chairSpacing + 0.02, 0, wallZ + 0.32);
  tablePlant!.scale.setScalar(1.3);
  tablePlant!.position.set(0.14, 0.478, -0.08);
  table.add(tablePlant!);

  const clock = buildClock(material);
  clock.position.set(firstChairX + 3.5 * chairSpacing, 2.45, wallZ + 0.025);
  const notices = buildNoticeBoard(material);
  notices.position.set(firstChairX + 5.5 * chairSpacing, 1.95, wallZ + 0.02);
  scene.add(floorPlant!, framedPrint!, table, clock, notices, buildDoor(material));

  // Seat each patient with the end pose of the entrance and a fixed moment of a seated idle.
  const eyes = seats.flatMap((seat, index) => {
    const patient = patients[index];
    if (!patient || !seat.model) {
      return [];
    }
    const offset = new Vector3(firstChairX + index * chairSpacing, 0, chairShiftZ);
    const idle = () => {
      const pose = seatedIdles[seat.idle](seat.phase);
      return { ...pose, headYaw: pose.headYaw + seat.headYaw, headPitch: pose.headPitch + seat.headPitch };
    };
    const pose = createEntrance(patient.rig, idle).sample(entranceDuration + 1);
    const feet = pose.feet.map((foot) => ({ ...foot, ankle: foot.ankle.clone().add(offset) })) as unknown as readonly [FootPose, FootPose];
    patient.rig.apply({ ...pose, hips: pose.hips.clone().add(offset), feet });
    scene.add(patient.scene);

    const face = createRoboEyes(VISOR_LAYOUTS[seat.model]);
    face.setMood(seat.mood);
    ([] as Material[]).concat(patient.visor.material).forEach((old) => old.dispose());
    patient.visor.material = face.material;
    return [face];
  });

  // The consultation room hides the floor behind the desk. Here the floor fills the foreground, so tone it down a little.
  scene.traverse((object) => {
    if (object instanceof Mesh && object.material instanceof MeshStandardMaterial && object.material.name === 'floor') {
      object.material.color.multiplyScalar(0.84);
    }
  });

  const daylight = scene.children.find((child): child is DirectionalLight => child instanceof DirectionalLight)!;
  daylight.position.set(-2.4, 6.8, 3.6);
  daylight.target.position.set(0.6, 0.8, -1.2);
  daylight.shadow.mapSize.set(4096, 4096);
  Object.assign(daylight.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, far: 20 });
  daylight.shadow.camera.updateProjectionMatrix();
  daylight.shadow.radius = 6;
  daylight.shadow.intensity = 0.55;

  const camera = new PerspectiveCamera(38, width / height, 0.05, 40);
  camera.position.set(0.25, 1.25, 5.6);
  camera.lookAt(0.25, 1.2, wallZ);

  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = true;
  // VSM leaves a diagonal band across the left wall in this wide view. Blurred PCF gives the same soft look without it.
  renderer.shadowMap.type = PCFShadowMap;
  Object.assign(renderer.domElement.style, { width: '100vw', height: '100vh', objectFit: 'cover' });
  document.body.append(renderer.domElement);

  // Run the eyes for a few frames so the LED canvas is drawn, then render once.
  const now = performance.now();
  for (let frame = 0; frame < 12; frame += 1) {
    eyes.forEach((face) => face.update(1 / 30, now + frame * 40));
  }
  renderer.render(scene, camera);
  status.remove();
  requestAnimationFrame(() => requestAnimationFrame(() => (document.documentElement.dataset.ready = 'true')));
};

start().catch((error: unknown) => {
  status.textContent = 'The waiting room could not be displayed. Check that WebGL is enabled and reload.';
  console.error(error);
});
