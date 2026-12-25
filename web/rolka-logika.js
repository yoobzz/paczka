// WIDEO z grania w Na skos. Tu tylko to, co da się sprawdzić bez ekranu i głośników:
// kiedy co świeciło, gdzie przyciąć nagranie i gdzie w kadrze leżą pady.

import { heard, mod, speed } from './efekty-logika.js';

export const FPS = 30;
export const PIECE = 150; // tyle klatek naraz dostaje serwer (5 s)
export const MIN_SECONDS = 3;
// Kadr w punktach. Piksele są dwa razy mniejsze, więc wideo ma 1080 × 1920 albo 1920 × 1080.
export const FORMATS = { tall: { w: 540, h: 960 }, wide: { w: 960, h: 540 } };

// Zegar audio nagrania: `marks` mówi, od której ramki zegara gra każdy jego kawałek.
export const clockOf = (marks) => (i) => {
  let k = marks.length - 1;
  while (k > 0 && marks[k].at > i) k--;
  return marks[k].frame + i - marks[k].at;
};

// --- dziennik -------------------------------------------------------------------------

const EMPTY = { scene: null, started: 0, dna: 0, voices: [], playing: false, fx: null };

// Dźwięk za każdym razem opisuje trzymane efekty nowym obiektem.
const sameFx = (a, b) => a?.time === b?.time && a?.lift === b?.lift;

// Późniejszy stan po zmianie wpisanej przed nim: bierze z niej to, czego sam nie zmieniał.
// W rzędzie `row` nowa zmiana odwołuje to, co było w nim zaplanowane.
function carry(later, before, now, row) {
  const next = { ...later };
  for (const key of ['scene', 'started', 'dna']) if (later[key] === before[key]) next[key] = now[key];
  if (sameFx(later.fx, before.fx)) next.fx = now.fx;
  const rows = Math.max(later.voices.length, now.voices.length);
  next.voices = Array.from({ length: rows }, (_, r) => {
    const own = later.voices[r] ?? null;
    return r === row || own === (before.voices[r] ?? null) ? (now.voices[r] ?? null) : own;
  });
  return { ...next, playing: next.voices.some(Boolean) };
}

// Dziennik zmian w czasie zegara audio. Wpis = pełny stan od chwili `t`:
//  scene   – układ i kształty fal wczytanych piosenek,
//  started – początek pętli (z niego liczą się takty),
//  dna     – poziom DNA,
//  voices  – co gra w każdym rzędzie: { c, start, loop, look, since } albo null,
//  fx      – trzymane efekty: { time: efekt zmieniający czas, lift: początek Odlotu } albo null.
// Chopy leżą osobno w `shots`, bo grają raz i nie zmieniają tego, co gra w rzędach:
// { key, t, end, cut, back, scene, song, … }.
export class Dziennik {
  constructor(list = [], shots = []) {
    Object.assign(this, { list, shots });
  }

  // Zmiana od chwili `t`. To, co zaplanowano na później w innych rzędach niż `row`, zostaje.
  put(t, change, oldest = -Infinity, row = -1) {
    const k = this.list.findLastIndex((state) => state.t <= t);
    const before = this.list[k] ?? EMPTY;
    const now = { ...before, ...change(before), t };
    const later = this.list.slice(k + 1).map((state) => carry(state, before, now, row));
    this.list.splice(before.t === t ? k : k + 1, Infinity, now, ...later);
    while (this.list.length > 1 && this.list[1].t <= oldest) this.list.shift();
  }

  // Od chwili t rząd `row` gra `voice` (null = cisza) przez efekt `fx` (bez niego efekt się nie zmienia).
  voice(t, row, voice, { scene, started, dna = 0, fx }, oldest) {
    this.put(
      t,
      ({ voices, fx: before }) => {
        const next = [...voices];
        while (next.length < row) next.push(null);
        next[row] = voice && { ...voice, since: t };
        return { scene, started, dna, fx: fx === undefined ? before : fx, voices: next, playing: next.some(Boolean) };
      },
      oldest,
      row,
    );
  }

  effect(t, fx, oldest) {
    if (!this.list.length) return; // jeszcze nic nie zabrzmiało
    this.put(t, () => ({ fx }), oldest);
  }

