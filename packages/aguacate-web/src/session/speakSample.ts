import { createRoomSound } from './roomSound';

export interface SampleOptions {
  ephemeralKey: string;
  /** What the doctor says; the patient answers it in character. */
  doctorLine: string;
  roomSound: boolean;
  onSpeaking?: (speaking: boolean) => void;
  onTranscript?: (text: string) => void;
}

/**
 * Opens a receive-only realtime call, sends one doctor line as text and plays the patient's spoken answer.
 * Used by the voice lab to compare voices; the live session uses useSession instead.
 * Returns a stop function that closes the call.
 */
export const speakSample = async ({ ephemeralKey, doctorLine, roomSound, onSpeaking, onTranscript }: SampleOptions): Promise<() => void> => {
  const pc = new RTCPeerConnection();
  pc.addTransceiver('audio', { direction: 'recvonly' });
  const audio = new Audio();
  audio.autoplay = true;
  let context: AudioContext | null = null;

  pc.ontrack = (event) => {
    audio.srcObject = event.streams[0] ?? new MediaStream([event.track]);
    context = new AudioContext();
    const source = context.createMediaElementSource(audio);
    const room = createRoomSound(context, context.destination, roomSound);
    source.connect(room.input);
    void context.resume();
  };

  const channel = pc.createDataChannel('oai-events');
  let text = '';
  channel.addEventListener('open', () => {
    channel.send(
      JSON.stringify({
        type: 'conversation.item.create',
        item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: doctorLine }] },
      }),
    );
    channel.send(JSON.stringify({ type: 'response.create' }));
  });
  channel.addEventListener('message', (message) => {
    const event = JSON.parse(String(message.data)) as { type?: string; delta?: string };
    if (event.type === 'output_audio_buffer.started') {
      onSpeaking?.(true);
    }
    if (event.type === 'output_audio_buffer.stopped' || event.type === 'output_audio_buffer.cleared') {
      onSpeaking?.(false);
    }
    if ((event.type === 'response.output_audio_transcript.delta' || event.type === 'response.audio_transcript.delta') && event.delta) {
      text += event.delta;
      onTranscript?.(text);
    }
  });

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  const response = await fetch('https://api.openai.com/v1/realtime/calls', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${ephemeralKey}`, 'Content-Type': 'application/sdp' },
    body: offer.sdp,
  });
  if (!response.ok) {
    pc.close();
    throw new Error(`Realtime call failed (${response.status})`);
  }
  await pc.setRemoteDescription({ type: 'answer', sdp: await response.text() });

  return () => {
    channel.close();
    pc.close();
    audio.srcObject = null;
    void (context as AudioContext | null)?.close();
    onSpeaking?.(false);
  };
};
