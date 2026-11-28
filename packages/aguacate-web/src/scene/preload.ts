import { Cache, FileLoader } from 'three';

import feminineUrl from './patient/patient-fem.glb?url';
import masculineUrl from './patient/patient.glb?url';
import roomUrl from './room/consultation-room.glb?url';

let started = false;

/**
 * Fetches the room and patient models ahead of the live screen. GLTFLoader reads through
 * three's FileLoader, so with Cache enabled the later loads come from memory instead of the network.
 */
export const preloadScene = (models: ('masculine' | 'feminine')[] = ['masculine']) => {
  if (started) {
    return;
  }
  started = true;
  Cache.enabled = true;
  const loader = new FileLoader().setResponseType('arraybuffer');
  const urls = [roomUrl, ...models.map((m) => (m === 'feminine' ? feminineUrl : masculineUrl))];
  for (const url of urls) {
    loader.load(url, undefined, undefined, () => {
      started = false;
    });
  }
};
