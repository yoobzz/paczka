// GRAJ: cały utwór. Części utworu (intro, zwrotka, refren, koniec) × instrumenty.
// Każdy instrument ma melodię (nuty z długością) i ścieżki (bębny, pętle, frazy),
// osobny wzór dla każdego rodzaju części utworu. Wszystko bez mutacji.

import { STEPS_BAR, DRUM_CATS, isPitched, rng32, pick } from './graj-logika.js';
import { best, ranked } from './graj-cechy.js';

export const SECTION = {
  intro: { name: 'INTRO' },
  zwrotka: { name: 'ZWROTKA' },
  refren: { name: 'REFREN' },
  koniec: { name: 'KONIEC' },
};
export const TYPES = Object.keys(SECTION);

// Własne części utworu: song.custom = { w1: 'zwrotka' } (rodzaj, z którego losować nuty),
// song.names = { typ: 'NAZWA' } (nazwy nadane przez użytkownika, też wbudowanym).
export const baseType = (song, type) => (SECTION[type] ? type : (song.custom && song.custom[type]) || 'zwrotka');
export const secName = (song, type) => (song.names && song.names[type]) || (SECTION[type] ? SECTION[type].name : type.toUpperCase());
export const typesOf = (song) => [...TYPES, ...Object.keys(song.custom || {})];
export const FX = ['brak', 'pogłos', 'echo', 'filtr'];

const PROG = {
  minor: { intro: [0, 5], zwrotka: [0, 3], refren: [5, 4], koniec: [0, 0] },
  major: { intro: [0, 4], zwrotka: [0, 3], refren: [5, 4], koniec: [0, 0] },
};
const chordTones = (c) => [c, (c + 2) % 7, (c + 4) % 7];

export const patSteps = (song) => song.bars * STEPS_BAR;
export const stepSec = (bpm) => 60 / bpm / 4;

// Ile kroków brzmi dźwięk (pętla: jej takty, reszta: jej długość).
export function spanOf(sound, bpm) {
  if (sound.cat === 'loop') return sound.bars * STEPS_BAR;
  return Math.max(1, Math.ceil((sound.seconds || 0.2) / stepSec(bpm)));
}

const mkSound = (item, extra = {}) => ({ ...item, rev: false, pitch: 0, vol: 1, ...extra });
const emptyPat = (lanes) => ({ notes: [], hits: lanes.map(() => []) });

// --- dobór dźwięków -------------------------------------------------------

// Najlepsze dźwięki instrumentu; `alt` przesuwa wybór („inny”).
export function chooseSounds(id, items, feat, key, opts, alt = 0) {
  const has = (cat) => items.some((i) => i.cat === cat);
  const loop = opts.loops && has('loop') ? mkSound(best(items, 'loop', feat, key, alt)) : null;
  if (id === 'drums') {
    const cats = DRUM_CATS.filter((c) => c !== 'tom' && has(c));
    const lanes = cats.map((c) => mkSound(best(items, c, feat, key, alt), c === 'cymbal' && opts.rev ? { rev: true } : {}));
    return { melody: null, lanes: loop ? [...lanes, loop] : lanes };
  }
  const melCat = id === 'vocals' ? 'chop' : 'shot';
  const melItem = has(melCat) ? best(items, melCat, feat, key, alt) : null;
  const melody = melItem ? mkSound(melItem, opts.rev && id === 'vocals' && alt % 2 === 0 ? { rev: true } : {}) : null;
  const lanes = [];
  if (id === 'vocals' && has('phrase')) lanes.push(mkSound(best(items, 'phrase', feat, key, alt), opts.rev ? { rev: true } : {}));
  if (loop) lanes.push(loop);
  return { melody, lanes };
}

// --- wzory ----------------------------------------------------------------

