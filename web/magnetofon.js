// MAGNETOFON: ostatnie 30 sekund gry i nagranie dowolnej długości. Oba zapisują to samo:
// dźwięk bez przerw po zatrzymaniu i zegar audio, z którym potem zgrywa się obraz.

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

const BACK = 30; // tyle sekund pamięta taśma
const BREATH = 6; // krótsza cisza między chopami to część rytmu, a dłuższa przepada
const toShort = (x) => Math.max(-32768, Math.min(32767, Math.round(x * 32767)));

// Przerwy po zatrzymaniu nie trafiają do nagrania, więc jego czas nie jest czasem zegara audio.
// `marks` łączy jedno z drugim: od ramki `at` nagrania zegar liczy się od `frame`.
class Strip {
  constructor(rate) {
    this.rate = rate;
    this.end = 0; // zegar audio tuż za ostatnim zapisanym dźwiękiem
    this.written = 0; // ile ramek zapisano od początku
    this.marks = [];
    this.pauses = []; // kiedy muzyka stała: { from, to } w ramkach zegara audio
  }

  pause(from) {
    this.pauses = [...this.pauses.filter(({ to }) => to > this.end), { from, to: Infinity }];
  }
  // Od ramki `to` znowu coś gra: muzyka albo chop, gdy muzyka stoi.
  resume(to) {
    const last = this.pauses.at(-1);
    if (last?.to === Infinity) last.to = to;
    else if (to - this.end > BREATH * this.rate) this.pauses = [{ from: this.end, to }];
  }

  // Ciche porcje pomijamy, bo jedne przeglądarki je przysyłają, a inne nie. Ciszę w środku
  // grania dopisujemy z zegara, gdy wróci dźwięk. Ta na początku i na końcu przepada.
  push(block, frame = this.end) {
    if (!block.some((x) => Math.abs(x) > 0.00001)) return;
    if (this.written) {
      let quiet = frame - this.end;
      for (const { from, to } of this.pauses) quiet -= Math.max(0, Math.min(frame, to) - Math.max(this.end, from));
      quiet = Math.min(quiet, this.rate * BACK);
      if (quiet > 0) this.mark(frame - quiet).write(new Float32Array(2 * quiet));
    }
    this.mark(frame).write(block);
    this.end = frame + block.length / 2;
  }

  mark(frame) {
    const last = this.marks.at(-1);
    if (!last || frame - last.frame !== this.written - last.at) this.marks.push({ at: this.written, frame });
    return this;
  }

  // Kopia nagrania razem z zegarem: frameAt(i) mówi, kiedy zabrzmiała jego i-ta ramka.
  copy(first, pcm, more) {
    const marks = this.marks.map((m) => ({ at: m.at - first, frame: m.frame }));
    return { rate: this.rate, length: pcm.length / 2, pcm, marks, frameAt: clockOf(marks), ...more };
  }
}

// Pamięta ostatnie 30 s. Ciszą po zatrzymaniu nie wypiera tego, co zagrało wcześniej.
export class Tape extends Strip {
  constructor(rate) {
    super(rate);
    this.data = new Float32Array(2 * rate * BACK);
    this.head = 0; // gdzie w kółku trafi następna próbka
    this.used = 0;
  }

  write(block) {
    const n = Math.min(block.length, this.data.length - this.head);
    this.data.set(block.subarray(0, n), this.head);
    this.data.set(block.subarray(n), 0);
    this.used = Math.min(this.data.length, this.used + block.length);
    this.head = (this.head + block.length) % this.data.length;
    this.written += block.length / 2;
    while (this.marks.length > 1 && this.marks[1].at <= this.first) this.marks.shift();
  }

  get first() {
    return this.written - this.used / 2;
  }

  // Zegar audio najstarszej ramki, którą jeszcze pamiętamy.
  get oldest() {
    return this.marks.length ? clockOf(this.marks)(this.first) : 0;
  }

