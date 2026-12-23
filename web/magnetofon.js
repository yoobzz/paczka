import { tr } from './jezyk.js';
import { encodeWav } from './graj-dzwiek.js';
import { clockOf } from './rolka-logika.js';

export function downloadFile(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name.replaceAll('/', '-');
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

export const downloadWav = (buffer, name) => downloadFile(encodeWav(buffer), name + '.wav');

// Pamiętamy maksymalnie 30 s. Nie wypieraj ostatniego nagrania ciszą po zatrzymaniu.
// Przerwy w graniu nie trafiają na taśmę, więc jej czas nie jest czasem zegara audio.
// `marks` łączy jedno z drugim: od ramki `at` nagrania zegar liczy się od `frame`.
export class Tape {
  constructor(rate) {
    this.rate = rate;
    this.data = new Float32Array(2 * rate * 30);
    this.end = 0;
    this.used = 0;
    this.silence = 0;
    this.clock = 0; // zegar audio tuż za ostatnią porcją
    this.written = 0; // ile ramek zapisano od początku
    this.marks = [];
  }

  push(block, frame = this.clock) {
    this.clock = frame + block.length / 2;
    if (!block.some((x) => Math.abs(x) > 0.00001)) {
      this.silence += block.length;
      return;
    }
    if (this.used && this.silence) this.write(new Float32Array(Math.min(this.silence, this.data.length)));
    this.silence = 0;
    const last = this.marks.at(-1);
    if (!last || frame - last.frame !== this.written - last.at) this.marks.push({ at: this.written, frame });
    this.write(block);
  }

  write(block) {
    const n = Math.min(block.length, this.data.length - this.end);
    this.data.set(block.subarray(0, n), this.end);
    this.data.set(block.subarray(n), 0);
    this.used = Math.min(this.data.length, this.used + block.length);
    this.end = (this.end + block.length) % this.data.length;
    this.written += block.length / 2;
    const first = this.written - this.used / 2;
    while (this.marks.length > 1 && this.marks[1].at <= first) this.marks.shift();
  }

  // Zegar audio najstarszej ramki, którą jeszcze pamiętamy.
  get oldest() {
    return this.marks.length ? this.take(false).frameAt(0) : 0;
  }

  // Kopia nagrania razem z zegarem: frameAt(i) mówi, kiedy zabrzmiała jego i-ta ramka.
  take(sound = true) {
    const first = this.written - this.used / 2;
    const marks = this.marks.map((m) => ({ at: m.at - first, frame: m.frame }));
    return {
      rate: this.rate,
      length: this.used / 2,
      full: this.used === this.data.length,
      channels: sound ? [this.channel(0), this.channel(1)] : null,
      marks,
      frameAt: clockOf(marks),
    };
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
      name + ' - ' + tr('na żywo'),
    );
    return true;
  }
}

export async function connectTape(ctx, output) {
  try {
    await ctx.audioWorklet.addModule('/web/nagrywaj.js');
    const recorder = new AudioWorkletNode(ctx, 'paczka-tape');
    const tape = new Tape(ctx.sampleRate);
    recorder.port.onmessage = ({ data }) => tape.push(data.block, data.frame);
    output.connect(recorder).connect(ctx.destination);
    return tape;
  } catch (error) {
    console.warn('Magnetofon niedostępny', error);
    return null;
  }
}
