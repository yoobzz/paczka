import { partInfo, partOf, fmtTime } from './graj-logika.js';
import {
  makeMix,
  selectColumn,
  shuffle,
  repair,
  valid,
  mutate,
  addHit,
  validLoop,
  renderLoop,
  defaultKeys,
  assignKey,
  autoMove,
  loopOffset,
  voiceChanges,
  shortcut,
  freeKey,
  withLoopKeys,
  withEffectKeys,
  withToolKeys,
  isArrow,
  silence,
  remembered,
} from './skos-logika.js';
import { EFFECTS, heard, place, speed } from './efekty-logika.js';
import { Effects, dress } from './efekty.js';
import { cover } from './okladka.js';
import { icon } from './ikony.js';
import { tr } from './jezyk.js';
import { connectTape, downloadFile, downloadWav } from './magnetofon.js';
import { Dziennik } from './rolka-logika.js';
import { longEnough, makeReel } from './rolka.js';
import { loopBars, mod, scramble } from './pole-logika.js';
import { Field, barsOf, listen } from './pole.js';
import {
  bindHelp,
  bindMenu,
  drawIcons,
  drawMap,
  flash,
  hideLetters,
  moveMap,
  say,
  shake,
  showLetters,
  showNames,
  tap,
  toggleHelp,
} from './skos-ekran.js';

const $ = (s) => document.querySelector(s),
  matrix = $('#matrix'),
  play = $('#play'),
  calm = matchMedia('(prefers-reduced-motion: reduce)');
drawIcons();
showNames();
bindMenu();
bindHelp();

let jid = location.pathname.split('/').pop();
let other = new URLSearchParams(location.search).get('other') || '';
const songs = new Map();
let pending = null;
const labels = {
  Drums: 'Bębny',
  Bass: 'Bas',
  Guitar: 'Gitara',
  Vocals: 'Wokal',
  Keys: 'Klawisze',
  'Synths & Other': 'Inne',
};
const dnaLabels = ['Oryginał', 'Powtórki', 'Zamiana', 'Wstecz', 'Rozsypka'];
const beat = $('#beats');
let rows, names, times, shapes, pack, mixes, key, frames, rate, count;
let recording = null,
  mapping = false,
  target = null,
  bindings = {};
let side = 0,
  ctx,
  running = false,
  started = 0,
  master,
  gesture,
  tape,
  recorder, // ta sama taśma, gdy jest już gotowa
  scene, // układ i kształty fal dla rolki
  played; // co grało ostatnio w miksach A i B, zanim ekran otworzył się w ciszy
const log = new Dziennik();
const undo = [[], []],
  voices = [],
  state = () => mixes[side];
const level = () => 0.97 / Math.max(1, rows.length * 0.81);
const pads = [],
  tracks = [];
let effect = null, // efekt zmieniający czas, który teraz słychać
  switched = 0, // kiedy ostatnio przełączył głosy
  clicked = null, // co ostatnio kliknięto
  drawn = null; // poziom DNA, dla którego narysowano fale
// Najbliższa chwila, w której można przełączyć dźwięk.
const soon = () => Math.max(started, switched, ctx.currentTime + 0.008);
const effects = new Effects($('#effects'), {
  soon,
  grid: () => ({ started, beat: frames / rate / 8 }),
  change: switchEffect,
  play: start,
  note: noteEffects,
  hint: say,
});
const field = new Field($('#field'), $('.deck'), wake);

function unpack(info, bytes) {
  const pcm = new Int16Array(bytes);
  const { columns } = info;
  const { frames, rate } = info,
    count = columns.length;
  if (
    !count ||
    !frames ||
    !rate ||
    pcm.length !== columns.reduce((n, col) => n + col.parts.length * frames * 2, 0)
  )
    throw Error('Niepełny dźwięk. Spróbuj ponownie.');
  const parts = Object.keys(labels).filter((p) => columns.some((col) => col.parts.includes(p)));
  const rows = parts.map(() => Array(count).fill(null));
  let pos = 0;
  columns.forEach((col, c) => {
    for (const part of col.parts) {
      const sound = new AudioBuffer({ length: frames, sampleRate: rate, numberOfChannels: 2 });
      const left = sound.getChannelData(0),
        right = sound.getChannelData(1);
      for (let f = 0; f < frames; f++) {
        left[f] = pcm[pos++] / 32768;
        right[f] = pcm[pos++] / 32768;
      }
      rows[parts.indexOf(part)][c] = sound;
    }
  });
  return { parts, rows, frames, rate, count, columns };
}

function drawMatrix({ parts, columns }) {
  pads.length = tracks.length = 0;
  gesture = null;
  names = parts.map((p) => labels[p]);
  times = columns.map((col) => fmtTime(col.at));
  $('#studio').style.setProperty('--rows', parts.length);
  matrix.style.setProperty('--cols', count);
  const songOf = (c) => songs.get(columns[c].source ? other : jid);
  const head = (at, c) => {
    const { duration = columns.at(-1).at + (2 * frames) / rate } = songOf(c);
    const [from, size] = [at, frames / rate].map((x) => ((100 * x) / duration).toFixed(1) + '%');
    return `<button class="head" data-col="${c}" data-tip="Włącza cały ten moment piosenki." style="--from: ${from}; --size: ${size}">${
      other ? `<span class="mini">${cover(songOf(c))}</span>` : ''
    }<b translate="no">${times[c]}</b><i></i></button>`;
  };
  const pad = (clip, r, c) =>
    `<button class="pad${clip ? '' : ' empty'}" data-r="${r}" data-c="${c}"${clip ? '' : ' disabled'}></button>`;
  const line = (row, r) => `
    <div class="track" style="--c: ${colorOf(parts[r])}">
      <button class="mute" data-name="${names[r]}" data-tip="Włącza i wyłącza ten rząd.">${icon(parts[r])}</button>
      <button class="lock" data-tip="Auto i losowanie nie ruszą tego rzędu.">${icon('open', 'loose')}${icon('lock', 'shut')}</button>
    </div>
    ${row.map((clip, c) => pad(clip, r, c)).join('')}
    <div class="bank" style="--c: ${colorOf(parts[r])}"></div>
    <button class="record" data-tip="Nagrywa Twoją pętlę: graj w tym rzędzie przez dwa takty."><i></i>${ring}</button>`;
  const heads = columns.map((col, c) => head(col.at, c)).join('');
  const corners = '<div class="bank-label corner">Twoje pętle</div><div class="corner">Pętla</div>';
  matrix.innerHTML = '<div></div>' + heads + corners + rows.map(line).join('');
  for (const el of matrix.querySelectorAll('.head, .pad')) {
    const c = +(el.dataset.col ?? el.dataset.c);
    const label = el.dataset.col ? 'Zagraj fragment od ' + times[c] : names[el.dataset.r] + ' ' + times[c];
    el.setAttribute('aria-label', label + (other ? ' · ' + songOf(c).title : ''));
  }
  pads.push(...matrix.querySelectorAll('.pad'));
  tracks.push(...matrix.querySelectorAll('.track'));
  for (const id of ['a', 'b']) drawMap($('#' + id), parts.map(colorOf), count);
}
const colorOf = (part) => partInfo(partOf(part)).color;
const ring =
  '<svg viewBox="0 0 38 38" aria-hidden="true"><circle cx="19" cy="19" r="16" pathLength="100"/></svg>';

