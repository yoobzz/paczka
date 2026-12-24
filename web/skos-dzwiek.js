// DŹWIĘK ekranu Na skos: głos każdego rzędu, efekty, pętla dwóch taktów i taśma.
// Ekran mówi, co ma grać, a tu pilnujemy, żeby wszystko wchodziło w tej samej fazie i bez trzasków.

import { heard, mod, place, speed } from './efekty-logika.js';
import { Effects, dress } from './efekty.js';
import { connectTape } from './magnetofon.js';
import { listen } from './pole.js';
import { Dziennik } from './rolka-logika.js';
import { LEVEL, mutate, renderLoop, soften, voiceChanges } from './skos-logika.js';
import { S, deckAt, isLoop, state } from './skos-stan.js';

const FADE = 0.005; // krótka rampa chroni przed trzaskiem
const LOUDEST = 4; // tyle razy ponad skalę może przyjść dźwięk przed zagięciem

// Dźwięk po zmianie DNA i dźwięk pętli powstają raz. Zostają dwa ostatnie poziomy.
const made = new WeakMap();
function once(source, dna, make) {
  if (!made.has(source)) made.set(source, new Map());
  const all = made.get(source);
  if (!all.has(dna)) {
    if (all.size > 1) all.delete(all.keys().next().value);
    all.set(dna, make());
  }
  return all.get(dna);
}
function build({ length, sampleRate }, channel) {
  const out = new AudioBuffer({ length, sampleRate, numberOfChannels: 2 });
  for (let ch = 0; ch < 2; ch++) out.copyToChannel(channel(ch), ch);
  return out;
}

export class Sound {
  constructor() {
    Object.assign(this, { running: false, started: 0, switched: 0, voices: [], effect: null, tape: null });
    this.log = new Dziennik(); // kiedy co grało: z tego powstaje wideo
  }

  // Przyciski efektów w `box`. `play` włącza muzykę, `hint` opisuje efekt czytnikowi ekranu.
  attach(box, { play, hint }) {
    this.effects = new Effects(box, {
      soon: () => this.soon(),
      grid: () => ({ started: this.started, beat: this.beat }),
      change: (fx, time) => this.switchEffect(fx, time),
      note: (time) => this.note(time),
      play,
      hint,
    });
  }

  // --- zegar ---------------------------------------------------------------------------

  get length() {
    return S.grid.frames / S.grid.rate;
  }
  get beat() {
    return this.length / 8;
  }
  // Najbliższa chwila, w której można przełączyć dźwięk.
  soon() {
    return Math.max(this.started, this.switched, this.ctx.currentTime + 0.008);
  }
  // Która sekunda pętli gra w chwili `time`.
  offset(time) {
    return time <= this.started ? 0 : mod(time - this.started, this.length);
  }

  start(delay = 0.05) {
    if (!this.ctx) this.open();
    this.ctx.resume(); // przeglądarka mogła wstrzymać dźwięk, na przykład na czas rozmowy
    if (this.running) return false;
    this.started = this.ctx.currentTime + delay;
    this.running = true;
    return true;
  }

  open() {
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    const output = new GainNode(this.ctx, { gain: 1 / LOUDEST });
    const curve = Float32Array.from({ length: 16385 }, (_, i) => soften(LOUDEST * (i / 8192 - 1)));
    const limit = new WaveShaperNode(this.ctx, { curve });
    this.effects.connect(this.ctx, this.master, output);
    output.connect(limit).connect(this.ctx.destination);
    this.tape = connectTape(this.ctx, limit);
    this.tape.then((ready) => (this.recorder = ready));
  }

  stop() {
    this.running = false;
    this.effects.stop();
    this.effect = null;
    const now = this.ctx.currentTime;
    this.log.silence(now);
    for (const voice of this.voices) if (voice) this.hang(voice, now);
    this.voices.length = 0;
  }

  // --- co gra w rzędzie --------------------------------------------------------------------

  // Fragment albo nagrana pętla rzędu `i`, już po zmianie DNA.
  sound(i, c = state().picks[i], dna = state().dna) {
    const source = S.rows[i][c];
    if (!isLoop(i, c)) {
      if (!dna) return source;
      return once(source, dna, () => build(source, (ch) => mutate(source.getChannelData(ch), dna)));
    }
    const { frames, rate } = deckAt(i);
    return once(source, dna, () =>
      build({ length: frames, sampleRate: rate }, (ch) =>
        renderLoop(source, frames, (col) => this.sound(i, col, dna).getChannelData(ch)),
      ),
    );
  }

  // Doprowadź głosy do miksu. `liveRow` gra akurat na żywo do nagrywanej pętli.
  sync(liveRow = null) {
    const mix = state();
    if (mix.muted.every(Boolean)) this.hush();
    // Najpierw przygotuj dźwięki, potem wyznacz chwilę, żeby się na nią nie spóźnić.
    const changes = voiceChanges(this.voices, mix, liveRow).map(({ i, id }) => [i, id, id && this.ready(this.sound(i))]);
    const time = this.soon();
    for (const [i, id, buffer] of changes) this.play(i, id, buffer, { time });
    this.voices.length = mix.picks.length;
  }

  // Miejsce w pętli, od którego liczy się rytm efektu, gdy w chwili `time` gra jej sekunda `offset`.
  effectStart(time, offset) {
    return this.effect ? Math.round((this.effect.from - time + offset) * S.grid.rate) : 0;
  }
  ready(buffer) {
    dress(this.effect, buffer, this.effectStart(this.started, 0));
    return buffer;
  }

