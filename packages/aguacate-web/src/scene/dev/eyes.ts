import { MOODS } from '@aguacate/shared';

import { createRoboEyes, VISOR_LAYOUTS } from '../eyes/roboEyes';

const root = document.querySelector('#root')!;
const eyes = MOODS.map((mood) => {
  const e = createRoboEyes(VISOR_LAYOUTS.masculine);
  e.setMood(mood);
  const figure = document.createElement('figure');
  const caption = document.createElement('figcaption');
  caption.textContent = mood;
  figure.append(caption, e.canvas);
  root.append(figure);
  return e;
});

let previous = performance.now();
const frame = (now: number) => {
  const dt = Math.min((now - previous) / 1000, 0.1);
  previous = now;
  eyes.forEach((e) => e.update(dt, now));
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