  shot(hit, oldest = -Infinity) {
    this.shots = [...this.shots.filter(({ end }) => end > oldest), hit];
    if (!this.list.length) this.list.push({ ...EMPTY, scene: hit.scene, started: hit.t, t: hit.t });
  }

  // Stop odwołuje też dźwięki, które były dopiero zaplanowane.
  silence(t) {
    while (this.list.length > 1 && this.list.at(-1).t > t) this.list.pop();
    if (!this.list.length) return;
    this.put(t, () => ({ voices: [], playing: false, fx: null }));
  }

  // Od chwili t na ekranie jest inny zestaw piosenek: `n` rzędów od `from` ustąpiło `m` nowym, cichym.
  exchange(t, scene, from, n, m) {
    if (!this.list.length) return; // jeszcze nic nie zabrzmiało
    const swap = (voices) => {
      const all = Array.from({ length: Math.max(voices.length, from + n) }, (_, r) => voices[r] ?? null);
      return all.toSpliced(from, n, ...Array(m).fill(null));
    };
    const later = this.list.filter((state) => state.t > t).map((state) => ({ ...state, scene, voices: swap(state.voices) }));
    this.list = this.list.filter((state) => state.t <= t);
    this.put(t, ({ voices }) => ({ scene, voices: swap(voices) }));
    this.list.push(...later);
  }

  copy() {
    return new Dziennik([...this.list], [...this.shots]);
  }

  at(t) {
    return this.list.findLast((state) => state.t <= t) ?? null;
  }
}

// --- co słychać ------------------------------------------------------------------------

// Co słychać w chwili `t`. Z tego rusza się obraz, na ekranie i w wideo tak samo.
// `look` głosu to jego głośność i uderzenia: { env, hits }.
export function hearing({ scene, started, voices, fx }, t) {
  const length = scene.frames / scene.rate;
  const effect = fx?.time && t >= fx.time.at ? fx.time : null;
  const source = heard(effect, t);
  const pace = effect?.id === 'tape' ? speed(effect, t) : 1;
  const stutter = effect?.id === 'stutter';
  return {
    beat: Math.floor((mod(t - started, length) / length) * 8),
    rows: scene.rows.map((_, r) => {
      const voice = voices[r];
      if (!voice) return null;
      const at = (time) => mod((time - voice.start) / length, 1);
      return {
        ...voice.look,
        pos: at(source),
        power: pace,
        back: effect?.id === 'back',
        edge: stutter ? at(effect.from) : null,
        voice: voice.start,
      };
    }),
    speed: pace,
    turn: effect?.id === 'back' ? -1 : pace,
    kick: stutter ? Math.exp(-14 * (source - effect.from)) : 0,
    lift: fx?.lift != null && t >= fx.lift,
  };
}

// Który pad rzędu słychać w chwili t: kolumna, miejsce w jego dźwięku (0..1)
// i ile sekund temu się zaczął. Nagrana pętla skacze po padach, z których powstała.
// Efekt zmienia czas, więc `source` mówi, z której chwili jest dźwięk słyszany w chwili t.
export function lit(voice, t, { frames, rate }, source = t) {
  if (!voice) return null;
  const length = frames / rate;
  const phase = mod(source - voice.start, length);
  if (!voice.loop) return { c: voice.c, pos: phase / length, since: t - voice.since };
  const { phase: origin, hits } = voice.loop;
  const f = (phase * rate - origin + frames) % frames;
  let k = hits.length - 1;
  while (k > 0 && hits[k][0] > f) k--;
  const [at, c] = hits[k];
  return { c, pos: (f - at) / frames, since: (f - at) / rate };
}

// Dziennik od chwili `t` do `end`. Pierwszy zostaje stan, który wtedy trwał.
export const since = (list, t, end = Infinity) =>
  list.slice(Math.max(0, list.findLastIndex((state) => state.t <= t))).filter((state, i) => !i || state.t < end);

// Rzędy, które w tym układzie piosenek chociaż raz zagrały.
export function sounded(list, scene) {
  const played = list.filter((state) => state.scene === scene).flatMap(({ voices }) => voices.map((v, r) => (v ? r : -1)));
  const rows = [...new Set(played)].filter((r) => r >= 0).sort((a, b) => a - b);
  return rows.length ? rows : scene.rows.slice(0, 5).map((_, r) => r);
}

// --- przycięcie ----------------------------------------------------------------------------

