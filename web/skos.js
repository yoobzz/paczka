// NA SKOS: pady z fragmentów jednej albo dwóch piosenek. Tu łączą się ekran, miksy i dźwięk.
// Stan trzyma skos-stan.js, granie skos-dzwiek.js, klawisze skos-klawisze.js, plansze skos-piosenki.js.

import {
  arrive,
  exchange,
  makeMix,
  portion,
  remembered,
  repair,
  selectColumn,
  shuffle,
  silence,
  soften,
  valid,
  validLoop,
  LEVEL,
} from './skos-logika.js';
import { icon } from './ikony.js';
import { tr } from './jezyk.js';
import { downloadWav } from './magnetofon.js';
import { cover } from './okladka.js';
import { Field } from './pole.js';
import { loopBars, mod, scramble } from './pole-logika.js';
import {
  autoCopy, autoOn, autoRows, bindAuto, fillGaps, learn, playAuto, soundsOn, stopAuto, took, tookAll,
} from './skos-auto.js';
import { addChops, bindChops, closeShelves, nameChops, removeChops, showChops, strike as strikeChop } from './skos-chopy.js';
import { Sound } from './skos-dzwiek.js';
import {
  bindHelp,
  bindMenu,
  drawIcons,
  drawMap,
  flash,
  moveMap,
  say,
  shake,
  showNames,
  tap,
} from './skos-ekran.js';
import { bindKeys, mapping, savedKeys, showKeys } from './skos-klawisze.js';
import { bindTakes, pause, tick } from './skos-nagranie.js';
import { bindLoops, finishRecording, giveBack, removeLoop, showTake, strike, toggleRecord } from './skos-petle.js';
import { drawSet, drawTakes, loadSong, makeDeck, paintRows, sceneOf } from './skos-piosenki.js';
import { S, deckAt, isLoop, nameAt, state, two } from './skos-stan.js';

const $ = (s) => document.querySelector(s);
const matrix = $('#matrix'),
  play = $('#play'),
  calm = matchMedia('(prefers-reduced-motion: reduce)');
const sources = ['#primary', '#other'].map((id) => $(id).closest('.source'));
const dnaLabels = ['Oryginał', 'Powtórki', 'Zamiana', 'Wstecz', 'Rozsypka'];

// Przeglądarka, która przywraca karty, potrafi pokazać stronę sprzed aktualizacji z nowym kodem.
// Odświeżenie pobiera pasującą.
if (!$('#field')) {
  location.reload();
  await new Promise(() => {});
}

drawIcons();
showNames();
bindMenu();
bindHelp();

const songs = new Map();
const pads = [],
  tracks = [],
  records = [];
const wanted = [null, null]; // wybrane piosenki, które jeszcze się nie wczytały
let pending = null, // trwające wczytywanie
  gesture = null, // palec, który gra na padach
  touched = false, // czy ktoś już coś zmienił
  drawn = null; // poziom DNA, dla którego narysowano fale
const sound = new Sound();
sound.attach($('#effects'), { play: start, hint: say });
const { effects } = sound;
const field = new Field($('#field'), $('.deck'), wake, matrix);

// --- piosenki na ekranie -----------------------------------------------------------------

// Nowa piosenka zaczyna od zera: od ciszy, własnego tempa i pustej historii.
function fresh(id, data, grid = id) {
  if (autoOn()) stopAuto();
  effects.clear();
  while (S.decks.length) putDeck(S.decks.length - 1, null);
  S.grid = { id: grid, song: songs.get(grid), frames: data.frames, rate: data.rate };
  S.mixes = [0, 1].map(() => ({ picks: [], muted: [], locks: [], dna: 0 }));
  S.undo = [[], []];
  const { side, dna } = putDeck(0, id, data);
  S.side = side;
  S.mixes = S.mixes.map((mix, k) => ({ ...mix, dna: dna[k] }));
  rememberLast();
}

