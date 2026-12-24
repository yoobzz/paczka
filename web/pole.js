// POLE: rysuje wszystkie fragmenty na jednym płótnie pod przyciskami. W każdym rzędzie jeden
// kolorowy klocek leży na fragmencie, który gra. Rusza się w rytm tego, co naprawdę słychać.

import {
  RIPPLE_LIFE,
  STEPS,
  Spring,
  blend,
  crossed,
  fit,
  levelAt,
  loudness,
  mod,
  onsets,
  ripple,
  swell,
} from './pole-logika.js';

const WHITE = '#ffffff';
const RED = '#ff3b5c'; // rząd, w którym nagrywasz
export const MARGIN = 28; // tyle płótno wystaje poza pady, żeby klocki miały gdzie odskoczyć
const SIDE = 0.075; // margines fali w padzie, część szerokości
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const density = () => Math.min(2, devicePixelRatio || 1);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const pop = (x) => (x >= 1 ? 1 : 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2); // wejście z odbiciem

// Głośność i uderzenia dźwięku liczymy raz.
const known = new WeakMap();
export function listen(buffer) {
  if (!known.has(buffer)) {
    const env = loudness([buffer.getChannelData(0), buffer.getChannelData(1)], Math.round(buffer.duration * 100));
    known.set(buffer, { env, hits: onsets(env).map(({ at, power }) => ({ at: at / env.length, power })) });
  }
  return known.get(buffer);
}
export const barsOf = (buffer) => loudness([buffer.getChannelData(0), buffer.getChannelData(1)], STEPS);

export class Field {
  // `box` trzyma pady i to względem niego liczymy położenie, `wake` prosi o kolejną klatkę.
  constructor(canvas, box, wake) {
    Object.assign(this, { canvas, box, wake, g: canvas.getContext('2d'), rows: [], ripples: [], time: 0 });
    this.near = new Spring(0, { stiff: 260, damp: 30 }); // ile kursora czuć
    this.lift = new Spring(0, { stiff: 240, damp: 15 }); // Odlot unosi klocki
    this.cursor = { x: 0, y: 0 };
    new ResizeObserver(() => this.measure()).observe(box);
  }

  // --- co jest na ekranie -----------------------------------------------------------

  // Rzędy nowej piosenki wchodzą na miejsce `n` rzędów od `from`. Pozostałe ruszają się dalej.
  // rows: [{ color, ink, beat, order }], bars(r, c): słupki fragmentu. Potem trzeba podać pady.
  exchange(from, n, rows, bars) {
    this.bars = bars;
    this.rows.splice(from, n, ...rows.map(newRow));
  }

  // Przyciski, pod którymi leżą fale. Po nagraniu albo usunięciu pętli zmienia się tylko ta lista.
  setPads(pads) {
    const old = new Map(this.rows.flatMap((row) => row.pads.map((pad) => [pad.el, pad.shown])));
    for (const row of this.rows) row.pads = [];
    for (const el of pads) {
      const r = +el.dataset.r,
        c = +el.dataset.c;
      const shown = old.get(el) ?? new Float32Array(STEPS);
      this.rows[r].pads.push({ c, el, empty: el.classList.contains('empty'), shown });
    }
    this.measure();
    this.reshape();
  }

  // Fale po zmianie DNA. Słupki dochodzą do nowych wysokości same.
  reshape() {
    this.rows.forEach((row, r) => {
      for (const pad of row.pads) pad.bars = pad.empty ? null : this.bars(r, pad.c);
    });
    this.wake();
  }

  measure() {
    const { box, canvas } = this;
    const base = box.getBoundingClientRect();
    this.scale = density();
    this.w = base.width + 2 * MARGIN;
    this.h = base.height + 2 * MARGIN;
    const [w, h] = [this.w, this.h].map((v) => Math.round(v * this.scale));
    const resized = canvas.width !== w || canvas.height !== h;
    if (resized) Object.assign(canvas, { width: w, height: h });
    for (const row of this.rows)
      for (const pad of row.pads) {
        const at = pad.el.getBoundingClientRect();
        const bank = pad.el.closest('.bank');
        Object.assign(pad, { x: at.left - base.left, y: at.top - base.top, w: at.width, h: at.height });
        pad.loop = !!bank;
        // Przycinamy tylko pasek, który się przewija. Inaczej głośna pętla miałaby ścięte boki.
        const { left, width } = bank?.scrollWidth > bank?.clientWidth ? bank.getBoundingClientRect() : {};
        pad.clip = width ? { x: left - base.left, w: width } : null;
      }
    // Nowy rozmiar czyści płótno, więc bez tego pady mignęłyby na biało.
    if (resized) this.draw(this.time, this.live);
    this.wake();
  }