const KICK = {
  zwrotka: [[0, 8], [0, 10], [0, 7, 10]],
  refren: [[0, 6, 8], [0, 3, 8, 11], [0, 8, 10, 14]],
  intro: [[]],
  koniec: [[0]],
};
const HAT = {
  zwrotka: [[0, 4, 8, 12], [2, 6, 10, 14], [0, 2, 4, 6, 8, 10, 12, 14]],
  refren: [[0, 2, 4, 6, 8, 10, 12, 14], [0, 2, 3, 4, 6, 8, 10, 11, 12, 14]],
  intro: [[0, 4, 8, 12]],
  koniec: [[]],
};
const BASS = {
  zwrotka: [[[0, 6], [8, 4], [12, 2]], [[0, 7], [10, 4]], [[0, 3], [6, 2], [8, 6]]],
  refren: [[[0, 3], [3, 3], [6, 2], [8, 3], [11, 3], [14, 2]], [[0, 2], [2, 2], [6, 2], [8, 4], [12, 4]]],
  intro: [[[0, 16]]],
  koniec: [[[0, 16]]],
};
const LEAD = [[[0, 2], [3, 1], [4, 2], [8, 3], [12, 2]], [[0, 3], [4, 2], [6, 2], [10, 4]], [[2, 2], [6, 2], [8, 2], [11, 3], [14, 2]]];
const CHOP = { zwrotka: [[2, 10], [6, 14]], refren: [[2, 6, 10, 14], [3, 7, 11, 15]], intro: [[]], koniec: [[2]] };

// Takt wzoru powtórzony na każdy takt części.
const everyBar = (bars, fn) => Array.from({ length: bars }, (_, b) => fn(b, b * STEPS_BAR)).flat();

function drumPattern(part, type, bars, r) {
  const kick = pick(r, KICK[type]);
  const hat = pick(r, HAT[type]);
  const seen = new Set();
  const hits = part.lanes.map((snd) => {
    if (snd.cat === 'loop' || seen.has(snd.cat)) return [];
    seen.add(snd.cat);
    if (snd.cat === 'kick') return everyBar(bars, (_, o) => kick.map((s) => ({ s: o + s, len: 1 })));
    if (snd.cat === 'hat') return everyBar(bars, (_, o) => hat.map((s) => ({ s: o + s, len: 1 })));
    if (snd.cat === 'snare') {
      if (type === 'intro' || type === 'koniec') return [];
      return everyBar(bars, (b, o) => {
        const fill = type === 'refren' && b === bars - 1 && r() < 0.6 ? [13, 14, 15] : [];
        return [4, 12, ...fill].map((s) => ({ s: o + s, len: 1 }));
      });
    }
    if (snd.cat === 'cymbal') {
      if (snd.rev) return []; // odwrócony talerz gra jako przejście przed refrenem
      return type === 'refren' || type === 'koniec' ? [{ s: 0, len: 1 }] : [];
    }
    return [];
  });
  return { notes: [], hits };
}

function loopOnly(part, steps, bpm) {
  const hits = part.lanes.map((snd) => {
    if (snd.cat !== 'loop') return [];
    const span = Math.min(spanOf(snd, bpm), steps);
    const out = [];
    for (let s = 0; s < steps; s += span) out.push({ s, len: span });
    return out;
  });
  return { notes: [], hits };
}

function melodyPattern(part, role, type, bars, prog, r, bpm) {
  const steps = bars * STEPS_BAR;
  const chord = (b) => prog[b % prog.length];
  let notes = [];
  if (role === 'bass') {
    const rhythm = pick(r, BASS[type]);
    notes = everyBar(bars, (b, o) => rhythm.map(([s, len], k) => ({
      s: o + s, len, deg: k > 0 && type === 'refren' && r() < 0.25 ? (chord(b) + 4) % 7 : chord(b),
    })));
  } else if (role === 'pad') {
    notes = everyBar(bars, (b, o) => [{ s: o, len: 16, deg: chord(b) }, { s: o, len: 16, deg: (chord(b) + 2) % 7 }]);
  } else if (role === 'lead') {
    if (type === 'zwrotka') {
      notes = everyBar(bars, (b, o) => [{ s: o, len: 4, deg: chord(b) }, { s: o + 8, len: 4, deg: (chord(b) + 4) % 7 }]);
    } else {
      const rhythm = pick(r, LEAD);
      notes = everyBar(bars, (b, o) => rhythm.map(([s, len], k) => ({
        s: o + s, len, deg: k === 0 ? chord(b) : pick(r, chordTones(chord(b))),
      })));
    }
  } else if (role === 'vocals') {
    const hitsAt = pick(r, CHOP[type]);
    notes = everyBar(bars, (b, o) => hitsAt.map((s) => ({ s: o + s, len: 2, deg: pick(r, chordTones(chord(b))) })));
  }
  if (!part.melody) notes = [];
  const hits = part.lanes.map((snd) => {
    if (snd.cat === 'phrase' && (type === 'refren' || type === 'koniec')) {
      return [{ s: 0, len: Math.min(spanOf(snd, bpm), steps) }];
    }
    return [];
  });
  return { notes: notes.filter((n) => n.s < steps), hits };
}

