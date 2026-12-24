// EFEKTY NA ŻYWO w Na skos: działają, dopóki trzymasz przycisk albo strzałkę. Tu sama
// matematyka, bez przeglądarki. Dźwięk, kreska na padach i rolka liczą z niej to samo.

// Kolejność jak strzałki na klawiaturze.
export const EFFECTS = [
  { id: 'back', key: '←', name: 'Od tyłu', tip: 'Muzyka leci od tyłu, równo w rytmie.' },
  { id: 'tape', key: '↓', name: 'Taśma', tip: 'Muzyka zwalnia i staje jak wyłączany magnetofon.' },
  { id: 'lift', key: '↑', name: 'Odlot', tip: 'Bas znika i rośnie echo. Puść, a wszystko wróci.' },
  { id: 'stutter', key: '→', name: 'Zacinka', tip: 'Powtarza kawałek. Im dłużej trzymasz, tym szybciej.' },
];

export const mod = (x, n) => ((x % n) + n) % n;

// Zacinka: ile powtórek w kolejnych beatach. Ostatni beat gra w kółko, aż puścisz.
const REPEATS = [2, 4, 8];
const LAST = REPEATS.length - 1;
const EARLY = 0.3; // wciśnięcie tuż przed ósemką łapie tę ósemkę, a nie poprzednią
const TAPE_LIMIT = 1.1; // tyle sekund najdłużej zwalnia taśma

// Efekt wciśnięty w chwili `time`. Od `at` go słychać, od `from` liczy się jego rytm.
export function hold(id, time, { started, beat }) {
  const line = (step, early = 0) => started + Math.floor((time - started) / step + early + 1e-6) * step;
  if (id === 'back') return { id, at: time, from: line(beat), beat };
  if (id === 'stutter') {
    const from = line(beat / 2, EARLY);
    return { id, at: Math.max(time, from), from, beat };
  }
  return { id, at: time, from: time, beat, length: Math.min(2 * beat, TAPE_LIMIT) };
}

// Chwila, z której dźwięk słychać w chwili `t`.
export function heard(fx, t) {
  if (!fx || t < fx.at) return t;
  const x = t - fx.from;
  if (fx.id === 'back') return fx.from - x;
  if (fx.id === 'stutter') {
    const parts = REPEATS[Math.min(LAST, Math.floor(x / fx.beat + 1e-9))];
    return fx.from + mod(x, fx.beat / parts);
  }
  const y = Math.min(x, fx.length);
  return fx.from + y - (y * y) / (2 * fx.length);
}

// Kiedy oddać muzykę po puszczeniu w chwili `time`. Zacinka kończy razem z powtórką
// i zawsze zdąży chociaż raz powtórzyć, nawet po krótkim stuknięciu.
export function finish(fx, time) {
  if (fx.id !== 'stutter') return Math.max(time, fx.at);
  const beats = Math.max(1, (time - fx.from) / fx.beat);
  const parts = REPEATS[Math.min(LAST, Math.ceil(beats - 1e-6) - 1)];
  return fx.from + (Math.ceil(beats * parts - 1e-6) / parts) * fx.beat;
}

// Prędkość taśmy w chwili `t`: od 1 do 0.
export const speed = (fx, t) => Math.max(0, 1 - (t - fx.from) / fx.length);

// Kolejne powtórki kawałka od próbki `start`, z krótkim wyciszeniem na łączeniach.
function repeat(input, start, beat, rate) {
  const out = new Float32Array(Math.round(REPEATS.length * beat));
  const fadeIn = 0.0011 * rate;
  const fadeOut = 0.0044 * rate;
  REPEATS.forEach((parts, b) => {
    for (let k = 0; k < parts; k++) {
      const from = Math.round((b + k / parts) * beat);
      const size = Math.round((b + (k + 1) / parts) * beat) - from;
      for (let j = 0; j < size; j++) {
        // Początek pierwszego kawałka jest dalszym ciągiem muzyki, więc zostaje bez zmian.
        const edge = Math.min(1, from ? j / fadeIn : 1, (size - 1 - j) / fadeOut);
        out[from + j] = input[(start + j) % input.length] * edge;
      }
    }
  });
  return out;
}