// Kształt fali w rolce: 76 słupków 0..1.
function peaksOf(clip) {
  const peaks = [],
    left = clip.getChannelData(0),
    right = clip.getChannelData(1);
  for (let j = 0; j < 76; j++) {
    let p = 0;
    for (let k = Math.floor((j * frames) / 76); k < ((j + 1) * frames) / 76; k += 4)
      p = Math.max(p, Math.abs(left[k]), Math.abs(right[k]));
    peaks.push(p);
  }
  const max = Math.max(0.0001, ...peaks);
  return peaks.map((v) => (v / max) ** 0.75);
}

// Słupki fragmentu albo nagranej pętli na ekranie, już po zmianie DNA.
function barsAt(r, c) {
  const clip = (col) => scramble(shapes[r][col], state().dna);
  return c < count ? clip(c) : loopBars(rows[r][c], frames, clip);
}

function restoreTools(saved) {
  rows.forEach((row, r) => {
    const loops = saved?.loops?.[r];
    if (Array.isArray(loops))
      for (const loop of loops) row.push(validLoop(loop, row, count, frames) ? loop : null);
  });
  const targets = ['play', 'auto', 'shuffle', 'undo', 'a', 'b', 'wav', 'saveLive', 'reel'];
  for (const id of targets) $('#' + id).dataset.binding = id;
  matrix.querySelectorAll('.head').forEach((el, c) => (el.dataset.binding = 'col-' + c));
  tracks.forEach((track, r) => {
    track.querySelector('.mute').dataset.binding = 'mute-' + r;
    track.querySelector('.lock').dataset.binding = 'lock-' + r;
    const record = track.parentElement.querySelectorAll('.record')[r];
    record.dataset.binding = 'loop-' + r;
    record.dataset.r = r;
    record.onclick = (e) => (e.shiftKey ? toggleMute(r) : toggleRecord(r));
  });
  for (const p of pads) if (!p.disabled) p.dataset.binding = 'pad-' + p.dataset.r + '-' + p.dataset.c;
  drawLoops();
  bindings = defaultKeys(rows, count);
  if (saved?.bindings && typeof saved.bindings === 'object' && !Array.isArray(saved.bindings)) {
    const allowed = new Set([...document.querySelectorAll('[data-binding]')].map((b) => b.dataset.binding));
    bindings = {};
    for (const [letter, action] of Object.entries(saved.bindings)) {
      if (shortcut({ key: letter }) === letter && allowed.has(action))
        bindings = assignKey(bindings, action, letter);
    }
  }
  if (!saved?.autoLoopKeys) bindings = withLoopKeys(bindings, rows, count);
  if (!saved?.effectKeys) bindings = withEffectKeys(bindings, EFFECTS);
  if (!saved?.toolKeys) bindings = withToolKeys(bindings);
  showKeys();
}

function drawLoops() {
  const banks = matrix.querySelectorAll('.bank');
  let max = 0;
  banks.forEach((bank, r) => {
    bank.replaceChildren();
    rows[r].forEach((loop, c) => {
      if (c < count || !loop) return;
      const tile = document.createElement('div');
      tile.className = 'take';
      const p = document.createElement('button');
      p.className = 'pad';
      p.dataset.r = r;
      p.dataset.c = c;
      p.dataset.binding = 'pad-' + r + '-' + c;
      const number = c - count + 1;
      p.setAttribute('aria-label', names[r] + ' · Pętla ' + number);
      const remove = document.createElement('button');
      remove.className = 'remove';
      remove.innerHTML = icon('close');
      remove.setAttribute('aria-label', 'Usuń pętlę ' + number + ' · ' + names[r]);
      remove.onclick = () => removeLoop(r, c);
      tile.append(p, remove);
      bank.append(tile);
    });
    max = Math.max(max, bank.childElementCount);
  });
  matrix.classList.toggle('has-loops', max > 0);
  matrix.style.setProperty('--bank', max > 1 ? 'clamp(84px, 21vw, 260px)' : 'clamp(44px, 11vw, 150px)');
  pads.splice(0, pads.length, ...matrix.querySelectorAll('.pad'));
  field.setPads(pads);
}
// Pętla znika od razu z obu miksów, bo „Cofnij” ją oddaje.
function removeLoop(r, c) {
  if (recording || mapping) return;
  const id = 'pad-' + r + '-' + c;
  const letter = Object.keys(bindings).find((k) => bindings[k] === id);
  remember({ r, c, loop: rows[r][c], letter, users: mixes.map((mix) => mix.picks[r] === c) });
  rows[r][c] = null;
  mixes = mixes.map((mix) => repair(mix, rows));
  bindings = assignKey(bindings, id, null);
  drawLoops();
  showKeys();
  update();
  tap($('#undo'));
  say('Usunięto pętlę. „Cofnij” ją przywróci.');
}
function giveBack({ r, c, loop, letter, users }) {
  const first = rows[r].findIndex(Boolean);
  rows[r][c] = loop;
  // Drugi miks dostaje pętlę z powrotem, o ile ktoś nie wybrał tam już czegoś innego.
  users.forEach((used, i) => used && mixes[i].picks[r] === first && (mixes[i].picks[r] = c));
  const free = letter && !bindings[letter] ? letter : freeKey(bindings, r);
  if (free) bindings = assignKey(bindings, 'pad-' + r + '-' + c, free);
  drawLoops();
  showKeys();
}

