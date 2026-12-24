// ROLKA: pionowe wideo z ostatnich sekund grania w Na skos. Tu tylko to, co da się
// sprawdzić bez ekranu i głośników: kiedy co świeciło, gdzie przyciąć i gdzie leżą pady.

export const REEL = { w: 1080, h: 1920 };
export const FPS = 30;
export const MIN_SECONDS = 3;

// Zegar audio nagrania: `marks` mówi, od której ramki zegara gra każdy jego kawałek.
export const clockOf = (marks) => (i) => {
  let k = marks.length - 1;
  while (k > 0 && marks[k].at > i) k--;
  return marks[k].frame + i - marks[k].at;
};

const EMPTY = { scene: null, started: 0, voices: [], playing: false, fx: null };

// Dziennik zmian w czasie zegara audio. Wpis = pełny stan od chwili `t`:
//  scene   – układ i kształty fal wczytanych piosenek,
//  started – początek pętli (z niego liczą się takty),
//  voices  – co gra w każdym rzędzie: { c, start, loop, since } albo null,
//  fx      – trzymane efekty: { time: efekt zmieniający czas, lift: początek Odlotu } albo null.
export class Dziennik {
  constructor(list = []) {
    this.list = list;
  }

  put(t, change, oldest) {
    const last = this.list.at(-1) ?? EMPTY;
    // Stop odwołuje dźwięki, które były dopiero zaplanowane.
    while (this.list.length && this.list.at(-1).t >= t) this.list.pop();
    this.list.push({ ...last, ...change(last), t });
    while (this.list.length > 1 && this.list[1].t <= oldest) this.list.shift();
  }

  // Od chwili t rząd `row` gra `voice` (null = cisza) przez efekt `fx` (bez niego efekt się nie zmienia).
  voice(t, row, voice, { scene, started, fx }, oldest = -Infinity) {
    this.put(
      t,
      ({ voices, fx: before }) => {
        const next = [...voices];
        while (next.length < row) next.push(null);
        next[row] = voice && { ...voice, since: t };
        return { scene, started, fx: fx === undefined ? before : fx, voices: next, playing: next.some(Boolean) };
      },
      oldest,
    );
  }

  effect(t, fx, oldest = -Infinity) {
    if (!this.list.length) return; // jeszcze nic nie zabrzmiało
    this.put(t, () => ({ fx }), oldest);
  }

  silence(t) {
    if (!this.list.length) return; // jeszcze nic nie zabrzmiało
    this.put(t, () => ({ voices: [], playing: false, fx: null }), -Infinity);
  }

  // Od chwili t na ekranie jest inny zestaw piosenek: `n` rzędów od `from` ustąpiło `m` nowym, cichym.
  exchange(t, scene, from, n, m) {
    if (!this.list.length) return; // jeszcze nic nie zabrzmiało
    this.put(t, ({ voices }) => {
      const all = Array.from({ length: Math.max(voices.length, from + n) }, (_, r) => voices[r] ?? null);
      return { scene, voices: all.toSpliced(from, n, ...Array(m).fill(null)) };
    }, -Infinity);
  }

  copy() {
    return new Dziennik([...this.list]);
  }

  at(t) {
    let k = this.list.length - 1;
    while (k >= 0 && this.list[k].t > t) k--;
    return this.list[k] ?? null;
  }
}

// Który pad rzędu słychać w chwili t: kolumna, miejsce w jego dźwięku (0..1)
// i ile sekund temu się zaczął. Nagrana pętla skacze po padach, z których powstała.
// Efekt zmienia czas, więc `source` mówi, z której chwili jest dźwięk słyszany w chwili t.
export function lit(voice, t, { frames, rate }, source = t) {
  if (!voice) return null;
  const length = frames / rate;
  const phase = (((source - voice.start) % length) + length) % length;
  if (!voice.loop) return { c: voice.c, pos: phase / length, since: t - voice.since };
  const { phase: origin, hits } = voice.loop;
  const f = (phase * rate - origin + frames) % frames;
  let k = hits.length - 1;
  while (k > 0 && hits[k][0] > f) k--;
  const [at, c] = hits[k];
  return { c, pos: (f - at) / frames, since: (f - at) / rate };
}

// Rzędy, które w tym układzie piosenek chociaż raz zagrały.
export function sounded(list, scene) {
  const heard = list.filter((state) => state.scene === scene).flatMap(({ voices }) => voices.map((v, r) => (v ? r : -1)));
  const rows = [...new Set(heard)].filter((r) => r >= 0).sort((a, b) => a - b);
  return rows.length ? rows : scene.rows.slice(0, 5).map((_, r) => r);
}

// Początek i koniec równo z taktem, żeby zapętlona rolka grała bez dziury. Początku
// grania i wybrzmienia po stopie nie ucinamy. Wynik w ramkach nagrania.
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
  // Taśma zapisuje porcjami, więc przed pierwszym dźwiękiem bywa krótka cisza.
  const lead = Math.round(log.list[0].t * rate) - take.frameAt(0);
  const from = (take.full ? edge(0, Math.ceil) : lead > 0 && lead < rate / 2 && lead) || 0;
  const to = edge(length - 1, Math.floor) ?? length;
  if (to - from >= min) return { from, to };
  return { from: 0, to: length };
}

// Pady w pionowym kadrze. Góra zostaje na tytuł, dół na znak i przyciski Instagrama.
const TOP = 440;
const BOTTOM = 1372;
const SIDE = 60;
const KEY = 80; // wysokość przycisku efektu
const ABOVE = 36; // odstęp między padami a efektami

export function layout(rows, cols, keys = 0) {
  const gap = 16;
  const label = 42;
  const between = 24;
  const room = keys ? ABOVE + KEY : 0;
  const h = Math.min(196, (BOTTOM - TOP - room - between * (rows - 1)) / rows - label);
  const wide = (n) => (REEL.w - 2 * SIDE - gap * (n - 1)) / n;
  const w = wide(cols);
  const block = rows * (h + label) + between * (rows - 1) + room;
  const top = TOP + (BOTTOM - TOP - block) / 2;
  const pads = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => ({
      x: SIDE + c * (w + gap),
      y: top + r * (h + label + between) + label,
      w,
      h,
    })),
  );
  const effects = Array.from({ length: keys }, (_, i) => ({
    x: SIDE + i * (wide(keys) + gap),
    y: top + block - KEY,
    w: wide(keys),
    h: KEY,
  }));
  return { pads, label, effects, beats: { x: SIDE, y: top + block + 34, w: REEL.w - 2 * SIDE, h: 14 } };
}