function roleOf(id, melodic) {
  if (id === 'drums' || id === 'bass' || id === 'vocals') return id;
  return melodic[0] === id ? 'lead' : 'pad';
}

// Wzory instrumentu dla wszystkich rodzajów części utworu.
export function patternsFor(part, role, key, bars, opts, seed, bpm) {
  const progs = PROG[key.minor ? 'minor' : 'major'];
  const pat = {};
  TYPES.forEach((type, k) => {
    const r = rng32(seed * 31 + k * 7 + 1);
    const steps = bars * STEPS_BAR;
    const useLoop = opts.loops && part.lanes.some((l) => l.cat === 'loop');
    if (useLoop) pat[type] = loopOnly(part, steps, bpm);
    else if (role === 'drums') pat[type] = drumPattern(part, type, bars, r);
    else pat[type] = melodyPattern(part, role, type, bars, progs[type], r, bpm);
  });
  return pat;
}

// --- układ utworu -----------------------------------------------------------

const MELODIC = ['synth', 'keys', 'guitar'];

// Długości części w taktach do wyboru. Wzór ma 2 takty; część o 1 takcie gra jego połowę.
export const BAR_CHOICES = [1, 2, 4, 8, 16];

// Plan utworu: które części i ile taktów każda (ekran startowy).
export function defaultPlan() {
  return [
    { type: 'intro', bars: 2, on: true },
    { type: 'zwrotka', bars: 4, on: true },
    { type: 'refren', bars: 4, on: true },
    { type: 'zwrotka', bars: 4, on: true },
    { type: 'refren', bars: 4, on: true },
    { type: 'koniec', bars: 2, on: true },
  ];
}
export const planBars = (plan) => plan.filter((r) => r.on).reduce((a, r) => a + r.bars, 0);
export const togglePlanRow = (plan, i) => plan.map((r, k) => (k === i ? { ...r, on: !r.on } : r));
export function stepPlanBars(plan, i, dir) {
  return plan.map((r, k) => {
    if (k !== i) return r;
    const at = BAR_CHOICES.indexOf(r.bars);
    const next = BAR_CHOICES[Math.max(0, Math.min(BAR_CHOICES.length - 1, (at < 0 ? 2 : at) + dir))];
    return { ...r, bars: next };
  });
}
// Nowa część wchodzi przed „koniec” (jeśli jest), inaczej na koniec.
export function addPlanRow(plan, type) {
  const like = plan.find((r) => r.type === type);
  const row = { type, bars: like ? like.bars : 4, on: true };
  const end = plan.map((r) => r.type).lastIndexOf('koniec');
  const at = end < 0 ? plan.length : end;
  return [...plan.slice(0, at), row, ...plan.slice(at)];
}

const MELODIC_IDS = MELODIC;

// Które instrumenty grają w danym rodzaju części (w „zrób za mnie”).
export function onFor(type, ids) {
  const has = (id) => ids.includes(id);
  const melodic = MELODIC_IDS.filter(has);
  const pads = melodic.slice(1);
  const pick1 = (list) => {
    const l = list.filter(has);
    return l.length ? l : ids;
  };
  if (type === 'intro') return pick1(melodic.length ? melodic : ['vocals']);
  if (type === 'zwrotka') return pick1(['drums', 'bass', 'vocals', ...(pads.length ? pads : melodic)]);
  if (type === 'koniec') return pick1([...melodic, 'vocals']);
  return ids;
}

export function arrangement(ids, plan = defaultPlan()) {
  const rows = plan.filter((r) => r.on);
  const use = rows.length ? rows : [{ type: 'zwrotka', bars: 4 }];
  return use.map((r) => ({ type: r.type, reps: r.bars / 2, on: onFor(r.type, ids) }));
}