// Klawisze, których nie trzeba przypisywać.
const FIXED = { play: 'spacja', undo: '⌫', help: '/' };
function showKeys() {
  $('#help').dataset.shortcut = FIXED.help;
  for (const b of document.querySelectorAll('[data-binding]')) {
    const letter = Object.keys(bindings).find((k) => bindings[k] === b.dataset.binding);
    if (letter) {
      b.dataset.shortcut = letter;
      b.setAttribute('aria-keyshortcuts', b.dataset.r !== undefined ? letter + ' Shift+' + letter : letter);
    } else if (FIXED[b.id]) {
      b.dataset.shortcut = tr(FIXED[b.id]);
      b.removeAttribute('aria-keyshortcuts');
    } else {
      delete b.dataset.shortcut;
      b.removeAttribute('aria-keyshortcuts');
    }
    b.classList.toggle('target', b === target);
  }
}
function setMapping(on) {
  effects.clear();
  mapping = on;
  target = null;
  document.body.classList.toggle('mapping', on);
  $('#keys').setAttribute('aria-pressed', on);
  $('#keybar').hidden = !on;
  $('#keyStatus').textContent = 'Kliknij przycisk, potem naciśnij klawisz.';
  if (on) showLetters(true);
  else hideLetters();
  showKeys();
  update();
}
function editKeys(e) {
  if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
  if (e.key === 'Escape') {
    if (mapping) setMapping(false);
    else if (recording) finishRecording(true);
    return;
  }
  if (e.key === 'Tab') clicked = null;
  const letter = shortcut(e);
  // Pole kliknięte myszą zostaje aktywne, ale klawisze mają dalej grać. Gdy ktoś dojdzie do niego
  // Tabem, klawisze zmieniają pole.
  if (e.target === clicked && clicked.matches('select,input[type=range]')) clicked.blur();
  else if (
    e.target.matches('input:not([type=range]),select,textarea,[contenteditable=true]') ||
    (e.target.matches('input') && isArrow(letter))
  )
    return;
  if (mapping) {
    if (!target || (!letter && !['Backspace', 'Delete'].includes(e.key))) return;
    e.preventDefault();
    if (e.repeat) return;
    const clear = ['Backspace', 'Delete'].includes(e.key);
    const moved = !clear && bindings[letter] && bindings[letter] !== target.dataset.binding;
    bindings = assignKey(bindings, target.dataset.binding, clear ? null : letter);
    $('#keyStatus').textContent = clear
      ? 'Usunięto skrót.'
      : (moved ? 'Przeniesiono klawisz ' : 'Przypisano klawisz ') + letter + '.';
    target = null;
    showKeys();
    save();
    return;
  }
  if (e.code === 'Space' && !e.target.matches('button,a')) {
    e.preventDefault();
    if (!e.repeat) react(play), play.click();
    return;
  }
  if (e.key === 'Backspace') {
    e.preventDefault();
    if (!$('#undo').disabled) react($('#undo')), $('#undo').click();
    return;
  }
  if (!Object.hasOwn(bindings, letter) && helper(e, letter)) return;
  if (!letter || !Object.hasOwn(bindings, letter)) return;
  e.preventDefault();
  if (e.repeat) return;
  showLetters();
  const b = document.querySelector('[data-binding="' + bindings[letter] + '"]');
  if (!b) return;
  if (e.shiftKey && b.dataset.r !== undefined) {
    toggleMute(+b.dataset.r);
    return;
  }
  if (b.disabled) return;
  if (b.classList.contains('pad')) return choose(b);
  react(b);
  if (b.dataset.fx) effects.press(e.code, b.dataset.fx);
  else b.click();
}
// Znaki, które działają, dopóki ktoś nie przypisał do nich czegoś innego: pomoc i poziom DNA.
function helper(e, letter) {
  if (letter === '/') toggleHelp();
  else if (letter === ',' || letter === '.') setDna(state().dna + (letter === '.' ? 1 : -1));
  else return false;
  e.preventDefault();
  return true;
}
function bindKeys() {
  $('#keys').disabled = false;
  $('#keys').onclick = () => setMapping(!mapping);
  $('#doneKeys').onclick = () => setMapping(false);
  $('#resetKeys').onclick = () => {
    bindings = withToolKeys(withEffectKeys(withLoopKeys(defaultKeys(rows, count), rows, count), EFFECTS));
    target = null;
    showKeys();
    save();
    $('#keyStatus').textContent = 'Przywrócono domyślne klawisze.';
  };
  document.addEventListener(
    'click',
    (e) => {
      if (!mapping) return;
      const button = e.target.closest('[data-binding]');
      if (!button) return;
      e.preventDefault();
      e.stopPropagation();
      target = button;
      showKeys();
      $('#keyStatus').textContent =
        (button.getAttribute('aria-label') || button.textContent.trim()) + ' · naciśnij klawisz';
    },
    true,
  );
  document.addEventListener('pointerdown', (e) => (clicked = e.target), true);
  document.addEventListener('keydown', editKeys);
  document.addEventListener('keyup', (e) => {
    // Puszczenia klawisza trzymanego razem z Cmd macOS nie zgłasza.
    if (e.key === 'Meta') effects.clear();
    else effects.release(e.code);
  });
}

// Zapisz miks przed zmianą. `lost` to pętla, którą ta zmiana usuwa.
function remember(lost) {
  const h = undo[side];
  h.push(JSON.stringify({ ...state(), lost }));
  if (h.length > 60) h.shift();
}