  // Stan miksu: klocki jadą na swoje miejsca. `take` to rząd, w którym nagrywasz pętlę.
  follow({ picks, muted, locks }, take = null) {
    this.rows.forEach((row, r) => {
      const next = row.pads.find((pad) => pad.c === picks[r]) ?? null;
      const last = row.pads.find((pad) => pad.c === row.at) ?? null;
      if (next && last && next !== last && !calm.matches) {
        row.dx.value += last.x - next.x;
        row.dw.value += last.w - next.w;
      }
      row.at = next?.c ?? null;
      row.open.to = muted[r] ? 0 : 1;
      row.arm.to = take === r ? 1 : 0;
      row.dim.to = take !== null && take !== r ? 0.22 : locks[r] ? 0.4 : 1;
      if (calm.matches) for (const s of [row.open, row.arm, row.dim]) Object.assign(s, { value: s.to, speed: 0 });
    });
    this.wake();
  }

  // --- co się dzieje ----------------------------------------------------------------

  // Uderzenie w pad: klocek się ugina, a po ekranie idzie fala.
  hit(r, c, power = 1) {
    const pad = this.rows[r].pads.find((p) => p.c === c);
    this.press(r, power);
    if (pad) this.splash(pad.x + pad.w / 2, pad.y + pad.h / 2, power);
  }

  press(r, power = 1) {
    if (calm.matches) return;
    Object.assign(this.rows[r].press, { value: 0.1 * power, speed: 0 });
    this.wake();
  }

  // Fala od przycisku spoza pola.
  splashFrom(el, power) {
    const [a, base] = [el, this.box].map((x) => x.getBoundingClientRect());
    this.splash(a.left + a.width / 2 - base.left, a.top + a.height / 2 - base.top, power);
  }

  splash(x, y, power) {
    if (calm.matches) return;
    if (this.ripples.length > 9) this.ripples.shift();
    this.ripples.push({ x, y, power, age: 0 });
    this.wake();
  }

  // Zablokowany rząd nie puszcza.
  refuse(r) {
    this.rows[r].shaken = this.time;
    this.wake();
  }

  point(x, y) {
    const base = this.box.getBoundingClientRect();
    this.cursor = { x: x - base.left, y: y - base.top };
    this.near.to = calm.matches ? 0 : 1;
    this.wake();
  }

  leave() {
    this.near.to = 0;
    this.wake();
  }

  // --- klatka -----------------------------------------------------------------------

  // live: { rows: [{ env, hits, pos, power, back, edge, voice } | null], speed, kick, lift } albo null, gdy cisza.
  // Zwraca, czy coś się jeszcze rusza.
  draw(time, live) {
    this.live = live;
    if (this.scale !== density()) this.measure(); // okno trafiło na inny ekran
    const dt = clamp(time - this.time, 0, 0.05);
    this.time = time;
    this.lift.to = live?.lift ? 1 : 0;
    for (const s of [this.near, this.lift]) s.step(dt);
    for (const wave of this.ripples) wave.age += dt;
    this.ripples = this.ripples.filter((wave) => wave.age < RIPPLE_LIFE);
    let moving = !this.near.still || !this.lift.still || this.near.value > 0 || this.ripples.length > 0;
    this.rows.forEach((row, r) => {
      row.born ??= time; // wejście zaczyna się od pierwszej klatki
      for (const s of [row.dx, row.dw, row.press, row.open, row.dim, row.arm]) {
        s.step(dt);
        moving ||= !s.still;
      }
      this.hear(row, live?.rows[r], dt);
      moving ||= row.level > 0.005 || row.arm.value > 0 || time - row.shaken < 0.6 || time - row.born < 1.2;
      moving = this.settle(row, dt) || moving;
    });

    const { g, scale } = this;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    g.translate(MARGIN, MARGIN);
    for (const row of this.rows) for (const pad of row.pads) this.drawPad(row, pad);
    for (const row of this.rows) this.drawBlock(row, live);
    return moving;
  }

  // Głośność rośnie od razu, a opada łagodnie. Uderzenia bębnów puszczają fale.
  hear(row, sound, dt) {
    const target = sound ? levelAt(sound.env, sound.pos) * sound.power : 0;
    row.level = Math.max(target, row.level - 3.4 * dt, 0);
    row.pos = sound ? sound.pos : null;
    const pad = row.pads.find((p) => p.c === row.at);
    if (sound && pad && row.beat && sound.hits.length < 40)
      for (const { power } of crossed(sound.hits, this.before(row, sound), sound.pos, sound.back)) {
        const { left, width } = wave(pad, pad.w);
        this.splash(pad.x + left + width * sound.pos, pad.y + pad.h / 2, 0.42 * power);
      }
    row.last = row.pos;
    row.voice = sound?.voice;
  }