function riserFrom(parts) {
  const drums = parts.find((p) => p.id === 'drums');
  const cym = drums && drums.lanes.find((l) => l.cat === 'cymbal' && !l.synth);
  if (cym) return { ...cym, rev: true, vol: 0.9, part: 'drums' };
  const voc = parts.find((p) => p.id === 'vocals');
  const phrase = voc && voc.lanes.find((l) => l.cat === 'phrase');
  return phrase ? { ...phrase, rev: true, vol: 0.8, part: 'vocals' } : null;
}

function songParts(env, opts, seed, fill) {
  const ids = Object.keys(env.lib).filter((id) => opts.parts.has(id));
  const order = ['drums', 'bass', 'vocals', ...MELODIC].filter((id) => ids.includes(id));
  const melodic = MELODIC.filter((id) => ids.includes(id));
  const parts = order.map((id, k) => {
    const snd = chooseSounds(id, env.lib[id], env.feat, env.key, opts, 0);
    const base = { id, vol: id === 'drums' ? 0.95 : id === 'bass' ? 0.9 : 0.8, fx: 'brak', mute: false, alt: 0, ...snd };
    const pat = fill
      ? patternsFor(base, roleOf(id, melodic), env.key, 2, opts, seed + k * 101, env.bpm)
      : Object.fromEntries(TYPES.map((t) => [t, emptyPat(base.lanes)]));
    return { ...base, pat };
  });
  return { order, parts };
}

// Cały utwór od zera. env = { lib, feat, key, bpm, packBpm }, opts = { parts:Set, loops, rev, plan }.
export function newSong(env, opts, seed = 1) {
  const { order, parts } = songParts(env, opts, seed, true);
  const riser = riserFrom(parts);
  const sections = arrangement(order, opts.plan).map((s) => ({ ...s, riser: false }));
  return { v: 3, bpm: env.bpm, packBpm: env.packBpm, bars: 2, parts, sections, riser, opts: { loops: !!opts.loops, rev: !!opts.rev } };
}

// „Sam robię”: te same dobre dźwięki, ale bez ani jednej nuty. Wszystkie instrumenty
// są włączone w każdej części, przejścia wyłączone.
export function emptySong(env, opts) {
  const { order, parts } = songParts(env, { ...opts, loops: false }, 1, false);
  const sections = arrangement(order, opts.plan).map((s) => ({ ...s, on: order, riser: false }));
  return { v: 3, bpm: env.bpm, packBpm: env.packBpm, bars: 2, parts, sections, riser: riserFrom(parts), opts: { loops: false, rev: !!opts.rev } };
}

// „Inny”: kolejne najlepsze dźwięki i świeży wzór tylko dla jednego instrumentu.
export function regenPart(song, env, pi, seed = 1) {
  const p = song.parts[pi];
  const melodic = MELODIC.filter((id) => song.parts.some((x) => x.id === id));
  const alt = p.alt + 1;
  const snd = chooseSounds(p.id, env.lib[p.id], env.feat, env.key, song.opts, alt);
  const next = { ...p, ...snd, alt };
  const gen = patternsFor(next, roleOf(p.id, melodic), env.key, song.bars, song.opts, seed + alt * 977, song.bpm);
  const pat = { ...gen, ...Object.fromEntries(Object.keys(song.custom || {}).map((t) => [t, gen[baseType(song, t)]])) };
  return updPart(song, pi, () => ({ ...next, pat }));
}