function save() {
  const loops = rows.map((row) => row.slice(count));
  played = remembered(mixes, played);
  const flags = { autoLoopKeys: true, effectKeys: true, toolKeys: true };
  try {
    localStorage.setItem(key, JSON.stringify({ mixes, side, loops, bindings, played, ...flags }));
  } catch {
    say('Brak miejsca na zapis w przeglądarce. Pobierz WAV przed wyjściem.', true);
  }
}

// Rząd, w którym nie ma czego losować.
const settled = (row, r) => state().muted[r] || state().locks[r] || row.filter(Boolean).length < 2;
function update(previousDuration) {
  const s = state();
  const take = recording?.r ?? null;
  const played = recording?.hits.at(-1)?.[1]; // pad uderzony w trakcie nagrywania pętli
  const shown = {
    picks: s.picks.map((c, r) => (r === take ? (played ?? c) : c)),
    muted: s.muted.map((off, r) => off && !(r === take && played !== undefined)),
    locks: s.locks,
  };
  for (const p of pads) {
    const r = +p.dataset.r,
      c = +p.dataset.c;
    const picked = shown.picks[r] === c;
    if (c >= count && picked && p.getAttribute('aria-pressed') !== 'true') reveal(p.parentElement);
    p.setAttribute('aria-pressed', picked);
    if (c >= count) p.disabled = r === take;
    p.setAttribute('aria-disabled', (!mapping && s.locks[r]) || p.disabled);
  }
  tracks.forEach((track, r) => updateTrack(track, r));
  $('#a').setAttribute('aria-pressed', side === 0);
  $('#b').setAttribute('aria-pressed', side === 1);
  $('#undo').disabled = !mapping && (!!recording || !undo[side].length);
  $('#a').disabled = $('#b').disabled = !!recording;
  $('#dna').disabled = !!recording || mapping;
  $('#keys').disabled = !!recording || !!pending;
  effects.enable(!recording || mapping);
  $('#primary').disabled = $('#other').disabled = !!recording || mapping || songs.size < 2;
  matrix.querySelectorAll('.remove').forEach((b) => (b.disabled = !!recording));

  $('#shuffle').disabled =
    !mapping &&
    (!!recording || (s.muted.every(Boolean) ? s.locks.every(Boolean) : rows.every(settled)));
  $('#wav').disabled = !mapping && (!!recording || s.muted.every(Boolean));
  $('#dna').value = s.dna;
  $('#dna').setAttribute('aria-valuetext', tr(dnaLabels[s.dna]));
  for (const el of matrix.querySelectorAll('.head')) {
    el.disabled = !mapping && (!!recording || s.locks.every(Boolean));
    const on = shown.picks.filter((_, r) => !shown.muted[r]);
    el.classList.toggle('whole', on.length > 0 && on.every((c) => c === +el.dataset.col));
  }
  if (drawn !== s.dna) field.reshape();
  drawn = s.dna;
  field.follow(shown, take);
  mixes.forEach((mix, i) => moveMap($(i ? '#b' : '#a'), mix, count));
  save();
  if (running) sync(previousDuration);
}
// Przewiń nagrane pętle tak, żeby było widać tę, która gra.
function reveal(tile) {
  const bank = tile.parentElement;
  const left = tile.offsetLeft,
    right = left + tile.offsetWidth;
  if (left < bank.scrollLeft) bank.scrollLeft = left;
  else if (right > bank.scrollLeft + bank.clientWidth) bank.scrollLeft = right - bank.clientWidth;
}
function updateTrack(track, r) {
  const { muted, locks } = state();
  const [m, l] = track.children;
  const rec = matrix.querySelectorAll('.record')[r];
  const active = recording?.r === r;
  const taking = active && recording.hits.length > 0;
  m.disabled = l.disabled = active;
  m.setAttribute('aria-pressed', !muted[r]);
  l.setAttribute('aria-pressed', locks[r]);
  m.setAttribute('aria-label', (muted[r] ? 'Włącz ' : 'Wyłącz ') + names[r]);
  l.setAttribute('aria-label', (locks[r] ? 'Odblokuj ' : 'Zablokuj ') + names[r]);
  rec.disabled = !!pending || (!mapping && (locks[r] || (!!recording && !active)));
  rec.classList.toggle('active', active);
  rec.classList.toggle('taking', taking);
  rec.setAttribute('aria-pressed', active);
  rec.setAttribute('aria-label', (taking ? 'Zapisz' : active ? 'Czekam' : 'Nagraj pętlę') + ' · ' + names[r]);
}

function loopBuffer(i, loop, dna) {
  const out = new AudioBuffer({ length: frames, sampleRate: rate, numberOfChannels: 2 });
  for (let ch = 0; ch < 2; ch++) {
    const cache = [];
    const channel = renderLoop(
      loop,
      frames,
      (col) => (cache[col] ??= mutate(rows[i][col].getChannelData(ch), dna)),
    );
    out.copyToChannel(channel, ch);
  }
  return out;
}

function soundAt(i, col = state().picks[i]) {
  const original = rows[i][col],
    dna = state().dna;
  if (col >= count) return loopBuffer(i, original, dna);
  if (!dna) return original;
  const altered = new AudioBuffer({ length: frames, sampleRate: rate, numberOfChannels: 2 });
  for (let c = 0; c < 2; c++) altered.copyToChannel(mutate(original.getChannelData(c), dna), c);
  return altered;
}

function toggleRecord(r) {
  if (recording) {
    if (recording.r === r) finishRecording(!recording.hits.length);
    return;
  }
  if (state().locks[r]) return;
  effects.clear(); // pętla zapamiętuje same uderzenia
  recording = { r, hits: [], start: null, phase: 0 };
  $('#recStatus').hidden = false;
  $('#recText').textContent = names[r] + ' · zagraj w tym rzędzie';
  update();
}
function strike(c) {
  if (!running) start();
  const take = recording;
  const when = soon();
  if (take.start === null) {
    take.start = when;
    // W tle przeglądarka może wstrzymać animację, gdy dźwięk dalej gra.
    const checkEnd = () => {
      if (recording !== take) return;
      const left = take.start + frames / rate - ctx.currentTime;
      if (left <= 0) finishRecording(false);
      else take.timer = setTimeout(checkEnd, Math.max(10, left * 1000));
    };
    checkEnd();
    take.phase = Math.round((when - started) * rate) % frames;
  }
  const at = Math.round((when - take.start) * rate);
  if (at >= frames) {
    finishRecording(false);
    return;
  }
  addHit(take.hits, at, c);
  $('#recText').textContent = names[take.r] + ' · nagrywam (' + take.hits.length + ')';
  replaceVoice(take.r, 'hit', soundAt(take.r, c), when, 0, 0.005, c);
  update();
}

