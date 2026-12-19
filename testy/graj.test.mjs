import test from 'node:test';
import assert from 'node:assert/strict';
import {
  noteFromName, packKey, ladder, rateFor, baseNote, noteName, library, catOf, barsFromName, inKey, SYNTH_DRUMS,
} from '../web/graj-logika.js';
import { ranked, best, describe } from '../web/graj-cechy.js';
import {
  newSong, regenPart, eventsAt, locate, totalSteps, starts, patSteps, toggleOn, addNote, setNote, removeNote,
  addHit, addLane, removeLane, updSound, addSection, removeSection, spanOf, arrangement,
  defaultPlan, planBars, togglePlanRow, stepPlanBars, addPlanRow, emptySong, secBars, setSecBars, copyPat, hasPat, TYPES,
  randomPat, groove, stepSec, rowFill, setLaneHits, ROW_FILLS, spread, groupFill, addSlices,
} from '../web/graj-utwor.js';
import { trimOf, playWindow, equalMarks, onsetMarks, slicesFrom, peaks, isTrimmed } from '../web/graj-ciecie.js';

const f = (path, extra = {}) => ({ path, folder: path.split('/').slice(0, -1).join('/'), seconds: 0.5, at: 30, ...extra });

const FUNK = [
  f('Drums/Kicks/K_Kick_01.wav'), f('Drums/Kicks/K_Kick_02.wav'), f('Drums/Snares/K_Snare_01.wav'),
  f('Drums/Hi-Hats/K_HiHat_01.wav'), f('Drums/Cymbals/K_Cymbal_01.wav', { seconds: 2 }),
  f('Drums/Loops/K_Drum_Loop_2bar_01_101bpm.wav', { seconds: 4.75 }),
  f('Bass/One-Shots/K_Bass_Shot_01_A1.wav'), f('Bass/One-Shots/K_Bass_Shot_02_D#2.wav'),
  f('Bass/Loops/K_Bass_Loop_4bar_01_101bpm_D.wav', { seconds: 9.5 }),
  f('Guitar/One-Shots/K_Guitar_Shot_01_D3.wav'), f('Synths & Other/One-Shots/K_Synth_Shot_01_F3.wav'),
  f('Keys/One-Shots/K_Keys_Shot_01_A3.wav'),
  f('Vocals/Chops/K_Vocal_Chop_01_D.wav'), f('Vocals/Chops/K_Vocal_Chop_02_D.wav'),
  f('Vocals/Phrases/K_Vocal_Phrase_01_101bpm_D.wav', { seconds: 3 }),
  f('Stems/K_Drums_Stem.wav'),
];
const KEY = packKey('Dm');
const FEAT = {
  'Drums/Kicks/K_Kick_01.wav': { dur: 0.4, rms: 0.05, peak: 0.5, bright: 3000, attack: 0.03, wave: [] },
  'Drums/Kicks/K_Kick_02.wav': { dur: 0.4, rms: 0.3, peak: 0.9, bright: 120, attack: 0.002, wave: [] },
  'Bass/One-Shots/K_Bass_Shot_01_A1.wav': { dur: 0.6, rms: 0.1, peak: 0.6, bright: 200, attack: 0.01, wave: [] },
  'Bass/One-Shots/K_Bass_Shot_02_D#2.wav': { dur: 0.6, rms: 0.2, peak: 0.8, bright: 200, attack: 0.01, wave: [] },
};
const env = (files = FUNK) => {
  const lib = library(files);
  if (!lib.drums) lib.drums = SYNTH_DRUMS;
  return { lib, feat: FEAT, key: KEY, bpm: 101, packBpm: 101 };
};
const ALL = new Set(['drums', 'bass', 'vocals', 'guitar', 'keys', 'synth']);

