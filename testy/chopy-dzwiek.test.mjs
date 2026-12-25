// Dźwięk chopów na udawanym zegarze audio: grają raz, od razu i zawsze, a nagranie i dziennik to pamiętają.
import assert from 'node:assert/strict';
import test from 'node:test';

import { Recording, Tape } from '../web/magnetofon.js';
import { Dziennik, trim } from '../web/rolka-logika.js';
import { LEVEL } from '../web/skos-logika.js';
import { S } from '../web/skos-stan.js';

globalThis.matchMedia = () => ({ matches: false });
const { Sound } = await import('../web/skos-dzwiek.js');

const RATE = 1000;
const TAIL = 0.04; // tyle muzyka cichnie po Stopie i tyle z niej zostaje w nagraniu
const near = (a, b, text) => assert.ok(Math.abs(a - b) < 1e-9, `${text}: ${a} zamiast ${b}`);

globalThis.AudioBuffer = class {
  constructor({ length, sampleRate }) {
    Object.assign(this, { length, sampleRate, duration: length / sampleRate });
    this.data = [new Float32Array(length), new Float32Array(length)];
  }
  getChannelData(ch) {
    return this.data[ch];
  }
  copyToChannel(data, ch) {
    this.data[ch].set(data);
  }
};
class Param {
  value = 1;
  cancelScheduledValues() {}
  setTargetAtTime(value, t) {
    this.target = { value, t };
  }
}

// Pęknięty zegar: dopóki nikt nie zagra, nie ma nawet kontekstu audio.
function studio() {
  const clock = { now: 0 };
  const nodes = [];
  const ctx = {
    sampleRate: RATE,
    resumed: 0,
    get currentTime() {
      return clock.now;
    },
    resume() {
      this.resumed++;
    },
    createGain: () => ({ gain: new Param(), connect: (to) => to }),
    createBufferSource() {
      const node = { playbackRate: new Param(), from: null, to: Infinity };
      nodes.push(node);
      return Object.assign(node, {
        connect: (volume) => ((node.volume = volume.gain), volume),
        start: (t) => (node.from = t),
        stop: (t) => (node.to = t),
      });
    },
  };
  S.grid = { frames: 4 * RATE, rate: RATE };
  S.scene = { frames: 4 * RATE, rate: RATE, rows: [{}] };
  S.decks = [{ from: 0, rows: [[]], count: 0 }];
  S.mixes = [0, 1].map(() => ({ picks: [0], muted: [true], locks: [false], dna: 0 }));
  const sound = new Sound();
  sound.effects = { lift: null, sounding: false, stop() {} };
  sound.open = () => Object.assign(sound, { ctx, master: {}, recorder: new Tape(RATE) });
  return { sound, clock, nodes, ctx };
}
function chop(seconds = 0.5) {
  const buffer = new AudioBuffer({ length: seconds * RATE, sampleRate: RATE });
  buffer.data[0].forEach((_, i, data) => (data[i] = i + 1));
  return { buffer, gain: 0.5 };
}
const about = () => ({ scene: S.scene, song: 0 });

test('Chop gra od pierwszego naciśnięcia, zanim muzyka w ogóle ruszyła', () => {
  const { sound, clock, nodes, ctx } = studio();
  clock.now = 3;
  sound.shots.strike('a', chop(), about());
  assert.equal(sound.running, false, 'muzyka dalej stoi');
  assert.equal(ctx.resumed, 1);
  assert.equal(nodes.length, 1);
  assert.ok(nodes[0].from - 3 < 0.01, 'od razu');
  assert.notEqual(nodes[0].loop, true, 'raz');
  near(nodes[0].volume.value, 0.5 * LEVEL, 'głośność');
});

test('Chop niczego nie zmienia w miksie i nie zatrzymuje muzyki', () => {
  const { sound, clock, nodes } = studio();
  sound.open();
  sound.start();
  const before = JSON.stringify([S.mixes, S.undo, S.side, sound.started, sound.voices]);
  clock.now = 2;
  sound.shots.strike('a', chop(), about());
  assert.equal(JSON.stringify([S.mixes, S.undo, S.side, sound.started, sound.voices]), before);
  assert.equal(sound.running, true);
  assert.equal(nodes.length, 1);
});

test('Ten sam chop ucina swój poprzedni dźwięk, a inny gra obok', () => {
  const { sound, clock, nodes } = studio();
  sound.shots.strike('a', chop(), about());
  clock.now = 0.1;
  sound.shots.strike('b', chop(), about());
  clock.now = 0.2;
  sound.shots.strike('a', chop(), about());
  assert.equal(nodes[0].volume.target.value, 0);
  assert.ok(nodes[0].to < 0.3);
  assert.equal(nodes[1].to, Infinity);
  clock.now = 0.3;
  assert.deepEqual(sound.shots.ringing().map(({ key }) => key), ['b', 'a']);
  assert.equal(sound.log.shots.length, 3);
});