function finishRecording(cancel) {
  const take = recording;
  if (!take) return;
  clearTimeout(take.timer);
  recording = null;
  $('#recStatus').hidden = true;
  const { r, hits, phase } = take;
  matrix.querySelectorAll('.record')[r].style.removeProperty('--progress');
  if (cancel || !hits.length) {
    say('Nagranie anulowane.');
  } else {
    remember();
    const c = rows[r].push({ phase, hits }) - 1;
    if (auto && running) memory.hold[r] = lastBeat + 9;
    const letter = freeKey(bindings, r);
    if (letter) bindings[letter] = 'pad-' + r + '-' + c;
    state().picks[r] = c;
    state().muted[r] = false;
    drawLoops();
    showKeys();
    say(
      names[r] +
        ' · pętla ' +
        (c - count + 1) +
        (letter
          ? ' · klawisz ' + letter + '.'
          : ' · brak wolnych klawiszy. Zmień przypisania w „Klawiszach”.'),
    );
    field.hit(r, c);
  }
  update();
}

// Wszystkie zmiany startują w tej samej fazie pętli. Krótka rampa chroni przed trzaskiem.
function sync(previousDuration) {
  if (state().muted.every(Boolean)) hushEffects();
  const liveRow = recording?.hits.length ? recording.r : null;
  const changes = voiceChanges(voices, state(), !!previousDuration, liveRow).map(({ i, id }) => ({
    i,
    id,
    buffer: id ? ahead(soundAt(i)) : null,
  }));
  const time = soon();
  const duration = frames / rate;
  const offset = loopOffset(time, started, previousDuration ?? duration, duration);
  if (previousDuration) started = time - offset;
  for (const { i, id, buffer } of changes)
    replaceVoice(i, id, buffer, time, offset, previousDuration ? 0.015 : 0.005);
  voices.length = rows.length;
}

// Miejsce w pętli, od którego liczy się rytm efektu, gdy w chwili `time` gra jej sekunda `offset`.
const effectStart = (time, offset) => (effect ? Math.round((effect.from - time + offset) * rate) : 0);
// Przerób dźwięk przed wyznaczeniem chwili przełączenia, żeby się na nią nie spóźnić.
const ahead = (buffer) => (dress(effect, buffer, effectStart(started, 0)), buffer);

// Efekt wchodzi albo oddaje muzykę. Wszystkie głosy przeskakują w to samo miejsce pętli.
function switchEffect(fx, time) {
  const length = frames / rate;
  effect = fx;
  for (const v of voices) if (v) ahead(v.buffer);
  switched = Math.max(time, soon() + 0.005); // zegar audio skacze co kilka milisekund
  if (fx) effect = { ...fx, at: switched, from: fx.id === 'tape' ? switched : fx.from };
  noteEffects(switched);
  const offset = loopOffset(switched, started, length, length);
  voices.forEach((v, i) => v && replaceVoice(i, v.id, v.buffer, switched, offset, 0.005, v.c));
  return effect;
}
// Efekty w dzienniku rolki.
const held = () => (effect || effects.lift ? { time: effect, lift: effects.lift?.at ?? null } : null);
function noteEffects(time) {
  log.effect(time, held(), recorder ? recorder.oldest / ctx.sampleRate : undefined);
}
// Gdy wszystko jest wyciszone, echo też ma milczeć.
function hushEffects() {
  if (!effect && !effects.sounding) return;
  effects.stop();
  effect = null;
  noteEffects(soon());
}

function replaceVoice(i, id, buffer, time, offset, fade = 0.005, c = state().picks[i]) {
  // Rolka odtwarza z dziennika, który pad było słychać w której chwili.
  const loop = c >= count ? rows[i][c] : null;
  const oldest = recorder ? recorder.oldest / ctx.sampleRate : undefined;
  log.voice(time, i, buffer && { c, start: time - offset, loop }, { scene, started, fx: held() }, oldest);
  const old = voices[i];
  if (old) {
    old.gain.gain.setTargetAtTime(0, time, fade);
    old.src.stop(time + 8 * fade);
    voices[i] = null;
  }
  if (buffer) {
    const src = ctx.createBufferSource(),
      gain = ctx.createGain();
    const at = place(effect, time, offset, frames / rate);
    src.buffer = dress(effect, buffer, effectStart(time, offset));
    src.loop = true;
    if (at.loopEnd) Object.assign(src, { loopStart: at.loopStart, loopEnd: at.loopEnd });
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(level(), time, fade);
    if (effect?.id === 'tape') {
      const end = Math.max(time, effect.from + effect.length);
      src.playbackRate.setValueAtTime(speed(effect, time), time);
      src.playbackRate.linearRampToValueAtTime(0, end);
      gain.gain.setTargetAtTime(0, Math.max(time, end - 0.1), 0.03);
    }
    src.connect(gain).connect(master);
    src.start(time, at.offset);
    const was = old && { buffer: old.buffer, start: old.start, effect: old.effect };
    voices[i] = { id, src, gain, buffer, c, effect, from: time, start: time - offset, was };
  }
}
let auto = false,
  autoStart = 0,
  lastBeat = -1,
  autoTimer,
  memory;