// „Losuj nuty”: nowy wzór jednego instrumentu w jednym rodzaju części, te same dźwięki.
// Szkielet z generatora + przypadkowe dodatki, żeby każde losowanie brzmiało inaczej.
export function randomPat(song, env, pi, type, seed = 1) {
  const p = song.parts[pi];
  const r = rng32(seed * 7919 + 13);
  const melodic = MELODIC.filter((id) => song.parts.some((x) => x.id === id));
  const role = roleOf(p.id, melodic);
  const fresh = patternsFor(p, role, env.key, song.bars, { ...song.opts, loops: false }, seed, song.bpm)[baseType(song, type)];
  const steps = song.bars * STEPS_BAR;
  const long = (snd) => snd && (snd.cat === 'loop' || snd.cat === 'phrase');
  const old = p.pat[type];
  const hits = fresh.hits.map((h, j) => {
    const snd = p.lanes[j];
    if (long(snd)) return h.length ? h : old.hits[j] || [];
    const extra = [];
    const add = (s) => { if (!h.some((x) => x.s === s) && !extra.some((x) => x.s === s)) extra.push({ s, len: 1 }); };
    if (snd.cat === 'kick') for (let k = 0; k < 1 + Math.floor(r() * 3); k++) add(Math.floor(r() * steps / 2) * 2);
    if (snd.cat === 'snare' && r() < 0.6) add(Math.floor(r() * steps));
    if (snd.cat === 'hat') for (let s = 1; s < steps; s += 2) if (r() < 0.18) add(s);
    return [...h, ...extra].sort((a, b) => a.s - b.s);
  });
  const notes = fresh.notes.map((n) => (r() < 0.3 && role !== 'pad' ? { ...n, deg: Math.min(7, Math.max(0, n.deg + pick(r, [-2, -1, 1, 2]))) } : n));
  let out = updPat(song, pi, type, () => ({ notes, hits }));
  // urozmaicenie: uderzenia bębnów i chopy wokalu z kilku różnych dźwięków naraz
  const stepsOf = (cat) => [...new Set(p.lanes.flatMap((l, j) => (l.cat === cat ? hits[j] : [])).map((x) => x.s))].sort((a, b) => a - b);
  if (p.id === 'drums') {
    for (const [cat, k] of [['kick', 2], ['snare', 2], ['hat', 3]]) {
      const st = stepsOf(cat);
      if (st.length) out = spread(out, env, pi, type, cat, st, k, r);
    }
    const last = steps - STEPS_BAR;
    if (r() < 0.5) out = spread(out, env, pi, type, 'tom', [last + 12, last + 13, last + 14, last + 15].filter(() => r() < 0.8), 3, r);
    if (r() < 0.4) out = spread(out, env, pi, type, 'cymbal', [0], 2, r);
  }
  if (p.id === 'vocals' && r() < 0.7) {
    const st = Array.from({ length: steps }, (_, x) => x).filter((x) => r() < (x % 4 === 0 ? 0.22 : 0.08));
    if (st.length) out = spread(out, env, pi, type, 'chop', st, 3, r);
  }
  return out;
}

// Indeks ścieżki z danym dźwiękiem; jak go nie ma, dokłada go.
function laneFor(song, pi, item) {
  const j = song.parts[pi].lanes.findIndex((l) => l.path === item.path && !l.slice);
  if (j >= 0) return [song, j];
  const next = addLane(song, pi, item);
  return [next, next.parts[pi].lanes.length - 1];
}

// Rozkłada uderzenia na kilka różnych dźwięków jednej grupy (np. 3 hi-haty):
// ta sama rzadko dwa razy z rzędu. Czyści wcześniejsze uderzenia tej grupy w tej części.
export function spread(song, env, pi, type, cat, steps, count, rnd = Math.random, len = 1, avoid = 0.75) {
  const part = song.parts[pi];
  const pool = ranked(env.lib[part.id] || [], cat, env.feat, env.key);
  const items = pool.slice(0, Math.max(1, Math.min(count, pool.length)));
  if (!items.length || !steps.length) return song;
  let out = updPat(song, pi, type, (pt) => ({ ...pt, hits: pt.hits.map((h, j) => (part.lanes[j].cat === cat ? [] : h)) }));
  let prev = -1;
  const chosen = steps.map((s) => {
    let k = Math.floor(rnd() * items.length);
    if (k === prev && items.length > 1 && rnd() < avoid) k = (k + 1 + Math.floor(rnd() * (items.length - 1))) % items.length;
    prev = k;
    return [s, items[k]];
  });
  for (const [s, item] of chosen) {
    let j;
    [out, j] = laneFor(out, pi, item);
    const l = typeof len === 'function' ? len(item, s) : len;
    out = updPat(out, pi, type, (pt) => ({ ...pt, hits: pt.hits.map((h, x) => (x === j ? [...h, { s, len: l }].sort((a, b) => a.s - b.s) : h)) }));
  }
  return out;
}

