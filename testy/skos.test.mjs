import test from 'node:test';
import assert from 'node:assert/strict';
import {
  makeMix,
  selectColumn,
  shuffle,
  valid,
  repair,
  mutate,
  addHit,
  validLoop,
  renderLoop,
  defaultKeys,
  assignKey,
  autoMove,
  autoLength,
  voiceChanges,
  exchange,
  portion,
  soften,
  shortcut,
  freeKey,
  withLoopKeys,
  isArrow,
  withEffectKeys,
  withToolKeys,
  silence,
  remembered,
} from '../web/skos-logika.js';
import { EFFECTS } from '../web/efekty-logika.js';
import { Tape } from '../web/magnetofon.js';
import { cover } from '../web/okladka.js';

const rows = [
  [1, 1, null],
  [null, 1, 1],
  [1, null, 1],
];
test('Po usunięciu pętli rząd, który ją grał, wraca do pierwszego fragmentu', () => {
  const withLoop = [[1, 1, null, { phase: 0 }], [null, 1, 1, null], [1, null, 1]];
  const mix = { ...makeMix(rows), picks: [3, 1, 2], dna: 2 };
  assert.deepEqual(repair(mix, withLoop), mix);
  const without = [withLoop[0].with(3, null), ...withLoop.slice(1)];
  assert.deepEqual(repair(mix, without), { ...mix, picks: [0, 1, 2] });
  assert.deepEqual(repair({ ...mix, picks: [0, 3, 2] }, without).picks, [0, 1, 2]); // pierwsze pole jest puste
  assert.deepEqual(mix.picks, [3, 1, 2]);
});
test('Na skos: start i przywracanie wykluczają puste pola', () => {
  const mix = makeMix(rows);
  assert.deepEqual(mix.picks, [0, 1, 2]);
  assert.ok(valid(mix, rows));
  for (const bad of [null, {}, { ...mix, dna: 8 }, { ...mix, picks: [2, 1, 2] }, { ...mix, locks: [] }])
    assert.equal(valid(bad, rows), false);
  assert.deepEqual(makeMix(rows, 1).muted, [false, false, true]);
});
test('Na skos: pion, kłódki, wyciszenia i losowanie', () => {
  const mix = makeMix(rows);
  mix.locks[0] = true;
  selectColumn(mix, rows, 1);
  assert.deepEqual(mix.muted, [false, false, true]);
  shuffle(mix, rows, () => 0);
  assert.deepEqual(mix.picks, [0, 2, 2]);
  selectColumn(mix, rows, 2);
  assert.deepEqual(mix.muted, [false, false, false]);
  assert.ok(valid(mix, rows));
});
test('Start w ciszy: wszystko wyłączone, a ostatni układ czeka pod „Cofnij”', () => {
  const mix = { ...makeMix(rows), locks: [true, false, false], dna: 2 };
  const quiet = silence(mix);
  assert.deepEqual(quiet, { ...mix, muted: [true, true, true] });
  assert.deepEqual(mix.muted, [false, false, false], 'oryginał bez zmian');
  // Zapis pamięta ostatni układ, w którym coś grało, także po kilku otwarciach w ciszy.
  const first = remembered([mix, quiet], undefined);
  assert.deepEqual(first, [[false, false, false], null]);
  assert.deepEqual(remembered([quiet, quiet], first), first);
  const one = { ...mix, muted: [true, false, true] };
  assert.deepEqual(remembered([one, mix], first), [[true, false, true], [false, false, false]]);
  assert.deepEqual(remembered([quiet, quiet], [[true], 'x']), [null, null], 'zepsuty zapis');
});
test('Mieszanie w ciszy włącza po jednym rzędzie na instrument i omija kłódki', () => {
  const two = [...rows, ...rows]; // dwie piosenki, te same instrumenty
  const parts = ['Bębny', 'Bas', 'Wokal', 'Bębny', 'Bas', 'Wokal'];
  for (const pick of [0, 0.99]) {
    const mix = silence(makeMix(two));
    shuffle(mix, two, () => pick, parts);
    const on = parts.filter((_, r) => !mix.muted[r]);
    assert.deepEqual([...on].sort(), ['Bas', 'Bębny', 'Wokal']);
    assert.equal(mix.muted[0], pick > 0);
    assert.ok(valid(mix, two));
  }
  const locked = { ...silence(makeMix(rows)), locks: [true, false, false] };
  shuffle(locked, rows, () => 0, ['Bębny', 'Bas', 'Wokal']);
  assert.deepEqual(locked.muted, [true, false, false]);
  // Gdy coś już gra, mieszanie zmienia tylko to, co gra.
  const playing = { ...makeMix(rows), muted: [false, true, true] };
  shuffle(playing, rows, () => 0, ['Bębny', 'Bas', 'Wokal']);
  assert.deepEqual(playing.muted, [false, true, true]);
  assert.deepEqual(playing.picks, [1, 1, 2]);
});
test('DNA nie zmienia długości pętli i nie modyfikuje źródła', () => {
  const input = Float32Array.from({ length: 209583 }, (_, i) => Math.sin(i * 0.15));
  const copy = input.slice();
  assert.equal(mutate(input, 0), input);
  for (let n = 1; n <= 4; n++) {
    const out = mutate(input, n);
    assert.equal(out.length, input.length);
    assert.ok(out.every((v) => Number.isFinite(v) && Math.abs(v) <= 1));
    assert.notDeepEqual(out, input);
    assert.deepEqual(out, mutate(input, n));
  }
  assert.deepEqual(input, copy);
});
test('Magnetofon: 30 sekund stereo, cisza po stopie nie kasuje wykonania', () => {
  const tape = new Tape(2);
  const x = Float64Array.from({ length: 148 }, (_, i) => (i + 1) / 200);
  tape.push(x.slice(0, 100), 0);
  tape.push(x.slice(100), 50);
  tape.push(new Float32Array(20), 74);
  assert.equal(tape.used, 120);
  const { pcm } = tape.take();
  assert.equal(pcm.length, 120);
  x.slice(28).forEach((v, i) => assert.ok(Math.abs(pcm[i] - v * 32767) <= 1));
  tape.push(new Float32Array([0.5, 1]), 84);
  assert.deepEqual([...tape.take().pcm.slice(-6)], [0, 0, 0, 0, 16384, 32767]);
});
test('Okładki są powtarzalne, bez osadzania tytułu w SVG', () => {
  const p = { title: '<script>', samples: 4, bpm: 120, key: 'F#m' };
  assert.equal(cover(p), cover(p));
  assert.ok(!cover(p).includes('<script>'));
  assert.notEqual(cover(p), cover({ ...p, key: 'G' }));
});