  take() {
    const start = this.data.length + this.head - this.used;
    const pcm = Int16Array.from({ length: this.used }, (_, i) => toShort(this.data[(start + i) % this.data.length]));
    return this.copy(this.first, pcm, { full: this.used === this.data.length });
  }
}

// Nagranie dowolnej długości. Po `longest` sekundach samo woła `full`: w ukrytej karcie przeglądarka
// nie rysuje klatek, ale dźwięk przychodzi dalej.
export class Recording extends Strip {
  constructor(rate, longest = Infinity, full = () => {}) {
    super(rate);
    Object.assign(this, { blocks: [], longest, full });
  }

  write(block) {
    this.blocks.push(Int16Array.from(block, toShort));
    this.written += block.length / 2;
    if (this.written < this.longest * this.rate) return;
    this.longest = Infinity;
    this.full();
  }

  get oldest() {
    return this.marks[0]?.frame ?? Infinity;
  }

  // Od pierwszego dźwięku do ramki `end` zegara audio.
  take(end = Infinity) {
    const last = this.marks.at(-1) ?? { at: 0, frame: 0 };
    const length = Math.max(0, Math.min(this.written, last.at + end - last.frame));
    const pcm = new Int16Array(2 * length);
    let at = 0;
    for (const block of this.blocks) {
      pcm.set(block.subarray(0, pcm.length - at), at);
      at += Math.min(block.length, pcm.length - at);
    }
    return this.copy(0, pcm, { exact: true });
  }
}

// Plik WAV z ramek od `from` do `to`, z krótkim wejściem i wyjściem, żeby nie strzeliło.
export function wavOf({ pcm, rate }, { from = 0, to = pcm.length / 2, gain = 1 } = {}) {
  const length = to - from;
  const [rise, fall] = [0.004 * rate, 0.02 * rate];
  const head = new DataView(new ArrayBuffer(44));
  const text = (at, s) => [...s].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  head.setUint32(4, 36 + 4 * length, true);
  text(8, 'WAVEfmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, 2, true);
  head.setUint32(24, rate, true);
  head.setUint32(28, 4 * rate, true);
  head.setUint16(32, 4, true);
  head.setUint16(34, 16, true);
  text(36, 'data');
  head.setUint32(40, 4 * length, true);
  const out = pcm.slice(2 * from, 2 * to);
  for (let i = 0; i < out.length; i++) {
    const frame = i >> 1;
    const edge = Math.min(1, frame / rise, (length - 1 - frame) / fall);
    if (edge < 1 || gain !== 1) out[i] = Math.round(out[i] * gain * edge);
  }
  return new Blob([head, out], { type: 'audio/wav' });
}

// Ile razy można nagranie pogłośnić. Pady same z siebie grają cicho.
export function boost({ pcm }) {
  let top = 1;
  for (const v of pcm) top = Math.max(top, Math.abs(v));
  return Math.min(4, (0.89 * 32767) / top);
}

// Kształt nagrania: `n` słupków 0..1.
export function outline({ pcm }, n) {
  const size = pcm.length / n;
  const bars = Array.from({ length: n }, (_, i) => {
    let top = 0;
    const step = Math.max(1, Math.floor(size / 400));
    for (let k = Math.floor(i * size); k < (i + 1) * size; k += step) top = Math.max(top, Math.abs(pcm[k]));
    return top;
  });
  const max = Math.max(1, ...bars);
  return bars.map((v) => (v / max) ** 0.8);
}

export async function connectTape(ctx, output) {
  try {
    await ctx.audioWorklet.addModule('/web/nagrywaj.js');
    const recorder = new AudioWorkletNode(ctx, 'paczka-tape');
    const tape = new Tape(ctx.sampleRate);
    tape.recording = null; // nagranie, które właśnie trwa
    recorder.port.onmessage = ({ data }) => {
      tape.push(data.block, data.frame);
      tape.recording?.push(data.block, data.frame);
    };
    output.connect(recorder).connect(ctx.destination);
    return tape;
  } catch (error) {
    console.warn('Magnetofon niedostępny', error);
    return null;
  }
}
