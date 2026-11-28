import { CanvasTexture, LinearFilter, MeshStandardMaterial, SRGBColorSpace } from 'three';

import type { Mood } from '@aguacate/shared';

/**
 * LED eyes for the patient's visor, in the spirit of RoboEyes: two rounded rectangles, eyelids that set the mood,
 * blinking and idle glances. Written from scratch; no RoboEyes code is used.
 *
 * The eyes are drawn on a small grid canvas (one pixel per LED). Each LED is then painted as a dot on the
 * texture canvas, with a soft glow. The texture is the emissive map of the visor material, so the eyes light up
 * the black visor and follow the head bone like any other part of the mesh.
 */

export interface VisorLayout {
  /** LED columns across the full UV width of the visor. */
  columns: number;
  /** LED rows across the full UV height of the visor. */
  rows: number;
  /** Width and height of one neutral eye in LEDs. */
  eyeWidth: number;
  eyeHeight: number;
  /** Gap between the two eyes in LEDs. */
  eyeGap: number;
}

/** Square LEDs on the flat headset panel (`patient/headset.ts`), about 2.9:1 on both patients. */
export const VISOR_LAYOUTS = {
  masculine: { columns: 47, rows: 16, eyeWidth: 11, eyeHeight: 10, eyeGap: 8 },
  feminine: { columns: 47, rows: 16, eyeWidth: 11, eyeHeight: 10, eyeGap: 8 },
} satisfies Record<string, VisorLayout>;

const LED_PX = 16;
const LED_ON = [64, 232, 255] as const;
const LED_OFF = 'rgba(40, 90, 110, 0.10)';
const FRAME_MS = 1000 / 30;
/** LEDs that always stay dark between the eyes and the panel border. */
const EDGE = 2;

/** The eye shape of one mood. Lids are fractions of the eye height that the lid covers. */
interface Shape {
  /** Eye height as a fraction of the full height. */
  height: number;
  /** Eye width as a fraction of the full width. */
  width: number;
  /** Top lid at the inner corner (nose side) and the outer corner. */
  lidInner: number;
  lidOuter: number;
  /** Lower lid that curves up into a smile. */
  lidBottom: number;
  /** Vertical gaze offset in LEDs; positive looks down. */
  lookY: number;
}

const SHAPES: Record<Mood, Shape> = {
  neutral: { height: 1, width: 1, lidInner: 0, lidOuter: 0, lidBottom: 0, lookY: 0 },
  happy: { height: 1, width: 1.05, lidInner: 0, lidOuter: 0, lidBottom: 0.55, lookY: -0.5 },
  tired: { height: 0.7, width: 1, lidInner: 0.45, lidOuter: 0.45, lidBottom: 0, lookY: 1 },
  angry: { height: 0.95, width: 1, lidInner: 0.6, lidOuter: 0.05, lidBottom: 0, lookY: 0 },
  worried: { height: 0.9, width: 0.95, lidInner: 0, lidOuter: 0.5, lidBottom: 0, lookY: 0.5 },
  confused: { height: 1, width: 1, lidInner: 0, lidOuter: 0, lidBottom: 0, lookY: 0 },
  curious: { height: 1.12, width: 1.05, lidInner: 0, lidOuter: 0, lidBottom: 0, lookY: -0.5 },
};

const KEYS = ['height', 'width', 'lidInner', 'lidOuter', 'lidBottom', 'lookY'] as const;

const approach = (value: number, target: number, rate: number, dt: number) => value + (target - value) * (1 - Math.exp(-rate * dt));
const between = (min: number, max: number) => min + Math.random() * (max - min);

export interface RoboEyes {
  material: MeshStandardMaterial;
  /** The texture canvas, for the dev preview. */
  canvas: HTMLCanvasElement;
  setMood: (mood: Mood) => void;
  setSpeaking: (speaking: boolean) => void;
  /** Advances blinking, gaze and mood blending. Call once per rendered frame. */
  update: (dt: number, now: number) => void;
  dispose: () => void;
}

