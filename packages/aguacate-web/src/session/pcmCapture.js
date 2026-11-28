/* global AudioWorkletProcessor, registerProcessor, sampleRate */

// Resample the device rate to the provider rate and send 40 ms of mono PCM16 at a time.
const OUTPUT_RATE = 24_000;
const FRAME_SAMPLES = 960;
// Noise gate: frames below the threshold go out as silence, so background noise does not trigger the voice detection.
// The gate stays open for HOLD_FRAMES after the last loud frame, and PREROLL_FRAMES keep the start of a word.
const HOLD_FRAMES = 10;
const PREROLL_FRAMES = 3;

class PcmCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = new Int16Array(FRAME_SAMPLES);
    this.length = 0;
    this.remaining = sampleRate;
    this.sum = 0;
    this.enabled = false;
    this.gateRms = 0;
    this.hold = 0;
    this.preroll = [];
    this.port.onmessage = ({ data }) => {
      if (data !== null && typeof data === 'object' && typeof data.gateDb === 'number') {
        this.gateRms = data.gateDb <= -60 ? 0 : 10 ** (data.gateDb / 20);
        return;
      }
      this.enabled = data === true;
      this.length = 0;
      this.remaining = sampleRate;
      this.sum = 0;
      this.hold = 0;
      this.preroll = [];
    };
  }

  emit(frame) {
    this.port.postMessage(frame.buffer, [frame.buffer]);
  }

  gate(frame) {
    if (this.gateRms === 0) {
      this.emit(frame);
      return;
    }
    let squares = 0;
    for (const value of frame) {
      squares += value * value;
    }
    const rms = Math.sqrt(squares / frame.length) / 32768;
    if (rms >= this.gateRms) {
      this.hold = HOLD_FRAMES;
    }
    if (this.hold > 0) {
      this.hold -= 1;
      for (const held of this.preroll) {
        this.emit(held);
      }
      this.preroll = [];
      this.emit(frame);
      return;
    }
    this.preroll.push(frame);
    if (this.preroll.length > PREROLL_FRAMES) {
      this.preroll.shift();
      // One frame out per frame in: silence keeps the stream steady for the voice detection.
      this.emit(new Int16Array(FRAME_SAMPLES));
    }
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!this.enabled || !channel) {
      return true;
    }
    for (const sample of channel) {
      let available = OUTPUT_RATE;
      while (available > 0) {
        const used = Math.min(available, this.remaining);
        this.sum += sample * used;
        this.remaining -= used;
        available -= used;
        if (this.remaining === 0) {
          const value = Math.max(-1, Math.min(1, this.sum / sampleRate));
          this.frame[this.length++] = value * (value < 0 ? 32768 : 32767);
          this.remaining = sampleRate;
          this.sum = 0;
          if (this.length === FRAME_SAMPLES) {
            this.gate(this.frame);
            this.frame = new Int16Array(FRAME_SAMPLES);
            this.length = 0;
          }
        }
      }
    }
    return true;
  }
}

registerProcessor('cate-pcm-capture', PcmCapture);
