import { useCallback, useEffect, useRef, useState } from 'react';

export type MicStatus = 'idle' | 'pending' | 'granted' | 'denied' | 'unsupported';

/** Asks for the microphone and reports a 0 to 1 input level. Stops the stream on unmount, so the voice stream can open its own. */
export const useMicLevel = () => {
  const [status, setStatus] = useState<MicStatus>('idle');
  const [level, setLevel] = useState(0);
  const cleanup = useRef<() => void>(() => {});

  const request = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('unsupported');
      return;
    }
    setStatus('pending');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      context.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      let frame = 0;
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (const v of data) {
          peak = Math.max(peak, Math.abs(v - 128));
        }
        setLevel(Math.min(1, peak / 64));
        frame = requestAnimationFrame(tick);
      };
      tick();
      cleanup.current = () => {
        cancelAnimationFrame(frame);
        for (const track of stream.getTracks()) {
          track.stop();
        }
        void context.close();
      };
      setStatus('granted');
    } catch {
      setStatus('denied');
    }
  }, []);

  useEffect(() => () => cleanup.current(), []);

  return { status, level, request };
};