  // Skąd do tego miejsca doszedł dźwięk od poprzedniej klatki. Zacinka co chwilę wraca na `edge`.
  before({ voice, last }, sound) {
    if (voice !== sound.voice) return null;
    const jumped = last !== null && sound.edge !== null && mod(sound.pos - last, 1) > 0.5;
    return jumped ? sound.edge - 1e-4 : last;
  }

  // Słupki dochodzą do swoich wysokości.
  settle(row, dt) {
    const part = calm.matches ? 1 : 1 - Math.exp(-dt * 22);
    let moving = false;
    const chase = (shown, goal) => {
      for (let i = 0; i < shown.length; i++) {
        const gap = goal[i] - shown[i];
        if (Math.abs(gap) < 0.004) shown[i] = goal[i];
        else {
          shown[i] += gap * part;
          moving = true;
        }
      }
    };
    for (const pad of row.pads) if (pad.bars) chase(pad.shown, pad.bars);
    const pick = row.pads.find((p) => p.c === row.at);
    if (pick?.bars) chase(row.wave, pick.bars);
    return moving;
  }

  // Jak mocno to miejsce podnosi kursor i fale po uderzeniach.
  heat(x, y) {
    const near = this.near.value;
    let sum = near > 0.01 ? 0.75 * near * swell(Math.hypot(x - this.cursor.x, y - this.cursor.y)) : 0;
    for (const { x: a, y: b, power, age } of this.ripples) sum += power * ripple(Math.hypot(x - a, y - b), age);
    return sum;
  }

  within(pad, paint) {
    const { g } = this;
    g.save();
    if (pad.clip) {
      g.beginPath();
      g.rect(pad.clip.x - 5, -MARGIN, pad.clip.w + 10, this.h);
      g.clip();
    }
    paint(g);
    g.restore();
  }

  drawPad(row, pad) {
    const { x, y, w, h } = pad;
    const grown = calm.matches ? 1 : pop(clamp((this.time - row.born - 0.045 * (row.order + Math.min(5, pad.c))) / 0.42));
    if (w < 4 || grown <= 0) return;
    this.within(pad, (g) => {
      g.globalAlpha = row.dim.value * clamp(grown);
      if (pad.empty) {
        g.fillStyle = row.pale;
        g.beginPath();
        g.roundRect(x + w / 2 - 8, y + h / 2 - 3, 16, 6, 3);
        g.fill();
        return;
      }
      const arm = clamp(row.arm.value);
      const size = 0.9 + 0.1 * grown;
      const solid = g.globalAlpha;
      g.beginPath();
      g.roundRect(x + (w * (1 - size)) / 2, y + (h * (1 - size)) / 2, w * size, h * size, radius(pad));
      g.fillStyle = pad.c === row.at && !row.open.to ? row.ready : row.pale;
      g.globalAlpha = solid * (1 - arm);
      g.fill();
      if (arm) {
        g.fillStyle = RED;
        g.globalAlpha = solid * arm * (0.18 + 0.08 * Math.sin(this.time * 7));
        g.fill();
      }
      g.globalAlpha = solid;
      const { bars, step, ...at } = wave(pad, w, pad.shown);
      const thick = Math.max(1.4, step * 0.56);
      const left = x + at.left + (step - thick) / 2;
      const hot = [];
      g.fillStyle = row.shades[0];
      g.beginPath();
      for (let i = 0; i < bars.length; i++) {
        const at = left + i * step;
        const heat = this.heat(at + thick / 2, y + h / 2);
        const calmHalf = Math.max(thick / 2, bars[i] * h * 0.3 * grown);
        const half = Math.min(h * 0.46, calmHalf * (1 + 0.95 * heat) + 3 * heat);
        if (heat > 0.06) hot.push([at, half, Math.min(3, 1 + Math.floor(heat * 3.4))]);
        else g.roundRect(at, y + h / 2 - half, thick, 2 * half, thick / 2);
      }
      g.fill();
      for (const [at, half, shade] of hot) {
        g.fillStyle = row.shades[shade];
        g.beginPath();
        g.roundRect(at, y + h / 2 - half, thick, 2 * half, thick / 2);
        g.fill();
      }
    });
  }