// Kawałki jednego dźwięku jako nowe dźwięki instrumentu (ten sam plik, inne granice).
// `place`: ułóż je na siatce tam, gdzie były w oryginale (wtedy oryginał w tej części milknie).
export function addSlices(song, pi, type, base, marks, { place = false, N = patSteps(song), dur = base.seconds || 0, lane = null } = {}) {
  const m = [...new Set(marks)].sort((x, y) => x - y);
  const pairs = m.slice(0, -1).map((x, i) => [x, m[i + 1]]).filter(([x, y]) => y - x > 0.0005);
  if (!pairs.length) return song;
  const a0 = pairs[0][0];
  const sd = stepSec(song.packBpm || song.bpm);
  let out = song;
  if (place && lane != null) out = updPat(out, pi, type, (pt) => ({ ...pt, hits: pt.hits.map((h, j) => (j === lane ? [] : h)) }));
  pairs.forEach(([a, b], i) => {
    const sl = {
      path: base.path, cat: 'slice', src: base.src || base.cat, bars: base.bars, at: base.at, seconds: (b - a) * dur,
      slice: i + 1, start: a, end: b, rev: !!base.rev, pitch: base.cat === 'loop' ? 0 : base.pitch || 0, vol: base.vol ?? 1,
      tone: base.tone || 0, fadeIn: 0, fadeOut: 0.006,
    };
    out = addLane(out, pi, sl);
    out = updPart(out, pi, (p) => ({ ...p, lanes: p.lanes.map((l, j) => (j === p.lanes.length - 1 ? sl : l)) }));
    if (!place) return;
    const s = Math.round(((a - a0) * dur) / sd);
    if (s >= N) return;
    const j = out.parts[pi].lanes.length - 1;
    out = updPat(out, pi, type, (pt) => ({ ...pt, hits: pt.hits.map((h, x) => (x === j ? [{ s, len: 1 }] : h)) }));
  });
  return out;
}

// Gotowy wzór dla całej grupy (np. wszystkie hi-haty): rytm z menu, dźwięki na zmianę.
export const GROUP_COUNTS = [2, 3, 4, 99];
export const GROUP_LONG_FILLS = [
  { id: 'loop', name: 'różne po kolei, w kółko' },
  { id: 'r2', name: 'losowo, z przerwami', dens: 0.65 },
];
export function groupFill(song, env, pi, type, cat, fillId, count, N, rnd = Math.random) {
  if (fillId === 'clear') {
    const part = song.parts[pi];
    return updPat(song, pi, type, (pt) => ({ ...pt, hits: pt.hits.map((h, j) => (part.lanes[j].cat === cat ? [] : h)) }));
  }
  if (cat === 'loop' || cat === 'phrase') {
    const pool = ranked(env.lib[song.parts[pi].id] || [], cat, env.feat, env.key).slice(0, count);
    if (!pool.length) return song;
    const slot = Math.max(1, Math.min(N, ...pool.map((i) => spanOf(i, song.bpm))));
    const starts = [];
    for (let s = 0; s < N; s += slot) if (fillId === 'loop' || rnd() < 0.65) starts.push(s);
    return spread(song, env, pi, type, cat, starts.length ? starts : [0], count, rnd, (_, s) => Math.min(slot, N - s), 1);
  }
  return spread(song, env, pi, type, cat, rowFill(fillId, N, rnd).map((x) => x.s), count, rnd);
}

// Gotowe wzory jednego dźwięku (jednego rzędu). Krótkie dźwięki: siatka albo losowanie
// z wybraną gęstością (mocne miary częściej). Długie (pętle, frazy): w kółko albo raz.
export const ROW_FILLS = [
  { id: 'q', name: 'co 1/4', hint: 'na każde uderzenie' },
  { id: 'e', name: 'co 1/8', hint: 'dwa razy na uderzenie' },
  { id: 's', name: 'co 1/16', hint: 'cztery razy na uderzenie' },
  { id: 'off', name: 'pomiędzy', hint: 'w połowie każdego uderzenia (jak hi-hat w house)' },
  { id: 'bb', name: 'na 2 i 4', hint: 'jak werbel' },
  { id: 'r1', name: 'losuj rzadko', dens: 0.16 },
  { id: 'r2', name: 'losuj średnio', dens: 0.32 },
  { id: 'r3', name: 'losuj gęsto', dens: 0.55 },
];
export const LONG_FILLS = [
  { id: 'loop', name: 'w kółko przez całą część' },
  { id: 'once', name: 'raz, na początku' },
  { id: 'half', name: 'od połowy' },
];

