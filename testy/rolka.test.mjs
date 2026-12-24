import test from 'node:test';
import assert from 'node:assert/strict';
import { Tape } from '../web/magnetofon.js';
import { Dziennik, lit, trim, layout, sounded, FPS, REEL } from '../web/rolka-logika.js';
import { heard, hold } from '../web/efekty-logika.js';

const sound = (frames, v = 0.5) => new Float32Array(frames * 2).fill(v);

// --- magnetofon z zegarem ----------------------------------------------------

test('Taśma pamięta, kiedy zabrzmiała każda ramka, mimo przerw i ciszy', () => {
  const tape = new Tape(10); // 30 s = 300 ramek
  tape.push(sound(50), 1000);
  tape.push(sound(50), 1050);
  tape.push(sound(20), 5000); // przerwa po stopie: przeglądarka nie przysyła wtedy nic
  tape.push(sound(10, 0), 5020); // cisza wewnątrz grania zostaje na taśmie
  tape.push(sound(20), 5030);
  const take = tape.take();
  assert.equal(take.length, 150);
  assert.equal(take.full, false);
  assert.equal(take.frameAt(0), 1000);
  assert.equal(take.frameAt(99), 1099);
  assert.equal(take.frameAt(100), 5000);
  assert.equal(take.frameAt(125), 5025);
  assert.equal(take.frameAt(149), 5049);
  assert.equal(take.channels[0].length, 150);
});

test('Taśma po przepełnieniu gubi najstarsze ramki razem z ich zegarem', () => {
  const tape = new Tape(10);
  for (let i = 0; i < 9; i++) tape.push(sound(50), 1000 + 50 * i + (i > 3 ? 700 : 0));
  const take = tape.take();
  assert.equal(take.length, 300);
  assert.equal(take.full, true);
  assert.equal(take.frameAt(0), 1150);
  assert.equal(take.frameAt(49), 1199);
  assert.equal(take.frameAt(50), 1900);
  assert.equal(take.frameAt(299), 2149);
  assert.ok(tape.marks.length <= 2);
  assert.equal(tape.oldest, 1150);
});

test('Taśma bez podanego zegara działa jak dotąd', () => {
  const tape = new Tape(10);
  tape.push(sound(5));
  tape.push(sound(5));
  assert.equal(tape.take().frameAt(7), 7);
});

test('Kopia taśmy nie zmienia się, gdy muzyka gra dalej', () => {
  const tape = new Tape(10);
  tape.push(sound(20, 0.25), 0);
  const take = tape.take();
  tape.push(sound(300, 0.75), 20);
  assert.equal(take.length, 20);
  assert.equal(take.channels[0][0], 0.25);
  assert.equal(take.frameAt(19), 19);
});

// --- dziennik: co świeci w której chwili ----------------------------------------

test('Graj i stop bez żadnego dźwięku nie zostawia w dzienniku pustej sceny', () => {
  const log = new Dziennik();
  log.silence(1);
  assert.equal(log.at(2), null);
  log.voice(3, 0, { c: 1, start: 3 }, { scene: { frames: 10, rate: 10 }, started: 3 });
  log.silence(5);
  assert.ok(log.list.every((entry) => entry.scene));
  assert.equal(log.at(6).playing, false);
});

const scene = { frames: 8000, rate: 1000, count: 5 }; // dwa takty = 8 s
const v = (c, start, loop = null) => ({ c, start, loop });

test('Dziennik: zmiany w tej samej chwili tworzą jeden stan, a wcześniejsze zostają', () => {
  const log = new Dziennik();
  log.voice(1, 0, v(0, 1), { scene, started: 1 });
  log.voice(1, 1, v(2, 1), { scene, started: 1 });
  log.voice(5, 0, v(3, 1), { scene, started: 1 });
  assert.equal(log.at(0.9), null);
  assert.deepEqual(log.at(1).voices.map((x) => x.c), [0, 2]);
  assert.deepEqual(log.at(4.99).voices.map((x) => x.c), [0, 2]);
  assert.deepEqual(log.at(60).voices.map((x) => x.c), [3, 2]);
  assert.equal(log.at(6).voices[0].since, 5);
  assert.equal(log.list.length, 2);
});

test('Dziennik: stop gasi wszystko i odwołuje to, co było dopiero zaplanowane', () => {
  const log = new Dziennik();
  log.voice(1, 0, v(0, 1), { scene, started: 1 });
  log.voice(3.05, 0, v(1, 1), { scene, started: 1 });
  log.silence(3);
  assert.equal(log.at(2.9).voices[0].c, 0);
  assert.deepEqual(log.at(3).voices, []);
  assert.deepEqual(log.at(4).voices, []);
  assert.equal(log.at(4).playing, false);
});

