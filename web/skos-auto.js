// AUTO na ekranie: przycisk z robotem, cztery style i nazwa części, która teraz gra.
// Co zagrać, wymyśla auto-logika.js, a w rytmie pilnuje tego auto.js.

import { MODES } from './auto-logika.js';
import { Autopilot } from './auto.js';
import { AUTO } from './efekty.js';
import { STEPS, loopBars, scramble } from './pole-logika.js';
import { listen } from './pole.js';
import { say } from './skos-ekran.js';
import { mapping } from './skos-klawisze.js';
import { S, state } from './skos-stan.js';

const $ = (s) => document.querySelector(s);
const KEY = 'skos-auto'; // ostatnio wybrany styl

let app; // { sound, effects, start, update, remember, hit }
let pilot;
let active = false;
let mode = MODES[0].id;
let named = null; // część, której nazwa jest na ekranie

export const autoOn = () => active;

// --- co Auto wie o padach ----------------------------------------------------------------

// Uderzenia w samych słupkach: tam, gdzie głośność nagle rośnie.
const rises = (env) =>
  env.flatMap((v, i) => (v > 0.35 && v - env[(i + STEPS - 1) % STEPS] > 0.2 ? [{ at: i / STEPS, power: v }] : []));

function aboutPad(deck, k, c) {
  const { dna } = state();
  const { level, notes } = deck.about[k][c];
  const env = [...scramble(deck.shapes[k][c], dna)];
  const halves = [0, 1, 2, 3].map((q) => [...notes.slice(12 * q, 12 * q + 12)].map((digit) => digit / 9));
  return {
    at: deck.columns[c].at,
    level,
    env,
    hits: dna ? rises(env) : listen(deck.rows[k][c]).hits,
    notes: notes.length ? halves : null,
  };
}
function aboutLoop(deck, k, { phase, hits }) {
  const env = [...loopBars({ phase, hits }, deck.frames, (c) => scramble(deck.shapes[k][c], state().dna))];
  const at = (start) => ((phase + start) % deck.frames) / deck.frames;
  return { loop: true, env, hits: hits.map(([start]) => ({ at: at(start), power: 1 })) };
}
const tracks = () =>
  S.decks.flatMap((deck, song) =>
    deck.rows.map((row, k) => ({
      part: deck.parts[k],
      name: deck.names[k],
      song,
      clips: row.map((clip, c) => clip && (c < deck.count ? aboutPad(deck, k, c) : aboutLoop(deck, k, clip))),
    })),
  );

// --- włączanie ---------------------------------------------------------------------------

function toggle() {
  if (active) {
    stopAuto();
    say(app.sound.running ? 'Auto wyłączone. Miks gra dalej.' : 'Auto wyłączone.');
    return;
  }
  active = true;
  app.remember();
  pilot.forget();
  show();
  if (app.sound.running) playAuto();
  else app.start();
  say('Auto gra. Twój pad przejmuje rząd na dwa takty, a kłódka na stałe.');
}

export function stopAuto() {
  active = false;
  pilot.stop();
  show();
  app.update(); // rzędy, które Auto zostawiło w przerwie motywu, grają dalej
}

// Muzyka ruszyła albo zmienił się styl.
export function playAuto() {
  if (!active) return;
  if (pilot.stop()) app.update();
  pilot.start(tracks(), mode, { keep: true });
}

function choose(id) {
  mode = id;
  try {
    localStorage.setItem(KEY, id);
  } catch {} // bez zapisu styl wróci do pierwszego przy następnym otwarciu
  show();
  if (app.sound.running) playAuto();
}

// --- co robisz Ty --------------------------------------------------------------------------

export const took = (r, on) => pilot.took(r, on);
export const tookAll = (from, to) => active && pilot.tookAll(from, to);
export const autoRows = (from, gone, extra) => pilot.exchange(from, gone, extra);
// Miks `side` stał się kopią bieżącego.
export const autoCopy = (side) => pilot.copy(side);
// Czy rząd gra, także wtedy, gdy Auto robi w nim akurat krótką przerwę. Po Stopie liczy się to, co na ekranie.
export const soundsOn = (r) => !state().muted[r] || (app.sound.running && pilot.resting(r));
// Zakończ te przerwy, zanim zmienisz cały miks, bo inaczej rząd zostałby wyłączony.
export const fillGaps = () => pilot.fill();
// Doszła albo zniknęła pętla, piosenka lub poziom DNA.
export const learn = () => active && pilot.setTracks(tracks());

// --- ekran ---------------------------------------------------------------------------------

function show() {
  document.body.classList.toggle('auto', active);
  $('#auto').setAttribute('aria-pressed', active);
  $('#modes').hidden = !active;
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', b.dataset.mode === mode);
}

function showPart({ name, from, to, next }, n, waiting) {
  const place = name + from + next + waiting;
  if (named !== place) {
    named = place;
    $('#section b').textContent = waiting ? 'Za chwilę' : name;
    $('#section span').textContent = waiting ? name : next ? 'potem ' + next : '';
    if ($('#section').animate) $('#section').animate([{ opacity: 0 }, { opacity: 1 }], 250);
  }
  $('#modes').style.setProperty('--part', waiting ? 0 : Math.min(1, (n + 1 - from) / (to - from)).toFixed(3));
}

export function bindAuto(actions) {
  app = actions;
  const { sound, effects } = app;
  pilot = new Autopilot({
    now: () => sound.ctx.currentTime,
    running: () => sound.running,
    grid: () => ({ started: sound.started, step: sound.length / STEPS }),
    mix: state,
    side: () => S.side,
    busy: () => !!S.recording || mapping,
    hand: () => effects.touched,
    release: () => effects.letAuto(),
    show: showPart,
    play(time, fx, rows) {
      for (const [id, on] of fx) if (!on) effects.release(AUTO + id, time);
      app.update(time);
      for (const [id, on] of fx) if (on) effects.press(AUTO + id, id, time);
      const { picks, muted } = state();
      for (const r of rows) if (!muted[r]) app.hit(r, picks[r], 0.5);
    },
    fail(error) {
      console.error('Auto', error);
      stopAuto();
      say('Auto się zatrzymało. Włącz je jeszcze raz.', true);
    },
  });
  try {
    const saved = localStorage.getItem(KEY);
    if (MODES.some(({ id }) => id === saved)) mode = saved;
  } catch {
    // Przeglądarka nie pozwala niczego pamiętać: zostaje pierwszy styl.
  }
  $('#modes').insertAdjacentHTML(
    'beforeend',
    MODES.map(({ id, name, tip }) => `<button data-mode="${id}" data-tip="${tip}"><span>${name}</span></button>`).join(''),
  );
  for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => choose(b.dataset.mode);
  $('#auto').onclick = toggle;
  show();
}