// Wstaw piosenkę na miejsce `i`, wymień tę, która tam jest, albo ją zdejmij (`id` = null).
// Jej rzędy są wyłączone, a wszystko inne gra dalej, jakby nic się nie stało.
function putDeck(i, id, data) {
  const old = S.decks[i];
  const from = i ? S.decks[0].rows.length : 0;
  const gone = old?.rows.length ?? 0;
  const other = S.decks[1 - i];
  const deck = id && makeDeck(id, songs.get(id), S.grid, data, other ? 1 - other.palette : 0);
  const own = deck ? restore(deck) : null;
  const quiet = own?.mixes.map(silence);
  S.mixes = S.mixes.map((mix, k) => exchange(mix, from, gone, quiet?.[k]));
  S.undo = S.undo.map((list, k) =>
    list.map((entry) => JSON.stringify(exchange(JSON.parse(entry), from, gone, quiet?.[k]))),
  );
  S.decks = S.decks.toSpliced(i, old ? 1 : 0, ...(deck ? [deck] : []));
  let at = 0;
  for (const d of S.decks) {
    d.from = at;
    at += d.rows.length;
  }
  S.rows = S.decks.flatMap(({ rows }) => rows);
  S.scene = S.decks.length ? sceneOf(S.decks, S.grid) : S.scene;
  sound.exchange(from, gone, deck?.rows.length ?? 0);
  autoRows(from, gone, deck?.rows.length ?? 0);

  if (old) removeChops(old);
  old?.el.remove();
  if (deck) {
    deck.el = drawSet(deck);
    matrix.insertBefore(deck.el, S.decks[i + 1]?.el ?? null);
    bindDeck(deck);
  }
  field.exchange(from, gone, deck ? paintRows(deck) : [], barsAt);
  return own;
}

// Po każdej zmianie zestawu piosenek: numery rzędów, przyciski, klawisze i tytuły.
function arrange() {
  gesture = null;
  document.body.classList.toggle('two', two());
  const counts = S.decks.map(({ rows }) => rows.length);
  $('#studio').style.setProperty('--rows', Math.max(...counts));
  $('#studio').style.setProperty('--all-rows', S.rows.length);
  for (const deck of S.decks) {
    const { el, from, names, times, song } = deck;
    const whose = two() ? ' · ' + song.title : '';
    drawTakes(deck, removeLoop);
    for (const b of el.querySelectorAll('[data-k]')) b.dataset.r = from + +b.dataset.k;
    for (const b of el.querySelectorAll('.pad:not(.bank *)'))
      b.setAttribute('aria-label', names[b.dataset.k] + ' ' + times[b.dataset.c] + whose);
    el.querySelectorAll('.head').forEach((b, c) =>
      b.setAttribute('aria-label', 'Zagraj fragment od ' + times[c] + whose),
    );
  }
  const collect = (list, selector) => list.splice(0, list.length, ...matrix.querySelectorAll(selector));
  collect(pads, '.pad');
  collect(tracks, '.track');
  collect(records, '.record');
  for (const id of ['a', 'b']) drawMap($('#' + id), S.decks);
  field.setPads(pads);
  nameChops();
  showSongs();
  showKeys();
  learn();
}

// Słupki fragmentu albo nagranej pętli na ekranie, już po zmianie DNA.
function barsAt(r, c) {
  const { shapes, from, count, frames } = deckAt(r);
  const clip = (col) => scramble(shapes[r - from][col], state().dna);
  return c < count ? clip(c) : loopBars(S.rows[r][c], frames, clip);
}

// --- zapis -------------------------------------------------------------------------------

// Każda piosenka zapisuje się osobno. Dołożona do innej gra w jej tempie, więc ma dla niej osobny zapis.
function save() {
  for (const deck of S.decks) {
    const mixes = S.mixes.map((mix) => portion(mix, deck.from, deck.rows.length));
    deck.played = remembered(mixes, deck.played);
    const loops = deck.rows.map((row) => row.slice(deck.count));
    const flags = { autoLoopKeys: true, effectKeys: true, toolKeys: true, chopKeys: true };
    const { key, bindings, played } = deck;
    try {
      localStorage.setItem(key, JSON.stringify({ mixes, side: S.side, loops, bindings, played, ...flags }));
    } catch {
      say('Brak miejsca na zapis w przeglądarce. Pobierz WAV przed wyjściem.', true);
      return;
    }
  }
}

