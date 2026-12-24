// Rysuje wideo w osobnym wątku: granie się nie zacina, a karta w tle nie zwalnia pracy.
// Pady rysuje ten sam kod co ekran (pole-rysuj.js), tylko z dziennika zamiast na żywo.

import { heard } from './efekty-logika.js';
import { paths } from './ikony.js';
import { blend, scramble } from './pole-logika.js';
import { Paint } from './pole-rysuj.js';
import { Dziennik, FORMATS, FPS, PIECE, clockOf, hearing, layout, lit, sounded } from './rolka-logika.js';

const ZOOM = 2; // pikseli na punkt
const INK = '#17151c';
const GREY = '#6f6a80';
const FAINT = '#d6d3df';
const PALE = '#f3eeff';
const LAV = '#b79cff';
const DEEP = '#6f4fb0';
const LOGO = 'M0 8 17 0l17 8-17 8zM0 12l17 8 17-8v6l-17 8L0 18zM0 22l17 8 17-8v3l-17 8L0 25z';

const font = (size, weight = 700) => `${weight} ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`;

// --- napisy i ikony --------------------------------------------------------------------

function box(g, x, y, w, h, radius) {
  g.beginPath();
  g.roundRect(x, y, w, h, radius);
  g.fill();
}

const drawn = new Map();
function drawIcon(g, name, x, y, size, color) {
  if (!drawn.has(name)) drawn.set(name, new Path2D(paths[name]));
  g.save();
  g.translate(x - size / 2, y - size / 2);
  g.scale(size / 24, size / 24);
  Object.assign(g, { strokeStyle: color, lineWidth: 1.9, lineCap: 'round', lineJoin: 'round' });
  g.stroke(drawn.get(name));
  g.restore();
}

// Dzieli tekst na najwyżej `limit` linii, a za długi kończy kropkami.
function lines(g, text, width, limit) {
  const out = [];
  let rest = text.trim().split(/\s+/);
  while (rest.length && out.length < limit) {
    let n = 1;
    while (n < rest.length && g.measureText(rest.slice(0, n + 1).join(' ')).width <= width) n++;
    if (out.length === limit - 1) n = rest.length;
    out.push(rest.slice(0, n).join(' '));
    rest = rest.slice(n);
  }
  return out.map((line) => {
    let cut = line;
    while (cut.length > 1 && g.measureText(cut + (cut === line ? '' : '…')).width > width) cut = cut.slice(0, -1);
    return cut === line ? line : cut.trimEnd() + '…';
  });
}

// Płyta, która kręci się tak, jak gra muzyka, a obok tytuł.
function drawTitle(g, { x, y, w, h }, { title, info }, art, angle) {
  g.save();
  g.translate(x + h / 2, y + h / 2);
  g.rotate((angle * Math.PI) / 180);
  g.beginPath();
  g.arc(0, 0, h / 2, 0, 7);
  g.clip();
  g.drawImage(art, -h / 2, -h / 2, h, h);
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(0.155 * h, -0.045 * h, 0.055 * h, 0, 7);
  g.fill();
  g.restore();

  const big = h > 60;
  const [size, small, step] = big ? [23, 14.5, 26] : [17.5, 12.5, 21];
  const left = x + h + (big ? 15 : 11);
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  g.font = font(size);
  const rows = lines(g, title, x + w - left, big ? 2 : 1);
  const top = y + h / 2 - (rows.length * step + small + 2) / 2 + 0.82 * size;
  g.fillStyle = INK;
  rows.forEach((row, i) => g.fillText(row, left, top + i * step));
  g.font = font(small, 500);
  g.fillStyle = GREY;
  g.fillText(info, left, top + rows.length * step - (big ? 4 : 3));
}

