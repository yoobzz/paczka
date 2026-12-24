// NAGRYWANIE gry: przycisk NAGRAJ z zegarem i karta, na której słuchasz nagrania
// i zapisujesz je jako dźwięk albo wideo.

import { fmtTime } from './graj-logika.js';
import { tr } from './jezyk.js';
import { boost, downloadFile, outline, wavOf } from './magnetofon.js';
import { longEnough, makeVideo } from './rolka.js';
import { say, tap } from './skos-ekran.js';

const $ = (s) => document.querySelector(s);
const LONGEST = 600; // sekund
const BARS = 72;

let app; // { sound, title, stop }
// Drugie kliknięcie wyrzuca nagranie, ale nie odruchowe zaraz po pierwszym i nie po długiej przerwie.
const CONFIRM = [700, 6000]; // milisekund od ostrzeżenia

let busy = false; // włącza się albo kończy
let making = 0; // ile wideo właśnie powstaje
let warned = -Infinity; // kiedy ostrzegliśmy, że nagranie przepadnie
let shown = null; // nagranie na karcie: { take, log, name, saved, url }
const player = new Audio();
export let recording = false;

// --- nagrywanie ---------------------------------------------------------------------------

export async function toggle() {
  if (busy || (!recording && precious())) return;
  busy = true;
  await (recording ? finish() : begin());
  busy = false;
}

// Czy na karcie leży nagranie, którego nie da się odzyskać. Pierwsza próba wyrzucenia go tylko ostrzega.
const unsaved = () => shown?.name === 'Nagranie' && !shown.saved;
function precious() {
  const since = performance.now() - warned;
  if (!unsaved() || (since > CONFIRM[0] && since < CONFIRM[1])) return false;
  warned = performance.now();
  tap($('#card'));
  say('Nagranie nie jest jeszcze zapisane. Zrób to jeszcze raz, żeby je wyrzucić.', true);
  return true;
}

async function begin() {
  close();
  const { sound } = app;
  if (!(await sound.record())) {
    say('Ta przeglądarka nie umie nagrywać.', true);
    return;
  }
  recording = true;
  show();
  say(sound.running ? 'Nagrywam.' : 'Nagranie ruszy z pierwszym dźwiękiem.', !sound.running);
}

async function finish() {
  recording = false;
  show();
  const { take, log } = await app.sound.finish();
  if (!take.length) return say('Nic nie zagrało, więc nie ma czego zapisać.', true);
  open({ take, log, name: 'Nagranie' });
}

function show() {
  const rec = $('#rec');
  rec.setAttribute('aria-pressed', recording);
  rec.setAttribute('aria-label', recording ? 'Zakończ nagranie' : 'Nagraj');
  $('#clock').hidden = !recording;
  $('#clock').textContent = fmtTime(0);
}

// Wołane z każdą klatką obrazu.
export function tick() {
  if (!recording) return;
  const seconds = app.sound.recorded;
  const text = fmtTime(seconds);
  if ($('#clock').textContent !== text) $('#clock').textContent = text;
  if (seconds < LONGEST || busy) return;
  toggle().then(() => say('Nagranie ma już 10 minut, więc je kończę.', true));
}

// --- karta ------------------------------------------------------------------------------------

function open({ take, log, name }) {
  close();
  warned = -Infinity;
  shown = { take, log, name, title: app.title(), saved: false };
  const wide = 100 / BARS;
  $('#shape').innerHTML = outline(take, BARS)
    .map((v, i) => `<i style="left: ${(i * wide).toFixed(2)}%; height: ${Math.round(8 + 92 * v)}%"></i>`)
    .join('');
  $('#cardName').textContent = name;
  $('#cardTime').textContent = fmtTime(take.length / take.rate);
  $('#card').hidden = false;
  say('');
}

export function close() {
  if (!shown) return;
  pause();
  URL.revokeObjectURL(shown.url);
  shown = null;
  $('#card').hidden = true;
}

