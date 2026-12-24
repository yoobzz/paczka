import test from 'node:test';
import assert from 'node:assert/strict';
import { dress } from '../web/efekty.js';
import { EFFECTS, Flow, Holds, finish, heard, hold, place, shape, speed } from '../web/efekty-logika.js';

const RATE = 1000;
const BEAT = 0.6; // 100 BPM
const LOOP = 8 * BEAT;
const FRAMES = LOOP * RATE;
const STARTED = 20;
const grid = { started: STARTED, beat: BEAT };
const mod = (x, n) => ((x % n) + n) % n;
const near = (a, b, eps, text) => assert.ok(Math.abs(a - b) <= eps, `${text}: ${a} zamiast ${b}`);

// Pętla, w której każda próbka mówi, z którego jest miejsca.
const loop = Float32Array.from({ length: FRAMES }, (_, i) => 1 + i / FRAMES);

// Gra tak jak AudioBufferSourceNode: od `offset`, potem w kółko między loopStart a loopEnd.
function voice(fx, time, input = loop) {
  const offset = mod(time - STARTED, LOOP);
  const from = Math.round(mod(offset + (fx?.from ?? time) - time, LOOP) * RATE);
  const sound = shape(fx, input, from, RATE);
  const at = place(fx, time, offset, LOOP);
  const start = at.loopStart ?? 0;
  const end = at.loopEnd ?? sound.length / RATE;
  return (t) => {
    let pos = at.offset;
    if (fx?.id === 'tape') for (let s = time; s < t; s += 0.0005) pos += 0.0005 * speed(fx, s);
    else pos += t - time;
    if (pos >= end) pos = start + mod(pos - start, end - start);
    return sound[Math.min(sound.length - 1, Math.round(pos * RATE))];
  };
}
const source = (t) => loop[Math.floor(mod(t - STARTED, LOOP) * RATE + 1e-6)];

// --- wspólny zegar -----------------------------------------------------------------

test('Bez efektu słychać dokładnie to, co gra', () => {
  assert.equal(heard(null, 12.5), 12.5);
  assert.equal(heard(undefined, 12.5), 12.5);
  assert.equal(shape(null, loop, 0, RATE), loop);
  assert.deepEqual(place(null, 21, 1, LOOP), { offset: 1 });
});

test('Od tyłu: odbija się od ostatniego beatu, więc uderzenia trafiają w rytm', () => {
  const fx = hold('back', STARTED + 3.4 * BEAT, grid);
  near(fx.from, STARTED + 3 * BEAT, 1e-9, 'początek');
  near(heard(fx, STARTED + 3.4 * BEAT), STARTED + 2.6 * BEAT, 1e-9, 'od razu');
  for (const k of [1, 2, 5]) near(heard(fx, fx.from + k * BEAT), fx.from - k * BEAT, 1e-9, 'beat ' + k);
});

test('Zacinka: ósemki, potem szesnastki, potem trzydziestki dwójki z tego samego kawałka', () => {
  const fx = hold('stutter', STARTED + 2.1 * BEAT, grid);
  near(fx.from, STARTED + 2 * BEAT, 1e-9, 'początek');
  const hits = [];
  let last = -1;
  for (let t = fx.from; t < fx.from + 4 * BEAT; t += 0.001) {
    const x = heard(fx, t) - fx.from;
    assert.ok(x >= -1e-9 && x < BEAT / 2 + 1e-6);
    if (x < last) hits.push(Math.round((t - fx.from) / (BEAT / 8)));
    last = x;
  }
  // Miejsca powtórek w trzydziestkach dwójkach od początku kawałka.
  assert.deepEqual(hits, [4, 8, 10, 12, 14, ...Array.from({ length: 16 }, (_, i) => 16 + i)].slice(0, hits.length));
  assert.ok(hits.length >= 20);
});

test('Zacinka wciśnięta tuż przed uderzeniem łapie to uderzenie', () => {
  const early = hold('stutter', STARTED + 1.95 * BEAT, grid);
  near(early.from, STARTED + 2 * BEAT, 1e-9, 'początek');
  near(early.at, early.from, 1e-9, 'do tej chwili muzyka gra zwyczajnie');
  assert.equal(heard(early, STARTED + 1.97 * BEAT), STARTED + 1.97 * BEAT);
  const middle = hold('stutter', STARTED + 1.7 * BEAT, grid);
  near(middle.from, STARTED + 1.5 * BEAT, 1e-9, 'wcześniejsza ósemka');
});

