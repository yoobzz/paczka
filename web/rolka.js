// ROLKA: pionowe wideo z nagranego grania. Klatki rysują wątki w tle (rolka-rysuj.js),
// a serwer skleja je z dźwiękiem.

import { encodeWav } from './graj-dzwiek.js';
import { FPS, MIN_SECONDS, trim } from './rolka-logika.js';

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

function sound(take, from, to) {
  const length = to - from;
  const fade = (i, n) => Math.min(1, i / n);
  const channels = take.channels.map((data) =>
    data.slice(from, to).map((v, i) => v * fade(i, take.rate * 0.004) * fade(length - 1 - i, take.rate * 0.015)),
  );
  return encodeWav({
    length,
    sampleRate: take.rate,
    numberOfChannels: channels.length,
    getChannelData: (c) => channels[c],
  });
}

// Dzieli klatki po równo między wątki. Zwraca je po kolei jako jeden Blob.
async function drawAll(job, total, progress) {
  const done = Array(THREADS).fill(0);
  const workers = done.map(() => new Worker('/web/rolka-rysuj.js', { type: 'module' }));
  try {
    const parts = await Promise.all(
      workers.map(
        (worker, i) =>
          new Promise((ok, no) => {
            worker.onerror = () => no(Error('Ta przeglądarka nie umie narysować wideo.'));
            worker.onmessage = ({ data }) => {
              if (data.error) no(Error(data.error));
              else if (data.frames) ok(data.frames);
              else {
                done[i] = data.done;
                progress(done.reduce((a, b) => a + b) / total);
              }
            };
            const [first, last] = [i, i + 1].map((n) => Math.round((n * total) / THREADS));
            worker.postMessage({ ...job, first, last });
          }),
      ),
    );
    return new Blob(parts);
  } finally {
    for (const worker of workers) worker.terminate();
  }
}

// Czy jest z czego robić rolkę.
export const longEnough = (take) => take.length >= MIN_SECONDS * take.rate;

// take – kopia taśmy, log – dziennik padów, progress – 0..1. Zwraca mp4 jako Blob.
export async function makeReel(take, log, progress = () => {}) {
  const { from, to } = trim(take, log);
  const { rate, length, marks } = take;
  const total = Math.floor(((to - from) / rate) * FPS);
  const scenes = [...new Set(log.list.map((state) => state.scene).filter(Boolean))];
  const art = await Promise.all(scenes.map(({ songs }) => Promise.all(songs.map((song) => loadArt(song.art)))));
  const job = { list: log.list, scenes, art, marks, rate, length, from };
  const frames = await drawAll(job, total, (part) => progress(0.85 * part));

  const body = new FormData();
  body.append('klatki', frames, 'klatki.mjpeg');
  body.append('dzwiek', sound(take, from, to), 'dzwiek.wav');
  body.append('fps', FPS);
  const res = await fetch('/api/rolka', { method: 'POST', body });
  if (!res.ok) throw Error((await res.json()).detail);
  progress(1);
  return res.blob();
}