// Oddaj piosence jej pętle, klawisze i ostatnio wybrane pady.
function restore(deck) {
  const { rows, count, frames } = deck;
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(deck.key));
  } catch {} // uszkodzony zapis to po prostu brak zapisu
  rows.forEach((row, k) => {
    const loops = saved?.loops?.[k];
    if (Array.isArray(loops)) for (const loop of loops) row.push(validLoop(loop, row, count, frames) ? loop : null);
  });
  deck.bindings = savedKeys(deck, saved);
  const good = Array.isArray(saved?.mixes) && saved.mixes.length === 2 && saved.mixes.every((mix) => valid(mix, rows));
  const mixes = good ? saved.mixes : [makeMix(rows), makeMix(rows)];
  const fits = (list) => Array.isArray(list) && list.length === rows.length;
  // Starsze zapisy nie mają `played`, ale pamiętają, co grało przy zamknięciu.
  deck.played = mixes.map(({ muted }, k) => (fits(saved?.played?.[k]) ? saved.played[k].map(Boolean) : good ? muted : null));
  return { mixes, side: good && saved.side === 1 ? 1 : 0, dna: mixes.map(({ dna }) => dna) };
}

// Które rzędy były wyłączone, gdy miks grał ostatnio. Same wyłączone: nie grał nigdy.
const lastPlayed = (side) => S.decks.flatMap(({ played, rows }) => played[side] ?? rows.map(() => true));

// Ekran otwiera się w ciszy. „Cofnij” włącza to, co grało ostatnio.
function rememberLast() {
  S.undo = S.mixes.map((mix, k) => {
    const muted = lastPlayed(k);
    return muted.every(Boolean) ? [] : [JSON.stringify({ ...mix, muted })];
  });
}

// Zapisz miks przed zmianą. `lost` to pętla, którą ta zmiana usuwa.
function remember(lost) {
  touched = true;
  const list = S.undo[S.side];
  const muted = state().muted.map((_, r) => !soundsOn(r)); // przerwa w motywie Auto to nie wyłączony rząd
  list.push(JSON.stringify({ ...state(), muted, lost }));
  if (list.length > 60) list.shift();
}

// --- to, co widać --------------------------------------------------------------------------

// Rząd, w którym nie ma czego losować.
const settled = (row, r) => state().muted[r] || state().locks[r] || row.filter(Boolean).length < 2;

// Pokaż i zagraj bieżący miks. Auto podaje chwilę `at`, w której zmiana ma zabrzmieć.
function update(at) {
  const s = state();
  const take = S.recording?.r ?? null;
  const struck = S.recording?.hits.at(-1)?.[1]; // pad uderzony w trakcie nagrywania pętli
  const shown = {
    picks: s.picks.map((c, r) => (r === take ? (struck ?? c) : c)),
    muted: s.muted.map((off, r) => off && !(r === take && struck !== undefined)),
    locks: s.locks,
  };
  updatePads(shown, take);
  updateTools(s);
  if (drawn !== s.dna) field.reshape();
  drawn = s.dna;
  if (take !== null) closeShelves(); // pętlę nagrywa się na padach
  field.follow(shown, take);
  S.mixes.forEach((mix, i) => moveMap($(i ? '#b' : '#a'), mix));
  save();
  if (sound.running) sound.sync(S.recording?.hits.length ? S.recording.r : null, at);
}

function updatePads(shown, take) {
  const { locks } = state();
  for (const p of pads) {
    const r = +p.dataset.r,
      c = +p.dataset.c;
    const picked = shown.picks[r] === c;
    const loop = isLoop(r, c);
    if (loop && picked && p.getAttribute('aria-pressed') !== 'true') reveal(p.parentElement);
    p.setAttribute('aria-pressed', picked);
    if (loop) p.disabled = r === take;
    p.setAttribute('aria-disabled', (!mapping && locks[r]) || p.disabled);
  }
  tracks.forEach(updateTrack);
  for (const { el, from, rows } of S.decks) {
    const own = rows.map((_, k) => from + k);
    const on = own.filter((r) => !shown.muted[r]);
    for (const head of el.querySelectorAll('.head')) {
      head.disabled = !mapping && (!!S.recording || own.every((r) => locks[r]));
      head.classList.toggle('whole', on.length > 0 && on.every((r) => shown.picks[r] === +head.dataset.col));
    }
  }
}