// Nagranie zostaje całe. Ostatnie sekundy z taśmy zaczynają się i kończą równo z taktem,
// żeby zapętlone wideo grało bez dziury. Wynik w ramkach nagrania.
export function trim(take, log) {
  const { rate, length } = take;
  const min = MIN_SECONDS * rate;
  const bar = (state) => state.scene.frames / state.scene.rate / 2;
  const edge = (i, round) => {
    const t = take.frameAt(i) / rate;
    const state = log.at(t);
    if (!state?.playing) return null;
    const step = bar(state);
    return Math.round((state.started + round((t - state.started) / step - 1e-6) * step - t) * rate) + i;
  };
  // Dźwięk przychodzi porcjami, więc przed pierwszym bywa krótka cisza.
  const lead = Math.round(log.list[0].t * rate) - take.frameAt(0);
  const from = (take.full ? edge(0, Math.ceil) : lead > 0 && lead < rate / 2 && lead) || 0;
  const to = take.exact ? length : (edge(length - 1, Math.floor) ?? length);
  if (take.exact || to - from >= min) return { from, to };
  return { from: 0, to: length };
}

// --- kadr --------------------------------------------------------------------------------------

// W pionie góra i dół zostają na przyciski Instagrama, a znak stoi pod padami.
const SHAPES = {
  tall: { side: 24, top: 104, bottom: 716, title: 74, small: 42, tile: 58, gap: 7, tallest: 92, key: 44, brand: 752 },
  wide: { side: 32, top: 26, bottom: 452, title: 50, small: 46, tile: 60, gap: 8, tallest: 116, key: 40, brand: 503 },
};

// groups: [{ rows, cols }], jedna albo dwie piosenki, które zagrały. W pionie stoją jedna pod drugą.
export function layout(format, groups, withEffects) {
  const { w, h } = FORMATS[format];
  const { side, top, bottom, gap, tallest, key, brand, ...sizes } = SHAPES[format];
  const pair = groups.length > 1;
  const beside = pair && format === 'wide';
  const title = pair ? sizes.small : sizes.title;
  const between = 18;
  const total = beside ? Math.max(...groups.map(({ rows }) => rows)) : groups.reduce((n, { rows }) => n + rows, 0);
  const stacked = beside ? 1 : groups.length;
  const room = bottom - top - (withEffects ? key + 2 * gap : 0) - stacked * (title + gap) - (stacked - 1) * between;
  const tall = Math.min(tallest, (room - (total - stacked) * gap) / total);
  const block = stacked * (title + gap) + (stacked - 1) * between + total * tall + (total - stacked) * gap;
  const space = bottom - top - (withEffects ? key + 2 * gap : 0) - block;
  const wide = beside ? (w - 2 * side - 28) / 2 : w - 2 * side;
  const tile = beside ? 50 : sizes.tile;
  let y = top + Math.max(0, space) / (format === 'tall' ? 3 : 2);
  const songs = groups.map(({ rows, cols }, i) => {
    const x = side + (beside ? i * (wide + 28) : 0);
    const start = y + title + gap;
    const padWide = (wide - tile - gap * cols) / cols;
    const lines = Array.from({ length: rows }, (_, r) => {
      const at = start + r * (tall + gap);
      return {
        tile: { x, y: at, w: tile, h: tall },
        pads: Array.from({ length: cols }, (_, c) => ({ x: x + tile + gap + c * (padWide + gap), y: at, w: padWide, h: tall })),
      };
    });
    if (!beside) y = start + rows * (tall + gap) - gap + between;
    return { title: { x, y: start - title - gap, w: wide, h: title }, rows: lines };
  });
  const each = (w - 2 * side - 3 * gap) / 4;
  const under = Math.max(...songs.map(({ rows }) => rows.at(-1).tile.y + tall)) + 2 * gap;
  const effects = withEffects ? [0, 1, 2, 3].map((i) => ({ x: side + i * (each + gap), y: under, w: each, h: key })) : [];
  return { w, h, songs, effects, beats: { x: side, y: brand }, brand: { x: w - side, y: brand } };
}

// --- serwer ----------------------------------------------------------------------------------

export async function send(url, body) {
  const res = await fetch(url, { method: 'POST', body }).catch(() => null);
  if (res?.ok) return res;
  throw Error(res ? 'Spróbuj jeszcze raz.' : 'PACZKA nie odpowiada. Sprawdź, czy jest włączona.');
}
