// Głosy ekranu Na skos na udawanym zegarze audio: czy słychać dokładnie to, co mówi dziennik,
// także wtedy, gdy Auto zaplanowało zmianę, a ktoś w tej samej chwili zagrał pad.
import assert from 'node:assert/strict';
import test from 'node:test';

import { heard, hold, mod } from '../web/efekty-logika.js';
import { LEVEL } from '../web/skos-logika.js';
import { S, state } from '../web/skos-stan.js';

globalThis.matchMedia = () => ({ matches: false }); // pole.js pyta o to przy wczytaniu
const { Sound } = await import('../web/skos-dzwiek.js');

const RATE = 4000;
const LENGTH = 4; // sekundy pętli
const STEP = LENGTH / 32;
const near = (a, b, text) => assert.ok(Math.abs(a - b) < 1e-6, `${text}: ${a} zamiast ${b}`);

globalThis.AudioBuffer = class {
  constructor({ length, sampleRate }) {
    Object.assign(this, { length, sampleRate, data: [new Float32Array(length), new Float32Array(length)] });
  }
  getChannelData(ch) {
    return this.data[ch];
  }
  copyToChannel(data, ch) {
    this.data[ch].set(data);
  }
};

// Głośność i prędkość w czasie. Pamięta tylko cele, bo przejścia trwają kilka milisekund.
class Param {
  events = [];
  setTargetAtTime(value, t) {
    this.events.push({ value, t });
  }
  setValueAtTime(value, t) {
    this.events.push({ value, t });
  }
  linearRampToValueAtTime() {}
  cancelScheduledValues(t) {
    this.events = this.events.filter((event) => event.t < t);
  }
  at(t) {
    return this.events.filter((event) => event.t <= t).sort((a, b) => a.t - b.t).at(-1)?.value ?? 0;
  }
}

function clip(r, c) {
  const sound = new AudioBuffer({ length: RATE * LENGTH, sampleRate: RATE });
  sound.data[0].forEach((_, i, data) => (data[i] = Math.sin(i * (r + 1) * 0.01) * (i % (500 + 90 * c) < 250 ? 0.8 : 0.1)));
  return sound;
}

function scene(rows = 4, cols = 5) {
  const nodes = [];
  const clock = { now: 1 };
  const ctx = {
    sampleRate: RATE,
    get currentTime() {
      return clock.now;
    },
    resume() {},
    createGain: () => ({ gain: new Param(), connect: (to) => to }),
    createBufferSource() {
      const src = { playbackRate: new Param(), start: Infinity, stop: Infinity };
      const node = { src, from: Infinity, to: Infinity, offset: 0 };
      nodes.push(node);
      return Object.assign(src, {
        connect: (gain) => ((node.gain = gain.gain), gain),
        start: (t, offset) => Object.assign(node, { from: t, offset }),
        stop: (t) => (node.to = t),
      });
    },
  };
  S.rows = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => clip(r, c)));
  S.decks = [{ from: 0, rows: S.rows, count: cols }];
  S.grid = { frames: RATE * LENGTH, rate: RATE };
  S.scene = { frames: RATE * LENGTH, rate: RATE, rows: S.rows.map(() => ({})) };
  const mix = () => ({ picks: Array(rows).fill(0), muted: Array(rows).fill(true), locks: Array(rows).fill(false), dna: 0 });
  Object.assign(S, { mixes: [mix(), mix()], side: 0 });
  const sound = new Sound();
  Object.assign(sound, { ctx, master: {}, effects: { lift: null, sounding: false, stop() {} } });
  sound.start();
  return { sound, clock, nodes };
}

// Który fragment słychać w rzędzie `r` w chwili `t` i od której sekundy pętli.
function audible(nodes, t) {
  return nodes
    .filter(({ from, to, gain }) => from <= t && to > t && gain.at(t) === LEVEL)
    .map(({ src, from, offset }) => ({ buffer: src.buffer, at: mod(offset + t - from, LENGTH) }));
}
function check({ sound, nodes }, t) {
  const entry = sound.log.at(t);
  if (entry?.fx?.time?.id === 'tape') return; // taśma sama wycisza głosy, gdy staje
  const expected = (entry?.voices ?? []).flatMap((v, r) => (v ? [{ r, c: v.c }] : []));
  const playing = audible(nodes, t);
  assert.equal(playing.length, expected.length, `w chwili ${t.toFixed(3)} gra ${playing.length} głosów zamiast ${expected.length}`);
  if (entry?.fx?.time) return; // przerobione dźwięki sprawdza efekty.test.mjs
  for (const { r, c } of expected) {
    const voice = playing.find(({ buffer }) => buffer === S.rows[r][c]);
    assert.ok(voice, `rząd ${r} nie gra fragmentu ${c}`);
    near(voice.at, mod(t - sound.started, LENGTH), 'miejsce w pętli');
  }
}
const set = (r, c) => {
  state().muted[r] = c === null;
  if (c !== null) state().picks[r] = c;
};