function updateTools(s) {
  const busy = !!S.recording;
  const silent = s.muted.every(Boolean);
  $('#a').setAttribute('aria-pressed', S.side === 0);
  $('#b').setAttribute('aria-pressed', S.side === 1);
  $('#undo').disabled = !mapping && (busy || !S.undo[S.side].length);
  $('#a').disabled = $('#b').disabled = busy;
  $('#dna').disabled = busy || mapping;
  $('#keys').disabled = busy || !!pending;
  effects.enable(!busy || mapping);
  $('#primary').disabled = $('#other').disabled = busy || mapping || songs.size < 2;
  matrix.querySelectorAll('.remove, .eject').forEach((b) => (b.disabled = busy || mapping));
  $('#shuffle').disabled = !mapping && (busy || (silent ? s.locks.every(Boolean) : S.rows.every(settled)));
  $('#wav').disabled = !mapping && (busy || silent);
  $('#dna').value = s.dna;
  $('#dna').setAttribute('aria-valuetext', tr(dnaLabels[s.dna]));
}

// Przewiń nagrane pętle tak, żeby było widać tę, która gra.
function reveal(tile) {
  const bank = tile.parentElement;
  const left = tile.offsetLeft,
    right = left + tile.offsetWidth;
  if (left < bank.scrollLeft) bank.scrollLeft = left;
  if (right <= bank.scrollLeft + bank.clientWidth) return;
  // Pasek zatrzymuje się tylko na początku którejś pętli, więc inne miejsce by nie przetrwało.
  bank.scrollLeft = [...bank.children].find((x) => x.offsetLeft >= right - bank.clientWidth).offsetLeft;
}

function updateTrack(track, r) {
  const { muted, locks } = state();
  const { recording } = S;
  const [m, l] = track.children;
  const rec = records[r];
  const active = recording?.r === r;
  const taking = active && recording.hits.length > 0;
  m.disabled = l.disabled = active;
  m.setAttribute('aria-pressed', !muted[r]);
  l.setAttribute('aria-pressed', locks[r]);
  m.setAttribute('aria-label', (muted[r] ? 'Włącz ' : 'Wyłącz ') + nameAt(r));
  l.setAttribute('aria-label', (locks[r] ? 'Odblokuj ' : 'Zablokuj ') + nameAt(r));
  rec.disabled = !!pending || (!mapping && (locks[r] || (!!recording && !active)));
  rec.classList.toggle('active', active);
  rec.classList.toggle('taking', taking);
  rec.setAttribute('aria-pressed', active);
  rec.setAttribute('aria-label', (taking ? 'Zapisz' : active ? 'Czekam' : 'Nagraj pętlę') + ' · ' + nameAt(r));
}

// --- obraz w rytm muzyki ----------------------------------------------------------------------------

let raf = 0,
  seen = 0;
const disc = { angle: 0, speed: 0 };
// Obraz odświeża się tylko wtedy, gdy coś gra albo się rusza.
function wake() {
  raf ||= requestAnimationFrame(frame);
}
function frame(stamp) {
  raf = 0;
  const live = sound.running ? sound.hearing() : null;
  const dt = Math.min(0.05, (stamp - seen) / 1000);
  seen = stamp;
  showBeat(live?.beat ?? -1);
  showTake();
  tick();
  const spinning = spin(dt, live);
  const moving = field.draw(stamp / 1000, live);
  const chopping = showChops();
  field.rows.forEach(({ level }, r) => pulse(tracks[r]?.firstElementChild.firstElementChild, 0.26 * level));
  if (sound.running || spinning || moving || chopping) wake();
}
// Ikona instrumentu rośnie z głośnością swojego rzędu.
function pulse(el, amount) {
  const scale = amount > 0.004 ? (1 + amount).toFixed(3) : '';
  if (el && el.style.scale !== scale) el.style.scale = scale;
}
const beats = $('#beats');
function showBeat(i) {
  const now = beats.querySelector('.lit');
  if (now === (beats.children[i] ?? null)) return;
  now?.classList.remove('lit');
  beats.children[i]?.classList.add('lit');
  $('#auto').style.setProperty('--nod', i < 0 ? 0 : i % 2 ? -1 : 1);
}
// Płyty kręcą się tak, jak gra muzyka: od tyłu w drugą stronę, a z taśmą zwalniają i stają.
function spin(dt, live) {
  if (calm.matches) return false;
  const goal = live?.turn ?? 0;
  disc.speed += (goal - disc.speed) * (1 - Math.exp(-dt * 7));
  if (Math.abs(goal - disc.speed) < 0.004) disc.speed = goal;
  disc.angle = mod(disc.angle + 200 * disc.speed * dt, 360);
  const angle = disc.angle - 24 * (live?.kick ?? 0);
  for (const art of document.querySelectorAll('.source:not(.empty) .art')) art.style.transform = `rotate(${angle}deg)`;
  return disc.speed !== 0;
}

