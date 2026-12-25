// CHOPY w Na skos: pojedyncze dźwięki z paczki, które grają raz, od razu i zawsze.
// Tu tylko to, co da się sprawdzić bez ekranu i głośników. Ekran trzyma skos-chopy.js.

import { ranked } from './graj-cechy.js';
import { CAT_NAME, DRUM_CATS, catOf, fmtTime, noteFromName, noteName } from './graj-logika.js';

export const START = 8; // tyle chopów dostajesz na start
export const MOST = 16; // a tyle mieści pasek

// --- lista -------------------------------------------------------------------------------

const SKIP = ['loop', 'phrase'];
const order = (cat) => DRUM_CATS.indexOf(cat); // bębny od stopy do tomów, reszta -1

// Wszystkie pojedyncze dźwięki paczki, w kolejności rzędów na ekranie, a w rzędzie jak w piosence.
// `shift` to zmiana tonacji, gdy piosenka gra jako druga.
export function chopsOf(files, parts, names, shift = 0) {
  const list = files.flatMap(({ path, folder, at }) => {
    const row = parts.indexOf(folder.split('/')[0]);
    const cat = catOf(folder);
    if (row < 0 || SKIP.includes(cat)) return [];
    return [{ path, at, cat, row, part: parts[row], ...signed({ path, at, cat }, names[row], shift) }];
  });
  return list.sort((a, b) => a.row - b.row || order(a.cat) - order(b.cat) || a.at - b.at);
}

// Krótki podpis i pełna nazwa: rodzaj bębna, nuta albo miejsce w piosence.
function signed({ path, at, cat }, part, shift) {
  const time = fmtTime(at);
  const midi = noteFromName(path);
  const note = midi === null ? null : noteName(midi + shift);
  const kind = cat === 'shot' && note ? note : CAT_NAME[cat];
  return { label: order(cat) >= 0 ? kind : (note ?? time), name: `${part} · ${kind} · z ${time}` };
}

// --- wybór -------------------------------------------------------------------------------

// Zestaw na start: przede wszystkim wokal, do niego stopa i werbel, a potem po jednym z reszty.
const WISHES = ['chop', 'kick', 'chop', 'snare', 'chop', 'chop'];

export function starter(chops, feat, key) {
  const best = (list, cat) => ranked(list, cat, feat, key);
  const queues = new Map(['chop', 'kick', 'snare'].map((cat) => [cat, best(chops, cat)]));
  const chosen = WISHES.flatMap((cat) => queues.get(cat).splice(0, 1));
  // Pozostałe instrumenty po kolei, a gdy ich zabraknie, jeszcze raz to, co zostało.
  const parts = [...new Set(chops.map(({ part }) => part))].filter((part) => part !== 'Vocals' && part !== 'Drums');
  const rest = parts.map((part) => best(chops.filter((chop) => chop.part === part), 'shot'));
  rest.push(queues.get('chop'), best(chops, 'hat'), queues.get('snare'), queues.get('kick'));
  const melodic = rest.slice(0, parts.length);
  while (chosen.length < START && melodic.some((list) => list.length)) chosen.push(...melodic.flatMap((list) => list.splice(0, 1)));
  while (chosen.length < START && rest.some((list) => list.length)) chosen.push(...rest.flatMap((list) => list.splice(0, 1)));
  const kept = new Set(chosen.slice(0, START));
  return chops.filter((chop) => kept.has(chop)).map(({ path }) => path);
}

// Miejsca na pasku: ścieżki dźwięków, a po zdjętym chopie null, żeby reszta nie zmieniała klawiszy.
const trimmed = (slots) => slots.slice(0, slots.findLastIndex(Boolean) + 1);

// Dodaj chop na pierwsze wolne miejsce albo go zdejmij. Gdy pasek jest pełny, zwraca null.
export function toggle(slots, path) {
  const at = slots.indexOf(path);
  if (at >= 0) return trimmed(slots.with(at, null));
  const free = slots.findIndex((chop) => !chop);
  if (free >= 0) return slots.with(free, path);
  return slots.length < MOST ? [...slots, path] : null;
}

// Zapisany wybór bez dźwięków, których już nie ma w paczce. Bez dobrego zapisu null.
export function remembered(saved, chops) {
  if (!Array.isArray(saved)) return null;
  const known = new Set(chops.map(({ path }) => path));
  const slots = saved.slice(0, MOST).map((path, i) => (known.has(path) && saved.indexOf(path) === i ? path : null));
  return saved.length && !slots.some(Boolean) ? null : trimmed(slots);
}

// --- dźwięk i kształt ----------------------------------------------------------------------

const LOUD = 0.17; // dwa razy głośniej niż pady, żeby chop przebił się przez miks
const PEAK = 0.8;
export const gainOf = (rms, peak) => (peak ? Math.min(LOUD / rms, PEAK / peak, 12) : 0);

const POINTS = 13;
const THIN = 0.12; // najcieńsze miejsce plamy

// Kształt dźwięku jako gładka plama: x od 0 do 1, y od -1 do 1, najszersza tam, gdzie najgłośniej.
export function blob(wave) {
  const size = wave.length / POINTS;
  const thick = Array.from({ length: POINTS }, (_, i) => {
    const piece = wave.slice(Math.floor(i * size), Math.max(Math.floor(i * size) + 1, Math.floor((i + 1) * size)));
    return Math.max(THIN, (Math.max(0, ...piece) / 100) ** 0.8);
  });
  const top = thick.map((v, i) => [(i + 0.5) / POINTS, -v]);
  const ring = [[0, 0], ...top, [1, 0], ...top.map(([x, y]) => [x, -y]).reverse()];
  const middle = ([a, b], [c, d]) => [(a + c) / 2, (b + d) / 2];
  const text = (...points) => points.map(([x, y]) => +x.toFixed(4) + ' ' + +y.toFixed(4)).join(' ');
  const curves = ring.map((point, i) => 'Q' + text(point, middle(point, ring[(i + 1) % ring.length])));
  return 'M' + text(middle(ring.at(-1), ring[0])) + curves.join('') + 'Z';
}

// Co brzmi w chwili `t`: [{ key, pos, back }], gdzie pos 0..1 to miejsce w dźwięku (od tyłu maleje).
// Uderzenie to { key, t, end }, a ucięte ma jeszcze `cut`, chwilę, w której ucichło.
export function ringing(shots, t) {
  const heard = shots.filter((shot) => t >= shot.t && t < Math.min(shot.end, shot.cut ?? Infinity));
  return heard.map(({ key, t: from, end, back = false }) => {
    const gone = (t - from) / (end - from);
    return { key, pos: back ? 1 - gone : gone, back };
  });
}