export function rowFill(id, steps, rnd = Math.random, span = 1) {
  const at = (pred) => Array.from({ length: steps }, (_, s) => s).filter(pred).map((s) => ({ s, len: 1 }));
  if (id === 'q') return at((s) => s % 4 === 0);
  if (id === 'e') return at((s) => s % 2 === 0);
  if (id === 's') return at(() => true);
  if (id === 'off') return at((s) => s % 4 === 2);
  if (id === 'bb') return at((s) => s % 16 === 4 || s % 16 === 12);
  const f = ROW_FILLS.find((x) => x.id === id);
  if (f && f.dens) {
    const out = at((s) => rnd() < f.dens * (s % 4 === 0 ? 1.5 : s % 2 === 0 ? 1 : 0.6));
    return out.length ? out : [{ s: 0, len: 1 }];
  }
  const len = Math.max(1, Math.min(span, steps));
  if (id === 'loop') {
    const out = [];
    for (let s = 0; s < steps; s += len) out.push({ s, len: Math.min(len, steps - s) });
    return out;
  }
  if (id === 'once') return [{ s: 0, len }];
  if (id === 'half') return [{ s: Math.floor(steps / 2), len: Math.min(len, steps - Math.floor(steps / 2)) }];
  return [];
}

export const setLaneHits = (song, pi, type, lane, hits) =>
  updPat(song, pi, type, (pt) => ({ ...pt, hits: pt.hits.map((h, j) => (j === lane ? hits : h)) }));

// Swing i „jak człowiek”: przesunięcie w czasie i siła jednego uderzenia.
// swing 0..1: co druga szesnastka później (0,66 to triola); human 0..1: drobne nierówności.
export const SWINGS = [
  { v: 0, name: 'równo' }, { v: 0.33, name: 'lekki' }, { v: 0.66, name: 'swing' }, { v: 1, name: 'mocny' },
];
export function groove(song, ps, rnd = Math.random) {
  const sd = stepSec(song.bpm);
  const sw = song.swing || 0;
  const hu = song.human || 0;
  let dt = ps % 2 === 1 ? sw * 0.5 * sd : 0;
  let gain = 1;
  if (hu) {
    dt += (rnd() - 0.5) * 2 * 0.012 * hu;
    gain = 1 - hu * 0.25 * rnd();
  }
  return { dt, gain };
}

// --- zmiany (zawsze nowy obiekt) ------------------------------------------

export const updPart = (song, pi, fn) => ({ ...song, parts: song.parts.map((p, i) => (i === pi ? fn(p) : p)) });
export const updPat = (song, pi, type, fn) => updPart(song, pi, (p) => ({ ...p, pat: { ...p.pat, [type]: fn(p.pat[type]) } }));
export const updSection = (song, si, fn) => ({ ...song, sections: song.sections.map((s, i) => (i === si ? fn(s) : s)) });

export function toggleOn(song, si, id) {
  return updSection(song, si, (s) => ({ ...s, on: s.on.includes(id) ? s.on.filter((x) => x !== id) : [...s.on, id] }));
}

export const addNote = (song, pi, type, note) => updPat(song, pi, type, (pt) => ({ ...pt, notes: [...pt.notes, note] }));
export const removeNote = (song, pi, type, idx) => updPat(song, pi, type, (pt) => ({ ...pt, notes: pt.notes.filter((_, i) => i !== idx) }));
export const setNote = (song, pi, type, idx, patch) =>
  updPat(song, pi, type, (pt) => ({ ...pt, notes: pt.notes.map((n, i) => (i === idx ? { ...n, ...patch } : n)) }));

export const addHit = (song, pi, type, lane, hit) =>
  updPat(song, pi, type, (pt) => ({ ...pt, hits: pt.hits.map((h, j) => (j === lane ? [...h, hit] : h)) }));
export const removeHit = (song, pi, type, lane, idx) =>
  updPat(song, pi, type, (pt) => ({ ...pt, hits: pt.hits.map((h, j) => (j === lane ? h.filter((_, i) => i !== idx) : h)) }));
export const setHit = (song, pi, type, lane, idx, patch) =>
  updPat(song, pi, type, (pt) => ({ ...pt, hits: pt.hits.map((h, j) => (j === lane ? h.map((x, i) => (i === idx ? { ...x, ...patch } : x)) : h)) }));