// --- granie -------------------------------------------------------------------------------------------

function start() {
  if (!sound.start(S.recording ? 0.01 : 0.05)) return;
  pause();
  playAuto();
  sound.sync();
  play.classList.add('on');
  play.setAttribute('aria-label', 'Stop');
  wake();
}
function stop() {
  if (S.recording) finishRecording(false);
  sound.stop();
  play.classList.remove('on');
  play.setAttribute('aria-label', 'Graj');
  wake();
}
play.onclick = () => {
  if (sound.running) return stop();
  start();
  if (state().muted.every(Boolean)) say('Wszystko jest wyłączone. Kliknij dowolny pad.', true);
};

// `slide`: palec przejeżdża po padach i tylko je włącza.
function choose(p, slide = false) {
  if (p.disabled) return;
  const r = +p.dataset.r,
    c = +p.dataset.c,
    s = state();
  if (s.locks[r]) {
    field.refuse(r);
    shake(tracks[r].querySelector('.lock'));
    say('Odblokuj ścieżkę, żeby zmienić jej fragment.');
    return;
  }
  field.hit(r, c);
  if (S.recording?.r === r) {
    if (!isLoop(r, c)) strike(c);
    return;
  }
  if (sound.running && !slide && s.picks[r] === c && !s.muted[r]) {
    toggleMute(r);
    return;
  }
  if (s.picks[r] !== c || s.muted[r]) {
    if (!gesture?.saved) remember();
    if (gesture) gesture.saved = true;
    s.picks[r] = c;
    s.muted[r] = false;
    update();
  }
  took(r, true);
  say(p.getAttribute('aria-label'));
  start();
}
function toggleMute(r) {
  if (S.recording?.r === r) finishRecording(!S.recording.hits.length);
  tracks[r].querySelector('.mute').click();
}

// Przyciski planszy. Numer rzędu może się zmienić, gdy zmieni się pierwsza piosenka.
function bindDeck(deck) {
  deck.el.querySelectorAll('.track').forEach((track, k) => {
    const [m, l] = track.children;
    m.onclick = () => {
      const r = deck.from + k;
      const on = !soundsOn(r);
      remember();
      state().muted[r] = !on;
      took(r, on);
      update();
      const told = state().muted[r] ? ' · wyłączono.' : ' · włączono.';
      say(state().muted.every(Boolean) ? 'Wszystkie rzędy są wyłączone.' : nameAt(r) + told);
      if (!state().muted[r]) start();
    };
    l.onclick = () => {
      const r = deck.from + k;
      const on = soundsOn(r);
      remember();
      state().locks[r] = !state().locks[r];
      if (on) state().muted[r] = false; // kłódka założona w przerwie motywu nie ucisza rzędu
      update();
      say(nameAt(r) + (state().locks[r] ? ' · fragment zablokowany.' : ' · możesz znów zmieniać fragment.'));
    };
  });
  deck.el.querySelectorAll('.record').forEach((b, k) => {
    b.onclick = (e) => (e.shiftKey ? toggleMute : toggleRecord)(deck.from + k);
  });
  deck.el.querySelectorAll('.head').forEach((b, c) => {
    b.onclick = () => {
      const to = deck.from + deck.rows.length;
      remember();
      selectColumn(state(), S.rows, c, deck.from, to);
      tookAll(deck.from, to);
      for (let r = deck.from; r < to; r++) if (!state().locks[r]) field.press(r);
      update();
      start();
      const locked = state().locks.slice(deck.from, to).some(Boolean);
      say('Fragment od ' + deck.times[c] + (locked ? ' z zachowaniem blokad.' : '.'));
    };
  });
  deck.el.querySelector('.eject').onclick = () => removeSong(S.decks.indexOf(deck));
  addChops(deck);
}