test('nuty, tonacja, takty', () => {
  assert.equal(noteFromName('Keys/One-Shots/TP_Keys_Shot_03_A#1.wav'), 34);
  assert.equal(noteFromName('Vocals/Chops/T_Vocal_Chop_01_A#m.wav'), null);
  assert.deepEqual(packKey('A#m'), { root: 10, minor: true });
  assert.equal(noteName(34), 'A#1');
  assert.equal(barsFromName('Bass/Loops/K_Bass_Loop_4bar_01_101bpm_D.wav'), 4);
  assert.deepEqual(ladder(40, packKey('A#m')), [34, 36, 37, 39, 41, 42, 44, 46]);
  assert.equal(rateFor(46, 34), 2);
  assert.equal(baseNote('Vocals/Chops/T_Vocal_Chop_01_A#m.wav', packKey('A#m')) % 12, 10);
  assert.equal(inKey(noteFromName('x_A1.wav'), KEY), true);
  assert.equal(inKey(noteFromName('x_D#2.wav'), KEY), false);
  assert.equal(catOf('Bass/One-Shots'), 'shot');
});

test('mądry dobór: mocna ciemna stopa, nuta w tonacji przed głośniejszą spoza tonacji', () => {
  const lib = library(FUNK);
  assert.equal(ranked(lib.drums, 'kick', FEAT, KEY)[0].path, 'Drums/Kicks/K_Kick_02.wav');
  assert.equal(best(lib.bass, 'shot', FEAT, KEY).path, 'Bass/One-Shots/K_Bass_Shot_01_A1.wav');
  assert.equal(best(lib.bass, 'shot', FEAT, KEY, 1).path, 'Bass/One-Shots/K_Bass_Shot_02_D#2.wav', '„inny” bierze kolejny');
});

test('podpisy po ludzku', () => {
  const lib = library(FUNK);
  const d = describe(lib.bass[0], lib.bass, FEAT);
  assert.equal(d.title, 'Nuta A1');
  assert.match(d.sub, /z 0:30/);
  assert.equal(describe(lib.drums.find((i) => i.cat === 'loop'), lib.drums, FEAT).title, 'Pętla 2 takty');
});

test('cały utwór: części, układ, każdy instrument ma wzór dla każdej części', () => {
  const s = newSong(env(), { parts: ALL, loops: false, rev: false }, 3);
  assert.deepEqual(s.sections.map((x) => x.type), ['intro', 'zwrotka', 'refren', 'zwrotka', 'refren', 'koniec']);
  assert.deepEqual(s.parts.map((p) => p.id), ['drums', 'bass', 'vocals', 'synth', 'keys', 'guitar']);
  const intro = s.sections[0];
  assert.ok(!intro.on.includes('drums') && !intro.on.includes('bass'), 'intro bez bębnów i basu');
  assert.ok(s.sections[2].on.length === 6, 'refren: wszystko');
  for (const p of s.parts) for (const t of ['intro', 'zwrotka', 'refren', 'koniec']) {
    assert.equal(p.pat[t].hits.length, p.lanes.length);
    for (const n of p.pat[t].notes) assert.ok(n.deg >= 0 && n.deg <= 7 && n.len >= 1 && n.s < patSteps(s));
  }
  const bass = s.parts[1];
  assert.equal(bass.melody.path, 'Bass/One-Shots/K_Bass_Shot_01_A1.wav');
  assert.ok(bass.pat.zwrotka.notes.some((n) => n.len > 1), 'bas ma długie nuty');
  assert.ok(s.riser && s.riser.rev && s.riser.part === 'drums', 'przejście: odwrócony talerz bębnów');
  assert.ok(s.sections.every((x) => !x.riser), 'domyślnie wyłączone');
  assert.deepEqual(newSong(env(), { parts: ALL, loops: false, rev: false }, 3), s, 'ten sam los = ten sam utwór');
});

test('wyłączone instrumenty nie wchodzą do utworu; pętle zamiast pojedynczych uderzeń', () => {
  const s = newSong(env(), { parts: new Set(['bass', 'vocals']), loops: false, rev: false }, 1);
  assert.deepEqual(s.parts.map((p) => p.id), ['bass', 'vocals']);
  const l = newSong(env(), { parts: new Set(['drums', 'bass']), loops: true, rev: false }, 1);
  const dr = l.parts[0];
  const loopLane = dr.lanes.findIndex((x) => x.cat === 'loop');
  assert.deepEqual(dr.pat.refren.hits[loopLane], [{ s: 0, len: 32 }], 'pętla 2-taktowa przez cały wzór');
  assert.ok(dr.pat.refren.hits.every((h, j) => j === loopLane || h.length === 0));
});

