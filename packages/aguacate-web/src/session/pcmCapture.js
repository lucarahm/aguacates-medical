/* global AudioWorkletProcessor, registerProcessor, sampleRate */

// Resample the device rate to the provider rate and send 40 ms of mono PCM16 at a time.
const OUTPUT_RATE = 24_000;
const FRAME_SAMPLES = 960;

class PcmCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = new Int16Array(FRAME_SAMPLES);
    this.length = 0;
    this.remaining = sampleRate;
    this.sum = 0;
    this.enabled = false;
    this.port.onmessage = ({ data }) => {
      this.enabled = data === true;
      this.length = 0;
      this.remaining = sampleRate;
      this.sum = 0;
    };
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
            this.port.postMessage(this.frame.buffer, [this.frame.buffer]);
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