test('Układ padów źródłowych pomija puste pola i pętle, a przeniesienie skrótu zwalnia poprzedni', () => {
  const keys = defaultKeys(rows, 3);
  assert.deepEqual(keys, {
    1: 'pad-0-0',
    2: 'pad-0-1',
    W: 'pad-1-1',
    E: 'pad-1-2',
    A: 'pad-2-0',
    D: 'pad-2-2',
  });
  assert.deepEqual(defaultKeys([[1, 1, { hits: [] }]], 2), { 1: 'pad-0-0', 2: 'pad-0-1' });
  const remapped = assignKey(keys, 'pad-1-1', '1');
  assert.equal(remapped.W, undefined);
  assert.equal(remapped['1'], 'pad-1-1');
  assert.equal(keys['1'], 'pad-0-0');
  const armed = assignKey(remapped, 'loop-1', 'L');
  assert.equal(armed.L, 'loop-1');
  assert.deepEqual(assignKey(armed, 'loop-1', null), remapped);
});
test('Loop zapisuje jeden pad w danej klatce i sprawdza poprawność odczytu', () => {
  const hits = [];
  addHit(hits, 0, 0);
  addHit(hits, 512, 0);
  addHit(hits, 512, 1);
  assert.deepEqual(hits, [
    [0, 0],
    [512, 1],
  ]);
  const row = [1, 1, null, { hits }];
  const check = (h, phase = 0) => validLoop({ phase, hits: h }, row, 3, 1024);
  assert.ok(check(hits, 1023));
  for (const bad of [
    [],
    [[1, 0]],
    [[0, 2]],
    [[0, 3]],
    [
      [0, 0],
      [1024, 0],
    ],
    [
      [0, 1],
      [0, 0],
    ],
    [
      [0, 1],
      [2, 1],
      [1, 1],
    ],
    [[0, null]],
    null,
  ])
    assert.equal(check(bad), false);
  for (const phase of [-1, 1024, 0.5]) assert.equal(check(hits, phase), false);
});
test('Loop zachowuje moment uderzeń przez granicę taktów i odtwarza pad od początku', () => {
  const frames = 2048,
    phase = 1800;
  const source = [
    Float32Array.from({ length: frames }, (_, i) => i / frames),
    new Float32Array(frames).fill(-0.25),
  ];
  const output = renderLoop(
    {
      phase,
      hits: [
        [0, 0],
        [512, 1],
        [1024, 0],
        [1536, 0],
      ],
    },
    frames,
    (c) => source[c],
  );
  assert.equal(output.length, frames);
  assert.equal(output[phase + 200], 200 / frames);
  assert.equal(output[0], 248 / frames);
  assert.equal(output[(phase + 512 + 200) % frames], -0.25);
  for (const at of [1024, 1536]) {
    assert.equal(output[(phase + at) % frames], 0);
    assert.equal(output[(phase + at + 200) % frames], 200 / frames);
  }
  assert.equal(output[phase - 1], 0);
});
test('Dodatkowy kafelek jest dostępny w miksie i przy losowaniu, bez zmiany kolumn źródłowych', () => {
  const row = [[1, 1, null, { phase: 0, hits: [[0, 0]] }]];
  const mix = makeMix(row, 0);
  shuffle(mix, row, () => 0.99);
  assert.deepEqual(mix.picks, [3]);
  assert.ok(valid(mix, row));
  selectColumn(mix, row, 1);
  assert.deepEqual(mix.picks, [1]);
});