test('Taśma: zwalnia, staje i już nie rusza, dopóki trzymasz', () => {
  const fx = hold('tape', STARTED + 1, grid);
  assert.equal(speed(fx, fx.from), 1);
  near(speed(fx, fx.from + fx.length / 2), 0.5, 1e-9, 'połowa');
  assert.equal(speed(fx, fx.from + 9), 0);
  let last = fx.from;
  for (let x = 0; x < 3; x += 0.01) {
    const now = heard(fx, fx.from + x);
    assert.ok(now >= last - 1e-9 && now <= fx.from + x + 1e-9);
    last = now;
  }
  near(last, fx.from + fx.length / 2, 1e-9, 'miejsce, w którym stanęła');
  assert.ok(hold('tape', 21, { started: 20, beat: 1.2 }).length <= 1.1, 'przy wolnym tempie nie wlecze się');
});

test('Przed wciśnięciem i przy starcie pętli czas się nie psuje', () => {
  for (const { id } of EFFECTS) {
    if (id === 'lift') continue;
    const fx = hold(id, STARTED, grid);
    near(fx.from, STARTED, 1e-9, id);
    assert.equal(heard(fx, STARTED - 1), STARTED - 1);
  }
});

// --- dźwięk -------------------------------------------------------------------------

test('Głos z efektem gra dokładnie to miejsce, które pokazuje kreska', () => {
  for (const id of ['back', 'stutter', 'tape'])
    for (const press of [0, 0.31, 1.27, 3.77, 6.5, 7.93, 15.2]) {
      const fx = hold(id, STARTED + press * BEAT, grid);
      const play = voice(fx, fx.at);
      for (let x = 0.0105; x < 6 * BEAT; x += 0.0237) {
        const t = fx.at + x;
        if (id === 'tape' && speed(fx, t) === 0) continue;
        if (id === 'stutter') {
          const slice = BEAT / (x + fx.at - fx.from < BEAT ? 2 : x + fx.at - fx.from < 2 * BEAT ? 4 : 8);
          const inside = heard(fx, t) - fx.from;
          if (inside < 0.004 || inside > slice - 0.009) continue; // krótkie wyciszenia na łączeniach
        }
        const got = play(t);
        const want = source(heard(fx, t));
        // Różnica o cały obieg pętli to to samo miejsce.
        const off = Math.min(Math.abs(got - want), 1 - Math.abs(got - want));
        assert.ok(off < 0.0012, `${id} ${press}: po ${x.toFixed(3)} s ${got} zamiast ${want}`);
      }
    }
});

test('Pad zmieniony w trakcie efektu wchodzi w to samo miejsce co reszta', () => {
  for (const id of ['back', 'stutter', 'tape']) {
    const fx = hold(id, STARTED + 2.2 * BEAT, grid);
    const first = voice(fx, fx.at);
    for (const later of [0.35, 1.4, 2.6, 3.3, 5.45]) {
      const second = voice(fx, fx.at + later * BEAT);
      for (let x = 0.01; x < BEAT; x += 0.05) {
        const t = fx.at + later * BEAT + x;
        near(second(t), first(t), 0.0025, id + ' po ' + later);
      }
    }
  }
});

test('Zacinka: łączenia są wyciszone, a pierwszy kawałek zaczyna się bez zmian', () => {
  const rate = 44100;
  const beat = 0.5;
  const tone = Float32Array.from({ length: 8 * beat * rate }, (_, i) => Math.sin(i / 31.7));
  const fx = { id: 'stutter', at: 0, from: 0, beat };
  const sound = shape(fx, tone, 5000, rate);
  assert.equal(sound.length, 3 * beat * rate);
  for (let i = 0; i < 5000; i++) assert.equal(sound[i], tone[5000 + i]);
  let jump = 0;
  for (let i = 1; i < sound.length; i++) jump = Math.max(jump, Math.abs(sound[i] - sound[i - 1]));
  assert.ok(jump < 0.06, 'skok między próbkami: ' + jump);
  near(sound[2 * beat * rate], 0, 1e-6, 'początek zapętlonego beatu');
  near(sound.at(-1), 0, 0.02, 'koniec zapętlonego beatu');
});