export const createRoboEyes = (layout: VisorLayout): RoboEyes => {
  const { columns, rows } = layout;
  const grid = document.createElement('canvas');
  grid.width = columns;
  grid.height = rows;
  const g = grid.getContext('2d', { willReadFrequently: true })!;

  const out = document.createElement('canvas');
  out.width = columns * LED_PX;
  out.height = rows * LED_PX;
  const o = out.getContext('2d')!;

  const texture = new CanvasTexture(out);
  texture.flipY = false;
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;

  const material = new MeshStandardMaterial({
    name: 'Visor eyes',
    color: 0x020304,
    metalness: 0.18,
    roughness: 0.2,
    emissive: 0xffffff,
    emissiveMap: texture,
    emissiveIntensity: 1.4,
  });

  let mood: Mood = 'neutral';
  let speaking = false;
  const shape: Shape = { ...SHAPES.neutral };

  let blink = 0;
  let blinkAt = performance.now() + between(1500, 4000);
  let lookX = 0;
  let lookTargetX = 0;
  let lookY = 0;
  let lookTargetY = 0;
  let lookAt = 0;
  let lastDraw = -Infinity;

  const eyeRect = (side: -1 | 1, now: number) => {
    const baseHeight = layout.eyeHeight;
    const height = Math.max(1, baseHeight * shape.height * (1 - blink * 0.92));
    let width = layout.eyeWidth * shape.width;
    // Curious: the eye on the side of the glance grows, as RoboEyes does.
    if (mood === 'curious') {
      width *= 1 + 0.12 * side * Math.sign(lookX);
    }
    // Confused: the eyes take turns growing taller.
    const wobble = mood === 'confused' ? 0.12 * Math.sin(now / 260 + (side > 0 ? Math.PI : 0)) : 0;
    const finalHeight = height * (1 + wobble);
    const shake = mood === 'confused' ? Math.sin(now / 90) * 0.6 * Math.max(0, Math.sin(now / 900)) : 0;
    const bob = speaking ? Math.sin(now / 140) * 0.25 : 0;
    const cx = columns / 2 + side * (layout.eyeGap / 2 + width / 2) + lookX + shake;
    const cy = rows / 2 + lookY + shape.lookY + bob;
    // Keep a dark margin around the eyes, whatever the glance, shake or bob.
    const x = Math.min(Math.max(cx - width / 2, EDGE), columns - EDGE - width);
    const y = Math.min(Math.max(cy - finalHeight / 2, EDGE), rows - EDGE - finalHeight);
    return { x, y, w: width, h: finalHeight };
  };

  const drawGrid = (now: number) => {
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#000';
    g.fillRect(0, 0, columns, rows);
    for (const side of [-1, 1] as const) {
      const r = eyeRect(side, now);
      g.fillStyle = '#fff';
      g.beginPath();
      g.roundRect(r.x, r.y, r.w, r.h, Math.min(3, r.w / 2, r.h / 2));
      g.fill();

      g.fillStyle = '#000';
      // Top lid: a slanted cut from the inner corner to the outer corner. Inner is the side towards the nose.
      const innerX = side < 0 ? r.x + r.w : r.x;
      const outerX = side < 0 ? r.x : r.x + r.w;
      if (shape.lidInner > 0.01 || shape.lidOuter > 0.01) {
        g.beginPath();
        g.moveTo(innerX, r.y - 1);
        g.lineTo(innerX, r.y + r.h * shape.lidInner);
        g.lineTo(outerX, r.y + r.h * shape.lidOuter);
        g.lineTo(outerX, r.y - 1);
        g.closePath();
        g.fill();
      }
      // Bottom lid: a dark ellipse rising from below turns the eye into a smile.
      if (shape.lidBottom > 0.01) {
        const ry = r.h * 0.7;
        const top = r.y + r.h - r.h * shape.lidBottom;
        g.beginPath();
        g.ellipse(r.x + r.w / 2, top + ry, r.w * 0.9, ry, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
  };

  const drawLeds = () => {
    const pixels = g.getImageData(0, 0, columns, rows).data;
    o.clearRect(0, 0, out.width, out.height);
    o.fillStyle = '#000';
    o.fillRect(0, 0, out.width, out.height);
    const radius = LED_PX * 0.36;
    o.fillStyle = LED_OFF;
    o.beginPath();
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        o.moveTo(x * LED_PX + LED_PX / 2 + radius, y * LED_PX + LED_PX / 2);
        o.arc(x * LED_PX + LED_PX / 2, y * LED_PX + LED_PX / 2, radius, 0, Math.PI * 2);
      }
    }
    o.fill();
    const [r, gr, b] = LED_ON;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const level = pixels[(y * columns + x) * 4]! / 255;
        if (level < 0.08) {
          continue;
        }
        o.fillStyle = `rgba(${r}, ${gr}, ${b}, ${Math.min(1, level * 1.15)})`;
        o.beginPath();
        o.arc(x * LED_PX + LED_PX / 2, y * LED_PX + LED_PX / 2, radius, 0, Math.PI * 2);
        o.fill();
      }
    }
    // Glow: a blurred copy of the lit dots added on top. Browsers without canvas filters skip the blur.
    o.save();
    o.globalCompositeOperation = 'lighter';
    o.filter = `blur(${LED_PX * 0.5}px)`;
    o.globalAlpha = 0.7;
    o.drawImage(out, 0, 0);
    o.restore();
    texture.needsUpdate = true;
  };

  const update = (dt: number, now: number) => {
    const target = SHAPES[mood];
    for (const key of KEYS) {
      shape[key] = approach(shape[key], target[key], 8, dt);
    }

    if (now >= blinkAt) {
      const t = (now - blinkAt) / 160;
      blink = t < 1 ? Math.sin(t * Math.PI) : 0;
      if (t >= 1) {
        blinkAt = now + (Math.random() < 0.15 ? 220 : between(2200, 5500));
      }
    }

    if (now >= lookAt) {
      const range = mood === 'curious' ? 5 : 3;
      lookTargetX = Math.random() < 0.4 ? 0 : between(-range, range);
      lookTargetY = Math.random() < 0.6 ? 0 : between(-1, 1);
      lookAt = now + between(1200, 3800);
    }
    lookX = approach(lookX, lookTargetX, 10, dt);
    lookY = approach(lookY, lookTargetY, 10, dt);

    if (now - lastDraw >= FRAME_MS) {
      lastDraw = now;
      drawGrid(now);
      drawLeds();
    }
  };

  return {
    material,
    canvas: out,
    setMood: (next) => {
      mood = next;
    },
    setSpeaking: (next) => {
      speaking = next;
    },
    update,
    dispose: () => {
      texture.dispose();
      material.dispose();
    },
  };
};