// Zapis dźwięku jest pogłośniony, bo pady same z siebie grają cicho.
const soundFile = ({ take }) => wavOf(take, { gain: boost(take) });

export function pause() {
  player.pause();
  $('#listen').classList.remove('on');
  $('#listen').setAttribute('aria-label', 'Posłuchaj');
}
function listen() {
  if (!player.paused) return pause();
  app.stop();
  if (!shown.url) {
    shown.url = URL.createObjectURL(soundFile(shown));
    player.src = shown.url;
  }
  player.play();
  $('#listen').classList.add('on');
  $('#listen').setAttribute('aria-label', 'Zatrzymaj odsłuch');
  follow();
}
function follow() {
  const part = player.duration ? player.currentTime / player.duration : 0;
  $('#shape').style.setProperty('--at', part);
  [...$('#shape').children].forEach((bar, i) => bar.classList.toggle('gone', (i + 0.5) / BARS <= part));
  if (!player.paused) requestAnimationFrame(follow);
}
function seek(e) {
  const { left, width } = $('#shape').getBoundingClientRect();
  if (player.paused) listen();
  const go = () => (player.currentTime = Math.max(0, Math.min(1, (e.clientX - left) / width)) * player.duration);
  if (player.duration) go();
  else player.addEventListener('loadedmetadata', go, { once: true });
}

function saveSound() {
  downloadFile(soundFile(shown), shown.title + ' - ' + tr('na żywo') + '.wav');
  shown.saved = true;
  say('Dźwięk jest w Pobranych.', true);
}

async function saveVideo(button, format) {
  const source = shown;
  const { take, log, title } = source;
  if (!longEnough(take)) return say('Wideo potrzebuje co najmniej 3 sekund grania.', true);
  const buttons = [$('#saveTall'), $('#saveWide')];
  const label = button.querySelector('span'),
    name = label.textContent;
  for (const b of buttons) b.disabled = true;
  button.classList.add('busy');
  say('Robię wideo. Możesz grać dalej.', true);
  making++;
  try {
    const video = await makeVideo(take, log, format, (part) => {
      label.textContent = Math.round(100 * part) + '%';
      button.style.setProperty('--done', part);
    });
    downloadFile(video, title + ' - ' + tr('na żywo') + '.mp4');
    source.saved = true;
    say('Wideo jest w Pobranych.', true);
  } catch (error) {
    if (!shown && !recording) open(source); // kartę zamknięto w trakcie, a to jedyna kopia nagrania
    say('Nie udało się zrobić wideo. ' + error.message, true);
  }
  making--;
  label.textContent = name;
  button.classList.remove('busy');
  button.style.removeProperty('--done');
  for (const b of buttons) b.disabled = false;
}

// Ostatnie sekundy, gdy coś wyszło, a nagrywanie nie było włączone.
async function rescue() {
  if (precious()) return;
  const last = await app.sound.last();
  if (!last) return say('Najpierw zagraj kilka dźwięków.', true);
  open({ ...last, name: 'Ostatnie sekundy' });
  tap($('#listen'));
}

export function bindTakes(actions) {
  app = actions;
  $('#rec').onclick = toggle;
  $('#saveLive').onclick = rescue;
  $('#listen').onclick = listen;
  $('#shape').onclick = seek;
  $('#saveSound').onclick = saveSound;
  $('#saveTall').onclick = (e) => saveVideo(e.currentTarget, 'tall');
  $('#saveWide').onclick = (e) => saveVideo(e.currentTarget, 'wide');
  $('#closeCard').onclick = () => precious() || close();
  player.onended = () => {
    pause();
    player.currentTime = 0;
    follow();
  };
  // Nagranie istnieje tylko na tej stronie, więc przeglądarka zapyta przed jej zamknięciem.
  addEventListener('beforeunload', (e) => {
    if (recording || making || unsaved()) e.preventDefault();
  });
}