test('tryb odwrócony: wokal i talerz grają od tyłu', () => {
  const s = newSong(env(), { parts: ALL, loops: false, rev: true }, 1);
  const voc = s.parts.find((p) => p.id === 'vocals');
  assert.equal(voc.melody.rev, true);
  assert.ok(voc.lanes.every((l) => l.rev));
});

test('oś czasu i zdarzenia', () => {
  const s = newSong(env(), { parts: ALL, loops: false, rev: false }, 3);
  const ps = patSteps(s);
  assert.equal(totalSteps(s), (1 + 2 + 2 + 2 + 2 + 1) * ps);
  assert.deepEqual(starts(s).slice(0, 3), [0, ps, 3 * ps]);
  assert.deepEqual(locate(s, ps + ps + 5), { si: 1, ps: 5 }, 'drugi obieg zwrotki');
  const intro = eventsAt(s, 0, 0);
  assert.ok(intro.every((e) => s.sections[0].on.includes(s.parts[e.pi].id)));
  const off = toggleOn(s, 2, 'bass');
  assert.ok(eventsAt(off, 2, 0).every((e) => s.parts[e.pi].id !== 'bass'));
  assert.ok(eventsAt(s, 2, 0).some((e) => s.parts[e.pi].id === 'bass'));
});

test('edycja: nuty z długością, ścieżki, dźwięki, części utworu — bez ruszania starego', () => {
  const s = newSong(env(), { parts: ALL, loops: false, rev: false }, 3);
  const t = addNote(s, 1, 'zwrotka', { s: 5, deg: 2, len: 6 });
  assert.equal(t.parts[1].pat.zwrotka.notes.length, s.parts[1].pat.zwrotka.notes.length + 1);
  const i = t.parts[1].pat.zwrotka.notes.length - 1;
  assert.equal(setNote(t, 1, 'zwrotka', i, { len: 9 }).parts[1].pat.zwrotka.notes[i].len, 9);
  assert.equal(removeNote(t, 1, 'zwrotka', i).parts[1].pat.zwrotka.notes.length, s.parts[1].pat.zwrotka.notes.length);
  assert.equal(t.parts[0], s.parts[0]);
  const lane = addLane(s, 2, library(FUNK).vocals[1]);
  assert.equal(lane.parts[2].lanes.length, s.parts[2].lanes.length + 1);
  assert.ok(Object.values(lane.parts[2].pat).every((pt) => pt.hits.length === lane.parts[2].lanes.length));
  const h = addHit(lane, 2, 'refren', lane.parts[2].lanes.length - 1, { s: 3, len: 1 });
  assert.equal(removeLane(h, 2, lane.parts[2].lanes.length - 1).parts[2].lanes.length, s.parts[2].lanes.length);
  const rv = updSound(s, 1, 'melody', (x) => ({ ...x, rev: true, pitch: -12 }));
  assert.equal(rv.parts[1].melody.rev, true);
  assert.equal(s.parts[1].melody.rev, false);
  assert.equal(addSection(s, 'refren', 5).sections.length, 7);
  assert.equal(removeSection(s, 0).sections[0].type, 'zwrotka');
});

test('„inny” zmienia jeden instrument, reszta zostaje', () => {
  const s = newSong(env(), { parts: ALL, loops: false, rev: false }, 3);
  const t = regenPart(s, env(), 1, 3);
  assert.notEqual(t.parts[1].melody.path, s.parts[1].melody.path);
  assert.equal(t.parts[1].alt, 1);
  assert.equal(t.parts[0], s.parts[0]);
});

test('długość dźwięku w krokach i układ bez melodii', () => {
  assert.equal(spanOf({ cat: 'loop', bars: 2 }, 100), 32);
  assert.equal(spanOf({ cat: 'phrase', seconds: 1.5 }, 100), 10);
  assert.deepEqual(arrangement(['drums', 'vocals'])[0].on, ['vocals']);
});

