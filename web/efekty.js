// EFEKTY NA ŻYWO w Na skos: przyciski i dźwięk. Rytm efektów liczy efekty-logika.js.

import { EFFECTS, Flow, Holds, mod, shape } from './efekty-logika.js';

const glyphs = {
  back: 'M11 6l-8 6 8 6zM21 6l-8 6 8 6z',
  tape: 'M3 6v12M6 6v12M10 6v12M15 6v12M21 6v12',
  lift: 'M4 20c8 0 12-5 12-15M11 9l5-5 5 5',
  stutter: 'M3 6v12M9 6v12M14 6v12M18 6v12M21 6v12',
};

// Przerobione pętle. Odwróconą liczymy raz, a z zacinki wystarczy ostatni kawałek.
const ready = new WeakMap();

// Pętla `buffer` przerobiona pod efekt `fx`, którego rytm zaczyna się od jej próbki `start`.
export function dress(fx, buffer, start) {
  if (fx?.id !== 'back' && fx?.id !== 'stutter') return buffer;
  if (!ready.has(buffer)) ready.set(buffer, {});
  const made = ready.get(buffer);
  const key = fx.id === 'back' ? 'back' : mod(start, buffer.length) + ' ' + fx.beat;
  if (made[fx.id]?.key === key) return made[fx.id].sound;
  const channels = [0, 1].map((c) => shape(fx, buffer.getChannelData(c), start, buffer.sampleRate));
  const sound = new AudioBuffer({
    length: channels[0].length,
    sampleRate: buffer.sampleRate,
    numberOfChannels: 2,
  });
  channels.forEach((data, c) => sound.copyToChannel(data, c));
  made[fx.id] = { key, sound };
  return sound;
}

const glide = (param, value, time, slow = 0.004) => {
  param.cancelScheduledValues(time);
  param.setTargetAtTime(value, time, slow);
};
const ECHO = { held: 0.6, after: 0.4, tail: 6 }; // powroty echa i ile beatów wybrzmiewa po puszczeniu
const soften = Float32Array.from({ length: 1025 }, (_, i) => 0.5 * Math.tanh((i - 512) / 256));

// ODLOT: filtr zabiera bas coraz wyżej, a echo co trzy szesnastki skacze między lewą i prawą stroną.
// Każde wciśnięcie ma własny komplet, który znika razem ze swoim ostatnim echem.
class Lift {
  constructor(ctx, input, direct, output, beat, time) {
    Object.assign(this, { ctx, input, direct, beat, at: time });
    const gain = (value) => new GainNode(ctx, { gain: value });
    const delay = () => new DelayNode(ctx, { maxDelayTime: 2, delayTime: 0.75 * beat });
    const [low, high] = [-3, 4].map((Q) => new BiquadFilterNode(ctx, { type: 'highpass', Q }));
    for (const { frequency } of [low, high]) {
      frequency.setValueAtTime(80, time);
      frequency.exponentialRampToValueAtTime(280, time + 0.12);
      frequency.exponentialRampToValueAtTime(1200, time + 8 * beat);
    }
    const [left, right] = [delay(), delay()];
    const clean = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 300, Q: 0 }); // echo bez basu
    this.thin = gain(0);
    this.send = gain(0);
    this.wet = gain(1);
    this.returns = [gain(ECHO.held), gain(ECHO.held)];
    const limit = new WaveShaperNode(ctx, { curve: soften });
    input.connect(low).connect(high).connect(this.thin).connect(output);
    high.connect(this.send).connect(clean).connect(left);
    left.connect(this.returns[0]).connect(right).connect(this.returns[1]).connect(left);
    left.connect(new StereoPannerNode(ctx, { pan: -0.6 })).connect(limit);
    right.connect(new StereoPannerNode(ctx, { pan: 0.6 })).connect(limit);
    limit.connect(this.wet).connect(output);
    this.first = low;
    glide(direct.gain, 0, time);
    glide(this.thin.gain, 1, time);
    glide(this.send.gain, 0.6, time);
  }

  // Bas wraca od razu, a echo wybrzmiewa.
  release(time) {
    this.back(time);
    for (const { gain } of this.returns) glide(gain, ECHO.after, time);
    const end = time + ECHO.tail * this.beat;
    this.wet.gain.setTargetAtTime(0, end, 0.15);
    this.remove(end + 1);
  }

  // Cisza natychmiast: po stopie i po wyciszeniu wszystkiego.
  cut(time) {
    this.back(time);
    glide(this.wet.gain, 0, time);
    this.remove(time + 0.1);
  }

  back(time) {
    glide(this.direct.gain, 1, time);
    glide(this.thin.gain, 0, time);
    glide(this.send.gain, 0, time);
  }

  remove(time) {
    clearTimeout(this.timer);
    this.timer = setTimeout(
      () => {
        this.input.disconnect(this.first);
        for (const node of [this.thin, this.wet, ...this.returns]) node.disconnect();
        this.gone = true;
      },
      Math.max(0, time - this.ctx.currentTime) * 1000,
    );
  }
}