test('Dziennik zapomina to, czego nie ma już na taśmie, ale zachowuje stan z jej początku', () => {
  const log = new Dziennik();
  for (let i = 0; i < 100; i++) log.voice(i, 0, v(i % 5, 0), { scene, started: 0 }, i - 30);
  assert.ok(log.list.length <= 32);
  assert.equal(log.at(69).voices[0].c, 69 % 5);
});

test('Dziennik: zmiana piosenki przenosi grające rzędy pod nowe numery', () => {
  const log = new Dziennik();
  const [one, two] = [{ name: 'jedna' }, { name: 'dwie' }];
  const at = { started: 0, fx: null };
  log.exchange(0, one, 0, 0, 2); // przed pierwszym dźwiękiem nie ma czego przenosić
  assert.equal(log.list.length, 0);
  log.voice(1, 0, { c: 0, start: 1 }, { ...at, scene: one });
  log.voice(2, 3, { c: 4, start: 1 }, { ...at, scene: one });
  log.exchange(3, two, 0, 2, 1); // pierwsza miała dwa rzędy, nowa ma jeden
  assert.deepEqual(log.at(2).voices.map((v) => v?.c), [0, undefined, undefined, 4]);
  assert.deepEqual(log.at(3).voices.map((v) => v?.c), [undefined, undefined, 4]);
  assert.equal(log.at(3).scene, two);
  assert.equal(log.at(2).scene, one);
});

test('Rolka pokazuje tylko rzędy, które zagrały', () => {
  const scene = { rows: Array(9).fill({}) };
  const other = { rows: [{}] };
  const v = { c: 0 };
  const list = [
    { scene, voices: [null, v] },
    { scene, voices: [null, null, null, null, null, null, v] },
    { scene: other, voices: [v] },
  ];
  assert.deepEqual(sounded(list, scene), [1, 6]);
  assert.deepEqual(sounded([], scene), [0, 1, 2, 3, 4]);
});

test('Pad świeci w fazie pętli, którą słychać', () => {
  assert.equal(lit(null, 5, scene), null);
  const a = lit({ ...v(2, 1), since: 3 }, 11, scene); // 10 s po starcie pętli 8 s
  assert.equal(a.c, 2);
  assert.ok(Math.abs(a.pos - 0.25) < 1e-9);
  assert.equal(a.since, 8);
});

test('Nagrana pętla zapala pady, z których się składa', () => {
  const loop = { phase: 6000, hits: [[0, 1], [1000, 4], [3000, 0]] };
  const at = (t) => lit({ ...v(7, 0, loop), since: 0 }, t, scene);
  assert.equal(at(6).c, 1); // pierwsze uderzenie w fazie 6 s
  assert.equal(at(6.999).c, 1);
  assert.equal(at(7).c, 4);
  assert.equal(at(8.5).c, 4); // przez granicę dwóch taktów
  assert.equal(at(9.1).c, 0);
  assert.equal(at(13.9).c, 0);
  assert.ok(Math.abs(at(9.5).since - 0.5) < 1e-9);
  assert.ok(Math.abs(at(9.5).pos - 0.5 / 8) < 1e-9);
});

// --- efekty ---------------------------------------------------------------------

test('Dziennik: efekt nie rusza padów, a zmiany w tej samej chwili się łączą', () => {
  const log = new Dziennik();
  log.voice(1, 0, v(2, 1), { scene, started: 1 });
  log.effect(3, { time: { id: 'back' }, lift: null });
  log.voice(3, 0, v(2, 1), { scene, started: 1 });
  log.effect(5, { time: { id: 'back' }, lift: 5 });
  log.effect(6, null);
  assert.equal(log.at(2).fx, null);
  assert.equal(log.at(3).fx.time.id, 'back');
  assert.equal(log.at(3).voices[0].c, 2);
  assert.equal(log.at(3).voices[0].since, 3);
  assert.equal(log.at(5.5).fx.lift, 5);
  assert.equal(log.at(6).fx, null);
  log.effect(7, { time: null, lift: 7 });
  log.silence(8);
  assert.equal(log.at(8).fx, null);
});

test('Efekt trzymany przy samej ciszy nie tworzy wpisu bez sceny', () => {
  const log = new Dziennik();
  const back = { time: { id: 'back' }, lift: null };
  log.effect(1, back); // wszystkie rzędy wyciszone, nic jeszcze nie zagrało
  assert.equal(log.at(2), null);
  log.voice(3, 0, v(0, 3), { scene, started: 1, fx: back }); // włączony rząd gra już przez efekt
  assert.ok(log.list.every((entry) => entry.scene));
  assert.equal(log.at(3).fx, back);
  log.voice(4, 0, v(1, 3), { scene, started: 1, fx: null });
  assert.equal(log.at(4).fx, null);
});