// --- przyciski i gesty ----------------------------------------------------------------------------------

// Rząd pod kursorem pokazuje swoją kłódkę.
const approach = (r) => tracks.forEach((track, i) => track.classList.toggle('near', i === r));

// Wciśnięty przycisk się ugina, a od tych, które zmieniają muzykę, idzie fala.
const waves = { play: 1, shuffle: 1.2, auto: 0.8, undo: 0.6, a: 0.6, b: 0.6 };
function react(b) {
  if (mapping || b.disabled) return;
  tap(b);
  const power = waves[b.id] ?? (b.matches('.head, [data-fx]') ? 0.9 : 0);
  if (power) field.splashFrom(b, power);
}

function bind() {
  const cancel = () => finishRecording(true);
  bindKeys({ choose, strikeChop, toggleMute, react, setDna, save, update, cancel, effects });
  $('#cancel').onclick = cancel;
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button');
    if (b && e.button === 0 && !b.matches('.pad, .chop, .hear')) react(b);
  });
  const deck = $('.deck');
  deck.addEventListener('pointermove', (e) => field.point(e.clientX, e.clientY));
  deck.addEventListener('pointerover', (e) => approach(+(e.target.closest('[data-r]')?.dataset.r ?? -1)));
  deck.addEventListener('pointerleave', () => {
    field.leave();
    approach(-1);
  });
  matrix.addEventListener('scroll', () => field.measure(), true);
  bindPads();
  bindChops({ sound, field, matrix });
  bindTools();
  bindLoops({ sound, field, matrix, pads, records, start, remember, update });
  bindTakes({ sound, title: titles, stop: () => sound.running && stop() });
  bindAuto({ sound, effects, start, update, remember, hit: (r, c, power) => field.hit(r, c, power) });
}

function bindPads() {
  let pressed = false; // to samo naciśnięcie nie może zadziałać drugi raz jako kliknięcie
  matrix.onpointerdown = (e) => {
    const p = e.target.closest('.pad');
    pressed = false;
    // Kolejny palec gra, gdy pierwszy trzyma efekt, ale nie wtedy, gdy inny już gra na padach.
    if (mapping || e.shiftKey || !p || p.disabled || e.button !== 0 || (gesture && !e.isPrimary)) return;
    if (p.closest('.bank') && e.pointerType === 'touch' && e.isPrimary) return;
    gesture = { id: e.pointerId, saved: false, last: p };
    matrix.setPointerCapture(e.pointerId);
    pressed = true;
    choose(p);
  };
  matrix.onpointermove = (e) => {
    if (!gesture || e.pointerId !== gesture.id) return;
    const p = document.elementFromPoint(e.clientX, e.clientY)?.closest('.pad');
    if (p && p !== gesture.last) {
      gesture.last = p;
      choose(p, true);
    }
  };
  matrix.onlostpointercapture = (e) => {
    if (e.pointerId === gesture?.id) gesture = null;
  };
  matrix.addEventListener('click', (e) => {
    const p = e.target.closest('.pad');
    if (!p) return;
    if (e.shiftKey) toggleMute(+p.dataset.r);
    else if (!e.detail || (p.closest('.bank') && !pressed)) choose(p);
  });
}

function setDna(level) {
  if ($('#dna').disabled || level < 0 || level >= dnaLabels.length) return;
  remember();
  state().dna = level;
  flash('DNA: ' + tr(dnaLabels[level]));
  learn();
  update();
}

function switchTo(next) {
  if (next === S.side) return;
  fillGaps();
  const [before, now, played] = [S.mixes[next], state(), lastPlayed(next)];
  const mix = arrive(before, now, played);
  if (mix !== before) S.undo[next].push(JSON.stringify(before));
  if (mix !== before && played.every(Boolean)) autoCopy(next);
  S.mixes[next] = mix;
  S.side = next;
  if (mix.dna !== now.dna) learn();
  tookAll();
  update();
}