// Dźwięk dwutaktowej pętli przerobiony pod efekt. `start` to próbka, od której liczy się rytm efektu.
export function shape(fx, input, start, rate) {
  if (fx?.id === 'back') return input.slice().reverse();
  if (fx?.id === 'stutter') return repeat(input, mod(start, input.length), fx.beat * rate, rate);
  return input;
}

// Od której sekundy przerobionego dźwięku zacząć w chwili `time`, gdy bez efektu byłaby to
// sekunda `offset` pętli. loopStart i loopEnd podane są tylko wtedy, gdy w kółko gra jej część.
export function place(fx, time, offset, duration) {
  if (!fx) return { offset };
  if (fx.id === 'stutter') {
    const beats = (time - fx.from) / fx.beat;
    const at = beats < LAST ? beats : LAST + mod(beats, 1);
    return { offset: at * fx.beat, loopStart: LAST * fx.beat, loopEnd: REPEATS.length * fx.beat };
  }
  const at = mod(offset + heard(fx, time) - time, duration);
  return { offset: fx.id === 'back' ? mod(duration - at, duration) : at };
}

// Co trzymasz i czym: klawiszem albo palcem.
export class Holds {
  constructor() {
    this.by = new Map();
  }

  press(source, id) {
    if (this.by.get(source) === id) return false;
    this.by.delete(source);
    this.by.set(source, id);
    return true;
  }

  release(source) {
    return this.by.delete(source);
  }

  clear() {
    this.by.clear();
  }

  has(id) {
    return [...this.by.values()].includes(id);
  }

  // Odlot łączy się z każdym innym. Z pozostałych działa ostatnio wciśnięty.
  get time() {
    return [...this.by.values()].filter((id) => id !== 'lift').at(-1) ?? null;
  }
}

const AHEAD = 0.03; // tyle sekund wcześniej zlecamy przełączenie, żeby trafiło równo w rytm

// Pilnuje, kiedy efekt wchodzi i kiedy oddaje muzykę. Zegar i dźwięk dostaje z zewnątrz:
//  soon()           – najbliższa chwila, w której można przełączyć dźwięk,
//  grid()           – { started, beat } bieżącej pętli,
//  change(fx, time) – przełącza dźwięk i zwraca efekt, który naprawdę gra (null = zwykła muzyka).
export class Flow {
  constructor({ soon, grid, change, wait = setTimeout, drop = clearTimeout }) {
    Object.assign(this, { soon, grid, change, wait, drop });
    this.fx = null; // co słychać
    this.next = null; // co zaraz wejdzie
    this.wanted = null; // co trzymasz
  }

  // Który przycisk ma świecić.
  get active() {
    return this.next?.id ?? this.fx?.id ?? null;
  }

  // Wołane po każdym wciśnięciu i puszczeniu. `id` to efekt, który teraz trzymasz, albo null.
  // Auto podaje chwilę `time` tuż przed nią, więc zmiana od razu idzie do dźwięku.
  hold(id, time) {
    this.wanted = id;
    if (!id) {
      if (!this.next) this.leave(time);
      return;
    }
    const fx = hold(id, time ?? this.soon(), this.grid());
    this.next = fx;
    const enter = (at) => {
      this.next = null;
      this.fx = this.change(fx, at);
      if (!this.wanted) this.leave(); // krótkie stuknięcie
    };
    this.at(fx.at, enter, time !== undefined);
  }

  leave(time) {
    if (!this.fx) return;
    const back = (at) => {
      this.fx = this.change(null, at);
    };
    this.at(finish(this.fx, time ?? this.soon()), back, time !== undefined);
  }

  at(when, action, now = false) {
    this.drop.call(null, this.timer);
    const run = () => action(Math.max(when, this.soon()));
    const left = when - this.soon();
    if (now || left <= AHEAD) run();
    else this.timer = this.wait.call(null, run, (left - AHEAD) * 1000);
  }

  // Oddaj muzykę natychmiast, bez czekania na koniec powtórki.
  end() {
    const on = this.fx;
    this.reset();
    if (on) this.change(null, this.soon());
  }

  // Koniec bez czekania i bez przełączania dźwięku, np. przy stopie.
  reset() {
    this.drop.call(null, this.timer);
    this.fx = this.next = this.wanted = null;
  }
}
