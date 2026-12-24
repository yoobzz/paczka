// POLE: fale fragmentów na ekranie Na skos. Reagują na dźwięk, palec i kursor.
// Tu sama matematyka, bez przeglądarki. Rysuje pole.js.

import { cuts } from './skos-logika.js';

export const STEPS = 32; // słupek to szesnastka, czyli 32 w dwóch taktach
const NARROW = 4.2; // tyle pikseli potrzebuje słupek

export const mod = (x, n) => ((x % n) + n) % n;

// --- z dźwięku --------------------------------------------------------------------

// Głośność `n` kolejnych kawałków dźwięku. Najgłośniejszy ma 1, cisza 0.
export function loudness(channels, n) {
  const size = channels[0].length / n;
  const skip = Math.max(1, Math.floor(size / 300));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    for (const data of channels) {
      let sum = 0,
        count = 0;
      for (let k = Math.floor(i * size); k < (i + 1) * size; k += skip) {
        sum += (data[k] || 0) ** 2;
        count++;
      }
      out[i] = Math.max(out[i], Math.sqrt(sum / count));
    }
  }
  const max = Math.max(...out);
  return max > 1e-4 ? out.map((v) => (v / max) ** 0.7) : new Float32Array(n);
}

// Słupki po zmianie DNA, bez liczenia dźwięku od nowa.
export function scramble(bars, level) {
  if (!level) return bars;
  const size = bars.length / 16;
  return Float32Array.from(
    cuts(level).flatMap(({ part, half, reverse }) => {
      const n = half ? Math.ceil(size / 2) : size;
      return Array.from({ length: size }, (_, j) => {
        const k = j % n;
        return bars[part * size + (reverse ? n - k - 1 : k)];
      });
    }),
  );
}

// Słupki nagranej pętli: każde uderzenie gra swój fragment od początku.
export function loopBars({ phase, hits }, frames, source) {
  return Float32Array.from({ length: STEPS }, (_, i) => {
    const at = mod(((i + 0.5) * frames) / STEPS - phase, frames);
    const [from, col] = hits.findLast(([start]) => start <= at);
    return source(col)[Math.floor(((at - from) * STEPS) / frames)];
  });
}

// Na wąskim padzie szesnastki zlałyby się w kaszę, więc słupek pokazuje dwie albo cztery.
export function fit(bars, width) {
  if (width >= bars.length * NARROW || bars.length <= 8) return bars;
  return fit(
    Float32Array.from({ length: bars.length / 2 }, (_, i) => Math.max(bars[2 * i], bars[2 * i + 1])),
    width,
  );
}

// Głośność w miejscu `part` pętli (1 = cała pętla).
export function levelAt(env, part) {
  const x = mod(part, 1) * env.length;
  const i = Math.floor(x);
  return env[i] + (env[(i + 1) % env.length] - env[i]) * (x - i);
}

// Uderzenia w głośności liczonej sto razy na sekundę: nagłe skoki w górę, najwyżej co 0,09 s.
export function onsets(env) {
  const out = [];
  env.forEach((v, i) => {
    const before = Math.min(...[1, 2, 3].map((k) => env[mod(i - k, env.length)]));
    if (v > 0.35 && v - before > 0.22 && (!out.length || i - out.at(-1).at >= 9)) out.push({ at: i, power: v });
  });
  return out;
}

// Uderzenia minięte między dwiema klatkami. Miejsca w pętli 0..1, w przód albo od tyłu.
export function crossed(list, from, to) {
  if (from === null || from === to) return [];
  const forward = mod(to - from, 1);
  const back = mod(from - to, 1);
  if (Math.min(forward, back) > 0.12) return []; // skok w inne miejsce, a nie granie
  return list.filter(({ at }) =>
    forward <= back ? mod(at - from, 1) <= forward && at !== from : mod(from - at, 1) <= back && at !== from,
  );
}

// --- ruch -------------------------------------------------------------------------

// Sprężyna: `value` goni `to`. `fine` to różnica, której oko już nie widzi.
export class Spring {
  constructor(value = 0, { stiff = 900, damp = 40, fine = 0.002 } = {}) {
    Object.assign(this, { value, to: value, speed: 0, stiff, damp, fine });
  }

  get still() {
    return this.value === this.to && this.speed === 0;
  }

  step(dt) {
    if (this.still) return;
    // Krótkie kroki, bo długi rozhuśtałby sprężynę.
    for (let left = Math.min(dt, 1); left > 1e-9; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240);
      this.speed += (this.stiff * (this.to - this.value) - this.damp * this.speed) * h;
      this.value += this.speed * h;
    }
    if (Math.abs(this.to - this.value) < this.fine && Math.abs(this.speed) < this.fine * 30) {
      this.value = this.to;
      this.speed = 0;
    }
  }
}

const SPEED = 1150; // pikseli na sekundę
const FRONT = 62; // szerokość czoła fali
export const RIPPLE_LIFE = 0.9; // po tylu sekundach fali nie widać

// Jak mocno fala sprzed `age` sekund podnosi słupek oddalony o `d` pikseli.
export function ripple(d, age) {
  const x = (d - SPEED * age) / FRONT;
  return Math.exp(-x * x) * Math.exp(-age / 0.22);
}

// Tak samo dla słupka oddalonego o `d` pikseli od kursora.
export const swell = (d) => Math.exp(-((d / 74) ** 2));

// --- kolor ------------------------------------------------------------------------

// Kolor `a` z domieszką `b`: part = 1 to samo `a`.
export function blend(a, b, part) {
  const [x, y] = [a, b].map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
  return 'rgb(' + x.map((v, i) => Math.round(v * part + y[i] * (1 - part))).join(',') + ')';
}