test('Stop i zdjęta piosenka ucinają chopy, także wtedy, gdy muzyka już stała', () => {
  const { sound, clock, nodes } = studio();
  sound.shots.strike('x 1', chop(2), about());
  sound.shots.strike('y 1', chop(2), about());
  clock.now = 0.5;
  sound.shots.cut((key) => key.startsWith('x '));
  assert.deepEqual(sound.shots.ringing().map(({ key }) => key), ['y 1']);
  sound.stop();
  clock.now = 0.6;
  assert.deepEqual(sound.shots.ringing(), []);
  assert.ok(nodes.every(({ to }) => to < 0.6));
});

test('Przy trzymanym „Od tyłu” chop też gra od tyłu, a jego brzmienie zostaje w pamięci', () => {
  const { sound, clock, nodes } = studio();
  sound.open();
  sound.start();
  clock.now = 1;
  const one = chop();
  sound.effect = { id: 'back', at: 0.9, from: 0.9 };
  sound.shots.strike('a', one, about());
  clock.now = 2;
  sound.shots.strike('a', one, about());
  assert.equal(nodes[0].buffer.getChannelData(0)[0], one.buffer.length);
  assert.equal(nodes[0].buffer, nodes[1].buffer);
  assert.equal(sound.log.shots[0].back, true);
  sound.effect = { id: 'tape', at: 0.9, from: 0.9 };
  clock.now = 3;
  sound.shots.strike('a', one, about());
  assert.equal(nodes[2].buffer, one.buffer, 'zatrzymana taśma nie ucisza chopów');
});

test('Druga piosenka: chop zmienia tonację, więc trwa krócej albo dłużej', () => {
  const { sound, nodes } = studio();
  sound.shots.strike('a', { ...chop(1), rate: 2 }, about());
  assert.equal(nodes[0].playbackRate.value, 2);
  const [{ t, end }] = sound.log.shots;
  near(end - t, 0.5, 'długość');
});

// --- nagranie i dziennik -----------------------------------------------------------------

const block = (seconds) => new Float32Array(2 * seconds * RATE).fill(0.5);
// Chop zagrany w chwili `t` i dźwięk, który potem przychodzi na taśmę.
function hit({ sound, clock }, t, seconds = 0.2) {
  clock.now = t;
  sound.shots.strike('a', chop(seconds), about());
  for (const strip of sound.strips) strip.push(block(seconds), sound.frame(t));
}

test('Po Stopie chopy zagrane co pół sekundy nagrywają się co pół sekundy', () => {
  const it = studio();
  const { sound, clock } = it;
  sound.open();
  sound.recorder.recording = new Recording(RATE);
  sound.start(0);
  sound.recorder.push(block(1), 0);
  sound.recorder.recording.push(block(1), 0);
  clock.now = 1;
  sound.stop();
  for (const t of [20, 20.5, 21]) hit(it, t);
  for (const take of [sound.recorder.take(), sound.recorder.recording.take()]) {
    near(take.length / RATE, 1 + TAIL + 0.5 + 0.5 + 0.2, 'długa cisza po Stopie przepada, a odstępy zostają');
    for (const s of [0, 0.5, 1]) near(take.frameAt(Math.round((1 + TAIL + s) * RATE)), (20 + s) * RATE, 'zegar chopa');
  }
});

test('Dłuższa cisza między chopami przepada tak jak po Stopie', () => {
  const it = studio();
  it.sound.open();
  for (const t of [5, 6, 60, 61]) hit(it, t);
  const take = it.sound.recorder.take();
  near(take.length / RATE, 1.2 + 1.2, 'dwa kawałki obok siebie');
});

test('Chopy jako wstęp: krótka przerwa przed muzyką zostaje w nagraniu', () => {
  const it = studio();
  const { sound, clock } = it;
  sound.open();
  sound.start(0);
  sound.recorder.push(block(1), 0);
  clock.now = 1;
  sound.stop();
  hit(it, 30);
  clock.now = 31;
  sound.start(0);
  sound.recorder.push(block(1), sound.frame(31));
  near(sound.recorder.take().length / RATE, 1 + TAIL + 1 + 1, 'sekunda od chopa do muzyki');
});

test('Same chopy, bez muzyki: dziennik ma od czego zacząć, a przycięcie się nie wywraca', () => {
  const it = studio();
  it.sound.open();
  for (const t of [1, 2, 3, 4]) hit(it, t);
  const { log, recorder } = it.sound;
  assert.equal(log.list.length, 1);
  assert.equal(log.list[0].scene, S.scene);
  assert.equal(log.list[0].playing, false);
  const take = recorder.take();
  const { from, to } = trim(take, log);
  assert.ok(from <= 0.005 * RATE, 'od pierwszego chopa');
  assert.equal(to, take.length);
});

test('Dziennik: kopia ma swoje uderzenia, a te starsze od taśmy przepadają', () => {
  const log = new Dziennik();
  const shot = (t) => ({ key: 'a', t, end: t + 1, scene: 'scena' });
  log.shot(shot(1));
  const copy = log.copy();
  log.shot(shot(5));
  assert.equal(copy.shots.length, 1);
  assert.equal(log.shots.length, 2);
  log.shot(shot(40), 10);
  assert.deepEqual(log.shots.map(({ t }) => t), [40]);
  log.voice(41, 0, { c: 1, start: 41 }, { scene: 'scena', started: 41 });
  assert.equal(log.at(41).playing, true, 'muzyka po samych chopach gra jak zwykle');
});
