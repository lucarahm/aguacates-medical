import type { Playback } from './realtime';

/** Removes audio tags such as `[sad]` or `[clears throat]`, including a tag that is still open at the end of a stream. */
export const stripAudioTags = (text: string): string =>
  text
    .replace(/\[[^\]]*(\]|$)/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Roughly the pace of calm speech in milliseconds per word, with a pause after punctuation. */
export const wordTime = (word: string): number => 120 + word.length * 42 + (/[.,!?]$/.test(word) ? 260 : 0);

/** How many words of a caption the patient has spoken, from the local playback position. */
export const wordsSpoken = (words: string[], playback: Playback): number => {
  if (words.length === 0) {
    return 0;
  }
  if (playback.complete && playback.totalSec > 0) {
    if (playback.playedSec >= playback.totalSec - 0.05) {
      return words.length;
    }
    return Math.min(words.length, Math.ceil((words.length * playback.playedSec) / playback.totalSec));
  }
  // The text arrives ahead of the audio. Reveal a word once the estimated speech before it has played.
  const playedMs = playback.playedSec * 1000;
  let elapsed = 0;
  let shown = 0;
  for (const word of words) {
    if (playedMs < elapsed) {
      break;
    }
    shown += 1;
    elapsed += wordTime(word);
  }
  return shown;
};