// which: 'melody' albo numer ścieżki.
export function updSound(song, pi, which, fn) {
  return updPart(song, pi, (p) => (which === 'melody'
    ? { ...p, melody: fn(p.melody) }
    : { ...p, lanes: p.lanes.map((l, j) => (j === which ? fn(l) : l)) }));
}

// Nowa ścieżka (dźwięk) w instrumencie: pusta we wszystkich wzorach.
export function addLane(song, pi, item) {
  return updPart(song, pi, (p) => ({
    ...p,
    lanes: [...p.lanes, mkSound(item)],
    pat: Object.fromEntries(Object.entries(p.pat).map(([t, pt]) => [t, { ...pt, hits: [...pt.hits, []] }])),
  }));
}
export function removeLane(song, pi, lane) {
  return updPart(song, pi, (p) => ({
    ...p,
    lanes: p.lanes.filter((_, j) => j !== lane),
    pat: Object.fromEntries(Object.entries(p.pat).map(([t, pt]) => [t, { ...pt, hits: pt.hits.filter((_, j) => j !== lane) }])),
  }));
}
export const setMelody = (song, pi, item) => updPart(song, pi, (p) => ({ ...p, melody: mkSound(item) }));

export function addSection(song, type, after) {
  const like = song.sections.find((s) => s.type === type);
  const sec = { type, reps: like ? like.reps : 2, on: like ? like.on : song.parts.map((p) => p.id), riser: false };
  const at = after + 1;
  return { ...song, sections: [...song.sections.slice(0, at), sec, ...song.sections.slice(at)] };
}
export const secBars = (song, sec) => sec.reps * song.bars;
export const setSecBars = (song, si, bars) => updSection(song, si, (s) => ({ ...s, reps: bars / song.bars }));

// Wzór instrumentu z jednego rodzaju części do drugiego (np. bębny zwrotki do refrenu).
export const copyPat = (song, pi, from, to) => updPat(song, pi, to, () => song.parts[pi].pat[from]);
export const hasPat = (pt) => pt.notes.length > 0 || pt.hits.some((h) => h.length > 0);

// Stare zapisy: przejście bez instrumentu grało, choć go nie było widać. Przypisz je
// do instrumentu i wyłącz; kto chce, włączy strzałką.
export function fixRiser(song) {
  if (!song.riser || song.riser.part) return song;
  const part = song.riser.cat === 'cymbal' ? 'drums' : 'vocals';
  return { ...song, riser: { ...song.riser, part }, sections: song.sections.map((s) => ({ ...s, riser: false })) };
}

export const removeSection = (song, si) => (song.sections.length < 2 ? song : { ...song, sections: song.sections.filter((_, i) => i !== si) });

// --- oś czasu ---------------------------------------------------------------

export const sectionSteps = (song, sec) => sec.reps * patSteps(song);
export function starts(song) {
  let g = 0;
  return song.sections.map((s) => {
    const at = g;
    g += sectionSteps(song, s);
    return at;
  });
}
export const totalSteps = (song) => song.sections.reduce((a, s) => a + sectionSteps(song, s), 0);

// Krok utworu -> część utworu i krok jej wzoru.
export function locate(song, g) {
  const st = starts(song);
  let si = st.length - 1;
  while (si > 0 && st[si] > g) si--;
  return { si, ps: (g - st[si]) % patSteps(song) };
}

// Co zaczyna grać na danym kroku części utworu. all: także wyciszone i wyłączone
// instrumenty (na żywo planujemy wszystko, a ciszę robi bramka, więc włączenie
// w środku pętli słychać od razu).
export function eventsAt(song, si, ps, all = false) {
  const sec = song.sections[si];
  const out = [];
  song.parts.forEach((p, pi) => {
    if (!all && (p.mute || !sec.on.includes(p.id))) return;
    const pt = p.pat[sec.type];
    if (!pt) return;
    if (p.melody) {
      pt.notes.forEach((n) => {
        if (n.s === ps) out.push({ pi, lane: 'melody', sound: p.melody, deg: n.deg, len: n.len });
      });
    }
    pt.hits.forEach((h, lane) => h.forEach((x) => {
      if (x.s === ps) out.push({ pi, lane, sound: p.lanes[lane], deg: null, len: x.len });
    }));
  });
  return out;
}