function resetAuto(next = 0) {
  memory = { previous: [], hold: [] };
  autoStart = Math.max(0, Math.floor(((ctx.currentTime - started) * rate * 8) / frames) + 1) - next;
  lastBeat = next - 1;
  tickAuto();
}
// Odmierzamy beaty według zegara audio, niezależnie od odświeżania ekranu.
function tickAuto() {
  clearTimeout(autoTimer);
  if (!running || !auto) return;
  const beatSeconds = frames / rate / 8;
  const elapsed = (ctx.currentTime - started) / beatSeconds;
  const beat = Math.floor(elapsed);
  if (beat >= autoStart) advanceAuto(beat - autoStart);
  const until = started + (beat + 1) * beatSeconds - ctx.currentTime;
  autoTimer = setTimeout(tickAuto, Math.max(5, until * 1000));
}
function toggleAuto() {
  auto = !auto;
  $('#auto').setAttribute('aria-pressed', auto);
  if (auto) {
    remember();
    if (state().muted.every(Boolean)) shuffle(state(), rows, Math.random, names), update();
    if (running) resetAuto();
    else start();
    say('Auto gra. Zagraj pad, żeby przejąć rząd na dwa takty, albo zablokuj go kłódką.');
  } else {
    clearTimeout(autoTimer);
    say(running ? 'Auto wyłączone. Miks gra dalej.' : 'Auto wyłączone.');
  }
}
function advanceAuto(step) {
  if (step < 0 || step === lastBeat) return;
  lastBeat = step;
  if (recording || mapping) return;
  const move = autoMove(step, names, rows, state(), memory);
  if (!move) return;
  state().picks[move.r] = move.c;
  field.hit(move.r, move.c, 0.6);
  update();
}

// Co słychać w każdym rzędzie w tej chwili. Z tego rusza się obraz.
function hearing() {
  // Dźwięk dochodzi do uszu chwilę po zegarze, a w słuchawkach bezprzewodowych nawet 0,2 s.
  const late = Math.min(0.3, ctx.outputLatency || 0);
  const now = Math.max(started, ctx.currentTime - late);
  const pace = effect?.id === 'tape' && now > effect.at ? speed(effect, now) : 1;
  const whole = frames / rate;
  return {
    beat: Math.floor(mod((now - started) / whole, 1) * 8),
    rows: rows.map((_, r) => voices[r] && hearVoice(voices[r], now, whole, pace)),
    speed: pace,
    turn: effect?.id === 'back' ? -1 : pace,
    kick: effect?.id === 'stutter' && now > effect.at ? Math.exp(-14 * (heard(effect, now) - effect.from)) : 0,
    lift: !!effects.lift,
  };
}
function hearVoice(voice, now, whole, power) {
  // Po przełączeniu przez moment słychać jeszcze poprzedni dźwięk.
  const v = now < voice.from && voice.was ? voice.was : voice;
  const t = v === voice ? Math.max(now, voice.from) : now;
  const at = (time) => mod((time - v.start) / whole, 1);
  const fx = v.effect && t >= v.effect.at ? v.effect : null;
  return {
    ...listen(v.buffer),
    pos: at(heard(fx, t)),
    power,
    back: fx?.id === 'back',
    edge: fx?.id === 'stutter' ? at(fx.from) : null,
    voice: v.start,
  };
}

let raf = 0,
  seen = 0;
const disc = { angle: 0, speed: 0 };
// Obraz odświeża się tylko wtedy, gdy coś gra albo się rusza.
function wake() {
  raf ||= requestAnimationFrame(frame);
}
function frame(stamp) {
  raf = 0;
  const live = running ? hearing() : null;
  const dt = Math.min(0.05, (stamp - seen) / 1000);
  seen = stamp;
  showBeat(live?.beat ?? -1);
  if (recording?.hits.length) showTake();
  const spinning = spin(dt, live);
  const moving = field.draw(stamp / 1000, live);
  field.rows.forEach(({ level }, r) => pulse(tracks[r].firstElementChild.firstElementChild, 0.26 * level));
  if (running || spinning || moving) wake();
}
// Ikona instrumentu rośnie z głośnością swojego rzędu.
function pulse(el, amount) {
  const scale = amount > 0.004 ? (1 + amount).toFixed(3) : '';
  if (el.style.scale !== scale) el.style.scale = scale;
}

