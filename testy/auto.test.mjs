// Auto w czasie: czy zmiany trafiają w szesnastki i czy nie rusza tego, co należy do Ciebie.
import assert from 'node:assert/strict';
import test from 'node:test';

import { Auto } from '../web/auto-logika.js';
import { Autopilot } from '../web/auto.js';

const STEP = 0.1; // szesnastka
const about = (songs, parts = []) => songs.map((song, r) => ({ song, part: parts[r], clips: Array(5).fill({}) }));

// Udawany ekran z zegarem, który przesuwamy ręcznie, i mózg, który gra według zapisanej partytury.
// `plan(n)` mówi, które rzędy mają coś do zagrania w pętli z szesnastką `n`.
function scene({ rows = 3, score = {}, songs = Array(rows).fill(0), parts, plan, started = 10, Mind } = {}) {
  const heard = []; // kiedy co zlecono
  const asked = []; // co Auto wiedziało o każdej szesnastce
  const s = {
    clock: started,
    running: true,
    busy: false,
    hand: false,
    side: 0,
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
    get planned() {
      return plan?.(this.n) ?? null;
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
    side: () => s.side,
    busy: () => s.busy,
    hand: () => s.hand,
    play: (time, fx, rows) =>
      heard.push({ time, picks: [...s.mix.picks], muted: [...s.mix.muted], fx: [...fx], rows: [...rows] }),
    release: () => s.released++,
    show: (view, n, waiting) => (s.views.push(view.name), s.waits.push(waiting)),
    fail: (error) => (s.failed = error),
  };
  s.pilot = new Autopilot(studio, {
    Brain: Mind ?? Brain,
    wait: (run, ms) => (s.timer = { run, at: s.clock + ms / 1000 }),
    drop: () => (s.timer = null),
  });
  s.tracks = about(songs, parts);
  s.start = (mode = 'numer') => s.pilot.start(s.tracks, mode);
  s.again = () => s.pilot.start(s.tracks, 'numer', { keep: true }); // Graj po Stopie albo inny styl
  s.press = (r, c) => {
    s.mix.picks[r] = c;
    s.mix.muted[r] = false;
    s.pilot.took(r, true);
  };
  // Inna piosenka na ekranie: najpierw miks, potem Auto, tak jak w skos.js.
  s.exchange = (from, gone, extra, songs) => {
    const { picks, muted, locks } = extra;
    s.mix = {
      picks: s.mix.picks.toSpliced(from, gone, ...picks),
      muted: s.mix.muted.toSpliced(from, gone, ...muted),
      locks: s.mix.locks.toSpliced(from, gone, ...locks),
    };
    s.pilot.exchange(from, gone, picks.length);
    s.tracks = songs;
    s.pilot.setTracks(songs);
  };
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
  s.pilot.setTracks(about([0, 0, 0, 1, 1]));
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

// --- Twój rząd po Stopie i po zmianie stylu ------------------------------------------------

// Mózg, który co szesnastkę chce innego padu w rzędzie 1.
const restless = Object.fromEntries(Array.from({ length: 200 }, (_, n) => [n, [{ r: 1, c: n % 4 }]]));

test('Pad zagrany po Stopie jest Twój przez dwa takty od wejścia Auto', () => {
  const s = scene({ score: restless });
  s.start();
  s.go(11);
  s.running = false;
  s.go(12);
  s.press(1, 4);
  s.running = true;
  s.again();
  const entry = s.asked.at(-1).n + 1;
  while (s.asked.at(-1).n < entry + 32) {
    assert.equal(s.mix.picks[1], 4, `szesnastka ${s.asked.at(-1).n - entry}`);
    s.go(s.clock + STEP);
  }
  assert.equal(s.asked.at(-1).open[1], true, 'rząd w Twoich rękach dalej należy do planu');
  s.go(s.clock + 3 * STEP);
  assert.notEqual(s.mix.picks[1], 4, 'potem wraca do Auto');
});

test('Zmiana stylu nie skraca ani nie odnawia Twoich dwóch taktów', () => {
  const s = scene({ score: restless });
  s.start();
  s.go(11);
  s.press(1, 4);
  s.go(12); // minęło dziesięć szesnastek z trzydziestu dwóch
  s.again();
  const entry = s.asked.at(-1).n + 1;
  s.go(20);
  const free = s.asked.filter(({ n }) => n >= entry).map((x) => x.free[1]);
  assert.equal(free.indexOf(true), 23);
});

test('Losuj i kreska nad kolumną po Stopie też zostają na dwa takty, razem z rzędami, które wyłączyły', () => {
  const s = scene({ score: { ...restless, 40: [{ r: 0, c: 3 }, { r: 2, c: 3 }] } });
  s.start();
  s.go(11);
  s.running = false;
  s.mix.picks = [2, 4, 2];
  s.mix.muted = [false, false, true];
  s.pilot.tookAll();
  s.running = true;
  s.again();
  s.go(s.clock + 32 * STEP);
  assert.deepEqual(s.mix.picks, [2, 4, 2]);
  assert.deepEqual(s.mix.muted, [false, false, true]);
});

// --- przerwy w motywie -----------------------------------------------------------------------

// Rząd 0 gra motyw z przerwami, rząd 1 gra bez przerwy, a rząd 2 wchodzi dopiero w szesnastce 12.
const motif = {
  score: { 0: [{ r: 0, c: 1 }, { r: 1, c: 2 }], 6: [{ r: 0, off: true }], 8: [{ r: 0, c: 3 }], 10: [{ r: 0, off: true }], 12: [{ r: 2, c: 1 }] },
  plan: () => [true, true, true],
};

test('Auto wyłączone w przerwie motywu zostawia instrument włączony, z jego ostatnim padem', () => {
  const s = scene(motif);
  s.start();
  s.go(11);
  assert.deepEqual(s.mix.muted, [true, false, true], 'właśnie trwa przerwa');
  s.pilot.stop();
  assert.deepEqual(s.mix.muted, [false, false, true], 'rząd 2 jeszcze nie grał, więc nie wchodzi');
  assert.deepEqual(s.mix.picks, [3, 2, 0]);
});

test('Po błędzie w przerwie motywu instrument też gra dalej', () => {
  const s = scene({ ...motif, score: { ...motif.score, 11: () => { throw Error('ups'); } } });
  s.start();
  s.go(12);
  assert.equal(s.failed.message, 'ups');
  assert.deepEqual(s.mix.muted, [false, false, true]);
});

test('Zmiana stylu i ponowny start w przerwie motywu nie gubią instrumentu', () => {
  const s = scene(motif);
  s.start();
  s.go(11);
  s.again();
  assert.deepEqual(s.mix.muted, [false, false, true]);
  s.pilot.stop();
  assert.deepEqual(s.mix.muted, [false, false, true], 'wyłączenie w czasie „Za chwilę” niczego nie zmienia');
});

test('Rząd, którego nowa pętla już nie gra, to nie przerwa', () => {
  const s = scene({ score: { 0: [{ r: 0, c: 1 }, { r: 1, c: 1 }], 28: [{ r: 0, off: true }], 32: [{ r: 1, off: true }, { r: 2, c: 1 }] },
    plan: (n) => (n < 32 ? [true, true, false] : [false, false, true]) });
  s.start();
  s.go(10 + 33 * STEP);
  s.pilot.stop();
  assert.deepEqual(s.mix.muted, [true, true, false]);
});

test('Instrument, który w rozmowie czeka na swoją kolej od początku pętli, jest tylko w przerwie', () => {
  const s = scene({ score: { 0: [{ r: 0, c: 1 }], 16: [{ r: 0, off: true }, { r: 1, c: 2 }], 30: [{ r: 1, off: true }], 32: [{ r: 0, c: 1 }] },
    plan: () => [true, true, false] });
  s.start();
  s.go(10 + 36 * STEP);
  assert.deepEqual(s.mix.muted, [false, true, true]);
  s.pilot.stop();
  assert.deepEqual(s.mix.muted, [false, false, true]);
});

test('Ikona i kłódka wiedzą, że rząd jest tylko w przerwie, a rzędu wyłączonego przez Ciebie nic nie włącza', () => {
  const s = scene(motif);
  s.start();
  assert.equal(s.pilot.resting(0), false, 'gra');
  s.go(11);
  assert.deepEqual([0, 1, 2].map((r) => s.pilot.resting(r)), [true, false, false]);
  s.pilot.took(0, false);
  assert.equal(s.pilot.resting(0), false);
  s.go(11.1);
  s.pilot.stop();
  assert.deepEqual(s.mix.muted, [true, false, true]);
  s.mix.muted[1] = true;
  assert.equal(s.pilot.resting(1), false, 'po wyłączeniu Auto przerw już nie ma');
});

test('Rząd wyciszony kolumną albo drugim miksem w przerwie motywu zostaje wyłączony', () => {
  const s = scene(motif);
  s.start();
  s.go(11);
  s.pilot.tookAll();
  s.pilot.stop();
  assert.deepEqual(s.mix.muted, [true, false, true]);
});

test('Wokal, który ustąpił Twojemu, nie wraca po wyłączeniu Auto', () => {
  const s = scene({ ...motif, songs: [0, 0, 1], parts: ['Vocals', 'Drums', 'Vocals'] });
  s.start();
  s.go(11);
  s.press(2, 1);
  assert.equal(s.pilot.resting(0), false);
  s.pilot.stop();
  assert.deepEqual(s.mix.muted, [true, false, false]);
});

test('Przerwa trwająca w czasie nagrywania pętli dalej jest przerwą', () => {
  const s = scene({ ...motif, plan: (n) => [n < 32, true, false] });
  s.start();
  s.go(11);
  s.busy = true;
  s.go(15); // nowa pętla, w której plan nie może ruszać niczego
  s.pilot.stop();
  assert.deepEqual(s.mix.muted, [false, false, true]);
});

// --- miksy A i B -------------------------------------------------------------------------------

// Przejście do drugiego miksu, tak jak w skos.js.
function turn(s, mixes, side) {
  s.side = side;
  s.mix = mixes[side];
  s.pilot.tookAll();
}
const mix = (...muted) => ({ picks: muted.map(() => 0), muted, locks: muted.map(() => false) });

test('Rząd wyłączony w miksie B zostaje wyłączony po wizycie w A', () => {
  const s = scene();
  const mixes = [mix(false, false, false), mix(false, false, true)];
  s.mix = mixes[0];
  s.start();
  s.go(12);
  turn(s, mixes, 1);
  s.pilot.took(2, false);
  s.go(17);
  turn(s, mixes, 0);
  s.go(22);
  assert.deepEqual(s.asked.at(-1).free, [true, true, true], 'w A nic nie wyłączyłeś');
  turn(s, mixes, 1);
  s.go(30);
  assert.deepEqual(s.asked.at(-1).free, [true, true, false]);
  assert.deepEqual(s.asked.at(-1).open, [true, true, false]);
  s.pilot.forget();
  s.again();
  s.go(40);
  assert.deepEqual(s.asked.at(-1).free, [true, true, true], 'Auto włączone od nowa rusza wszystko');
});

test('Miks, który jest kopią, pamięta też wyłączone rzędy', () => {
  const s = scene();
  const mixes = [mix(false, false, true), mix(false, false, true)];
  s.mix = mixes[0];
  s.start();
  s.pilot.took(2, false);
  s.go(12);
  s.pilot.copy(1);
  turn(s, mixes, 1);
  s.go(20);
  assert.deepEqual(s.asked.at(-1).free, [true, true, false]);
  s.mix.muted[2] = false;
  s.pilot.took(2, true);
  turn(s, mixes, 0);
  s.go(30);
  assert.deepEqual(s.asked.at(-1).free, [true, true, false], 'od tej chwili każdy miks ma swoje');
});

test('Nowa piosenka dochodzi i odchodzi w obu miksach, a włączona w jednym jest wpuszczona w obu', () => {
  const s = scene();
  s.start();
  s.go(11);
  const fresh = { picks: [0, 0], muted: [true, true], locks: [false, false] };
  s.exchange(3, 0, fresh, about([0, 0, 0, 1, 1]));
  s.press(4, 0);
  s.side = 1;
  s.go(20);
  assert.deepEqual(s.asked.at(-1).free, Array(5).fill(true));
  s.exchange(3, 2, { picks: [], muted: [], locks: [] }, about([0, 0, 0]));
  s.go(21);
  assert.deepEqual(s.asked.at(-1).free, Array(3).fill(true));
});

// --- zmiany w czasie „Za chwilę” -----------------------------------------------------------------

const none = { picks: [], muted: [], locks: [] };
const plays = ({ mix, tracks }) => mix.picks.every((c, r) => tracks[r].clips[c]);

test('Pierwsza piosenka zdjęta w czasie czekania na wejście nie zostawia padów, których nie ma', () => {
  const songs = [0, 0, 0, 0, 1, 1];
  const s = scene({ rows: 6, songs, score: { 0: [0, 1, 2, 3].map((r) => ({ r, c: 4 })), 1: [{ r: 4, c: 1 }, { r: 5, off: true }] } });
  s.mix.muted = songs.map(() => false);
  s.start();
  const left = about([0, 0]).map((track) => ({ ...track, clips: [{}, {}] }));
  s.exchange(0, 4, none, left);
  s.go(15);
  assert.deepEqual(s.mix.picks, [1, 0]);
  assert.deepEqual(s.mix.muted, [false, true], 'druga piosenka wchodzi tak, jak ułożył ją wstęp');
  assert.ok(plays(s));
  assert.equal(s.failed, null);
});

test('Piosenka wymieniona w czasie czekania zaczyna od swoich padów i czeka na Ciebie', () => {
  const s = scene({ rows: 3, songs: [0, 0, 1], score: { 0: [{ r: 0, c: 4 }, { r: 1, c: 4 }], 1: [{ r: 2, c: 3 }] } });
  s.mix.muted = [false, false, false];
  s.start();
  const fresh = { picks: [1, 2, 1], muted: [true, true, true], locks: [false, false, false] };
  const tracks = about([0, 0, 0, 1]);
  s.exchange(0, 2, fresh, tracks.map((track, r) => (r < 3 ? { ...track, clips: [null, {}, {}] } : track)));
  s.go(15);
  assert.deepEqual(s.mix.picks, [1, 2, 1, 3]);
  assert.deepEqual(s.mix.muted, [true, true, true, false]);
  assert.ok(plays(s));
});

test('Pętla usunięta w czasie czekania na wejście nie wraca do miksu', () => {
  const s = scene({ score: { 0: [{ r: 0, c: 4 }, { r: 1, c: 2 }] } });
  s.mix.muted = [false, false, true];
  s.start();
  s.tracks = s.tracks.map((track, r) => (r ? track : { ...track, clips: track.clips.with(4, null) }));
  s.pilot.setTracks(s.tracks);
  s.go(15);
  assert.deepEqual(s.mix.picks, [0, 2, 0]);
  assert.ok(plays(s));
});

test('Zmiana, która nie zdążyła zabrzmieć, nie sięga do rzędów zdjętej piosenki', () => {
  const s = scene({ rows: 4, songs: [0, 0, 1, 1], score: { 5: [{ r: 3, c: 1 }] } });
  s.start();
  s.go(10.35);
  s.go(10.515, 0.09); // zegarek spóźnił się na piątą szesnastkę
  assert.equal(s.asked.at(-1).n, 5);
  assert.deepEqual(s.heard, []);
  s.exchange(2, 2, none, about([0, 0]));
  s.go(12);
  assert.ok(s.heard.flatMap(({ rows }) => rows).every((r) => r < 2));
});

test('Gdy po zdjęciu pierwszej piosenki zostaje sama nowa, Auto gra nią, a nie ciszę', () => {
  const clips = (part) => [0, 1, 2].map((c) => ({ at: 10 + 4 * c, level: 0.9, env: Array(32).fill(0.8), hits: [{ at: 0, power: 1 }], notes: part === 'Drums' ? null : Array(4).fill([1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0]) }));
  const song = (id) => ['Drums', 'Bass'].map((part) => ({ part, name: part, song: id, clips: clips(part) }));
  const s = scene({ rows: 2, Mind: Auto });
  s.tracks = song(0);
  s.start();
  s.go(12);
  s.exchange(2, 0, { picks: [0, 0], muted: [true, true], locks: [false, false] }, [...song(0), ...song(1)]);
  s.go(14);
  assert.deepEqual(s.mix.muted.slice(2), [true, true], 'nowa piosenka czeka na Ciebie');
  s.exchange(0, 2, none, song(0));
  s.go(14.3);
  assert.ok(s.mix.muted.includes(false));
  assert.equal(s.failed, null);
});
