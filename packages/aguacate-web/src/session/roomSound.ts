const STORAGE_KEY = 'cate-room-sound';

export const readRoomSoundPreference = (): boolean => {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
};

export const writeRoomSoundPreference = (on: boolean) => {
  try {
    localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    // Storage can be blocked; the toggle still works for this session.
  }
};

/** A short, damped impulse response: a small furnished consulting room, about 0.4 s of decay. */
const roomImpulse = (context: BaseAudioContext): AudioBuffer => {
  const seconds = 0.45;
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    let seed = channel + 1;
    for (let i = 0; i < length; i += 1) {
      seed = (seed * 16807) % 2147483647;
      const noise = (seed / 2147483647) * 2 - 1;
      const t = i / length;
      // Early reflections are denser in the first 30 ms, then an exponential tail.
      const early = i < context.sampleRate * 0.03 ? 1.4 : 1;
      data[i] = noise * early * Math.pow(1 - t, 3.2);
    }
  }
  return buffer;
};

export interface RoomSound {
  input: AudioNode;
  setEnabled: (on: boolean) => void;
}

/**
 * Makes the synthetic voice sound like a person across a desk instead of a studio recording:
 * a gentle band limit (no sub-bass rumble, softer sibilance), a small presence dip and a quiet room reverb.
 * Bypassed completely when disabled. Adds no latency beyond the browser's audio buffer.
 */
export const createRoomSound = (context: AudioContext, destination: AudioNode, enabled: boolean): RoomSound => {
  const input = context.createGain();

  const dry = context.createGain();
  input.connect(dry).connect(destination);

  const highpass = context.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 110;

  const presence = context.createBiquadFilter();
  presence.type = 'peaking';
  presence.frequency.value = 3200;
  presence.Q.value = 0.9;
  presence.gain.value = -2.5;

  const air = context.createBiquadFilter();
  air.type = 'highshelf';
  air.frequency.value = 7500;
  air.gain.value = -6;

  const shaped = context.createGain();
  input.connect(highpass).connect(presence).connect(air).connect(shaped).connect(destination);

  const reverb = context.createConvolver();
  reverb.buffer = roomImpulse(context);
  const wet = context.createGain();
  air.connect(reverb).connect(wet).connect(destination);

  const setEnabled = (on: boolean) => {
    const now = context.currentTime;
    dry.gain.setTargetAtTime(on ? 0 : 1, now, 0.03);
    shaped.gain.setTargetAtTime(on ? 0.92 : 0, now, 0.03);
    wet.gain.setTargetAtTime(on ? 0.16 : 0, now, 0.03);
  };
  dry.gain.value = enabled ? 0 : 1;
  shaped.gain.value = enabled ? 0.92 : 0;
  wet.gain.value = enabled ? 0.16 : 0;
  setEnabled(enabled);

  return { input, setEnabled };
};