function showBeat(i) {
  const now = beat.querySelector('.lit');
  if (now === (beat.children[i] ?? null)) return;
  now?.classList.remove('lit');
  beat.children[i]?.classList.add('lit');
  $('#auto').style.setProperty('--nod', i < 0 ? 0 : i % 2 ? -1 : 1);
}
function showTake() {
  const progress = Math.max(0, ((ctx.currentTime - recording.start) * rate) / frames);
  if (progress >= 1) finishRecording(false);
  else matrix.querySelectorAll('.record')[recording.r].style.setProperty('--progress', progress * 100);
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

function start() {
  if (running) {
    ctx.resume(); // przeglądarka mogła wstrzymać dźwięk, na przykład na czas rozmowy
    return;
  }
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    const output = ctx.createGain();
    effects.connect(ctx, master, output);
    output.connect(ctx.destination);
    tape = connectTape(ctx, output);
    tape.then((ready) => (recorder = ready));
  }
  ctx.resume();
  started = ctx.currentTime + (recording ? 0.01 : 0.05);
  running = true;
  if (auto) resetAuto();
  sync();
  play.classList.add('on');
  play.setAttribute('aria-label', 'Stop');
  wake();
}
function stop() {
  running = false;
  clearTimeout(autoTimer);
  if (recording) finishRecording(false);
  effects.stop();
  effect = null;
  log.silence(ctx.currentTime);
  for (const v of voices)
    if (v) {
      v.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.005);
      v.src.stop(ctx.currentTime + 0.04);
    }
  voices.length = 0;
  play.classList.remove('on');
  play.setAttribute('aria-label', 'Graj');
  wake();
}
play.onclick = () => {
  if (running) return stop();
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
  if (recording?.r === r) {
    if (c < count) strike(c);
    return;
  }
  if (auto && running) memory.hold[r] = lastBeat + 9;
  if (running && !slide && s.picks[r] === c && !s.muted[r]) {
    toggleMute(r);
    return;
  }
  if (s.picks[r] !== c || s.muted[r]) {
    if (!gesture || !gesture.saved) remember();
    if (gesture) gesture.saved = true;
    s.picks[r] = c;
    s.muted[r] = false;
    update();
  }
  say(p.getAttribute('aria-label'));
  start();
}
function toggleMute(r) {
  if (recording?.r === r) finishRecording(!recording.hits.length);
  tracks[r].querySelector('.mute').click();
}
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
  bindKeys();
  $('#cancel').onclick = () => finishRecording(true);
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button');
    if (b && e.button === 0 && !b.matches('.pad')) react(b);
  });
  const deck = $('.deck');
  deck.addEventListener('pointermove', (e) => field.point(e.clientX, e.clientY));
  deck.addEventListener('pointerover', ({ target: el }) =>
    approach(+(el.closest('[data-r]')?.dataset.r ?? tracks.indexOf(el.closest('.track')))),
  );
  deck.addEventListener('pointerleave', () => {
    field.leave();
    approach(-1);
  });
  matrix.addEventListener('scroll', () => field.measure(), true);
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
  bindControls();
}
function bindMatrix() {
  tracks.forEach((track, r) => {
    const [m, l] = track.children;
    m.onclick = () => {
      remember();
      state().muted[r] = !state().muted[r];
      update();
      say(
        state().muted.every(Boolean)
          ? 'Wszystkie rzędy są wyłączone.'
          : names[r] + (state().muted[r] ? ' · wyłączono.' : ' · włączono.'),
      );
      if (!state().muted[r]) start();
    };
    l.onclick = () => {
      remember();
      state().locks[r] = !state().locks[r];
      update();
      say(names[r] + (state().locks[r] ? ' · fragment zablokowany.' : ' · możesz znów zmieniać fragment.'));
    };
  });

  document.querySelectorAll('.head').forEach(
    (el, c) =>
      (el.onclick = () => {
        remember();
        selectColumn(state(), rows, c);
        rows.forEach((_, r) => state().locks[r] || field.press(r));
        update();
        start();
        say('Fragment od ' + times[c] + (state().locks.some(Boolean) ? ' z zachowaniem blokad.' : '.'));
      }),
  );
}
function setDna(level) {
  if ($('#dna').disabled || level < 0 || level >= dnaLabels.length) return;
  remember();
  state().dna = level;
  flash('DNA: ' + tr(dnaLabels[level]));
  update();
}
// Cichy miks zaczyna się od kopii drugiego, żeby przełączenie nie urwało muzyki.
function switchTo(next) {
  if (next === side) return;
  if (mixes[next].muted.every(Boolean) && !state().muted.every(Boolean)) {
    const now = structuredClone(state());
    undo[next].push(JSON.stringify(mixes[next]));
    mixes[next] = now;
  }
  side = next;
  update();
}
function bindControls() {
  $('#auto').onclick = toggleAuto;
  $('#shuffle').onclick = () => {
    remember();
    shuffle(state(), rows, Math.random, names);
    update();
    start();
    say('Nowy miks.');
  };
  $('#dna').oninput = (e) => setDna(+e.target.value);
  $('#undo').onclick = () => {
    if (undo[side].length) {
      if (auto) toggleAuto();
      const { lost, ...mix } = JSON.parse(undo[side].pop());
      if (lost) giveBack(lost);
      mixes[side] = repair(mix, rows);
      update();
      say('Przywrócono poprzedni miks.');
    }
  };
  ['a', 'b'].forEach(
    (id, i) =>
      ($('#' + id).onclick = () => {
        switchTo(i);
        say('Wersja ' + id.toUpperCase());
      }),
  );

  document.addEventListener('click', (e) => {
    if (e.detail && document.activeElement?.tagName === 'BUTTON') document.activeElement.blur();
  });

  $('#wav').onclick = () => {
    const out = new AudioBuffer({ length: frames, sampleRate: rate, numberOfChannels: 2 });
    rows.forEach((_, i) => {
      if (state().muted[i]) return;
      const sound = soundAt(i);
      const gain = level();
      for (let c = 0; c < 2; c++) {
        const dst = out.getChannelData(c),
          src = sound.getChannelData(c);
        for (let j = 0; j < frames; j++) dst[j] += gain * src[j];
      }
    });
    downloadWav(out, pack.title + ' - ' + tr('Na skos') + ' ' + (side ? 'B' : 'A') + ' ' + pack.bpm + 'bpm');
  };
  $('#saveLive').onclick = async () => {
    if (!tape) {
      say('Najpierw zagraj kilka dźwięków.', true);
      return;
    }
    const rec = await tape;
    const answer = !rec
      ? 'Ta przeglądarka nie obsługuje magnetofonu.'
      : rec.save(pack.title)
        ? 'Zapisano ostatni fragment gry.'
        : 'Zagraj przez chwilę i spróbuj ponownie.';
    say(answer, true);
  };
  $('#reel').onclick = saveReel;
}

// Pionowe wideo z tego, co przed chwilą było słychać. Muzyka może grać dalej.
async function saveReel() {
  const take = (await tape)?.take();
  if (!take || !longEnough(take)) {
    say('Pograj chociaż 3 sekundy, a zrobię z tego rolkę.', true);
    return;
  }
  const file = pack.title + ' - ' + tr('Na skos') + '.mp4'; // w trakcie można zmienić piosenkę
  const button = $('#reel'),
    label = button.querySelector('span'),
    name = label.textContent;
  button.disabled = true;
  say('Robię rolkę z ostatnich sekund. Możesz grać dalej.', true);
  try {
    const video = await makeReel(take, log.copy(), (part) => {
      label.textContent = 'Rolka ' + Math.round(100 * part) + '%';
      $('#reel').style.setProperty('--done', part);
    });
    downloadFile(video, file);
    say('Rolka gotowa. Jest w Pobranych.', true);
  } catch (error) {
    say('Nie udało się zrobić rolki. ' + error.message, true);
  }
  label.textContent = name;
  button.disabled = false;
  $('#reel').style.removeProperty('--done');
}

const songOption = (song, id) => Object.assign(new Option(song.title, id), { translate: false });

