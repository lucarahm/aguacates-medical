import { connectRealtime } from './realtime';

export interface SampleOptions {
  ephemeralKey: string;
  /** What the doctor says; the patient answers it in character. */
  doctorLine: string;
  roomSound: boolean;
  onSpeaking?: (speaking: boolean) => void;
  onTranscript?: (text: string) => void;
}

/** Plays a spoken answer to one doctor line in the voice lab without opening the microphone. */
export const speakSample = async ({ ephemeralKey, doctorLine, roomSound, onSpeaking, onTranscript }: SampleOptions): Promise<() => void> => {
  let text = '';
  const realtime = await connectRealtime({
    key: ephemeralKey,
    roomSound,
    onLost: () => onSpeaking?.(false),
    onEvent: (event) => {
      switch (event.type) {
        case 'output_audio_buffer.started':
          onSpeaking?.(true);
          break;
        case 'output_audio_buffer.stopped':
        case 'output_audio_buffer.cleared':
        case 'error':
          onSpeaking?.(false);
          break;
        case 'response.output_audio_transcript.delta':
        case 'response.audio_transcript.delta':
          if (event.delta) {
            text += event.delta;
            onTranscript?.(text);
          }
          break;
        case 'response.output_audio_transcript.done':
        case 'response.audio_transcript.done':
          if (event.transcript) {
            onTranscript?.(event.transcript);
          }
          break;
      }
    },
  });
  realtime.send({
    type: 'conversation.item.create',
    item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: doctorLine }] },
  });
  realtime.send({ type: 'response.create' });

  return () => {
    realtime.close();
    onSpeaking?.(false);
  };
};