// Łączy przyciski, rytm i dźwięk. Ekran podaje w `studio`: soon(), grid() i change() jak w Flow,
// play() – włącz granie, note(time) – zapisz w dzienniku rolki, hint(text) – podpowiedź pod padami.
export class Effects {
  constructor(box, studio) {
    this.studio = studio;
    this.holds = new Holds();
    this.flow = new Flow({
      ...studio,
      change: (fx, time) => {
        queueMicrotask(() => this.show()); // po zmianie `flow.fx`
        return studio.change(fx, time);
      },
    });
    this.lift = null;
    this.tails = []; // puszczone Odloty, których echo jeszcze słychać
    box.insertAdjacentHTML(
      'beforeend',
      EFFECTS.map(
        ({ id, name, tip }) =>
          `<button data-fx="${id}" data-binding="fx-${id}" aria-pressed="false" title="${tip}">` +
          `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${glyphs[id]}"/></svg>${name}</button>`,
      ).join(''),
    );
    this.buttons = [...box.querySelectorAll('[data-fx]')];
    this.listen(box);
  }

  listen(box) {
    const finger = (e) => 'palec ' + e.pointerId;
    const button = (e) => !document.body.classList.contains('mapping') && e.target.closest('[data-fx]:enabled');
    box.addEventListener('pointerdown', (e) => {
      const b = button(e);
      if (!b || e.button !== 0) return;
      e.preventDefault(); // bez aktywnego przycisku spacja dalej włącza i zatrzymuje muzykę
      b.setPointerCapture(e.pointerId);
      this.press(finger(e), b.dataset.fx);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
      box.addEventListener(type, (e) => this.release(finger(e)));
    box.addEventListener('contextmenu', (e) => e.preventDefault()); // długie przytrzymanie palcem
    const confirm = (e) => ['Enter', ' '].includes(e.key) && button(e);
    box.addEventListener('keydown', (e) => {
      const b = confirm(e);
      if (!b) return;
      e.preventDefault();
      if (!e.repeat) this.press('przycisk', b.dataset.fx);
    });
    box.addEventListener('keyup', (e) => confirm(e) && this.release('przycisk'));
    box.addEventListener('focusout', () => this.release('przycisk'));
    window.addEventListener('blur', () => this.clear());
    document.addEventListener('visibilitychange', () => document.hidden && this.clear());
  }

  // Wejście i wyjście całej muzyki. Bez Odlotu dźwięk przechodzi bez zmian.
  connect(ctx, input, output) {
    Object.assign(this, { ctx, input, output, direct: new GainNode(ctx) });
    input.connect(this.direct).connect(output);
  }

  press(source, id) {
    if (!this.holds.press(source, id)) return;
    this.studio.play();
    this.studio.hint(EFFECTS.find((fx) => fx.id === id).tip);
    if (id === 'lift') this.fly();
    else this.flow.hold(id);
    this.show();
  }

  release(source) {
    if (!this.holds.release(source)) return;
    this.fly();
    if (this.holds.time !== this.flow.wanted) this.flow.hold(this.holds.time);
    this.show();
  }

  fly() {
    const held = this.holds.has('lift');
    if (held === !!this.lift) return;
    const time = this.studio.soon();
    if (held) this.lift = new Lift(this.ctx, this.input, this.direct, this.output, this.studio.grid().beat, time);
    else {
      this.lift.release(time);
      this.tails = [...this.tails.filter((tail) => !tail.gone), this.lift];
      this.lift = null;
    }
    this.studio.note(time);
  }

  // Puść wszystko, jakby palce zeszły z klawiszy.
  clear() {
    this.holds.clear();
    if (!this.ctx) return;
    this.fly();
    this.flow.end();
    this.show();
  }

  // Cisza natychmiast, razem z echem. Głosy wycisza ekran.
  stop() {
    this.holds.clear();
    this.flow.reset();
    if (this.ctx) for (const lift of [this.lift, ...this.tails]) if (lift && !lift.gone) lift.cut(this.ctx.currentTime);
    this.lift = null;
    this.tails = [];
    this.show();
  }

  // Czy słychać Odlot albo jego echo.
  get sounding() {
    return !!this.lift || this.tails.some((tail) => !tail.gone);
  }

  enable(on) {
    for (const b of this.buttons) b.disabled = !on;
  }

  show() {
    for (const b of this.buttons)
      b.setAttribute('aria-pressed', this.holds.has(b.dataset.fx) || this.flow.active === b.dataset.fx);
  }
}
