import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

export type MicStatus = 'idle' | 'pending' | 'granted' | 'denied' | 'unsupported';

export interface MicrophoneOptions {
  /** Element that receives the live level as the CSS variable `--mic` (0 to 1), so meters move without React renders. */
  levelTarget: RefObject<HTMLElement | null>;
  /** Start as soon as the hook mounts. */
  auto?: boolean;
  /** When false, the track is muted, for push to talk. */
  open?: boolean;
  /** Noise gate on the meter scale. Quieter input never counts as speech. */
  threshold?: number;
}

const SPEECH_ON = 0.12;
const SPEECH_OFF = 0.06;
const HANGOVER_MS = 350;

/**
 * Microphone input with a live level and simple voice activity detection.
 * WS2 opens its own stream for the realtime voice; this one only drives the interface.
 */
export const useMicrophone = ({ levelTarget, auto = false, open = true, threshold = 0 }: MicrophoneOptions) => {
  const [status, setStatus] = useState<MicStatus>('idle');
  const [talking, setTalking] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState<string>('');
  const stop = useRef<() => void>(() => {});
  const track = useRef<MediaStreamTrack | null>(null);
  const openRef = useRef(open);
  const thresholdRef = useRef(threshold);
  useEffect(() => {
    thresholdRef.current = threshold;
  }, [threshold]);
  const generation = useRef(0);

  const start = useCallback(
    async (id?: string) => {
      stop.current();
      const mine = ++generation.current;
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('unsupported');
        return;
      }
      setStatus('pending');
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { deviceId: id ? { exact: id } : undefined, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
      } catch {
        if (mine === generation.current) {
          setStatus('denied');
        }
        return;
      }
      // The screen unmounted or another start began while the browser asked for permission.
      if (mine !== generation.current) {
        for (const t of stream.getTracks()) {
          t.stop();
        }
        return;
      }
      const audioTrack = stream.getAudioTracks()[0] ?? null;
      track.current = audioTrack;
      if (audioTrack) {
        audioTrack.enabled = openRef.current;
        setDeviceId(audioTrack.getSettings().deviceId ?? '');
      }
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.6;
      context.createMediaStreamSource(stream).connect(analyser);
      const data = new Float32Array(analyser.fftSize);
      let frame = 0;
      let smooth = 0;
      let speaking = false;
      let lastLoud = 0;

      const tick = () => {
        analyser.getFloatTimeDomainData(data);
        let sum = 0;
        for (const v of data) {
          sum += v * v;
        }
        // RMS mapped to a 0 to 1 loudness that feels linear: quiet speech sits around 0.2, loud speech near 0.8.
        const rms = Math.sqrt(sum / data.length);
        const level = Math.min(1, Math.max(0, (20 * Math.log10(rms + 1e-8) + 60) / 50));
        smooth = level > smooth ? level * 0.6 + smooth * 0.4 : level * 0.15 + smooth * 0.85;
        levelTarget.current?.style.setProperty('--mic', smooth.toFixed(3));
        const now = performance.now();
        const on = Math.max(SPEECH_ON, thresholdRef.current);
        const off = Math.max(SPEECH_OFF, thresholdRef.current * 0.85);
        if (smooth > on) {
          lastLoud = now;
        }
        const next = speaking ? smooth > off || now - lastLoud < HANGOVER_MS : smooth > on;
        if (next !== speaking) {
          speaking = next;
          setTalking(next);
        }
        frame = requestAnimationFrame(tick);
      };
      tick();

      stop.current = () => {
        stop.current = () => {};
        cancelAnimationFrame(frame);
        for (const t of stream.getTracks()) {
          t.stop();
        }
        void context.close();
        track.current = null;
        levelTarget.current?.style.setProperty('--mic', '0');
        setTalking(false);
      };
      setStatus('granted');
      const list = await navigator.mediaDevices.enumerateDevices();
      setDevices(list.filter((d) => d.kind === 'audioinput'));
    },
    [levelTarget],
  );

  useEffect(() => {
    openRef.current = open;
    if (track.current) {
      track.current.enabled = open;
    }
  }, [open]);

  useEffect(() => {
    const id = auto ? window.setTimeout(() => void start(), 0) : 0;
    return () => {
      window.clearTimeout(id);
      generation.current += 1;
      stop.current();
    };
  }, [auto, start]);

  const selectDevice = useCallback((id: string) => void start(id), [start]);
  const restart = useCallback(() => void start(deviceId || undefined), [start, deviceId]);

  return { status, talking: talking && open, devices, deviceId, request: start, selectDevice, restart };
};