  // Od chwili `time` rząd `i` gra `buffer` od sekundy `offset`, a bez niego cichnie.
  play(i, id, buffer, { c = state().picks[i], time = this.soon(), offset = this.offset(time) } = {}) {
    const loop = buffer && isLoop(i, c) ? S.rows[i][c] : null;
    const about = { scene: S.scene, started: this.started, fx: this.held() };
    this.log.voice(time, i, buffer && { c, start: time - offset, loop }, about, this.oldest);
    const old = this.voices[i];
    if (old) this.hang(old, time);
    this.voices[i] = buffer ? this.voice(id, buffer, c, time, offset, old) : null;
  }

  hang({ src, gain }, time) {
    gain.gain.setTargetAtTime(0, time, FADE);
    src.stop(time + 8 * FADE);
  }

  voice(id, buffer, c, time, offset, old) {
    const { ctx, effect } = this;
    const src = ctx.createBufferSource(),
      gain = ctx.createGain();
    const at = place(effect, time, offset, this.length);
    src.buffer = dress(effect, buffer, this.effectStart(time, offset));
    src.loop = true;
    if (at.loopEnd) Object.assign(src, { loopStart: at.loopStart, loopEnd: at.loopEnd });
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(LEVEL, time, FADE);
    if (effect?.id === 'tape') {
      const end = Math.max(time, effect.from + effect.length);
      src.playbackRate.setValueAtTime(speed(effect, time), time);
      src.playbackRate.linearRampToValueAtTime(0, end);
      gain.gain.setTargetAtTime(0, Math.max(time, end - 0.1), 0.03);
    }
    src.connect(gain).connect(this.master);
    src.start(time, at.offset);
    const was = old && { buffer: old.buffer, start: old.start, effect: old.effect };
    return { id, src, gain, buffer, c, effect, from: time, start: time - offset, was };
  }

  // Inny zestaw piosenek: `n` rzędów od `from` ustępuje `m` nowym, cichym. Reszta gra bez przerwy.
  exchange(from, n, m) {
    if (!this.ctx) return;
    const time = this.running ? this.soon() : this.ctx.currentTime;
    while (this.voices.length < from + n) this.voices.push(null);
    for (const voice of this.voices.splice(from, n, ...Array(m).fill(null))) if (voice) this.hang(voice, time);
    this.log.exchange(time, S.scene, from, n, m);
  }

  // --- efekty --------------------------------------------------------------------------------

  // Efekt wchodzi albo oddaje muzykę. Wszystkie głosy przeskakują w to samo miejsce pętli.
  switchEffect(fx, time) {
    this.effect = fx;
    for (const voice of this.voices) if (voice) this.ready(voice.buffer);
    this.switched = Math.max(time, this.soon() + 0.005); // zegar audio skacze co kilka milisekund
    const at = this.switched;
    if (fx) this.effect = { ...fx, at, from: fx.id === 'tape' ? at : fx.from };
    this.note(at);
    this.voices.forEach((v, i) => v && this.play(i, v.id, v.buffer, { c: v.c, time: at }));
    return this.effect;
  }

  // Trzymane efekty, do dziennika rolki.
  held() {
    const { lift } = this.effects;
    return this.effect || lift ? { time: this.effect, lift: lift?.at ?? null } : null;
  }
  note(time) {
    this.log.effect(time, this.held(), this.oldest);
  }
  // Zegar audio najstarszego dźwięku na taśmie. Starszych wpisów dziennik nie potrzebuje.
  get oldest() {
    return this.recorder ? this.recorder.oldest / this.ctx.sampleRate : undefined;
  }
  // Gdy wszystko jest wyłączone, echo też ma milczeć.
  hush() {
    if (!this.effect && !this.effects.sounding) return;
    this.effects.stop();
    this.effect = null;
    this.note(this.soon());
  }

  // --- co słychać ----------------------------------------------------------------------------

  // Co słychać w każdym rzędzie w tej chwili. Z tego rusza się obraz.
  hearing() {
    const { ctx, effect } = this;
    // Dźwięk dochodzi do uszu chwilę po zegarze, a w słuchawkach bezprzewodowych nawet 0,2 s.
    const late = Math.min(0.3, ctx.outputLatency || 0);
    const now = Math.max(this.started, ctx.currentTime - late);
    const pace = effect?.id === 'tape' && now > effect.at ? speed(effect, now) : 1;
    const since = effect?.id === 'stutter' && now > effect.at ? heard(effect, now) - effect.from : null;
    return {
      beat: Math.floor((this.offset(now) / this.length) * 8),
      rows: S.rows.map((_, r) => this.voices[r] && this.hear(this.voices[r], now, pace)),
      speed: pace,
      turn: effect?.id === 'back' ? -1 : pace,
      kick: since === null ? 0 : Math.exp(-14 * since),
      lift: !!this.effects.lift,
    };
  }

  hear(voice, now, power) {
    // Po przełączeniu przez moment słychać jeszcze poprzedni dźwięk.
    const v = now < voice.from && voice.was ? voice.was : voice;
    const t = v === voice ? Math.max(now, voice.from) : now;
    const at = (time) => mod((time - v.start) / this.length, 1);
    const fx = v.effect && t >= v.effect.at ? v.effect : null;
    return {
      ...listen(v.buffer),
      pos: at(heard(fx, t)),
      power,
      back: fx?.id === 'back',
      edge: fx?.id === 'stutter' ? at(fx.from) : null,
      voice: v.start,
    };
  }
}