// Instrument świeci, gdy jego rząd gra, i rośnie z głośnością.
function drawTile(g, { x, y, w, h }, { name, part, color, ink }, on, level) {
  const size = Math.min(w, h);
  const named = size >= 46;
  const middle = [x + w / 2, y + h / 2];
  if (on) {
    g.fillStyle = color;
    box(g, middle[0] - size / 2, middle[1] - size / 2, size, size, 0.31 * size);
  }
  const paint = on ? ink : blend(color, '#000000', 0.68);
  drawIcon(g, part, middle[0], middle[1] - (named ? 0.13 * size : 0), (named ? 0.46 : 0.62) * size * (1 + 0.26 * level), paint);
  if (!named) return;
  g.font = font(Math.min(11.5, 0.205 * size), 600);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillStyle = paint;
  g.fillText(name, middle[0], middle[1] + 0.33 * size);
}

function drawEffect(g, { x, y, w, h }, { id, name }, on) {
  g.save();
  g.translate(x + w / 2, y + h / 2);
  if (on) g.scale(0.95, 0.86);
  g.fillStyle = on ? LAV : PALE;
  box(g, -w / 2, -h / 2, w, h, 14);
  g.font = font(13, 600);
  const color = on ? INK : DEEP;
  const [label] = lines(g, name, w - 46, 1);
  const wide = 22 + 7 + g.measureText(label).width;
  drawIcon(g, id, -wide / 2 + 11, 0, 22, color);
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(label, -wide / 2 + 29, 0.5);
  g.restore();
}

function drawFoot(g, { beats, brand }, beat) {
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i === beat ? INK : FAINT;
    g.beginPath();
    g.arc(beats.x + 6 + i * 17, beats.y, i === beat ? 5.6 : 3.4, 0, 7);
    g.fill();
  }
  g.textAlign = 'right';
  g.textBaseline = 'middle';
  g.fillStyle = GREY;
  g.font = font(12.5, 500);
  const link = 'github.com/yoobzz/paczka';
  g.fillText(link, brand.x, brand.y + 1);
  const left = brand.x - g.measureText(link).width - 12;
  g.fillStyle = INK;
  g.font = font(21);
  g.fillText('paczka', left, brand.y);
  g.save();
  g.translate(left - g.measureText('paczka').width - 28, brand.y - 10);
  g.scale(0.62, 0.62);
  g.fill(new Path2D(LOGO));
  g.restore();
}

// --- kadr -------------------------------------------------------------------------------

// Jeden zestaw piosenek na ekranie. Pokazuje tylko te rzędy, które w ogóle zagrały.
class View {
  constructor(g, scene, art, { list, format }) {
    const played = sounded(list, scene);
    const songs = scene.songs
      .map((song, i) => ({ song, art: art[i], rows: played.filter((r) => scene.rows[r].song === i) }))
      .filter(({ rows }) => rows.length);
    const withEffects = list.some(({ fx }) => fx);
    this.box = layout(format, songs.map(({ song, rows }) => ({ rows: rows.length, cols: song.count })), withEffects);
    this.rows = songs.flatMap(({ rows }) => rows);
    this.lines = this.box.songs.flatMap(({ rows }) => rows);
    Object.assign(this, { g, scene, songs, dna: 0, picks: [], fx: null, beat: -1, paint: new Paint(g) });
    const rows = this.rows.map((r, k) => ({ ...scene.rows[r], order: k, born: -9 }));
    this.paint.exchange(0, 0, rows, (k, c) => scramble(scene.rows[this.rows[k]].shapes[c], this.dna));
    this.paint.setPads(
      this.lines.flatMap(({ pads }, k) =>
        pads.map((pad, c) => ({ r: k, c, key: k + ' ' + c, empty: !rows[k].shapes[c], ...pad })),
      ),
    );
    this.paint.reshape();
    for (const { pads } of this.paint.rows) for (const pad of pads) if (pad.bars) pad.shown.set(pad.bars);
  }

  // Stan z chwili `t` zegara audio, a `time` to chwila wideo.
  step(time, state, t) {
    const { scene, rows, paint } = this;
    if (state.dna !== this.dna) {
      this.dna = state.dna;
      paint.reshape();
    }
    const live = hearing(state, t);
    const source = heard(state.fx?.time, t);
    const pads = rows.map((r) => lit(state.voices[r], t, scene, source));
    const before = this.picks;
    this.picks = pads.map((pad, k) => ({ c: pad?.c ?? before[k]?.c, on: !!pad }));
    paint.follow({ picks: this.picks.map(({ c }) => c), muted: pads.map((pad) => !pad), locks: [] });
    this.picks.forEach(({ c, on }, k) => {
      if (on && (c !== before[k]?.c || !before[k].on)) paint.hit(k, c, 0.8);
    });
    this.press(state.fx, before.length > 0);
    paint.step(time, { ...live, rows: rows.map((r, k) => live.rows[r] && { ...live.rows[r], head: pads[k].pos }) });
    this.beat = state.playing ? live.beat : -1;
  }

