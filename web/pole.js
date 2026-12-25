// POLE: płótno pod przyciskami ekranu Na skos. W każdym rzędzie jeden kolorowy klocek leży
// na fragmencie, który gra. Rysuje pole-rysuj.js, a tu jest strona: miejsca padów, kursor i rozmiar.

import { STEPS, loudness, onsets } from './pole-logika.js';
import { Paint } from './pole-rysuj.js';

export const MARGIN = 28; // tyle płótno wystaje poza pady, żeby klocki miały gdzie odskoczyć
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const density = () => Math.min(2, devicePixelRatio || 1);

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

export class Field extends Paint {
  // Położenie liczymy względem `box`, `wake` prosi o kolejną klatkę, a `rows` to rzędy w środku `box`:
  // karta z nagraniem ścieśnia same rzędy, a całe pole zostaje tej samej wysokości.
  constructor(canvas, box, wake, rows) {
    super(canvas.getContext('2d'), wake);
    Object.assign(this, { canvas, box });
    const sizes = new ResizeObserver(() => this.measure());
    for (const el of [box, rows]) sizes.observe(el);
  }

  get calm() {
    return calm.matches;
  }

  // Przyciski, pod którymi leżą fale. Po nagraniu albo usunięciu pętli zmienia się tylko ta lista.
  setPads(buttons) {
    super.setPads(
      buttons.map((el) => ({ r: +el.dataset.r, c: +el.dataset.c, key: el, empty: el.classList.contains('empty') })),
    );
    this.measure();
    this.reshape();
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
        const at = pad.key.getBoundingClientRect();
        const bank = pad.key.closest('.bank');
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

  // Fala od przycisku spoza pola.
  splashFrom(el, power) {
    const [a, base] = [el, this.box].map((x) => x.getBoundingClientRect());
    this.splash(a.left + a.width / 2 - base.left, a.top + a.height / 2 - base.top, power);
  }

  point(x, y) {
    const base = this.box.getBoundingClientRect();
    this.cursor = { x: x - base.left, y: y - base.top };
    this.near.to = this.calm ? 0 : 1;
    this.wake();
  }

  leave() {
    this.near.to = 0;
    this.wake();
  }

  // Klatka: ruch i obraz. Zwraca, czy coś się jeszcze rusza.
  draw(time, live) {
    if (this.scale !== density()) this.measure(); // okno trafiło na inny ekran
    const moving = this.step(time, live);
    const { g, scale } = this;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    g.translate(MARGIN, MARGIN);
    this.paint();
    return moving;
  }
}
