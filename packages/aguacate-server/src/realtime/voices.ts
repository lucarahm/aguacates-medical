import type { Voice } from '@aguacate/shared';

/** ElevenLabs voice IDs. The custom voices must belong to the workspace of ELEVENLABS_API_KEY; `sarah` and `brian` are built-in. */
export const VOICE_IDS: Record<Voice, string> = {
  ugandan_man: 'AzvtwgCVfUF4AJTFFqfN',
  markus: '6rKwchGjWr5JXQId4h9h',
  alabama_granny: 'TBr1IqTjPeVld2ctxWkG',
  manus_sister: '9b2xhkdkXmQxNEh1f4vl',
  sarah: 'sarah',
  brian: 'brian',
};

export const voiceIdFor = (voice: string): string | null => (Object.hasOwn(VOICE_IDS, voice) ? VOICE_IDS[voice as Voice] : null);
