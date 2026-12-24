// TWOJE PĘTLE: nagrywanie uderzeń w jednym rzędzie, zapis jako nowy pad i usuwanie.

import { addHit, assignKey, freeKey, repair } from './skos-logika.js';
import { learn, took } from './skos-auto.js';
import { say, tap } from './skos-ekran.js';
import { mapping, showKeys } from './skos-klawisze.js';
import { drawTakes } from './skos-piosenki.js';
import { S, deckAt, nameAt, state } from './skos-stan.js';

const $ = (s) => document.querySelector(s);

let app; // { sound, field, matrix, pads, records, start, remember, update }

export const bindLoops = (actions) => (app = actions);

// --- nagrywanie --------------------------------------------------------------------------

export function toggleRecord(r) {
  if (S.recording) {
    if (S.recording.r === r) finishRecording(!S.recording.hits.length);
    return;
  }
  if (state().locks[r]) return;
  app.sound.effects.clear(); // pętla zapamiętuje same uderzenia
  S.recording = { r, hits: [], start: null, phase: 0 };
  $('#recStatus').hidden = false;
  $('#recText').textContent = nameAt(r) + ' · zagraj w tym rzędzie';
  app.update();
}

export function strike(c) {
  app.start();
  const take = S.recording;
  const { frames, rate } = S.grid;
  const when = app.sound.soon();
  if (take.start === null) {
    take.start = when;
    // W tle przeglądarka może wstrzymać animację, gdy dźwięk dalej gra.
    const checkEnd = () => {
      if (S.recording !== take) return;
      const left = take.start + app.sound.length - app.sound.ctx.currentTime;
      if (left <= 0) finishRecording(false);
      else take.timer = setTimeout(checkEnd, Math.max(10, left * 1000));
    };
    checkEnd();
    take.phase = Math.round((when - app.sound.started) * rate) % frames;
  }
  const at = Math.round((when - take.start) * rate);
  if (at >= frames) {
    finishRecording(false);
    return;
  }
  addHit(take.hits, at, c);
  $('#recText').textContent = nameAt(take.r) + ' · nagrywam (' + take.hits.length + ')';
  app.sound.play(take.r, 'hit', app.sound.sound(take.r, c), { c, time: when, offset: 0 });
  app.update();
}

// Pasek postępu na przycisku nagrywania. Wołane z każdą klatką obrazu.
export function showTake() {
  if (!S.recording?.hits.length) return;
  const progress = Math.max(0, (app.sound.ctx.currentTime - S.recording.start) / app.sound.length);
  if (progress >= 1) finishRecording(false);
  else app.records[S.recording.r].style.setProperty('--progress', progress * 100);
}

export function finishRecording(cancel) {
  const take = S.recording;
  if (!take) return;
  clearTimeout(take.timer);
  S.recording = null;
  $('#recStatus').hidden = true;
  const { r, hits, phase } = take;
  app.records[r].style.removeProperty('--progress');
  if (cancel || !hits.length) say('Nagranie anulowane.');
  else keepLoop(r, { phase, hits });
  app.update();
}

// --- zapis i usuwanie --------------------------------------------------------------------

function keepLoop(r, loop) {
  app.remember();
  const deck = deckAt(r);
  const k = r - deck.from;
  const c = S.rows[r].push(loop) - 1;
  took(r, true);
  const letter = freeKey(deck.bindings, k);
  if (letter) deck.bindings = assignKey(deck.bindings, `pad-${k}-${c}`, letter);
  state().picks[r] = c;
  state().muted[r] = false;
  redrawLoops(deck);
  const told = letter ? ' · klawisz ' + letter + '.' : ' · brak wolnych klawiszy. Zmień przypisania w „Klawiszach”.';
  say(nameAt(r) + ' · pętla ' + (c - deck.count + 1) + told);
  app.field.hit(r, c);
}

function redrawLoops(deck) {
  drawTakes(deck, removeLoop);
  app.pads.splice(0, app.pads.length, ...app.matrix.querySelectorAll('.pad'));
  app.field.setPads(app.pads);
  showKeys();
  learn();
}

// Pętla znika od razu z obu miksów, bo „Cofnij” ją oddaje.
export function removeLoop(r, c) {
  if (S.recording || mapping) return;
  const deck = deckAt(r);
  const action = `pad-${r - deck.from}-${c}`;
  const letter = Object.keys(deck.bindings).find((k) => deck.bindings[k] === action);
  app.remember({ r, c, loop: S.rows[r][c], letter, users: S.mixes.map((mix) => mix.picks[r] === c) });
  S.rows[r][c] = null;
  S.mixes = S.mixes.map((mix) => repair(mix, S.rows));
  deck.bindings = assignKey(deck.bindings, action, null);
  redrawLoops(deck);
  app.update();
  tap($('#undo'));
  say('Usunięto pętlę. „Cofnij” ją przywróci.', true);
}

export function giveBack({ r, c, loop, letter, users }) {
  const deck = deckAt(r);
  const k = r - deck.from;
  const first = S.rows[r].findIndex(Boolean);
  S.rows[r][c] = loop;
  // Drugi miks dostaje pętlę z powrotem, o ile ktoś nie wybrał tam już czegoś innego.
  users.forEach((used, i) => used && S.mixes[i].picks[r] === first && (S.mixes[i].picks[r] = c));
  const free = letter && !deck.bindings[letter] ? letter : freeKey(deck.bindings, k);
  if (free) deck.bindings = assignKey(deck.bindings, `pad-${k}-${c}`, free);
  redrawLoops(deck);
}