test('Zacinka przez granicę pętli bierze dalszy ciąg z jej początku', () => {
  const fx = { id: 'stutter', at: 0, from: 0, beat: BEAT };
  const sound = shape(fx, loop, FRAMES - 100, RATE);
  assert.equal(sound[50], loop[FRAMES - 50]);
  assert.equal(sound[150], loop[50]);
});

test('Od tyłu nie zmienia oryginału', () => {
  const copy = loop.slice();
  const back = shape({ id: 'back' }, loop, 0, RATE);
  assert.deepEqual(loop, copy);
  assert.equal(back[0], loop.at(-1));
  assert.equal(back.at(-1), loop[0]);
});

// --- trzymanie ----------------------------------------------------------------------

test('Działa ostatnio wciśnięty efekt, a po puszczeniu wraca poprzedni', () => {
  const holds = new Holds();
  assert.equal(holds.time, null);
  assert.equal(holds.press('ArrowRight', 'stutter'), true);
  assert.equal(holds.press('ArrowRight', 'stutter'), false, 'powtórzenie klawisza niczego nie zmienia');
  holds.press('ArrowLeft', 'back');
  assert.equal(holds.time, 'back');
  holds.release('ArrowLeft');
  assert.equal(holds.time, 'stutter');
  holds.release('ArrowRight');
  assert.equal(holds.time, null);
  assert.equal(holds.release('ArrowRight'), false);
});

test('Odlot łączy się z każdym innym efektem', () => {
  const holds = new Holds();
  holds.press('ArrowUp', 'lift');
  assert.equal(holds.time, null);
  assert.equal(holds.has('lift'), true);
  holds.press('palec 1', 'tape');
  assert.equal(holds.time, 'tape');
  assert.equal(holds.has('lift'), true);
  holds.clear();
  assert.equal(holds.has('lift'), false);
  assert.equal(holds.time, null);
});

test('Ten sam efekt trzymany klawiszem i palcem puszcza dopiero oba', () => {
  const holds = new Holds();
  holds.press('ArrowRight', 'stutter');
  holds.press('palec 1', 'stutter');
  holds.release('ArrowRight');
  assert.equal(holds.time, 'stutter');
  holds.release('palec 1');
  assert.equal(holds.time, null);
});

test('Cztery efekty w kolejności strzałek', () => {
  assert.deepEqual(
    EFFECTS.map((fx) => fx.key + ' ' + fx.id),
    ['← back', '↓ tape', '↑ lift', '→ stutter'],
  );
  for (const fx of EFFECTS) assert.ok(fx.name && fx.tip);
});

// --- wejście i wyjście ---------------------------------------------------------------

test('Zacinka zawsze zdąży raz powtórzyć i kończy razem z powtórką', () => {
  const fx = hold('stutter', STARTED + 0.05 * BEAT, grid);
  const after = (beats) => (finish(fx, fx.from + beats * BEAT) - fx.from) / BEAT;
  near(after(0.1), 1, 1e-9, 'krótkie stuknięcie');
  near(after(1), 1, 1e-9, 'równo po beacie');
  near(after(1.1), 1.25, 1e-9, 'w szesnastkach');
  near(after(2.3), 2.375, 1e-9, 'w trzydziestkach dwójkach');
  near(after(9.99), 10, 1e-9, 'po długim trzymaniu');
});

test('Pozostałe efekty puszczają od razu, ale nie przed swoim wejściem', () => {
  for (const id of ['back', 'tape']) {
    const fx = hold(id, 21, grid);
    assert.equal(finish(fx, 21.4), 21.4);
    assert.equal(finish(fx, 20.9), 21);
  }
});

// Udawany zegar: czas płynie tylko w `run`, a przełączenia trafiają na listę.
function studio(start = STARTED) {
  let now = start;
  let timers = [];
  const log = [];
  const flow = new Flow({
    soon: () => now + 0.008,
    grid: () => grid,
    change: (fx, time) => (log.push([fx?.id ?? null, +((time - STARTED) / BEAT).toFixed(3)]), fx),
    wait: (action, ms) => (timers.push({ action, at: now + ms / 1000 }), timers.at(-1)),
    drop: (timer) => (timers = timers.filter((x) => x !== timer)),
  });
  const run = (beats) => {
    const end = STARTED + beats * BEAT;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      if (!timers.length || timers[0].at > end) break;
      const next = timers.shift();
      now = Math.max(now, next.at);
      next.action();
    }
    now = end;
  };
  return { flow, log, run };
}

