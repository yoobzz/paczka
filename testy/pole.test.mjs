import test from 'node:test';
import assert from 'node:assert/strict';
import { mutate, renderLoop } from '../web/skos-logika.js';
import {
  STEPS,
  Spring,
  blend,
  crossed,
  fit,
  levelAt,
  loopBars,
  loudness,
  onsets,
  ripple,
  scramble,
  swell,
} from '../web/pole-logika.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);
const tone = (length, volume) => Float32Array.from({ length }, (_, i) => volume(i / length) * Math.sin(i / 3));

test('Słupki pokazują głośność kolejnych szesnastek, najgłośniejsza ma 1', () => {
  const half = tone(64000, (x) => (x < 0.5 ? 0.8 : 0.1));
  const bars = loudness([half, half], STEPS);
  assert.equal(bars.length, 32);
  near(Math.max(...bars), 1);
  assert.ok(bars.slice(0, 16).every((v) => v > 0.95));
  assert.ok(bars.slice(16).every((v) => v > 0.05 && v < 0.35));
  const quiet = loudness([new Float32Array(3200), new Float32Array(3200)], STEPS);
  assert.ok(quiet.every((v) => v === 0), 'cisza to zera, bez dzielenia przez zero');
});

test('Dźwięk w jednym kanale też widać', () => {
  const left = tone(32000, () => 0.5);
  const bars = loudness([left, new Float32Array(32000)], STEPS);
  assert.ok(bars.every((v) => v > 0.9));
});

test('DNA przestawia słupki tak samo jak dźwięk', () => {
  // Każda szesnastka ma inną głośność, więc widać, skąd pochodzi.
  const length = 32 * 4000;
  const input = tone(length, (x) => 0.1 + 0.9 * (((Math.floor(x * 32) * 7) % 32) / 32));
  const base = loudness([input], STEPS);
  for (let level = 0; level <= 4; level++) {
    const sound = loudness([mutate(input, level)], STEPS);
    const drawn = scramble(base, level);
    const max = Math.max(...drawn);
    drawn.forEach((v, i) => near(v / max, sound[i], 0.06));
  }
  assert.deepEqual([...scramble(base, 0)], [...base]);
});

test('Słupki nagranej pętli pasują do jej dźwięku', () => {
  const step = 4000;
  const clip = (k) => tone(32 * step, (x) => 0.1 + 0.9 * (((Math.floor(x * 32) * k) % 32) / 32));
  const clips = [clip(7), clip(11)];
  const raw = clips.map((data) => Float32Array.from({ length: 32 }, (_, i) => loudness([data], STEPS)[i]));
  const loop = { phase: 5 * step, hits: [[0, 0], [8 * step, 1], [20 * step, 0]] };
  const sound = loudness([renderLoop(loop, 32 * step, (col) => clips[col])], STEPS);
  const drawn = loopBars(loop, 32 * step, (col) => raw[col]);
  const max = Math.max(...drawn);
  drawn.forEach((v, i) => near(v / max, sound[i], 0.08));
});

test('Wąski pad łączy słupki w pary, szeroki pokazuje wszystkie', () => {
  const bars = Float32Array.from({ length: 32 }, (_, i) => i / 31);
  assert.equal(fit(bars, 200).length, 32);
  const narrow = fit(bars, 80);
  assert.equal(narrow.length, 16);
  near(narrow[15], 1);
  near(narrow[0], bars[1]);
  assert.equal(fit(bars, 40).length, 8);
  assert.equal(fit(bars, 5).length, 8, 'mniej niż osiem słupków nic nie mówi');
});

test('Głośność w chwili gry czyta się płynnie i w kółko', () => {
  const env = Float32Array.from([0, 1, 0, 0]);
  near(levelAt(env, 0.25), 1);
  near(levelAt(env, 0.125), 0.5);
  near(levelAt(env, 1.25), 1);
  near(levelAt(env, -0.75), 1);
  near(levelAt(env, 0.875), 0, 1e-6);
});

test('Uderzenia: skoki głośności, nie długie dźwięki', () => {
  const env = new Float32Array(400).fill(0.02);
  for (const at of [40, 140, 240]) for (let i = 0; i < 30; i++) env[at + i] = Math.max(0, 1 - i / 30);
  const found = onsets(env);
  assert.deepEqual(
    found.map(({ at }) => at),
    [40, 140, 240],
  );
  assert.deepEqual(onsets(new Float32Array(400).fill(0.7)), [], 'równy dźwięk nie ma uderzeń');
});

test('Minięte uderzenia liczą się raz, też przez koniec pętli i od tyłu', () => {
  const list = [{ at: 0.02 }, { at: 0.5 }, { at: 0.98 }];
  const at = (from, to, back) => crossed(list, from, to, back).map((hit) => hit.at);
  assert.deepEqual(at(0.49, 0.51), [0.5]);
  assert.deepEqual(at(0.51, 0.53), []);
  assert.deepEqual(at(0.97, 0.03), [0.02, 0.98]);
  assert.deepEqual(at(0.51, 0.49, true), [0.5], 'od tyłu');
  assert.deepEqual(at(0.03, 0.97, true), [0.02, 0.98], 'od tyłu przez początek pętli');
  assert.deepEqual(at(0.51, 0.49), [], 'powrót zacinki na początek kawałka to nie granie od tyłu');
  assert.deepEqual(at(0.49, 0.51, true), []);
  assert.deepEqual(at(0.1, 0.6), [], 'skok w inne miejsce to nie granie');
  assert.deepEqual(at(null, 0.5), []);
});

test('Sprężyna dochodzi do celu, trochę go mija i naprawdę staje', () => {
  const s = new Spring(0, { stiff: 700, damp: 28, fine: 0.05 });
  s.to = 100;
  let top = 0;
  for (let i = 0; i < 90 && !s.still; i++) {
    s.step(1 / 60);
    top = Math.max(top, s.value);
  }
  assert.ok(top > 101 && top < 125, 'odbicie: ' + top);
  assert.equal(s.value, 100);
  assert.ok(s.still);
});

test('Sprężyna nie wybucha po długiej przerwie między klatkami', () => {
  const s = new Spring(0, { stiff: 1200, damp: 30 });
  s.to = 1;
  s.step(4);
  assert.ok(Math.abs(s.value - 1) < 0.01);
});

test('Fala rozchodzi się od uderzenia i gaśnie', () => {
  assert.ok(ripple(0, 0.02) > 0.5, 'zaczyna w miejscu uderzenia');
  const far = [0.1, 0.2, 0.3, 0.4, 0.5].map((age) => ripple(300, age));
  const best = far.indexOf(Math.max(...far));
  assert.ok(best > 0 && best < 4, 'dalej dochodzi później');
  assert.ok(ripple(300, 0.35) < ripple(100, 0.12), 'dalej jest słabsza');
  assert.ok(ripple(300, 3) < 0.001);
  near(swell(0), 1);
  assert.ok(swell(200) < 0.01);
});

test('Mieszanie kolorów daje zwykły kolor CSS', () => {
  assert.equal(blend('#ff0000', '#ffffff', 1), 'rgb(255,0,0)');
  assert.equal(blend('#ff0000', '#ffffff', 0), 'rgb(255,255,255)');
  assert.equal(blend('#000000', '#ffffff', 0.5), 'rgb(128,128,128)');
});
