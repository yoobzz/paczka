import { encodeWav } from './graj-dzwiek.js';

export function downloadWav(buffer, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(encodeWav(buffer));
  link.download = name.replaceAll('/', '-') + '.wav';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

// Pamiętamy maksymalnie 30 s. Nie wypieraj ostatniego nagrania ciszą po zatrzymaniu.
export class Tape {
  constructor(rate) {
    this.rate = rate;
    this.data = new Float32Array(2 * rate * 30);
    this.end = 0;
    this.used = 0;
    this.silence = 0;
  }

  push(block) {
    if (!block.some((x) => Math.abs(x) > 0.00001)) {
      this.silence += block.length;
      return;
    }
    if (this.used && this.silence) this.write(new Float32Array(Math.min(this.silence, this.data.length)));
    this.silence = 0;
    this.write(block);
  }

  write(block) {
    const n = Math.min(block.length, this.data.length - this.end);
    this.data.set(block.subarray(0, n), this.end);
    this.data.set(block.subarray(n), 0);
    this.used = Math.min(this.data.length, this.used + block.length);
    this.end = (this.end + block.length) % this.data.length;
  }

  channel(c) {
    const out = new Float32Array(this.used / 2);
    const start = this.data.length + this.end - this.used;
    for (let i = 0; i < out.length; i++) out[i] = this.data[(start + i * 2 + c) % this.data.length];
    return out;
  }

  save(name) {
    if (!this.used) return false;
    downloadWav(
      {
        length: this.used / 2,
        sampleRate: this.rate,
        numberOfChannels: 2,
        getChannelData: (c) => this.channel(c),
      },
      name + ' - na żywo',
    );
    return true;
  }
}

export async function connectTape(ctx, output) {
  try {
    await ctx.audioWorklet.addModule('/web/nagrywaj.js');
    const recorder = new AudioWorkletNode(ctx, 'paczka-tape');
    const tape = new Tape(ctx.sampleRate);
    recorder.port.onmessage = (event) => tape.push(event.data);
    output.connect(recorder).connect(ctx.destination);
    return tape;
  } catch (error) {
    console.warn('Magnetofon niedostępny', error);
    return null;
  }
}
