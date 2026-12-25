// DŹWIĘK ekranu Na skos: głos każdego rzędu, efekty, pętla dwóch taktów i taśma.
// Ekran mówi, co ma grać, a tu pilnujemy, żeby wszystko wchodziło w tej samej fazie i bez trzasków.

import { Shots } from './chopy-dzwiek.js';
import { mod, place, speed } from './efekty-logika.js';
import { Effects, dress } from './efekty.js';
import { Recording, connectTape } from './magnetofon.js';
import { listen } from './pole.js';
import { Dziennik, hearing } from './rolka-logika.js';
import { LEVEL, mutate, renderLoop, soften, voiceChanges } from './skos-logika.js';
import { S, deckAt, isLoop, state } from './skos-stan.js';

const FADE = 0.005; // krótka rampa chroni przed trzaskiem
const TAIL = 8 * FADE; // po tylu sekundach po głosie nie ma śladu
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
    this.shots = new Shots(this); // chopy grają obok pętli i nie zależą od tego, czy muzyka idzie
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
    for (const strip of this.strips) strip.resume(this.frame(this.started));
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
    this.shots.cut(() => true);
    for (const strip of this.strips) strip.pause(this.frame(now + TAIL));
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
  // Auto podaje `at`, chwilę tuż przed nami. Bez niej zmiana wchodzi natychmiast.
  sync(liveRow = null, at = 0) {
    const mix = state();
    // Najpierw przygotuj dźwięki, potem wyznacz chwilę, żeby się na nią nie spóźnić.
    const changes = voiceChanges(this.voices, mix, liveRow).map(({ i, id }) => [i, id, id && this.ready(this.sound(i))]);
    const time = Math.max(at, this.soon());
    for (const [i, id, buffer] of changes) this.play(i, id, buffer, { time });
    this.voices.length = mix.picks.length;
    if (!at && mix.muted.every(Boolean)) this.hush();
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
  // Cisza też jest głosem, bo może być dopiero zaplanowana. Dlatego każdy zna poprzedniego (`before`).
  play(i, id, buffer, { c = state().picks[i], time = this.soon(), offset = this.offset(time) } = {}) {
    const loop = buffer && isLoop(i, c) ? S.rows[i][c] : null;
    const about = { scene: S.scene, started: this.started, dna: state().dna, fx: this.held() };
    const heard = buffer && { c, start: time - offset, loop, look: listen(buffer) };
    this.log.voice(time, i, heard, about, this.oldest);
    const old = this.voices[i];
    if (old) this.hang(old, time);
    if (old?.from <= this.ctx.currentTime) old.before = null; // poprzedni dawno ucichł
    this.voices[i] = { ...(buffer && this.voice(buffer, time, offset)), id, buffer, c, from: time, before: old };
  }

  // Od chwili `time` głos milczy. Jeśli dopiero miał wejść, to milknie ten, którego miał zastąpić.
  hang({ src, gain, from, before }, time) {
    if (before && from > time) this.hang(before, time);
    if (!src) return;
    gain.gain.cancelScheduledValues(time);
    gain.gain.setTargetAtTime(0, time, FADE);
    src.stop(time + TAIL);
  }

  voice(buffer, time, offset) {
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
    return { src, gain };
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
    for (const voice of this.voices) if (voice?.buffer) this.ready(voice.buffer);
    // Dźwięki już gotowe, więc chwila wypada za moment. Zapowiedziana wcześniej zostaje bez zmian.
    this.switched = Math.max(time, this.started, this.ctx.currentTime + 0.013);
    const at = this.switched;
    if (fx) this.effect = { ...fx, at, from: fx.id === 'tape' ? at : fx.from };
    this.note(at);
    this.voices.forEach((v, i) => v?.buffer && this.play(i, v.id, v.buffer, { c: v.c, time: Math.max(at, v.from) }));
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
  // Zegar audio najstarszego nagranego dźwięku. Starszych wpisów dziennik nie potrzebuje.
  get oldest() {
    if (!this.recorder) return undefined;
    const { oldest, recording } = this.recorder;
    return Math.min(oldest, recording?.oldest ?? Infinity) / this.ctx.sampleRate;
  }
  // Gdy wszystko jest wyłączone, echo też ma milczeć.
  hush() {
    if (!this.effect && !this.effects.sounding) return;
    this.effects.stop();
    this.effect = null;
    this.note(Math.max(this.soon(), ...this.voices.map((voice) => voice?.from ?? 0)));
  }

  // --- nagranie ------------------------------------------------------------------------------

  frame(time) {
    return Math.round(time * this.ctx.sampleRate);
  }
  // Taśma z ostatnimi sekundami i nagranie, które właśnie trwa.
  get strips() {
    return [this.recorder, this.recorder?.recording].filter(Boolean);
  }
  // Od teraz zapisuj wszystko, aż do `finish()`. Zwraca false, gdy przeglądarka tego nie umie.
  // `full` odzywa się po `longest` sekundach nagrania.
  async record(longest, full) {
    if (!this.ctx) this.open();
    this.ctx.resume();
    const tape = await this.tape;
    if (tape) tape.recording = new Recording(this.ctx.sampleRate, longest, full);
    return !!tape;
  }
  // Ile sekund już się nagrało.
  get recorded() {
    const { recording } = this.recorder ?? {};
    return recording ? recording.written / recording.rate : 0;
  }
  // Nagranie do tej chwili i dziennik padów do wideo.
  async finish() {
    const end = this.frame(this.ctx.currentTime);
    await new Promise((ok) => setTimeout(ok, 150)); // ostatnia porcja dźwięku jest jeszcze w drodze
    const { recording } = this.recorder;
    this.recorder.recording = null;
    return { take: recording.take(end), log: this.log.copy() };
  }
  // Ostatnie sekundy z taśmy, gdy ktoś nie włączył nagrywania.
  async last() {
    const tape = await this.tape;
    return tape?.used ? { take: tape.take(), log: this.log.copy() } : null;
  }

  // --- co słychać ----------------------------------------------------------------------------

  // Dźwięk dochodzi do uszu chwilę po zegarze, a w słuchawkach bezprzewodowych nawet 0,2 s.
  get reaching() {
    return this.ctx.currentTime - Math.min(0.3, this.ctx.outputLatency || 0);
  }

  // Co słychać w każdym rzędzie w tej chwili. Z tego rusza się obraz.
  hearing() {
    const now = Math.max(this.started, this.reaching);
    const heard = this.log.at(now);
    // Tuż po zmianie piosenki rzędy mają już nowe numery.
    const known = heard?.scene === S.scene ? heard : this.log.list.at(-1);
    const { voices = [], fx = null } = (known?.scene === S.scene && known) || {};
    return hearing({ scene: S.scene, started: this.started, voices, fx }, now);
  }
}