test('plan części: które i ile taktów, wchodzi do utworu', () => {
  let plan = defaultPlan();
  assert.equal(planBars(plan), 20);
  plan = togglePlanRow(plan, 0); // bez intro
  plan = stepPlanBars(plan, 1, +1); // zwrotka 8 taktów
  plan = stepPlanBars(stepPlanBars(plan, 5, -1), 5, -1); // koniec 2 → 1 → 1 (dolna granica)
  plan = stepPlanBars(plan, 5, -1);
  plan = addPlanRow(plan, 'refren'); // przed końcem
  assert.deepEqual(plan.map((r) => r.type).slice(-2), ['refren', 'koniec']);
  assert.equal(defaultPlan()[0].on, true, 'stary plan nietknięty');
  const s = newSong(env(), { parts: new Set(['drums', 'bass', 'guitar']), plan }, 3);
  assert.deepEqual(s.sections.map((x) => x.type), ['zwrotka', 'refren', 'zwrotka', 'refren', 'refren', 'koniec']);
  assert.equal(secBars(s, s.sections[0]), 8);
  assert.equal(secBars(s, s.sections[5]), 1);
  assert.equal(totalSteps(s), (8 + 4 + 4 + 4 + 4 + 1) * 16);
  // część o 1 takcie gra pierwszą połowę wzoru, a potem zaczyna się następna
  const st = starts(s);
  assert.deepEqual(locate(s, st[5] + 15), { si: 5, ps: 15 });
  const none = newSong(env(), { parts: new Set(['drums']), plan: plan.map((r) => ({ ...r, on: false })) }, 1);
  assert.equal(none.sections.length, 1, 'nic nie zaznaczone: jedna zwrotka');
});

test('sam robię: dobre dźwięki, zero nut, wszystko włączone; długość części i kopiowanie wzoru', () => {
  const plan = defaultPlan();
  const s = emptySong(env(), { parts: new Set(['drums', 'bass', 'guitar']), plan });
  assert.equal(s.sections.length, 6);
  assert.ok(s.parts.every((p) => TYPES.every((t) => !hasPat(p.pat[t]))), 'pusto');
  assert.ok(s.sections.every((x) => x.on.length === s.parts.length && !x.riser));
  assert.ok(s.parts[0].lanes.length >= 3, 'bębny mają stopę, werbel, hi-hat');
  assert.ok(s.parts[1].melody, 'bas ma czym grać');
  const d = addHit(s, 0, 'zwrotka', 0, { s: 0, len: 1 });
  const c = copyPat(d, 0, 'zwrotka', 'refren');
  assert.deepEqual(c.parts[0].pat.refren, d.parts[0].pat.zwrotka);
  assert.ok(!hasPat(d.parts[0].pat.refren), 'kopia nie rusza starego');
  const l = setSecBars(c, 1, 8);
  assert.equal(secBars(l, l.sections[1]), 8);
  assert.equal(secBars(c, c.sections[1]), 4);
});

test('losuj nuty: nowy wzór jednej części, te same dźwięki, reszta nietknięta', () => {
  const s = newSong(env(), { parts: ALL, plan: defaultPlan() }, 4);
  const di = s.parts.findIndex((p) => p.id === 'drums');
  const seen = new Set();
  for (let k = 1; k <= 6; k++) seen.add(JSON.stringify(randomPat(s, env(), di, 'zwrotka', k).parts[di].pat.zwrotka));
  assert.ok(seen.size >= 4, 'losowania się różnią');
  const r = randomPat(s, env(), di, 'zwrotka', 9);
  assert.deepEqual(r.parts[di].lanes.slice(0, s.parts[di].lanes.length), s.parts[di].lanes, 'stare dźwięki zostają, najwyżej dochodzą nowe');
  assert.deepEqual(r.parts[di].pat.refren.hits.slice(0, s.parts[di].lanes.length), s.parts[di].pat.refren.hits, 'inne części nietknięte');
  assert.ok(r.parts[di].pat.zwrotka.hits.every((h) => h.every((x) => x.s >= 0 && x.s < 32)));
  const bi = s.parts.findIndex((p) => p.id === 'bass');
  const b = randomPat(s, env(), bi, 'refren', 3).parts[bi].pat.refren.notes;
  assert.ok(b.length > 0 && b.every((n) => n.deg >= 0 && n.deg <= 7));
});