test('Kreska na padzie pokazuje dźwięk, który słychać przez efekt', () => {
  const grid = { started: 0, beat: 1 };
  const voice = { ...v(2, 0), since: 1.5 };
  const pos = (fx, t) => lit(voice, t, scene, heard(fx, t)).pos * 8;
  const back = hold('back', 3, grid);
  assert.ok(Math.abs(pos(back, 3.5) - 2.5) < 1e-9, 'od tyłu');
  const stutter = hold('stutter', 3, grid);
  assert.ok(Math.abs(pos(stutter, 3.75) - 3.25) < 1e-9, 'druga powtórka ósemki');
  assert.equal(lit(voice, 3.75, scene, heard(stutter, 3.75)).since, 2.25, 'błysk liczy prawdziwy czas');
  assert.equal(pos(null, 3.5), 3.5);
});

// --- przycięcie do taktów ------------------------------------------------------

function played({ seconds, full = false, start = 0, stop = null }) {
  const log = new Dziennik();
  log.voice(start, 0, v(0, start), { scene, started: start });
  if (stop != null) log.silence(stop);
  const first = 2.5; // taśma zaczyna się 2,5 s po zerze zegara
  return { take: { length: seconds * 1000, rate: 1000, full, frameAt: (i) => first * 1000 + i }, log };
}

test('Rolka z pełnej taśmy zaczyna i kończy się równo z taktem', () => {
  const { take, log } = played({ seconds: 30, full: true });
  const { from, to } = trim(take, log);
  assert.equal(from, 1500); // zegar 4 s = początek taktu
  assert.equal(to, 29500); // zegar 32 s
  assert.equal((to - from) % 4000, 0);
});

test('Rolka zachowuje początek grania i wybrzmienie po stopie', () => {
  const { take, log } = played({ seconds: 11, start: 2.5, stop: 13 });
  assert.deepEqual(trim(take, log), { from: 0, to: 11000 });
});

test('Rolka nie zaczyna się od ciszy sprzed pierwszego dźwięku', () => {
  const { take, log } = played({ seconds: 11, start: 2.56, stop: 13 }); // taśma rusza 60 ms wcześniej
  assert.deepEqual(trim(take, log), { from: 60, to: 11000 });
});

test('Za krótkiego grania nie skracamy do zera', () => {
  const { take, log } = played({ seconds: 5, start: 2.5 });
  assert.deepEqual(trim(take, log), { from: 0, to: 4000 });
  const short = played({ seconds: 3.5, start: 2.5 });
  assert.deepEqual(trim(short.take, short.log), { from: 0, to: 3500 });
});

// --- układ -----------------------------------------------------------------------

test('Układ mieści się w bezpiecznej strefie pionowego wideo', () => {
  assert.equal(FPS, 30);
  for (let rows = 1; rows <= 6; rows++) {
    for (const cols of [1, 3, 5]) {
      const box = layout(rows, cols);
      assert.equal(box.pads.length, rows);
      const all = box.pads.flat();
      assert.equal(all.length, rows * cols);
      for (const p of all) {
        assert.ok(p.x >= 40 && p.x + p.w <= REEL.w - 40, `x ${rows}×${cols}`);
        assert.ok(p.y >= 420 && p.y + p.h <= 1400, `y ${rows}×${cols}`);
        assert.ok(p.h >= 90 && p.w >= 90);
      }
      for (let r = 1; r < rows; r++) assert.ok(box.pads[r][0].y > box.pads[r - 1][0].y + box.pads[r - 1][0].h);
      assert.ok(box.beats.y + box.beats.h < 1480);
    }
  }
});

test('Rząd efektów mieści się między padami a taktami', () => {
  for (let rows = 1; rows <= 6; rows++) {
    const box = layout(rows, 5, 4);
    const last = box.pads.at(-1)[0];
    assert.equal(box.effects.length, 4);
    for (const p of box.effects) {
      assert.ok(p.y > last.y + last.h + 15 && p.y + p.h < box.beats.y - 15, `${rows} rzędów`);
      assert.ok(p.x >= 40 && p.x + p.w <= REEL.w - 40);
      assert.ok(p.h >= 70);
    }
    assert.ok(last.h >= 70);
    assert.ok(box.beats.y + box.beats.h < 1480);
    assert.deepEqual(layout(rows, 5).effects, []);
  }
});
