// PIOSENKI ekranu Na skos: wczytanie fragmentów, kolory i plansza z padami.

import { EFFECTS } from './efekty-logika.js';
import { fmtTime, partInfo, partOf } from './graj-logika.js';
import { icon } from './ikony.js';
import { tr } from './jezyk.js';
import { cover } from './okladka.js';
import { barsOf } from './pole.js';

const LABELS = {
  Drums: 'Bębny',
  Bass: 'Bas',
  Guitar: 'Gitara',
  Vocals: 'Wokal',
  Keys: 'Klawisze',
  'Synths & Other': 'Inne',
};
// Pierwsza piosenka jest pastelowa z czarną falą, a druga mocna z białą.
// Dzięki temu z daleka widać, co jest z której, nawet gdy wszystko jest wyłączone.
const STRONG = {
  Drums: '#f0443e',
  Bass: '#2f6df6',
  Guitar: '#d97706',
  Vocals: '#cf2fb3',
  Keys: '#4f9e00',
  'Synths & Other': '#009e9e',
};
const INK = ['#17151c', '#ffffff'];

// --- wczytanie -------------------------------------------------------------------------

// Wczytywanie co chwilę oddaje głos, żeby obraz i Auto szły dalej w rytmie.
let breath = 0;
async function breathe() {
  if (performance.now() - breath < 8) return;
  await new Promise((ok) => setTimeout(ok));
  breath = performance.now();
}

function toSound(pcm, frames, rate) {
  const sound = new AudioBuffer({ length: frames, sampleRate: rate, numberOfChannels: 2 });
  for (let ch = 0; ch < 2; ch++) {
    const data = sound.getChannelData(ch);
    for (let f = 0; f < frames; f++) data[f] = pcm[2 * f + ch] / 32768;
  }
  return sound;
}

// Kształt fali w rolce: 76 słupków 0..1.
function peaksOf(clip) {
  const [left, right] = [0, 1].map((ch) => clip.getChannelData(ch));
  const peaks = Array.from({ length: 76 }, (_, j) => {
    let p = 0;
    for (let k = Math.floor((j * clip.length) / 76); k < ((j + 1) * clip.length) / 76; k += 4)
      p = Math.max(p, Math.abs(left[k]), Math.abs(right[k]));
    return p;
  });
  const max = Math.max(0.0001, ...peaks);
  return peaks.map((v) => (v / max) ** 0.75);
}

async function unpack(info, pcm, signal) {
  const { columns, frames, rate, shift } = info;
  const count = columns.length;
  const size = 2 * frames;
  if (!count || !frames || !rate || pcm.length !== columns.reduce((n, { parts }) => n + parts.length * size, 0))
    throw Error('Niepełny dźwięk. Spróbuj ponownie.');
  const parts = Object.keys(LABELS).filter((part) => columns.some((col) => col.parts.includes(part)));
  const empty = () => parts.map(() => Array(count).fill(null));
  const data = { parts, columns, frames, rate, shift, count, rows: empty(), shapes: empty(), peaks: empty(), about: empty() };
  let n = 0;
  for (const [c, col] of columns.entries())
    for (const part of col.parts) {
      const r = parts.indexOf(part);
      const clip = toSound(pcm.subarray(size * n, size * (n + 1)), frames, rate);
      data.rows[r][c] = clip;
      data.shapes[r][c] = barsOf(clip);
      data.peaks[r][c] = peaksOf(clip);
      data.about[r][c] = { level: info.levels[n], notes: info.notes[n] };
      n++;
      await breathe();
      signal?.throwIfAborted();
    }
  return data;
}

// Fragmenty piosenki `id`, a z `grid` w tempie i tonacji tamtej.
export async function loadSong(id, grid, signal) {
  const fitted = grid && grid !== id ? '?baza=' + encodeURIComponent(grid) : '';
  const res = await fetch('/api/skos/' + encodeURIComponent(id) + fitted, { signal });
  if (!res.ok) throw Error((await res.json()).detail);
  const info = JSON.parse(res.headers.get('X-Skos'));
  return unpack(info, new Int16Array(await res.arrayBuffer()), signal);
}

// --- plansza ----------------------------------------------------------------------------

// `palette`: 0 pastelowa, 1 mocna. Kolor zostaje przy piosence, gdy druga zejdzie z ekranu.
export function makeDeck(id, song, grid, data, palette) {
  const { parts, columns } = data;
  return {
    ...data,
    id,
    song,
    palette,
    names: parts.map((part) => LABELS[part]),
    colors: parts.map((part) => (palette ? STRONG[part] : partInfo(partOf(part)).color)),
    times: columns.map(({ at }) => fmtTime(at)),
    key: 'skos1:' + JSON.stringify([grid.song.folder, id === grid.id ? null : song.folder, columns]),
    from: 0, // numer pierwszego rzędu
    bindings: {},
    played: null, // co grało ostatnio w miksach A i B
    el: null,
  };
}