test('swing przesuwa co drugą szesnastkę, „jak człowiek” lekko rozrzuca', () => {
  const s = { bpm: 120 };
  const sd = stepSec(120);
  assert.deepEqual(groove({ ...s, swing: 0 }, 1), { dt: 0, gain: 1 });
  assert.equal(groove({ ...s, swing: 1 }, 0).dt, 0);
  assert.ok(Math.abs(groove({ ...s, swing: 0.66 }, 3).dt - 0.33 * sd) < 1e-9, 'triola');
  const h = groove({ ...s, human: 1 }, 0, () => 1);
  assert.ok(h.dt > 0 && h.dt <= 0.012 && h.gain < 1 && h.gain >= 0.75);
});

test('gotowe wzory jednego dźwięku: 1/4, 1/8, 1/16, pomiędzy, 2 i 4, losowanie z gęstością', () => {
  const st = (id, r) => rowFill(id, 32, r).map((x) => x.s);
  assert.deepEqual(st('q'), [0, 4, 8, 12, 16, 20, 24, 28]);
  assert.equal(st('e').length, 16);
  assert.equal(st('s').length, 32);
  assert.deepEqual(st('off').slice(0, 3), [2, 6, 10]);
  assert.deepEqual(st('bb'), [4, 12, 20, 28]);
  let k = 0;
  const rnd = () => ((k = (k * 9301 + 49297) % 233280) / 233280);
  const avg = (id) => { let n = 0; for (let i = 0; i < 50; i++) n += st(id, rnd).length; return n / 50; };
  assert.ok(avg('r1') < avg('r2') && avg('r2') < avg('r3'), 'gęściej = więcej uderzeń');
  assert.deepEqual(rowFill('loop', 32, Math.random, 16).map((x) => x.s), [0, 16]);
  assert.deepEqual(rowFill('once', 32, Math.random, 40), [{ s: 0, len: 32 }]);
  const s = newSong(env(), { parts: ALL, plan: defaultPlan() }, 2);
  const n = setLaneHits(s, 0, 'zwrotka', 2, rowFill('s', 32));
  assert.equal(n.parts[0].pat.zwrotka.hits[2].length, 32);
  assert.deepEqual(n.parts[0].pat.zwrotka.hits[0], s.parts[0].pat.zwrotka.hits[0], 'inne rzędy bez zmian');
  assert.notEqual(n.parts[0].pat.zwrotka.hits[2].length, s.parts[0].pat.zwrotka.hits[2].length);
});

test('losowanie grupy: uderzenia rozłożone na różne dźwięki, nowe dokładane same', () => {
  const HATS = [...FUNK, f('Drums/Hi-Hats/K_HiHat_02.wav'), f('Drums/Hi-Hats/K_HiHat_03.wav'), f('Drums/Hi-Hats/K_HiHat_04.wav')];
  const e = env(HATS);
  const s = newSong(e, { parts: ALL, plan: defaultPlan() }, 2);
  const di = s.parts.findIndex((p) => p.id === 'drums');
  let k = 7;
  const rnd = () => ((k = (k * 9301 + 49297) % 233280) / 233280);
  const n = groupFill(s, e, di, 'zwrotka', 'hat', 's', 3, 32, rnd);
  const p = n.parts[di];
  const hatLanes = p.lanes.map((l, j) => [l, j]).filter(([l]) => l.cat === 'hat');
  const used = hatLanes.filter(([, j]) => p.pat.zwrotka.hits[j].length);
  assert.equal(used.length, 3, 'trzy różne hi-haty grają');
  const all = used.flatMap(([, j]) => p.pat.zwrotka.hits[j].map((x) => x.s)).sort((a, b) => a - b);
  assert.deepEqual(all, Array.from({ length: 32 }, (_, i) => i), 'co 1/16, każdy krok raz');
  assert.deepEqual(p.pat.refren.hits.slice(0, s.parts[di].lanes.length), s.parts[di].pat.refren.hits, 'inne części bez zmian');
  const c = groupFill(n, e, di, 'zwrotka', 'hat', 'clear', 3, 32);
  assert.ok(c.parts[di].lanes.every((l, j) => l.cat !== 'hat' || !c.parts[di].pat.zwrotka.hits[j].length));
  const r = randomPat(s, e, di, 'zwrotka', 5).parts[di];
  assert.ok(r.lanes.filter((l, j) => l.cat === 'kick' && r.pat.zwrotka.hits[j].length).length >= 1);
});

