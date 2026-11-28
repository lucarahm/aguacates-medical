const STORAGE_KEY = 'cate-noise-gate';

/** Loudness on the scale of the microphone meter: 0 is -60 dBFS, 1 is -10 dBFS. */
export const DEFAULT_NOISE_GATE = 0.3;
export const MAX_NOISE_GATE = 0.7;

export const noiseGateToDb = (level: number) => level * 50 - 60;

/** Input quieter than this level reaches the patient as silence. */
export const readNoiseGatePreference = (): number => {
  try {
    const value = Number(localStorage.getItem(STORAGE_KEY));
    return localStorage.getItem(STORAGE_KEY) !== null && Number.isFinite(value) ? Math.min(MAX_NOISE_GATE, Math.max(0, value)) : DEFAULT_NOISE_GATE;
  } catch {
    return DEFAULT_NOISE_GATE;
  }
};

export const writeNoiseGatePreference = (level: number) => {
  try {
    localStorage.setItem(STORAGE_KEY, String(level));
  } catch {
    // Storage can be blocked; the setting still applies to this session.
  }
};
