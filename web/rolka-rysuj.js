// Rysuje klatki rolki w osobnym wątku: granie się nie zacina, a karta w tle nie zwalnia pracy.

import { heard } from './efekty-logika.js';
import { Dziennik, FPS, REEL, clockOf, layout, lit, sounded } from './rolka-logika.js';

const BG = '#15151a';
const PAD = '#303037';
const INK = '#19171d';
const FG = '#faf9f5';
const DIM = '#a9a7b5';
const LAV = '#c1afff';
const OFF = '#35343c';
const LOGO = [
  'M0 8 17 0l17 8-17 8zM0 12l17 8 17-8v6l-17 8L0 18z',
  'M0 22l17 8 17-8v3l-17 8L0 25z',
];
const FLASH = 0.3; // sekundy błysku po uderzeniu w pad
const GLOW = 0.12; // tyle gaśnie poprzedni pad
const HEAD = 212; // góra tytułu
const FOOT = 1500; // środek znaku na dole

const font = (size, weight = 700) => `${weight} ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
const ease = (x) => 1 - (1 - x) ** 3;

function mix(a, b, part) {
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [x, y] = [rgb(a), rgb(b)];
  return 'rgb(' + x.map((v, i) => Math.round(v * part + y[i] * (1 - part))).join(',') + ')';
}

// --- gotowe obrazki padów -------------------------------------------------------

function padImage({ w, h }, color, peaks, on) {
  const canvas = new OffscreenCanvas(Math.round(w), Math.round(h));
  const g = canvas.getContext('2d');
  g.fillStyle = on ? color : mix(color, PAD, 0.06);
  g.globalAlpha = peaks ? 1 : 0.35;
  g.beginPath();
  g.roundRect(0, 0, w, h, 20);
  g.fill();
  if (!peaks) return canvas;
  g.fillStyle = on ? INK : color;
  g.globalAlpha = on ? 0.9 : 0.55;
  const side = w * 0.09;
  const step = (w - 2 * side) / peaks.length;
  peaks.forEach((v, i) => {
    const half = 1.5 + h * 0.31 * v;
    g.fillRect(side + i * step, h / 2 - half, step * 0.66, 2 * half);
  });
  return canvas;
}

// `rows` to rzędy, które w ogóle zagrały. Przy dwóch piosenkach wszystkie byłyby za małe.
function prepare(scene, art, withEffects, rows) {
  const box = layout(rows.length, scene.count, withEffects ? scene.effects.length : 0);
  return {
    ...box,
    rows,
    images: rows.map((r, k) =>
      scene.rows[r].peaks.map((peaks, c) => ({
        off: padImage(box.pads[k][c], scene.rows[r].color, peaks, false),
        on: padImage(box.pads[k][c], scene.rows[r].color, peaks, true),
      })),
    ),
    art,
  };
}

// --- tytuł ------------------------------------------------------------------------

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

function drawTitle(g, { songs }, art) {
  const size = songs.length > 1 ? 124 : 156;
  songs.forEach((_, i) => {
    g.save();
    g.beginPath();
    g.roundRect(60 + i * (size + 14), HEAD, size, size, 14);
    g.clip();
    g.drawImage(art[i], 60 + i * (size + 14), HEAD, size, size);
    g.restore();
  });
  const x = 60 + songs.length * (size + 14) + 18;
  const width = REEL.w - 60 - x;
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  if (songs.length > 1) {
    g.font = font(42);
    songs.forEach((song, i) => {
      g.fillStyle = i ? LAV : FG;
      g.fillText((i ? '× ' : '') + lines(g, song.title, width - (i ? 40 : 0), 1)[0], x, HEAD + 52 + i * 56);
    });
    return;
  }
  g.font = font(50);
  const title = lines(g, songs[0].title, width, 2);
  const top = HEAD + size / 2 - (title.length * 56 + 44) / 2 + 42;
  g.fillStyle = FG;
  title.forEach((line, i) => g.fillText(line, x, top + i * 56));
  g.font = font(32, 500);
  g.fillStyle = DIM;
  g.fillText(songs[0].info, x, top + title.length * 56 - 6);
}

function drawBrand(g) {
  g.save();
  g.translate(60, FOOT - 27);
  g.scale(1.6, 1.6);
  g.fillStyle = LAV;
  for (const path of LOGO) g.fill(new Path2D(path));
  g.restore();
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.fillStyle = FG;
  g.font = font(58);
  g.fillText('paczka', 130, FOOT - 4);
  g.textAlign = 'right';
  g.fillStyle = DIM;
  g.font = font(30, 500);
  g.fillText('github.com/yoobzz/paczka', REEL.w - 60, FOOT + 2);
}

// --- jedna klatka ---------------------------------------------------------------------

function drawLit(g, box, image, color, pad, level, strength = 1) {
  const hit = Math.max(0, 1 - pad.since / FLASH);
  const scale = 1 + 0.06 * hit * hit + 0.018 * level;
  g.save();
  g.translate(box.x + box.w / 2, box.y + box.h / 2);
  if (hit > 0 && strength === 1) {
    const grow = 20 * ease(1 - hit);
    g.globalAlpha = 0.85 * hit;
    g.strokeStyle = color;
    g.lineWidth = 6;
    g.beginPath();
    g.roundRect(-box.w / 2 - grow, -box.h / 2 - grow, box.w + 2 * grow, box.h + 2 * grow, 20 + grow);
    g.stroke();
  }
  g.globalAlpha = strength;
  g.scale(scale, scale);
  g.drawImage(image, -box.w / 2, -box.h / 2, box.w, box.h);
  if (strength === 1) {
    g.beginPath();
    g.roundRect(-box.w / 2, -box.h / 2, box.w, box.h, 20);
    g.clip();
    g.fillStyle = 'rgba(255,255,255,.22)';
    g.fillRect(-box.w / 2, -box.h / 2, pad.pos * box.w, box.h);
    g.fillStyle = '#fff';
    g.fillRect(-box.w / 2 + pad.pos * box.w - 2, -box.h / 2, 4, box.h);
  }
  g.restore();
}

// Strzałki pod padami: świeci ta, którą trzymasz.
function drawEffects(g, boxes, effects, fx, t) {
  boxes.forEach(({ x, y, w, h }, i) => {
    const { id, key, name } = effects[i];
    const since = id === 'lift' ? fx?.lift : fx?.time?.id === id ? fx.time.at : null;
    const on = since != null;
    const hit = on ? Math.max(0, 1 - (t - since) / FLASH) : 0;
    g.save();
    g.translate(x + w / 2, y + h / 2);
    g.scale(1 + 0.06 * hit * hit, 1 + 0.06 * hit * hit);
    g.fillStyle = on ? LAV : OFF;
    g.beginPath();
    g.roundRect(-w / 2, -h / 2, w, h, 20);
    g.fill();
    g.fillStyle = on ? INK : LAV;
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.font = font(38);
    const arrow = g.measureText(key).width;
    g.font = font(28, 600);
    const [label] = lines(g, name, w - arrow - 44, 1);
    const left = -(arrow + 12 + g.measureText(label).width) / 2;
    g.fillText(label, left + arrow + 12, 2);
    g.font = font(38);
    g.fillText(key, left, 0);
    g.restore();
  });
}

function draw(g, log, t, ready) {
  const state = log.at(t) ?? { ...log.list[0], voices: [], playing: false, fx: null };
  const { scene } = state;
  const { rows, pads, images, art, beats, effects } = ready.get(scene);
  g.globalAlpha = 1;
  g.fillStyle = BG;
  g.fillRect(0, 0, REEL.w, REEL.h);
  drawTitle(g, scene, art);

  const before = log.at(t - GLOW);
  rows.forEach((r, k) => {
    const row = scene.rows[r];
    const now = lit(state.voices[r], t, scene, heard(state.fx?.time, t));
    const last =
      before?.scene === scene
        ? lit(before.voices[r], t - GLOW, scene, heard(before.fx?.time, t - GLOW))
        : null;
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    g.font = font(30);
    g.globalAlpha = now ? 1 : 0.45;
    g.fillStyle = row.color;
    g.fillText(row.name, pads[k][0].x + 2, pads[k][0].y - 14);
    g.globalAlpha = 1;
    pads[k].forEach((box, c) => g.drawImage(images[k][c].off, box.x, box.y, box.w, box.h));
    if (last && last.c !== now?.c)
      drawLit(g, pads[k][last.c], images[k][last.c].on, row.color, { since: 9, pos: 0 }, 0, 0.45);
    if (now) {
      const peaks = row.peaks[now.c] ?? [0];
      const level = peaks[Math.min(peaks.length - 1, Math.floor(now.pos * peaks.length))];
      drawLit(g, pads[k][now.c], images[k][now.c].on, row.color, now, level);
    }
  });

  drawEffects(g, effects, scene.effects, state.fx, t);

  const length = scene.frames / scene.rate;
  const phase = (((t - state.started) % length) + length) % length;
  const each = (beats.w - 7 * 12) / 8;
  for (let i = 0; i < 8; i++) {
    g.fillStyle = state.playing && i === Math.floor((phase / length) * 8) ? LAV : OFF;
    g.beginPath();
    g.roundRect(beats.x + i * (each + 12), beats.y, each, beats.h, 6);
    g.fill();
  }
  drawBrand(g);
}

// --- praca ------------------------------------------------------------------------------

// Klatki od `first` do `last` rolki, która zaczyna się od ramki `from` nagrania.
async function work({ list, scenes, art, marks, rate, length, from, first, last }) {
  const log = new Dziennik(list);
  const clock = clockOf(marks);
  const withEffects = list.some(({ fx }) => fx);
  const ready = new Map(
    scenes.map((scene, i) => [scene, prepare(scene, art[i], withEffects, sounded(list, scene))]),
  );
  const canvas = new OffscreenCanvas(REEL.w, REEL.h);
  const g = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  const frames = [];
  for (let k = first; k < last; k++) {
    // Środek klatki: pad zapala się najwyżej pół klatki od swojego dźwięku.
    const i = Math.round(from + ((k + 0.5) / FPS) * rate);
    draw(g, log, clock(Math.min(length - 1, i)) / rate, ready);
    frames.push(await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 }));
    if (frames.length % 10 === 0) postMessage({ done: frames.length });
  }
  return new Blob(frames);
}

onmessage = ({ data }) =>
  work(data).then(
    (frames) => postMessage({ frames }),
    (error) => postMessage({ error: String(error) }),
  );
