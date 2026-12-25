// WIDEO z nagranego grania. Klatki rysują i wysyłają wątki w tle (rolka-rysuj.js),
// a serwer skleja je z dźwiękiem.

import { wavOf } from './magnetofon.js';
import { FPS, MIN_SECONDS, PIECE, send, since, trim } from './rolka-logika.js';

const ART = 300; // okładka w pikselach
const THREADS = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 2));

// Wątek nie umie narysować SVG, więc okładki dostaje jako gotowe obrazki.
async function loadArt(svg) {
  const img = new Image();
  const sized = svg.replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${ART}" height="${ART}" `);
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sized);
  await img.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: ART, height: ART });
  canvas.getContext('2d').drawImage(img, 0, 0, ART, ART);
  return createImageBitmap(canvas);
}

// Każdy wolny wątek bierze następną porcję klatek.
async function drawAll(start, pieces, progress) {
  const workers = [];
  let next = 0,
    drawn = 0;
  const run = () =>
    new Promise((ok, no) => {
      const worker = new Worker('/web/rolka-rysuj.js', { type: 'module' });
      workers.push(worker);
      const more = () => (next < pieces ? worker.postMessage({ piece: next++ }) : ok());
      worker.onerror = () => no(Error('Ta przeglądarka nie umie narysować wideo.'));
      worker.onmessage = ({ data }) => {
        if (data.error) no(Error(data.error));
        else if (data.drawn) progress((drawn += data.drawn) / start.total);
        else more();
      };
      worker.postMessage({ start });
      more();
    });
  try {
    await Promise.all(Array.from({ length: Math.min(THREADS, pieces) }, run));
  } finally {
    for (const worker of workers) worker.terminate();
  }
}

// Czy jest z czego robić wideo.
export const longEnough = (take) => take.length >= MIN_SECONDS * take.rate;

// take – nagranie, log – dziennik padów, format – 'tall' albo 'wide', progress – 0..1.
// Zwraca mp4 jako Blob.
export async function makeVideo(take, log, format, progress = () => {}) {
  const { from, to } = trim(take, log);
  const { rate, length, marks } = take;
  const total = Math.max(1, Math.round(((to - from) / rate) * FPS));
  const pieces = Math.ceil(total / PIECE);
  const list = since(log.list, take.frameAt(from) / rate, take.frameAt(to - 1) / rate);
  const scenes = [...new Set(list.map((state) => state.scene).filter(Boolean))];
  const art = await Promise.all(scenes.map(({ songs }) => Promise.all(songs.map((song) => loadArt(song.art)))));
  const job = crypto.randomUUID().replaceAll('-', '');
  const start = { job, format, list, scenes, art, marks, rate, length, from, total };
  await drawAll(start, pieces, (part) => progress(0.95 * Math.min(1, part)));

  const body = new FormData();
  body.append('dzwiek', wavOf(take, { from, to }), 'dzwiek.wav');
  body.append('porcje', pieces);
  const res = await send('/api/rolka/' + job, body);
  progress(1);
  return res.blob();
}