function undoLast() {
  const list = S.undo[S.side];
  if (!list.length) return;
  touched = true;
  if (autoOn()) stopAuto();
  const { lost, ...mix } = JSON.parse(list.pop());
  if (lost) giveBack(lost);
  S.mixes[S.side] = repair(mix, S.rows);
  update();
  say('Przywrócono poprzedni miks.');
}

function bindTools() {
  $('#shuffle').onclick = () => {
    remember();
    fillGaps();
    shuffle(state(), S.rows, Math.random, S.decks.flatMap(({ names }) => names));
    tookAll();
    update();
    start();
    say('Nowy miks.');
  };
  $('#dna').oninput = (e) => setDna(+e.target.value);
  $('#undo').onclick = undoLast;
  ['a', 'b'].forEach((id, i) => {
    $('#' + id).onclick = () => {
      switchTo(i);
      say('Wersja ' + id.toUpperCase());
    };
  });
  document.addEventListener('click', (e) => {
    if (e.detail && document.activeElement?.tagName === 'BUTTON') document.activeElement.blur();
  });
  $('#wav').onclick = saveLoop;
}

// --- pliki ------------------------------------------------------------------------------------------------

const titles = () => S.decks.map(({ song }) => song.title).join(' × ');

// Dwa takty, które teraz grają w kółko, tak głośno jak na żywo.
function saveLoop() {
  const { frames, rate } = S.grid;
  const out = new AudioBuffer({ length: frames, sampleRate: rate, numberOfChannels: 2 });
  const playing = S.rows.map((_, i) => i).filter((i) => !state().muted[i]);
  const clips = playing.map((i) => sound.sound(i));
  for (let ch = 0; ch < 2; ch++) {
    const mixed = out.getChannelData(ch);
    for (const clip of clips) clip.getChannelData(ch).forEach((v, j) => (mixed[j] += LEVEL * v));
    mixed.forEach((v, j) => (mixed[j] = soften(v)));
  }
  downloadWav(out, titles() + ' - ' + tr('Na skos') + ' ' + (S.side ? 'B' : 'A') + ' ' + S.grid.song.bpm + 'bpm');
}

// --- wybór piosenek ------------------------------------------------------------------------------------------

const songOption = (id) => Object.assign(new Option(songs.get(id).title, id), { translate: false });

// Jedna piosenka ma tytuł na górze. Przy dwóch każdy tytuł stoi nad swoimi padami.
function showSongs() {
  document.title = titles() + ' — Na skos';
  $('#editor').href = '/graj/' + S.decks[0].id;
  sources.forEach((source, i) => {
    const deck = S.decks[i];
    const place = two() ? deck.el.querySelector('.title') : $('.sources');
    if (source.parentElement !== place) two() ? place.prepend(source) : place.append(source);
    const select = source.querySelector('select');
    const taken = S.decks[1 - i]?.id;
    const free = [...songs.keys()].filter((id) => id !== taken);
    select.replaceChildren(...(i ? [new Option('Bez drugiej piosenki', '')] : []), ...free.map(songOption));
    select.value = deck?.id ?? '';
    const title = deck?.song.title ?? tr(songs.size > 1 ? 'Dodaj drugą piosenkę' : 'Brak drugiej paczki');
    source.querySelector('.song').textContent = title;
    source.querySelector('.art').innerHTML = deck ? cover(deck.song) : icon('plus');
    source.querySelector('.stats').textContent = deck ? stats(deck) : '';
    source.classList.toggle('empty', !deck);
    deck?.el.querySelector('.eject').setAttribute('aria-label', 'Zdejmij piosenkę · ' + deck.song.title);
  });
}
function stats({ song, shift }) {
  const { bpm } = S.grid.song;
  const tempo = song.bpm === bpm ? bpm : song.bpm + ' → ' + bpm;
  return tempo + ' BPM · ' + (song.key || '–') + (shift ? ' · ' + (shift > 0 ? '+' : '') + shift + ' półt.' : '');
}