test('Shift rozpoznaje ten sam skrót dla cyfr, liter i znaków', () => {
  for (const [key, code, letter] of [
    ['!', 'Digit1', '1'],
    [')', 'Digit0', '0'],
    ['Q', 'KeyQ', 'Q'],
    [':', 'Semicolon', ';'],
    ['6', 'Numpad6', '6'],
  ]) {
    assert.equal(shortcut({ key, code, shiftKey: true }), letter);
    assert.equal(shortcut({ key: letter.toLowerCase(), code, shiftKey: false }), letter);
  }
  for (const key of ['Escape', 'Shift', 'Tab', 'PageDown', '']) assert.equal(shortcut({ key }), null);
});
test('Strzałki to klawisze efektów: działają, dają się zapisać i nie trafiają do pętli', () => {
  const four = { ArrowLeft: '←', ArrowDown: '↓', ArrowUp: '↑', ArrowRight: '→' };
  for (const [key, letter] of Object.entries(four)) {
    assert.equal(shortcut({ key, code: key }), letter);
    assert.equal(shortcut({ key: letter }), letter, 'odczyt z zapisu');
    assert.equal(isArrow(letter), true);
  }
  assert.equal(isArrow('Q'), false);
  assert.equal(isArrow(null), false);
  const full = Array.from({ length: 6 }, () => [1, 1, 1, 1, 1, 1, 1]);
  assert.ok(!Object.keys(withLoopKeys(defaultKeys(full, 5), full, 5)).some(isArrow));
});
test('Efekty dostają strzałki raz, bez ruszania własnych ustawień', () => {
  const added = withEffectKeys({ Q: 'pad-1-0' }, EFFECTS);
  assert.deepEqual(added, {
    Q: 'pad-1-0', '←': 'fx-back', '↓': 'fx-tape', '↑': 'fx-lift', '→': 'fx-stutter',
  });
  assert.deepEqual(withEffectKeys(added, EFFECTS), added);
  const own = withEffectKeys({ '←': 'undo', H: 'fx-tape' }, EFFECTS);
  assert.equal(own['←'], 'undo');
  assert.equal(own['↓'], undefined, 'Taśma ma już swój klawisz');
  assert.equal(own['→'], 'fx-stutter');
});
test('Loop i nowe kafelki dostają wolne klawisze, także przy sześciu rzędach', () => {
  const full = Array.from({ length: 6 }, () => [1, 1, 1, 1, 1, { hits: [[0, 0]] }]);
  const keys = withLoopKeys(defaultKeys(full, 5), full, 5);
  for (let r = 0; r < 6; r++) assert.ok(Object.values(keys).includes('loop-' + r));
  assert.equal(new Set(Object.values(keys)).size, 38, 'pady, nagrywanie i tyle pętli, ile zostało klawiszy');
  const five = full.slice(0, 5);
  const enough = withLoopKeys(defaultKeys(five, 5), five, 5);
  for (let r = 0; r < 5; r++) assert.ok(Object.values(enough).includes('pad-' + r + '-5'));
  assert.equal(freeKey(keys, 0), undefined, 'gdy klawiszy zabraknie, nie ma fałszywej litery');
  assert.equal(freeKey({}, 9), '6', 'rząd spoza układu dostaje pierwszy wolny');
  for (const key of Object.keys(keys)) assert.equal(shortcut({ key }), key);
  const custom = { K: 'pad-0-5', L: 'loop-0', 6: 'shuffle' };
  const restored = withLoopKeys(custom, full, 5);
  assert.equal(restored.K, 'pad-0-5');
  assert.equal(restored.L, 'loop-0');
  assert.equal(restored['6'], 'shuffle');
  assert.equal(new Set(Object.values(restored)).size, Object.keys(restored).length);
  const next = freeKey(restored, 0);
  assert.ok(next && !Object.hasOwn(restored, next));
});

