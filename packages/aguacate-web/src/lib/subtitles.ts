const STORAGE_KEY = 'cate-subtitles';

/** Subtitles of the patient's voice, practice mode only. On unless the student switched them off. */
export const readSubtitlesPreference = (): boolean => {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
};

export const writeSubtitlesPreference = (on: boolean) => {
  try {
    localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    // Storage can be blocked; the setting still applies to this session.
  }
};