test('Zapowiedziana zmiana brzmi co do chwili, a do tego czasu gra poprzedni fragment', () => {
  const it = scene();
  const { sound, clock, nodes } = it;
  const at = sound.started + 6 * STEP;
  set(0, 1);
  sound.sync();
  clock.now = at - 0.08;
  set(0, 2);
  set(1, 3);
  sound.sync(null, at);
  assert.deepEqual(audible(nodes, at - 0.001).map(({ buffer }) => buffer), [S.rows[0][1]]);
  assert.deepEqual(audible(nodes, at + 0.001).map(({ buffer }) => buffer), [S.rows[0][2], S.rows[1][3]]);
  assert.equal(nodes.at(-1).from, at);
});

test('Pad zagrany tuż przed zapowiedzianą zmianą wygrywa w swoim rzędzie', () => {
  const it = scene();
  const { sound, clock, nodes } = it;
  const at = sound.started + 6 * STEP;
  set(0, 1);
  sound.sync();
  clock.now = at - 0.08;
  set(0, 2);
  set(1, 3);
  sound.sync(null, at);
  clock.now = at - 0.05;
  set(0, 4);
  sound.sync();
  assert.deepEqual(audible(nodes, at - 0.03).map(({ buffer }) => buffer), [S.rows[0][4]]);
  assert.deepEqual(audible(nodes, at + 0.001).map(({ buffer }) => buffer), [S.rows[1][3], S.rows[0][4]]);
  clock.now = at - 0.02;
  set(0, null); // i jeszcze zdążył wyłączyć
  sound.sync();
  assert.deepEqual(audible(nodes, at + 0.001).map(({ buffer }) => buffer), [S.rows[1][3]]);
});

test('Rząd zapowiedziany do wyłączenia gra do końca, a włączony z powrotem nie milknie', () => {
  const it = scene();
  const { sound, clock, nodes } = it;
  const at = sound.started + 6 * STEP;
  set(0, 1);
  sound.sync();
  clock.now = at - 0.08;
  set(0, null);
  sound.sync(null, at);
  assert.equal(audible(nodes, at - 0.001).length, 1);
  clock.now = at - 0.04;
  set(0, 1);
  sound.sync();
  for (const t of [at - 0.02, at + 0.001, at + 1]) assert.equal(audible(nodes, t).length, 1);
});

test('Stop odwołuje także to, co było dopiero zapowiedziane', () => {
  const { sound, clock, nodes } = scene();
  const at = sound.started + 6 * STEP;
  set(0, 1);
  sound.sync();
  clock.now = at - 0.08;
  set(0, 2);
  set(2, 2);
  sound.sync(null, at);
  clock.now = at - 0.05;
  sound.stop();
  for (const t of [at - 0.02, at + 0.001, at + 1]) assert.equal(audible(nodes, t).length, 0);
});

test('Efekt i pady z jednej szesnastki wchodzą w tej samej chwili', () => {
  const { sound, clock, nodes } = scene();
  const at = sound.started + 8 * STEP;
  set(0, 1);
  sound.sync();
  clock.now = at - 0.08;
  const fx = (id, time) => hold(id, time, { started: sound.started, beat: sound.beat });
  sound.switchEffect(fx('back', at), at);
  assert.equal(nodes.at(-1).from, at);
  const out = at + 4 * STEP;
  clock.now = out - 0.08;
  sound.switchEffect(null, out);
  set(0, 3);
  set(1, 2);
  sound.sync(null, out);
  sound.switchEffect(fx('stutter', out), out);
  const last = nodes.filter(({ gain }) => gain.at(out) === LEVEL);
  assert.equal(last.length, 2);
  for (const { from } of last) assert.equal(from, out);
  assert.equal(sound.log.at(out).fx.time.id, 'stutter');
  assert.equal(heard(sound.log.at(out).fx.time, out), out);
});

// Ten sam los dla każdego uruchomienia.
function dice(seed) {
  let x = seed;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x / 2147483648;
  };
}

test('Auto i człowiek naraz: w każdej chwili słychać dokładnie to, co mówi dziennik', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const random = dice(seed * 7919);
    const any = (n) => Math.floor(random() * n);
    const it = scene();
    const { sound, clock } = it;
    const checked = [];
    let n = 1;
    let held = false;
    while (n < 220) {
      clock.now += 0.004 + 0.03 * random();
      const next = sound.started + n * STEP;
      if (next - clock.now <= 0.08) {
        for (let k = any(3); k > 0; k--) set(any(4), random() < 0.3 ? null : any(5));
        const flip = random() < 0.12;
        if (flip && held) sound.switchEffect(null, next);
        sound.sync(null, next);
        if (flip && !held) {
          const id = ['back', 'tape', 'stutter'][any(3)];
          sound.switchEffect(hold(id, next, { started: sound.started, beat: sound.beat }), next);
        }
        if (flip) held = !held;
        n++;
      }
      if (random() < 0.15) {
        set(any(4), random() < 0.4 ? null : any(5));
        sound.sync();
      }
      checked.push(clock.now - 0.0301 - 0.01 * random());
      // Przeszłość już się nie zmieni, więc można ją sprawdzić. Przejścia trwają chwilę.
      const t = checked.at(-1);
      const settled = sound.log.list.every((state) => Math.abs(state.t - t) > 0.0005);
      if (t > sound.started && settled) check(it, t);
    }
    const { picks, muted } = state();
    const end = sound.log.at(clock.now + 1);
    assert.deepEqual(picks.map((c, r) => (muted[r] ? null : c)), picks.map((_, r) => end.voices[r]?.c ?? null));
  }
});