test('Narzędzia mają swoje klawisze i nie zabierają ich pętlom', () => {
  const tools = withToolKeys({ Q: 'pad-1-0' });
  assert.deepEqual(tools, { Q: 'pad-1-0', '[': 'a', ']': 'b', ';': 'auto', "'": 'shuffle' });
  for (const letter of Object.keys(tools)) assert.equal(shortcut({ key: letter }), letter);
  assert.equal(shortcut({ key: '"', code: 'Quote', shiftKey: true }), "'");
  const own = withToolKeys({ '[': 'pad-4-5', H: 'auto' });
  assert.deepEqual(own, { '[': 'pad-4-5', H: 'auto', ']': 'b', "'": 'shuffle' });
  const full = Array.from({ length: 6 }, () => [1, 1, 1, 1, 1, 1, 1]);
  assert.ok(!Object.keys(withLoopKeys(defaultKeys(full, 5), full, 5)).some((k) => "[];',./".includes(k)));
});

test('Zmieniają się tylko rzędy, które mają zagrać coś innego', () => {
  const voices = [{ id: '0-0' }, { id: '1-0' }, null];
  const mix = { picks: [0, 1, 2], muted: [false, true, false], dna: 0 };
  assert.deepEqual(voiceChanges(voices, mix), [
    { i: 1, id: null },
    { i: 2, id: '2-0' },
  ]);
  assert.deepEqual(voiceChanges(voices, mix, 2), [{ i: 1, id: null }]);
  assert.deepEqual(voiceChanges(voices, { ...mix, dna: 1 }), [
    { i: 0, id: '0-1' },
    { i: 1, id: null },
    { i: 2, id: '2-1' },
  ]);
});

// --- dwie piosenki -----------------------------------------------------------------------

const playing = { picks: [0, 3, 1], muted: [false, true, false], locks: [false, false, true], dna: 2 };
const guest = { picks: [4, 2], muted: [true, true], locks: [false, true], dna: 0 };

test('Dołożona piosenka nie zmienia niczego w tym, co już gra', () => {
  const both = exchange(playing, 3, 0, guest);
  assert.deepEqual(portion(both, 0, 3), playing);
  assert.deepEqual(portion(both, 3, 2), { ...guest, dna: 2 }, 'DNA jest wspólne');
  assert.deepEqual(exchange(both, 3, 2), playing, 'zdjęta zostawia pierwszą taką, jaka była');
});