  // Od wciśniętego efektu idzie fala.
  press(fx, wave) {
    const held = [fx?.time?.id, fx?.lift != null ? 'lift' : null].filter(Boolean);
    this.box.effects.forEach(({ x, y, w, h }, i) => {
      const { id } = this.scene.effects[i];
      if (wave && held.includes(id) && !this.held.includes(id)) this.paint.splash(x + w / 2, y + h / 2, 0.9);
    });
    this.held = held;
  }

  draw(angle) {
    const { g, box, songs } = this;
    songs.forEach(({ song, art }, i) => drawTitle(g, box.songs[i].title, song, art, angle));
    this.lines.forEach(({ tile }, k) =>
      drawTile(g, tile, this.scene.rows[this.rows[k]], this.picks[k].on, this.paint.rows[k].level),
    );
    this.paint.paint();
    box.effects.forEach((place, i) => {
      const effect = this.scene.effects[i];
      drawEffect(g, place, effect, this.held.includes(effect.id));
    });
    drawFoot(g, box, this.beat);
  }
}

// --- film --------------------------------------------------------------------------------

class Film {
  constructor(data) {
    Object.assign(this, data, { k: 0, angle: 0, speed: 0, views: new Map() });
    this.log = new Dziennik(data.list);
    this.clock = clockOf(data.marks);
    const { w, h } = FORMATS[data.format];
    this.canvas = new OffscreenCanvas(w * ZOOM, h * ZOOM);
    this.g = this.canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  }

  view(scene) {
    if (!this.views.has(scene)) this.views.set(scene, new View(this.g, scene, this.art[this.scenes.indexOf(scene)], this));
    return this.views.get(scene);
  }

  // Ruch zależy od tego, co było wcześniej, więc liczymy każdą klatkę, także tę, którą rysuje inny wątek.
  step() {
    const { from, rate, length, log } = this;
    // Środek klatki: pad zapala się najwyżej pół klatki od swojego dźwięku.
    const i = Math.round(from + ((this.k + 0.5) / FPS) * rate);
    const t = this.clock(Math.min(length - 1, i)) / rate;
    const state = log.at(t) ?? { ...log.list[0], voices: [], playing: false, fx: null };
    this.now = this.view(state.scene);
    this.now.step(this.k / FPS, state, t);
    const goal = state.playing ? hearing(state, t).turn : 0;
    this.speed += (goal - this.speed) * (1 - Math.exp(-7 / FPS));
    this.angle = (this.angle + (200 * this.speed) / FPS) % 360;
    this.k++;
  }

  draw() {
    const { g, canvas } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.scale(ZOOM, ZOOM);
    this.now.draw(this.angle);
  }

  // Kolejne klatki `n`-tej porcji jako sklejone pliki JPEG.
  async piece(n, progress) {
    const first = n * PIECE;
    const last = Math.min(this.total, first + PIECE);
    while (this.k < first) this.step();
    const frames = [];
    while (this.k < last) {
      this.step();
      this.draw();
      frames.push(await this.canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 }));
      if (frames.length % 10 === 0) progress(10);
    }
    return new Blob(frames);
  }
}

let film;
async function work({ start, piece }) {
  if (start) {
    film = new Film(start);
    return;
  }
  const frames = await film.piece(piece, (drawn) => postMessage({ drawn }));
  const res = await fetch(`/api/rolka/${film.job}/${piece}?fps=${FPS}`, { method: 'POST', body: frames });
  if (!res.ok) throw Error((await res.json()).detail);
  postMessage({ sent: piece });
}
onmessage = ({ data }) => work(data).catch((error) => postMessage({ error: error.message }));