test('obróbka: przycięcie, wyciszenia i barwa jako ułamki bufora', () => {
  assert.deepEqual(trimOf({}), { a: 0, b: 1 });
  const w = playWindow({ start: 0.25, end: 0.75, fadeIn: 0.01, fadeOut: 0.2, tone: -2 }, 2);
  assert.equal(w.from, 0.5); assert.equal(w.len, 1); assert.equal(w.tone, -1);
  assert.ok(!isTrimmed({ start: 0, end: 1 })); assert.ok(isTrimmed({ fadeOut: 0.1 }));
  assert.deepEqual(trimOf({ start: 0.9, end: 0.2 }).a, 0.9, 'koniec nigdy przed początkiem');
  assert.ok(trimOf({ start: 0.9, end: 0.2 }).b > 0.9);
});

test('cięcie: po uderzeniach znajduje 4 uderzenia, równo dzieli na n', () => {
  const sr = 22050; const data = new Float32Array(sr * 2);
  const hitsAt = [0.1, 0.6, 1.1, 1.6];
  for (const t of hitsAt) for (let i = 0; i < 2000; i++) data[Math.floor(t * sr) + i] = Math.sin(i * 0.3) * Math.exp(-i / 400);
  const m = onsetMarks(data, sr, 0, 1, 16);
  assert.equal(m[0], 0); assert.equal(m[m.length - 1], 1);
  const found = m.slice(1, -1).map((x) => x * 2);
  assert.ok(found.length >= 3 && found.length <= 4, `znalazło ${found.length}`);
  for (const t of found) assert.ok(hitsAt.some((h) => Math.abs(h - t) < 0.03), `cięcie ${t.toFixed(3)} przy uderzeniu`);
  assert.deepEqual(equalMarks(0, 1, 4), [0, 0.25, 0.5, 0.75, 1]);
  assert.equal(slicesFrom([0, 0.5, 0.5, 1]).length, 2);
  assert.equal(peaks(data, 10).length, 10);
});

test('kawałki jako dźwięki: nowe ścieżki, ułożone po kolei na siatce', () => {
  const s = newSong(env(), { parts: ALL, plan: defaultPlan() }, 2);
  const di = s.parts.findIndex((p) => p.id === 'drums');
  const base = s.parts[di].lanes[0];
  const n0 = s.parts[di].lanes.length;
  const sd = stepSec(s.packBpm);
  const dur = 16 * sd; // kawałek trwa 16 kroków w tempie paczki
  const out = addSlices(s, di, 'zwrotka', base, equalMarks(0, 1, 4), { place: true, dur, lane: 0 });
  const p = out.parts[di];
  assert.equal(p.lanes.length, n0 + 4);
  assert.deepEqual(p.lanes.slice(n0).map((l) => [l.slice, l.cat, l.start, l.end]), [[1, 'slice', 0, 0.25], [2, 'slice', 0.25, 0.5], [3, 'slice', 0.5, 0.75], [4, 'slice', 0.75, 1]]);
  assert.deepEqual(p.lanes.slice(n0).map((_, k) => p.pat.zwrotka.hits[n0 + k][0].s), [0, 4, 8, 12]);
  assert.equal(p.pat.zwrotka.hits[0].length, 0, 'oryginał milknie');
  assert.deepEqual(p.pat.refren.hits[0], s.parts[di].pat.refren.hits[0], 'inne części bez zmian');
  const ev = eventsAt(out, out.sections.findIndex((x) => x.type === 'zwrotka'), 4).filter((e) => e.sound.slice === 2);
  assert.equal(ev.length, 1, 'kawałek 2 gra na kroku 4');
});