const steadyWarning = (id) => {
  if (songs.get(id).steady === false) say('Zmienne tempo. Niektóre uderzenia mogą się rozchodzić.', true);
};
function settle() {
  arrange();
  drawn = null;
  update();
  // Adres pamięta, co jest na ekranie, więc odświeżenie strony niczego nie gubi.
  const url = new URL(location.href);
  url.pathname = '/skos/' + S.decks[0].id;
  const set = (name, value) => (value ? url.searchParams.set(name, value) : url.searchParams.delete(name));
  set('other', S.decks[1]?.id);
  set('tempo', S.grid.id === S.decks[0].id ? '' : S.grid.id);
  history.replaceState(null, '', url);
}

function forget() {
  pending?.abort();
  pending = null;
  for (const source of sources) source.removeAttribute('aria-busy');
}

// Wybór drugiej piosenki, zanim wczyta się pierwsza, nie gubi pierwszego: czeka on w `wanted`.
async function changeSong(i, id) {
  // Pierwsza jeszcze się wczytuje i ma przynieść tempo, więc druga czeka na swoją kolej.
  if (i === 1 && !two() && wanted[0]) {
    wanted[1] = id || null;
    return;
  }
  forget();
  wanted[i] = null;
  if (id && S.decks.every((deck) => deck.id !== id)) return bringSong(i, id);
  if (!id && two()) return removeSong(i);
  say('');
  update();
  return bringRest();
}
function bringRest() {
  const i = wanted.findIndex(Boolean);
  if (i >= 0) return changeSong(i, wanted[i]);
}

async function bringSong(i, id) {
  wanted[i] = id;
  const alone = i === 0 && !two(); // jedyna piosenka przynosi własne tempo
  const request = (pending = new AbortController());
  sources[i].setAttribute('aria-busy', 'true');
  say('Wczytuję ' + songs.get(id).title + '…');
  update();
  let data;
  try {
    data = await loadSong(id, alone ? id : S.grid.id, request.signal);
  } catch (error) {
    if (request.signal.aborted) return;
    forget();
    wanted.fill(null);
    showSongs();
    update();
    say('Nie udało się wczytać piosenki. ' + error.message, true);
    return;
  }
  if (request.signal.aborted) return;
  forget();
  wanted[i] = null;
  if (alone) fresh(id, data);
  else putDeck(i, id, data);
  settle();
  say(alone ? 'Kliknij dowolny pad.' : 'Nowe rzędy są wyłączone. Kliknij pad, żeby je włączyć.', true);
  steadyWarning(id);
  return bringRest();
}

function removeSong(i) {
  if (S.recording || mapping || !two() || !S.decks[i]) return;
  forget();
  wanted[i] = null; // krzyżyk odwołuje też wybór, który wczytuje się w to miejsce
  const { title } = S.decks[i].song;
  putDeck(i, null);
  settle();
  say('Zdjęto piosenkę · ' + title);
  return bringRest(); // piosenka wybrana na drugie miejsce wczytuje się dalej
}

async function boot() {
  const query = new URLSearchParams(location.search);
  const jobs = await fetch('/api/zadania').then((r) => r.json());
  for (const job of jobs) if (job.result) songs.set(job.id, job.result);
  const first = location.pathname.split('/').pop();
  if (!songs.has(first)) throw Error('Nie znaleziono paczki.');
  const known = (id) => (songs.has(id) ? id : null);
  const grid = known(query.get('tempo')) ?? first;
  const other = known(query.get('other'));
  const data = await loadSong(first, grid);
  $('#primary').onchange = $('#other').onchange = (e) => {
    e.target.blur();
    changeSong(e.target.id === 'other' ? 1 : 0, e.target.value);
  };
  bind();
  $('#loading').hidden = true;
  $('#studio').hidden = false;
  fresh(first, data, grid);
  settle();
  steadyWarning(first);
  if (!other || other === first) return;
  await changeSong(1, other);
  if (two() && !touched) rememberLast(), update();
}
boot().catch((error) => {
  const back = document.createElement('a');
  back.href = '/';
  back.textContent = 'Wróć do biblioteki';
  $('#failed').append(error.message, back);
  $('#loading').hidden = $('#studio').hidden = true;
  $('#failed').hidden = false;
});