test('Stuknięcie w zacinkę: wchodzi, raz powtarza i oddaje muzykę równo z beatem', () => {
  const { flow, log, run } = studio();
  run(2.1);
  flow.hold('stutter');
  run(2.2);
  flow.hold(null);
  assert.equal(flow.active, 'stutter', 'przycisk świeci, dopóki słychać efekt');
  run(5);
  assert.deepEqual(log, [['stutter', 2.113], [null, 3]]);
  assert.equal(flow.active, null);
});

test('Stuknięcie tuż przed uderzeniem też działa, choć palec puścił wcześniej', () => {
  const { flow, log, run } = studio();
  run(1.86);
  flow.hold('stutter');
  assert.equal(flow.active, 'stutter');
  run(1.9);
  flow.hold(null);
  run(6);
  assert.deepEqual(log, [['stutter', 2], [null, 3]]);
});

test('Puszczony efekt cofa się od razu, a kolejny wchodzi bez czekania', () => {
  const { flow, log, run } = studio();
  run(1);
  flow.hold('back');
  run(2.5);
  flow.hold(null);
  run(2.6);
  flow.hold('stutter');
  run(2.7);
  flow.hold('tape');
  run(4);
  flow.hold(null);
  run(9);
  const at = (beats) => +(beats + 0.008 / BEAT).toFixed(3);
  assert.deepEqual(log, [
    ['back', at(1)], [null, at(2.5)], ['stutter', at(2.6)], ['tape', at(2.7)], [null, at(4)],
  ]);
});

test('Stop w trakcie efektu kasuje też to, co było dopiero zaplanowane', () => {
  const { flow, log, run } = studio();
  run(2.1);
  flow.hold('stutter');
  flow.hold(null);
  flow.reset();
  run(9);
  assert.equal(log.length, 1);
  assert.equal(flow.active, null);
  assert.equal(flow.fx, null);
});

test('Auto zapowiada efekt tuż przed jego chwilą, a dźwięk dostaje go od razu i co do próbki', () => {
  const { flow, log, run } = studio();
  const at = (beats) => STARTED + beats * BEAT;
  run(3.4);
  flow.hold('stutter', at(3.5));
  assert.deepEqual(log, [['stutter', 3.5]], 'bez czekania na budzik');
  run(5.4);
  flow.hold(null, at(5.5));
  assert.deepEqual(log.at(-1), [null, 5.5]);
  run(6.9);
  flow.hold('back', at(7));
  run(7.9);
  flow.hold(null, at(8));
  assert.deepEqual(log.slice(2), [['back', 7], [null, 8]]);
  run(20);
  assert.equal(log.length, 4);
});

// --- gotowe pętle -----------------------------------------------------------------

test('Przerobiona pętla powstaje raz, także po kolejnych dwóch taktach', () => {
  let made = 0;
  globalThis.AudioBuffer = class {
    constructor({ length, sampleRate }) {
      Object.assign(this, { length, sampleRate, data: [new Float32Array(length), new Float32Array(length)] });
      made++;
    }
    getChannelData(c) {
      return this.data[c];
    }
    copyToChannel(data, c) {
      this.data[c].set(data);
    }
  };
  const loop = new AudioBuffer({ length: 800, sampleRate: 100 });
  loop.data[0].forEach((_, i, all) => (all[i] = i));
  made = 0;
  const stutter = hold('stutter', 3, { started: 0, beat: 1 });
  const first = dress(stutter, loop, 300);
  assert.equal(dress(stutter, loop, 300 + 800), first);
  assert.equal(dress(stutter, loop, 300 - 1600), first);
  assert.notEqual(dress(stutter, loop, 350), first);
  assert.equal(made, 2);
  const back = hold('back', 3, { started: 0, beat: 1 });
  assert.equal(dress(back, loop, 300), dress(back, loop, 500));
  assert.equal(dress(back, loop, 300).data[0][0], 799);
  assert.equal(dress(null, loop, 0), loop);
  assert.equal(dress(hold('tape', 3, { started: 0, beat: 1 }), loop, 0), loop);
  assert.equal(made, 3);
});