function showSongs(second, shift) {
  const first = $('#primary'),
    guest = $('#other');
  first.value = jid;
  guest.replaceChildren(new Option('Bez drugiej piosenki', ''));
  for (const [id, song] of songs) if (id !== jid) guest.add(songOption(song, id));
  guest.value = other;
  document.title = pack.title + (second ? ' × ' + second.title : '') + ' — Na skos';
  $('#editor').href = '/graj/' + jid;
  for (const [i, song] of [pack, second].entries()) {
    const source = document.querySelectorAll('.source')[i];
    const title = song?.title ?? tr(songs.size > 1 ? 'Dodaj drugą piosenkę' : 'Brak drugiej paczki');
    source.querySelector('.song').textContent = title;
    source.querySelector('.art').innerHTML = song ? cover(song) : icon('plus');
    source.classList.toggle('empty', !song);
    const tuning = i === 1 && shift ? ' · ' + (shift > 0 ? '+' : '') + shift + ' półt.' : '';
    source.querySelector('.stats').textContent = song
      ? song.bpm +
        (i && pack.bpm !== song.bpm ? ' → ' + pack.bpm : '') +
        ' BPM · ' +
        (song.key || '–') +
        tuning
      : '';
  }
  if (pack.steady === false || second?.steady === false)
    say('Zmienne tempo. Niektóre uderzenia mogą się rozchodzić.', true);
}

async function loadAudio(first, second, signal) {
  const url =
    '/api/skos/' + encodeURIComponent(first) + (second ? '?other=' + encodeURIComponent(second) : '');
  const res = await fetch(url, { signal });
  if (!res.ok) throw Error((await res.json()).detail);
  const info = JSON.parse(res.headers.get('X-Skos'));
  const data = unpack(info, await res.arrayBuffer());
  return { ...data, shift: info.shift };
}

function install(first, guest, data) {
  effects.clear();
  const previousDuration = running ? frames / rate : undefined;
  jid = first;
  other = guest;
  pack = songs.get(jid);
  const second = songs.get(other);
  ({ rows, frames, rate, count } = data);
  side = 0;
  undo[0].length = undo[1].length = 0;
  scene = {
    frames,
    rate,
    count,
    rows: data.parts.map((part, r) => ({
      name: tr(labels[part]),
      color: partInfo(partOf(part)).color,
      peaks: rows[r].map((clip) => clip && peaksOf(clip)),
    })),
    effects: EFFECTS.map(({ id, key, name }) => ({ id, key, name: tr(name) })),
    songs: [pack, second].filter(Boolean).map((song) => ({
      title: song.title,
      info: song.bpm + ' BPM' + (song.key ? ' · ' + song.key : ''),
      art: cover(song),
    })),
  };
  shapes = rows.map((row) => row.map((clip) => clip && barsOf(clip)));
  drawMatrix(data);
  showSongs(second, data.shift);
  key = 'skos1:' + JSON.stringify([pack.folder, second?.folder, data.columns]);
  mixes = [makeMix(rows), makeMix(rows)];
  drawn = null;
  field.setRows(
    data.parts.map((part) => ({ color: colorOf(part), beat: part === 'Drums' })),
    pads,
    barsAt,
  );
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(key));
  } catch {}
  restoreTools(saved);
  if (Array.isArray(saved?.mixes) && saved.mixes.length === 2 && saved.mixes.every((m) => valid(m, rows))) {
    mixes = saved.mixes;
    side = saved.side === 1 ? 1 : 0;
  }
  quietStart(saved);
  bindMatrix();
  $('#loading').hidden = true;
  $('#studio').hidden = false;
  if (auto) remember();
  update(previousDuration);
  if (auto && running) resetAuto(lastBeat + 1);
}

// Każde otwarcie zaczyna się w ciszy. „Cofnij” włącza to, co grało ostatnio.
function quietStart(saved) {
  const fits = (list) => Array.isArray(list) && list.length === rows.length;
  mixes.forEach((mix, i) => {
    const muted = fits(saved?.played?.[i]) ? saved.played[i].map(Boolean) : mix.muted;
    if (saved && !muted.every(Boolean)) undo[i].push(JSON.stringify({ ...mix, muted }));
  });
  played = remembered(mixes, saved?.played);
  mixes = mixes.map(silence);
}

async function changeSongs(event) {
  event.target.blur();
  pending?.abort();
  pending = null;
  const first = $('#primary').value;
  let guest = $('#other').value;
  if (first === guest) guest = jid;
  for (const item of document.querySelectorAll('.source')) item.removeAttribute('aria-busy');
  if (first === jid && guest === other) {
    say('');
    update();
    return;
  }
  const request = new AbortController();
  pending = request;
  const source = event.target.closest('.source');
  source.setAttribute('aria-busy', 'true');
  const title = [songs.get(first).title, songs.get(guest)?.title].filter(Boolean).join(' × ');
  say('Wczytuję ' + title + '…');
  update();
  let data;
  try {
    data = await loadAudio(first, guest, request.signal);
  } catch (error) {
    if (request.signal.aborted) return;
    pending = null;
    source.removeAttribute('aria-busy');
    $('#primary').value = jid;
    $('#other').value = other;
    say('Nie udało się zmienić miksu. ' + error.message, true);
    update();
    return;
  }
  if (request.signal.aborted) return;
  pending = null;
  source.removeAttribute('aria-busy');
  say('');
  install(first, guest, data);
  const url = new URL(location.href);
  url.pathname = '/skos/' + jid;
  if (other) url.searchParams.set('other', other);
  else url.searchParams.delete('other');
  history.replaceState(null, '', url);
}

async function boot() {
  const jobs = await fetch('/api/zadania').then((r) => r.json());
  for (const job of jobs)
    if (job.result) {
      songs.set(job.id, job.result);
      $('#primary').add(songOption(job.result, job.id));
    }
  if (!songs.has(jid)) throw Error('Nie znaleziono paczki.');
  if (!songs.has(other) || other === jid) other = '';
  const data = await loadAudio(jid, other);
  $('#primary').onchange = $('#other').onchange = changeSongs;
  bind();
  install(jid, other, data);
}
boot().catch((error) => {
  const back = document.createElement('a');
  back.href = other ? '/skos/' + jid : '/';
  back.textContent = other ? 'Wróć do jednej paczki' : 'Wróć do biblioteki';
  $('#failed').append(error.message, back);
  $('#loading').hidden = true;
  $('#failed').hidden = false;
});
