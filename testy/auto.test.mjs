// Auto w czasie: czy zmiany trafiają w szesnastki i czy nie rusza tego, co należy do Ciebie.
import assert from 'node:assert/strict';
import test from 'node:test';

import { Autopilot } from '../web/auto.js';

const STEP = 0.1; // szesnastka

// Udawany ekran z zegarem, który przesuwamy ręcznie, i mózg, który gra według zapisanej partytury.
function scene({ rows = 3, score = {}, songs = Array(rows).fill(0), started = 10 } = {}) {
  const heard = []; // kiedy co zlecono
  const asked = []; // co Auto wiedziało o każdej szesnastce
  const s = {
    clock: started,
    running: true,
    busy: false,
    hand: false,
    mix: { picks: Array(rows).fill(0), muted: Array(rows).fill(true), locks: Array(rows).fill(false) },
    heard,
    asked,
    released: 0,
    failed: null,
    timer: null,
    views: [],
    waits: [],
  };
  class Brain {
    constructor(about) {
      Object.assign(s, { about, brains: (s.brains ?? 0) + 1 });
      s.tracks = about.tracks;
    }
    setTracks(tracks) {
      s.tracks = tracks;
    }
    step(n, now) {
      this.n = n;
      asked.push({ n, ...now });
      const moves = score[n] ?? [];
      return typeof moves === 'function' ? moves(now) : moves;
    }
    get view() {
      if (this.n < 32) return { name: 'Zwrotka', from: 0, to: 32, next: 'Refren' };
      return { name: 'Refren', from: 32, to: 96, next: 'Finał' };
    }
  }
  const studio = {
    now: () => s.clock,
    running: () => s.running,
    grid: () => ({ started, step: STEP }),
    mix: () => s.mix,
    busy: () => s.busy,
    hand: () => s.hand,
    play: (time, fx, rows) =>
      heard.push({ time, picks: [...s.mix.picks], muted: [...s.mix.muted], fx: [...fx], rows: [...rows] }),
    release: () => s.released++,
    show: (view, n, waiting) => (s.views.push(view.name), s.waits.push(waiting)),
    fail: (error) => (s.failed = error),
  };
  s.pilot = new Autopilot(studio, {
    Brain,
    wait: (run, ms) => (s.timer = { run, at: s.clock + ms / 1000 }),
    drop: () => (s.timer = null),
  });
  s.tracks = songs.map((song) => ({ song }));
  s.start = (mode = 'numer') => s.pilot.start(s.tracks, mode);
  // Przesuń zegar do `time`. `late` to spóźnienie zegarka przeglądarki.
  s.go = (time, late = 0) => {
    for (let i = 0; s.timer && s.timer.at + late <= time; i++) {
      assert.ok(i < 5000, 'budzik dzwoni w kółko');
      const { run, at } = s.timer;
      s.clock = Math.max(s.clock, at + late);
      s.timer = null;
      run();
    }
    s.clock = Math.max(s.clock, time);
  };
  return s;
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} zamiast ${b}`);

test('Każda zmiana jest zlecona przed czasem i dokładnie na swoją szesnastkę', () => {
  const s = scene({ score: { 0: [{ r: 0, c: 1 }], 6: [{ r: 1, c: 2 }], 11: [{ r: 0, off: true }] } });
  s.start();
  s.go(12);
  assert.deepEqual(s.asked.map(({ n }) => n), Array.from({ length: s.asked.length }, (_, i) => i));
  assert.equal(s.heard.length, 3);
  near(s.heard[1].time, 10.6);
  near(s.heard[2].time, 11.1);
  assert.deepEqual(s.heard[1].picks, [1, 2, 0]);
  assert.deepEqual(s.heard[1].muted, [false, false, true]);
  assert.deepEqual(s.heard[2].muted, [true, false, true]);
  assert.deepEqual(s.heard.map(({ rows }) => rows), [[0], [1], [0]]);
});

test('Włączone w ciszy w środku pętli zna jej początek i od razu gra dalej w tej samej siatce', () => {
  const s = scene({ score: { 0: [{ r: 0, c: 1 }], 8: [{ r: 1, c: 1 }], 32: [{ r: 2, c: 1 }] } });
  s.clock = 10 + 2 * 3.2 + 0.73; // trzecia pętla, ósma szesnastka
  s.start();
  assert.equal(s.asked[0].n, 0);
  assert.equal(s.heard.length, 1, 'wejście zagrane od razu, razem z najbliższą szesnastką');
  near(s.heard[0].time, 16.4 + 0.8);
  assert.deepEqual(s.heard[0].muted, [false, false, true]);
  s.go(20);
  near(s.heard[1].time, 10 + 3 * 3.2);
});

test('Włączone w trakcie grania pomija wstęp i wchodzi równo z następnym taktem', () => {
  const score = { 0: [{ r: 0, c: 1 }], 20: [{ r: 0, off: true }], 32: [{ r: 1, c: 2 }], 40: [{ r: 2, c: 3 }], 50: [{ r: 2, c: 4 }] };
  const s = scene({ score });
  s.mix.muted = [false, false, true];
  s.clock = 10 + 2 * 3.2 + 0.73; // trzecia pętla, ósma szesnastka
  s.start();
  assert.equal(s.asked.at(-1).n, 47, 'mózg zna już całą drogę do wejścia');
  assert.equal(s.heard.length, 0);
  assert.deepEqual(s.mix.picks, [0, 0, 0], 'do wejścia na ekranie i w głośnikach nic się nie zmienia');
  assert.equal(s.waits.at(-1), true);
  s.go(18.1);
  near(s.heard[0].time, 16.4 + 1.6);
  assert.deepEqual(s.heard[0].muted, [true, false, false]);
  assert.deepEqual(s.heard[0].picks, [1, 2, 3]);
  assert.deepEqual(s.heard[0].rows, [0, 1, 2]);
  assert.equal(s.waits.at(-1), false);
  s.go(18.3);
  near(s.heard[1].time, 18.2);
  assert.equal(s.heard[1].picks[2], 4);
});

test('Czekając na wejście, ekran zapowiada tę część, która naprawdę wejdzie', () => {
  const s = scene();
  s.mix.muted[0] = false;
  s.clock = 12.9; // następny takt otwiera pętlę
  s.start();
  assert.deepEqual([s.views.at(-1), s.waits.at(-1)], ['Refren', true]);
  s.pilot.stop();
  s.clock = 13.5; // a tu wypada w połowie
  s.start();
  assert.deepEqual([s.views.at(-1), s.waits.at(-1)], ['Refren', true]);
});

test('Pad zagrany w czasie czekania na wejście zostaje Twój', () => {
  const s = scene({ score: { 0: [{ r: 0, c: 1 }, { r: 1, c: 1 }] } });
  s.mix.muted = [false, false, true];
  s.clock = 10.5;
  s.start();
  s.mix.picks[0] = 4;
  s.pilot.took(0, true);
  s.go(12);
  assert.deepEqual(s.heard[0].picks, [4, 1, 0]);
  assert.deepEqual(s.heard[0].rows, [1]);
});

test('Efekt z pominiętego wstępu nie wchodzi, a ten, który ma trwać dalej, tak', () => {
  const s = scene({ score: { 8: [{ fx: 'back', on: true }], 12: [{ fx: 'back', on: false }], 30: [{ fx: 'lift', on: true }] } });
  s.mix.muted[0] = false;
  s.clock = 10.5;
  s.start();
  s.go(12);
  assert.deepEqual(s.heard[0].fx, [['lift', true]]);
});

test('Spóźniony zegarek nie gra obok rytmu: zaległe zmiany czekają na najbliższą szesnastkę', () => {
  const s = scene({ score: { 5: [{ r: 0, c: 1 }], 7: [{ r: 0, c: 2 }, { fx: 'back', on: true }], 9: [{ fx: 'back', on: false }] } });
  s.start();
  s.go(10.35);
  s.go(12, 0.95); // przeglądarka zasnęła na sekundę
  const { time, picks, fx } = s.heard[0];
  near((time - 10) / STEP, Math.round((time - 10) / STEP));
  assert.equal(picks[0], 2);
  assert.deepEqual(fx, [], 'efekt, który już się skończył, nie wchodzi');
  assert.equal(s.heard.length, 1);
  assert.deepEqual(s.asked.map(({ n }) => n), s.asked.map((_, i) => i), 'żadna szesnastka nie przepada');
});

test('Twój pad przejmuje rząd na dwa takty', () => {
  const s = scene();
  s.start();
  s.go(11);
  const n = s.asked.at(-1).n;
  s.pilot.took(1, true);
  s.go(16);
  const free = s.asked.map(({ free }) => free[1]);
  assert.equal(free[n], true);
  assert.equal(free[n + 1], false);
  assert.equal(free[n + 32], false);
  assert.equal(free[n + 34], true);
  assert.ok(s.asked.every(({ free }) => free[0]));
});

test('Rząd, który wyłączysz, zostaje wyłączony, aż sam go włączysz, także po stopie', () => {
  const s = scene();
  s.start();
  s.go(11);
  s.pilot.took(2, false);
  s.go(30);
  assert.equal(s.asked.at(-1).free[2], false);
  s.pilot.start(s.tracks, 'numer', { keep: true });
  s.go(40);
  assert.equal(s.asked.at(-1).free[2], false);
  s.pilot.took(2, true);
  s.go(50);
  assert.equal(s.asked.at(-1).free[2], true);
  s.pilot.took(2, false);
  s.start(); // Auto włączone od nowa
  s.go(51);
  assert.equal(s.asked.at(-1).free[2], true);
});

test('Zmiana całego miksu wstrzymuje Auto na dwa takty, a rzędy wyłączone przez Ciebie zostają', () => {
  const s = scene();
  s.start();
  s.go(11);
  s.pilot.took(2, false);
  s.mix.muted = [false, true, true];
  s.pilot.tookAll();
  s.go(12);
  assert.deepEqual(s.asked.at(-1).free, [false, false, false]);
  s.go(20);
  assert.deepEqual(s.asked.at(-1).free, [true, true, false]);
  s.pilot.forget();
  s.pilot.start(s.tracks, 'numer', { keep: true });
  assert.deepEqual(s.asked.at(-1).free, [true, true, true]);
});

test('Nowa piosenka czeka, aż włączysz którykolwiek jej rząd, a reszta zachowuje swoich właścicieli', () => {
  const s = scene();
  s.start();
  s.go(11);
  s.pilot.took(0, false);
  s.mix = { picks: [0, 0, 0, 0, 0], muted: Array(5).fill(true), locks: Array(5).fill(false) };
  s.pilot.exchange(3, 0, 2);
  s.pilot.setTracks([0, 0, 0, 1, 1].map((song) => ({ song })));
  s.go(20);
  assert.deepEqual(s.asked.at(-1).free, [false, true, true, false, false]);
  assert.deepEqual(s.asked.at(-1).open, [false, true, true, false, false]);
  s.pilot.took(4, true);
  s.go(21);
  assert.deepEqual(s.asked.at(-1).free, [false, true, true, true, false]);
  assert.deepEqual(s.asked.at(-1).open, [false, true, true, true, true], 'rząd w Twoich rękach dalej należy do planu');
  s.go(30);
  assert.deepEqual(s.asked.at(-1).free, [false, true, true, true, true]);
  assert.equal(s.tracks.length, 5);
});

test('Kłódka, nagrywanie pętli i zmiana klawiszy zatrzymują Auto, ale nie jego licznik', () => {
  const s = scene();
  s.mix.locks[1] = true;
  s.start();
  s.go(11);
  assert.deepEqual(s.asked.at(-1).free, [true, false, true]);
  assert.equal(s.asked.at(-1).hand, false);
  s.busy = true;
  s.go(12);
  assert.deepEqual(s.asked.at(-1).free, [false, false, false]);
  assert.equal(s.asked.at(-1).hand, true);
  assert.equal(s.asked.at(-1).n, 20);
});

test('Trzymany przez Ciebie efekt widać w `hand`', () => {
  const s = scene();
  s.start();
  s.hand = true;
  s.go(11);
  assert.equal(s.asked.at(-1).hand, true);
});

test('Ruch w rzędzie, który nie należy do Auto, przepada', () => {
  const s = scene({ score: { 12: [{ r: 0, c: 3 }, { r: 1, c: 3 }] } });
  s.mix.locks[0] = true;
  s.start();
  s.go(12);
  assert.deepEqual(s.mix.picks, [0, 3, 0]);
  assert.deepEqual(s.mix.muted, [true, false, true]);
});

test('Stop muzyki zatrzymuje pytania, a wyłączenie Auto puszcza jego efekty', () => {
  const s = scene();
  s.start();
  s.go(11);
  s.running = false;
  s.go(15);
  const asked = s.asked.length;
  assert.ok(asked <= 12);
  s.pilot.stop();
  assert.equal(s.released, 1);
  s.running = true;
  s.go(20);
  assert.equal(s.asked.length, asked);
});

test('Błąd w mózgu wyłącza Auto i jest zgłoszony, a muzyka gra dalej', () => {
  const s = scene({
    score: {
      4: () => {
        throw Error('ups');
      },
    },
  });
  s.start();
  s.go(12);
  assert.equal(s.failed.message, 'ups');
  assert.equal(s.pilot.on, false);
  assert.equal(s.timer, null);
});
