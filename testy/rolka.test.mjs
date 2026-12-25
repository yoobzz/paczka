import test from 'node:test';
import assert from 'node:assert/strict';
import { Recording, Tape, boost, outline, wavOf } from '../web/magnetofon.js';
import { Dziennik, FORMATS, FPS, hearing, layout, lit, send, since, sounded, trim } from '../web/rolka-logika.js';
import { heard, hold } from '../web/efekty-logika.js';

const sound = (frames, v = 0.5) => new Float32Array(frames * 2).fill(v);

// --- magnetofon z zegarem ----------------------------------------------------

test('Taśma pamięta, kiedy zabrzmiała każda ramka, mimo przerw i ciszy', () => {
  const tape = new Tape(10); // 30 s = 300 ramek
  tape.push(sound(50), 1000);
  tape.push(sound(50), 1050);
  tape.pause(1099); // stop, a dźwięk jeszcze chwilę cichnie
  tape.resume(5000);
  tape.push(sound(20), 5000);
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
  assert.equal(take.pcm.length, 300);
});

test('Taśma po przepełnieniu gubi najstarsze ramki razem z ich zegarem', () => {
  const tape = new Tape(10);
  for (let i = 0; i < 9; i++) {
    if (i === 4) tape.pause(1200), tape.resume(1900);
    tape.push(sound(50), 1000 + 50 * i + (i > 3 ? 700 : 0));
  }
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
  assert.equal(take.pcm[0], 8192);
  assert.equal(take.frameAt(19), 19);
});

// --- nagranie dowolnej długości ---------------------------------------------------

test('Nagranie rośnie bez limitu, a przerwy po zatrzymaniu z niego wypadają', () => {
  const rec = new Recording(10);
  rec.push(sound(40, 0), 0); // czeka na pierwszy dźwięk
  for (let i = 0; i < 20; i++) rec.push(sound(50, 0.5), 1000 + 50 * i);
  rec.pause(2000);
  for (let i = 0; i < 9; i++) rec.push(sound(50, 0), 2000 + 50 * i); // Safari po stopie przysyła ciszę, a Chrome nic
  rec.resume(9000);
  rec.push(sound(50, 0.25), 9000);
  rec.push(sound(50, 0), 9050); // cisza na końcu przepada
  const take = rec.take();
  assert.equal(take.length, 1050);
  assert.equal(take.exact, true);
  assert.equal(take.frameAt(0), 1000);
  assert.equal(take.frameAt(999), 1999);
  assert.equal(take.frameAt(1000), 9000);
  assert.equal(take.pcm[0], 16384);
  assert.equal(take.pcm.at(-1), 8192);
  assert.equal(rec.oldest, 1000);
});

test('Cisza w trakcie grania zostaje w rytmie, także gdy przeglądarka nic wtedy nie przysyła', () => {
  for (const silent of [false, true]) {
    const rec = new Recording(10);
    rec.push(sound(50), 1000);
    if (silent) rec.push(sound(80, 0), 1050); // wszystkie rzędy wyłączone, muzyka idzie dalej
    rec.push(sound(50), 1130);
    rec.pause(1175);
    rec.resume(3000);
    rec.push(sound(20), 3040); // po starcie rzędy były jeszcze wyłączone
    const take = rec.take();
    assert.equal(take.length, 50 + 80 + 50 + 40 + 20);
    assert.deepEqual([0, 60, 130, 179, 180, 220].map(take.frameAt), [1000, 1060, 1130, 1179, 3000, 3040]);
    assert.equal(take.pcm[2 * 100], 0);
    assert.equal(take.pcm[2 * 130], 16384);
  }
});

test('Nagranie kończy się dokładnie tam, gdzie ktoś je zatrzymał', () => {
  const rec = new Recording(10);
  rec.push(sound(100), 500);
  rec.pause(600);
  rec.resume(800);
  rec.push(sound(100), 800);
  assert.equal(rec.take(850).length, 150);
  assert.equal(rec.take(5000).length, 200);
  assert.equal(new Recording(10).take().length, 0);
});

test('Nagranie samo daje znać, że jest już za długie, i robi to raz', () => {
  let calls = 0;
  const rec = new Recording(10, 6, () => calls++);
  rec.push(sound(50), 0);
  assert.equal(calls, 0);
  rec.push(sound(50), 50);
  rec.push(sound(50), 100); // ostatnie porcje są jeszcze w drodze
  assert.equal(calls, 1);
});