test('Wymiana pierwszej piosenki przesuwa rzędy drugiej, ale ich nie zmienia', () => {
  const both = exchange(playing, 3, 0, guest);
  const next = { picks: [1], muted: [true], locks: [false] };
  const swapped = exchange(both, 0, 3, next);
  assert.deepEqual(swapped.picks, [1, 4, 2]);
  assert.deepEqual(portion(swapped, 1, 2), portion(both, 3, 2));
  assert.deepEqual(playing.picks, [0, 3, 1], 'stary miks zostaje nietknięty');
});

test('Pętla czekająca pod „Cofnij” idzie za swoją piosenką albo znika razem z nią', () => {
  const both = { ...exchange(playing, 3, 0, guest), lost: { r: 4, c: 5 } };
  assert.equal(exchange(both, 0, 3, { picks: [0], muted: [true], locks: [false] }).lost.r, 2);
  assert.equal(exchange(both, 3, 2).lost, undefined);
  assert.deepEqual(exchange({ ...both, lost: { r: 1, c: 5 } }, 3, 2).lost, { r: 1, c: 5 });
});

test('Kolumna włącza tylko swoją piosenkę', () => {
  const pads = [...rows, ...rows];
  const mix = silence(makeMix(pads));
  selectColumn(mix, pads, 0, 3, 6);
  assert.deepEqual(mix.muted, [true, true, true, false, true, false]);
});

test('Głośny miks z dwóch piosenek się nie przesterowuje, a zwykły przechodzi bez zmian', () => {
  for (const x of [0, 0.3, -0.79, 0.8]) assert.equal(soften(x), x);
  let last = 0.8;
  for (let x = 0.81; x < 4; x += 0.01) {
    const y = soften(x);
    assert.ok(y >= last && y <= 1, x + ' → ' + y);
    assert.equal(soften(-x), -y);
    last = y;
  }
});

test('Auto trzyma rytm, wraca do poprzedniego wokalu i przeplata go z gitarą', () => {
  const names = ['Bębny', 'Bas', 'Gitara', 'Wokal', 'Inne'];
  const pads = names.map(() => [1, 1, 1, 1, 1]);
  const mix = makeMix(pads);
  const memory = { hold: [], previous: [] };
  const moves = [];
  for (let i = 0; i < autoLength; i++) {
    const move = autoMove(i, names, pads, mix, memory, () => 0.1);
    moves.push(move);
    if (move) {
      const { r, c } = move;
      assert.notEqual(mix.picks[r], c);
      mix.picks[r] = c;
    }
  }
  assert.equal(autoLength, 192);
  assert.deepEqual(moves.slice(0, 4), [{ r: 3, c: 0 }, null, null, null]);
  assert.equal(moves[8].c, moves[0].c);
  assert.deepEqual(
    moves.slice(136, 144).map((m) => m.r),
    [2, 3, 2, 3, 2, 3, 2, 3],
  );
  assert.ok(moves.filter((m) => m?.r === 0).length < moves.filter((m) => m?.r === 3).length);
});
test('Auto respektuje blokady, wyciszenia i dwa takty ręcznej gry', () => {
  const names = ['Wokal', 'Gitara', 'Bas'];
  const mix = makeMix(rows);
  mix.muted[1] = true;
  mix.locks[2] = true;
  const memory = { hold: [8], previous: [] };
  for (let i = 0; i < 8; i++) assert.equal(autoMove(i, names, rows, mix, memory), null);
  assert.deepEqual(autoMove(8, names, rows, mix, memory), { r: 0, c: 1 });
});
test('Auto z brakującymi instrumentami i usuniętymi pętlami wybiera tylko istniejące pady', () => {
  const pads = [
    [1, null, null],
    [null, 1, null, 1],
  ];
  const mix = makeMix(pads);
  const memory = { hold: [], previous: [null, 2] };
  for (let step = 0; step < autoLength * 2; step++) {
    const move = autoMove(step, ['Bębny', 'Klawisze'], pads, mix, memory);
    if (!move) continue;
    assert.equal(move.r, 1);
    assert.ok(pads[1][move.c]);
    assert.notEqual(mix.picks[1], move.c);
    mix.picks[1] = move.c;
  }
});