const ring =
  '<svg viewBox="0 0 38 38" aria-hidden="true"><circle cx="19" cy="19" r="16" pathLength="100"/></svg>';

// Tytuł, pasek z miejscami w piosence i rząd na każdy instrument.
export function drawSet({ song, parts, names, colors, columns, count, rows, times, frames, rate, palette }) {
  const { duration = columns.at(-1).at + (2 * frames) / rate } = song;
  const percent = (seconds) => ((100 * seconds) / duration).toFixed(1) + '%';
  const head = ({ at }, c) => `
    <button class="head" data-col="${c}" data-binding="col-${c}" data-tip="Włącza cały ten moment piosenki."
      style="--from: ${percent(at)}; --size: ${percent(frames / rate)}"><b translate="no">${times[c]}</b><i></i></button>`;
  const pad = (k) => (clip, c) =>
    clip
      ? `<button class="pad" data-k="${k}" data-c="${c}" data-binding="pad-${k}-${c}"></button>`
      : `<button class="pad empty" data-k="${k}" data-c="${c}" disabled></button>`;
  const line = (row, k) => `
    <div class="track" data-k="${k}" style="--c: ${colors[k]}">
      <button class="mute" data-binding="mute-${k}" data-name="${names[k]}" data-tip="Włącza i wyłącza ten rząd.">${icon(parts[k])}</button>
      <button class="lock" data-binding="lock-${k}" data-tip="Auto i losowanie nie ruszą tego rzędu.">${icon('open', 'loose')}${icon('lock', 'shut')}</button>
    </div>
    ${row.slice(0, count).map(pad(k)).join('')}
    <div class="bank" style="--c: ${colors[k]}"></div>
    <button class="record" data-k="${k}" data-binding="loop-${k}"
      data-tip="Nagrywa Twoją pętlę: graj w tym rzędzie przez dwa takty."><i></i>${ring}</button>`;
  const el = document.createElement('section');
  el.className = palette ? 'set strong' : 'set';
  el.style.setProperty('--rows', rows.length);
  el.style.setProperty('--cols', count);
  el.innerHTML =
    `<div class="title"><button class="eject" data-tip="Zdejmuje tę piosenkę z ekranu.">${icon('close')}</button></div>` +
    `<div></div>${columns.map(head).join('')}` +
    '<div class="bank-label corner">Twoje pętle</div><div class="corner">Pętla</div>' +
    rows.map(line).join('');
  return el;
}

// Nagrane pętle rzędu: grają jak pady, a krzyżyk je usuwa.
export function drawTakes({ el, rows, names, count, from }, remove) {
  let most = 0;
  el.querySelectorAll('.bank').forEach((bank, k) => {
    const takes = rows[k].flatMap((loop, c) => {
      if (c < count || !loop) return [];
      const number = c - count + 1;
      const tile = document.createElement('div');
      tile.className = 'take';
      tile.innerHTML =
        `<button class="pad" data-k="${k}" data-r="${from + k}" data-c="${c}" data-binding="pad-${k}-${c}" ` +
        `aria-label="${names[k]} · Pętla ${number}"></button>` +
        `<button class="remove" aria-label="Usuń pętlę ${number} · ${names[k]}">${icon('close')}</button>`;
      tile.lastElementChild.onclick = () => remove(+tile.firstElementChild.dataset.r, c);
      return [tile];
    });
    bank.replaceChildren(...takes);
    most = Math.max(most, takes.length);
  });
  el.classList.toggle('has-loops', most > 0);
  el.classList.toggle('many-loops', most > 1);
}

// Rzędy dla pola z falami.
export const paintRows = ({ colors, parts, palette }) =>
  colors.map((color, k) => ({ color, ink: INK[palette], beat: parts[k] === 'Drums', order: k }));

// --- rolka -------------------------------------------------------------------------------

// To, co widać, w postaci zrozumiałej dla wątku rysującego rolkę.
export function sceneOf(decks, { frames, rate }) {
  const count = Math.max(...decks.map((deck) => deck.count));
  return {
    frames,
    rate,
    count,
    rows: decks.flatMap(({ names, colors, peaks }, song) =>
      names.map((name, k) => ({
        name: tr(name),
        color: colors[k],
        song,
        peaks: Array.from({ length: count }, (_, c) => peaks[k][c] ?? null),
      })),
    ),
    effects: EFFECTS.map(({ id, key, name }) => ({ id, key, name: tr(name) })),
    songs: decks.map(({ song }) => ({
      title: song.title,
      info: song.bpm + ' BPM' + (song.key ? ' · ' + song.key : ''),
      art: cover(song),
    })),
  };
}