test('Plik WAV ma dobrą długość, głośność i miękkie końce', async () => {
  const rec = new Recording(1000);
  rec.push(sound(2000, 0.25), 0);
  const take = rec.take();
  assert.ok(Math.abs(boost(take) - 3.56) < 0.01);
  const bytes = await wavOf(take, { from: 500, to: 1500, gain: 2 }).arrayBuffer();
  assert.equal(bytes.byteLength, 44 + 4 * 1000);
  const view = new DataView(bytes);
  assert.equal(view.getUint32(24, true), 1000);
  const pcm = new Int16Array(bytes, 44);
  assert.equal(pcm[0], 0);
  assert.equal(pcm[1000], 16384);
  assert.equal(pcm.at(-1), 0);
});

test('Kształt nagrania pokazuje, gdzie było głośno', () => {
  const rec = new Recording(100);
  rec.push(sound(100, 0.1), 0);
  rec.push(sound(100, 0.8), 100);
  const bars = outline(rec.take(), 4);
  assert.equal(bars.length, 4);
  assert.equal(bars[3], 1);
  assert.ok(bars[0] < 0.3 && bars[0] > 0);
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

test('Dziennik: pad zagrany przed zaplanowaną zmianą odwołuje ją tylko w swoim rzędzie', () => {
  const log = new Dziennik();
  const about = { scene, started: 0 };
  log.voice(1, 0, v(0, 0), about);
  log.voice(5, 1, v(3, 0), about); // zaplanowane na później
  log.voice(7, 0, v(4, 0), about);
  log.voice(4, 0, v(2, 0), about); // a ktoś w międzyczasie zagrał pad
  log.effect(4.5, { time: null, lift: 4.5 });
  assert.deepEqual(log.at(4.2).voices.map((x) => x?.c), [2]);
  assert.deepEqual(log.at(5).voices.map((x) => x?.c), [2, 3]);
  assert.deepEqual(log.at(7).voices.map((x) => x?.c), [2, 3]);
  assert.equal(log.at(4.2).fx ?? null, null);
  assert.equal(log.at(6).fx.lift, 4.5);
  assert.deepEqual(log.list.map((x) => x.t), [1, 4, 4.5, 5, 7]);
  log.voice(4, 0, null, about); // i zaraz wyłączył rząd
  assert.deepEqual(log.at(5).voices, [null, { ...v(3, 0), since: 5 }]);
  assert.equal(log.at(4).playing, false);
  assert.equal(log.at(5).playing, true);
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

test('Obraz dostaje miejsce w dźwięku, takt i efekt, który słychać', () => {
  const eight = { ...scene, rows: [{}, {}, {}] };
  const look = { env: [1], hits: [] };
  const state = { scene: eight, started: 1, voices: [null, { ...v(2, 1), look, since: 1 }], fx: null };
  const now = hearing(state, 7);
  assert.equal(now.beat, 6);
  assert.deepEqual(now.rows.map(Boolean), [false, true, false]);
  assert.equal(now.rows[1].pos, 0.75);
  assert.equal(now.rows[1].env, look.env);
  assert.deepEqual([now.speed, now.turn, now.kick, now.lift], [1, 1, 0, false]);
  const back = { ...state, fx: { time: hold('back', 5, { started: 1, beat: 1 }), lift: 6 } };
  assert.equal(hearing(back, 5.5).rows[1].pos, 3.5 / 8);
  assert.equal(hearing(back, 5.5).turn, -1);
  assert.equal(hearing(back, 5.5).lift, false);
  assert.equal(hearing(back, 6.5).lift, true);
  const tape = { ...state, fx: { time: hold('tape', 5, { started: 1, beat: 0.5 }), lift: null } };
  assert.equal(hearing(tape, 5.5).speed, 0.5);
  assert.equal(hearing(tape, 5.5).rows[1].power, 0.5);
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

test('Puszczony Odlot nie wraca z padem, który był już zaplanowany', () => {
  const log = new Dziennik();
  const held = () => ({ time: null, lift: 2 }); // za każdym razem nowy obiekt
  log.voice(1, 0, v(2, 1), { scene, started: 1 });
  log.effect(2, held());
  log.voice(3.08, 0, v(1, 1), { scene, started: 1, fx: held() }); // Auto planuje na zapas
  log.effect(3.04, null);
  assert.equal(log.at(3.05).fx, null);
  assert.equal(log.at(4).fx, null);
  assert.equal(log.at(4).voices[0].c, 1);
});

test('Wideo nie bierze z dziennika tego, co zagrało już po jego końcu', () => {
  const list = [{ t: 1 }, { t: 5 }, { t: 9 }];
  assert.deepEqual(since(list, 3, 9), [{ t: 1 }, { t: 5 }]);
  assert.deepEqual(since(list, 3), list);
  assert.deepEqual(since([{ t: 9 }], 3, 5), [{ t: 9 }], 'coś zawsze zostaje');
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

test('Nagranie zostaje całe, także gdy muzyka gra dalej', () => {
  const { take, log } = played({ seconds: 11, start: 2.56 });
  assert.deepEqual(trim({ ...take, exact: true }, log), { from: 60, to: 11000 });
  const short = played({ seconds: 1.2, start: 2.5 });
  assert.deepEqual(trim({ ...short.take, exact: true }, short.log), { from: 0, to: 1200 });
});

test('Za krótkiego grania nie skracamy do zera', () => {
  const { take, log } = played({ seconds: 5, start: 2.5 });
  assert.deepEqual(trim(take, log), { from: 0, to: 4000 });
  const short = played({ seconds: 3.5, start: 2.5 });
  assert.deepEqual(trim(short.take, short.log), { from: 0, to: 3500 });
});

// --- kadr ------------------------------------------------------------------------

const inside = (box, { w, h }) => box.x >= 20 && box.y >= 20 && box.x + box.w <= w - 20 && box.y + box.h <= h - 20;
const below = (a, b) => b.y >= a.y + a.h + 5;

test('Pady, tytuły i efekty mieszczą się w obu kadrach i na siebie nie nachodzą', () => {
  assert.equal(FPS, 30);
  const sets = [];
  for (let rows = 1; rows <= 6; rows++) sets.push([{ rows, cols: 5 }], [{ rows, cols: 2 }], [{ rows, cols: 5 }, { rows: 7 - rows, cols: 5 }]);
  sets.push([{ rows: 6, cols: 5 }, { rows: 6, cols: 4 }]);
  for (const format of ['tall', 'wide'])
    for (const groups of sets)
      for (const keys of [false, true]) {
        const box = layout(format, groups, keys);
        const name = `${format} ${JSON.stringify(groups)} ${keys}`;
        assert.equal(box.songs.length, groups.length);
        assert.equal(box.effects.length, keys ? 4 : 0);
        box.songs.forEach(({ title, rows }, i) => {
          assert.equal(rows.length, groups[i].rows);
          assert.ok(inside(title, FORMATS[format]), name);
          assert.ok(below(title, rows[0].tile), name);
          rows.forEach(({ tile, pads }, r) => {
            assert.equal(pads.length, groups[i].cols);
            for (const pad of [tile, ...pads]) assert.ok(inside(pad, FORMATS[format]) && pad.h >= 28 && pad.w >= 44, name);
            if (r) assert.ok(below(rows[r - 1].tile, tile), name);
            for (const key of box.effects) assert.ok(below(tile, key), name);
          });
        });
        for (const key of box.effects) assert.ok(inside(key, FORMATS[format]) && key.y + key.h < box.brand.y - 12, name);
        if (groups.length > 1) {
          const [one, two] = box.songs;
          if (format === 'tall') assert.ok(below(one.rows.at(-1).tile, two.title), name);
          else assert.ok(two.title.x >= one.title.x + one.title.w + 20, name);
        }
      }
});

test('W pionie nic ważnego nie wchodzi pod przyciski Instagrama', () => {
  for (const groups of [[{ rows: 5, cols: 5 }], [{ rows: 5, cols: 5 }, { rows: 5, cols: 5 }]]) {
    const { songs, effects, brand } = layout('tall', groups, true);
    assert.ok(songs[0].title.y >= 100);
    assert.ok(effects[0].y + effects[0].h <= 720);
    assert.ok(brand.y <= 770);
  }
});

test('wideo nie wie o tym, co grało przed nagraniem', () => {
  const scene = { songs: [], rows: [{}, {}, {}] };
  const before = { t: 1, scene, fx: { id: 'lift' }, voices: [{ c: 0 }, null, { c: 1 }] };
  const running = { t: 4, scene, fx: null, voices: [null, { c: 2 }, null] };
  const later = { t: 9, scene, fx: null, voices: [null, { c: 3 }, null] };
  const list = [before, running, later];
  assert.deepEqual(since(list, 6), [running, later]);
  assert.deepEqual(sounded(since(list, 6), scene), [1]);
  assert.deepEqual(since(list, 4), [running, later]);
  assert.deepEqual(since(list, 0.5), list, 'nagranie ruszyło przed pierwszym dźwiękiem');
});

test('błąd serwera mówi po ludzku, co zrobić', async () => {
  const real = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response('Internal Server Error', { status: 500 });
    await assert.rejects(send('/x', ''), { message: 'Spróbuj jeszcze raz.' });
    globalThis.fetch = async () => {
      throw TypeError('Failed to fetch');
    };
    await assert.rejects(send('/x', ''), { message: 'PACZKA nie odpowiada. Sprawdź, czy jest włączona.' });
    globalThis.fetch = async (url, { method, body }) => new Response(url + method + body);
    assert.equal(await (await send('/x', 'abc')).text(), '/xPOSTabc');
  } finally {
    globalThis.fetch = real;
  }
});