  drawBlock(row, live) {
    const pad = row.pads.find((p) => p.c === row.at);
    if (!pad || pad.w < 4) return;
    const born = calm.matches ? 1 : pop(clamp((this.time - row.born - 0.16 - 0.06 * row.order) / 0.45));
    const open = clamp(row.open.value, 0, 1.15);
    if (born <= 0 || open < 0.02) return;
    const w = pad.w + row.dw.value;
    const h = pad.h;
    const level = row.level * clamp(open);
    const rush = Math.min(0.3, Math.abs(row.dx.speed) / 11000); // w locie się wydłuża
    const since = this.time - row.shaken;
    const shake = since < 0.6 ? 7 * Math.sin(46 * since) * Math.exp(-7 * since) : 0;
    const slow = 1 - (live?.speed ?? 1); // taśma staje
    const kick = calm.matches ? 0 : (live?.kick ?? 0); // zacinka szarpie
    const up = calm.matches ? 0 : this.lift.value;
    const size = born * (1 - row.press.value + 0.045 * level);
    this.within(Math.abs(row.dx.value) > 1 ? {} : pad, (g) => {
      g.globalAlpha = Math.min(1, row.arm.to || row.dim.to > 0.25 ? 1 : 0.25 + row.dim.value);
      g.translate(pad.x + w / 2 + row.dx.value + shake + 14 * kick, pad.y + h / 2 - 0.13 * h * up + 0.1 * h * slow);
      g.rotate(-0.035 * up);
      g.scale(size * (1 + rush), size * (1 - 0.55 * rush) * (1 - 0.3 * slow));
      const tall = h * open;
      g.fillStyle = slow ? blend(row.color, WHITE, 1 - 0.45 * slow) : row.color;
      g.beginPath();
      g.roundRect(-w / 2, -tall / 2, w, tall, Math.min(tall / 2, radius(pad)));
      g.fill();
      this.drawWave(g, row, pad, w, open, level);
    });
  }

  // Fala na klocku: to, co już zagrało, ma pełny kolor. Słupek, który gra, wyskakuje.
  drawWave(g, row, pad, w, open, level) {
    const { h } = pad;
    const { bars, step, ...at } = wave(pad, w, row.wave);
    const thick = Math.max(1.6, step * 0.6);
    const left = -w / 2 + at.left + (step - thick) / 2;
    const head = row.pos === null ? bars.length : row.pos * bars.length;
    for (const played of [false, true]) {
      g.globalAlpha *= played ? 1 : 0.3;
      g.fillStyle = row.ink;
      g.beginPath();
      for (let i = 0; i < bars.length; i++) {
        if (i + 0.5 <= head !== played) continue;
        const jump = row.pos === null ? 0 : 1.1 * level * Math.exp(-(((i + 0.5 - head) / 1.2) ** 2));
        const tall = bars[i] * h * 0.3 * (0.86 + 0.34 * level) * (1 + jump) + 5 * jump;
        const half = Math.min(h * 0.44, Math.max(thick / 2, tall)) * open;
        g.roundRect(left + i * step, -half, thick, 2 * half, thick / 2);
      }
      g.fill();
      if (!played) g.globalAlpha /= 0.3;
    }
  }
}

const newRow = ({ color, ink, beat, order }) => ({
  color,
  ink,
  beat,
  order,
  pale: blend(color, WHITE, 0.13),
  ready: blend(color, WHITE, 0.34), // wybrany pad wyłączonego rzędu
  shades: [0.46, 0.62, 0.8, 1].map((part) => blend(color, WHITE, part)),
  pads: [],
  at: null,
  wave: new Float32Array(STEPS),
  level: 0,
  last: null,
  dx: new Spring(0, { stiff: 950, damp: 41, fine: 0.05 }),
  dw: new Spring(0, { stiff: 950, damp: 50, fine: 0.05 }),
  press: new Spring(0, { stiff: 800, damp: 17 }),
  open: new Spring(0, { stiff: 620, damp: 27 }),
  dim: new Spring(1, { stiff: 300, damp: 35 }),
  arm: new Spring(0, { stiff: 300, damp: 35 }),
  shaken: -9,
  born: null,
});

// Nagrana pętla ma okrągłe boki, fragment piosenki zwykłe rogi.
const radius = ({ h, loop }) => (loop ? h / 2 : Math.min(18, h * 0.2));
// Gdzie na padzie szerokim na `w` leży fala. W okrągłych bokach się nie mieści.
function wave({ h, loop }, w, shown) {
  const left = loop ? Math.min(0.26 * w, 0.3 * h) : SIDE * w;
  const width = w - 2 * left;
  const bars = shown && fit(shown, width);
  return { left, width, bars, step: width / bars?.length };
}
