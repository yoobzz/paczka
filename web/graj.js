// GRAJ: ekran. Start = jeden przycisk „zrób utwór”. Potem taśma utworu: części utworu
// w poziomie, instrumenty w pionie, kreska pokazuje, co gra. Klik w kafelek otwiera
// panel instrumentu (graj-panel.js).

import { tr } from './jezyk.js';
import { connectTape, downloadFile, wavOf } from './magnetofon.js';
import { PARTS, partInfo, packKey, library, SYNTH_DRUMS, isPitched } from './graj-logika.js';
import {
  SECTION, TYPES, newSong, emptySong, starts, locate, fixRiser, SWINGS, defaultPlan, planBars, togglePlanRow, stepPlanBars, addPlanRow,
  sectionSteps, hasPat, secName, typesOf,
} from './graj-utwor.js';
import { fixPats } from './graj-czesci.js';
import { boardHtml, boardClick, boardKey, JUMP_KEYS } from './graj-tasma.js';
import { startTutorial, stopTutorial } from './graj-samouczek.js';
import { synthDrum, Player, renderSong, encodeWav } from './graj-dzwiek.js';
import { renderPanel, panelKey, panelStep } from './graj-panel.js';

const app = document.getElementById('app');
const jid = decodeURIComponent(location.pathname.split('/').pop());
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const icon = (id) => `<svg class="i"><use href="#${id}"/></svg>`;

let r = null; // wynik paczki z serwera
let song = null;
let history = [];
const env = { lib: {}, feat: {}, key: packKey(''), bpm: 120, packBpm: 120 };
const rt = { buffers: new Map(), key: env.key };
const ui = {
  sel: null, // { pi, si } gdy panel otwarty
  hold: null, // część utworu grana w kółko
  holdByPanel: false, // pętlę włączył panel (zamknięcie panelu ją kończy)
  next: null, // część, do której przeskoczymy od następnego taktu
  opts: { parts: new Set(PARTS.map((p) => p.id)), loops: false, rev: false, plan: defaultPlan() },
  rec: false,
  now: -1,
};
let ctx = null;
let player = null;
let tape = null;

// --- stan i zapis -----------------------------------------------------------

const storeKey = () => 'graj3:' + r.folder;
function save() {
  if (!song) return localStorage.removeItem(storeKey());
  localStorage.setItem(storeKey(), JSON.stringify({ song, opts: { ...ui.opts, parts: [...ui.opts.parts] } }));
}
function restore() {
  try {
    const s = JSON.parse(localStorage.getItem(storeKey()) || 'null');
    if (!s || s.song.v !== 3) return null;
    ui.opts = { ...s.opts, parts: new Set(s.opts.parts), plan: s.opts.plan || defaultPlan() };
    const known = new Set(Object.values(env.lib).flat().map((i) => i.path));
    const sounds = s.song.parts.flatMap((p) => [p.melody, ...p.lanes]).filter(Boolean);
    return sounds.every((x) => x.synth || known.has(x.path)) ? fixPats(fixRiser(s.song)) : null;
  } catch (e) {
    return null; // zły zapis: zaczynamy od ekranu startowego
  }
}

// Każda zmiana utworu przechodzi tędy: zapis, cofanie, odświeżenie.
// keep: bez wpisu do historii (kolejne kroki tego samego ciągnięcia).
// Najpierw ekran i dźwięk (od razu), potem w tle doczytanie nowych próbek.
export function commit(next, { redraw = true, keep = false } = {}) {
  if (next === song) return;
  if (!keep) history = [...history.slice(-49), song];
  song = next;
  fixSel();
  save();
  if (player) player.refresh();
  if (redraw) renderAll();
  const before = rt.buffers.size;
  loadSongSounds().then(() => {
    if (redraw && rt.buffers.size !== before) renderAll();
  });
}

// Po usunięciu albo przesunięciu części wskaźniki muszą dalej pokazywać coś, co jest.
function fixSel() {
  if (!song) return;
  const n = song.sections.length;
  if (ui.sel && (ui.sel.pi >= song.parts.length || ui.sel.si >= n)) ui.sel = null;
  if (ui.hold != null && ui.hold >= n) ui.hold = null;
  if (ui.next != null && ui.next >= n) ui.next = null;
}

function undo() {
  if (!history.length) return;
  song = history[history.length - 1];
  history = history.slice(0, -1);
  fixSel();
  save();
  if (player) player.refresh();
  render();
}

// --- dźwięk ---------------------------------------------------------------

export function audio() {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    player = new Player(ctx, () => ({ song, rt, range: playRange() }), onStep);
    tape = connectTape(ctx, player.mixer.output);
  }
  if (ctx.state !== 'running') ctx.resume();
  return player;
}

const sampleUrl = (path) => `/api/probka/${encodeURIComponent(jid)}/${path.split('/').map(encodeURIComponent).join('/')}`;

const pending = new Map();
export function loadSound(item) {
  if (rt.buffers.has(item.path)) return Promise.resolve(rt.buffers.get(item.path));
  if (pending.has(item.path)) return pending.get(item.path);
  const c = ctx || new OfflineAudioContext(1, 1, 44100);
  const job = (item.synth
    ? Promise.resolve(synthDrum(c, item.cat))
    : fetch(sampleUrl(item.path)).then((res) => {
        if (!res.ok) throw new Error('brak próbki ' + item.path);
        return res.arrayBuffer();
      }).then((b) => c.decodeAudioData(b))
  ).then((buf) => {
    rt.buffers.set(item.path, buf);
    return buf;
  });
  pending.set(item.path, job);
  return job;
}

function loadSongSounds() {
  if (!song) return Promise.resolve();
  const sounds = song.parts.flatMap((p) => [p.melody, ...p.lanes]).filter(Boolean);
  if (song.riser) sounds.push(song.riser);
  return Promise.all(sounds.map(loadSound));
}

// Część grana w kółko (⟳ albo otwarty panel). Inaczej cały utwór.
function playRange() {
  if (ui.hold == null || !song.sections[ui.hold]) return null;
  const a = starts(song)[ui.hold];
  return [a, a + sectionSteps(song, song.sections[ui.hold])];
}

function onStep(g) {
  ui.now = g;
  requestAnimationFrame(drawNow);
}

export function togglePlay(from = null) {
  const p = audio();
  if (p.playing && from == null) p.stop();
  else p.start(from ?? (ui.hold != null ? starts(song)[ui.hold] : 0));
  ui.next = null;
  renderBar();
  if (p.playing) meterLoop();
}

// --- akcje ----------------------------------------------------------------

async function makeSong() {
  const btn = app.querySelector('[data-a="make"]');
  if (btn) btn.textContent = 'układam…';
  const fresh = newSong(env, ui.opts, (Date.now() & 0xffff) + 1);
  history = song ? [...history, song] : history;
  song = fresh;
  ui.sel = null;
  save();
  await loadSongSounds();
  render();
  togglePlay(0);
}

async function makeEmpty(plan = ui.opts.plan) {
  history = song ? [...history, song] : history;
  song = emptySong(env, { ...ui.opts, plan });
  ui.sel = null;
  save();
  await loadSongSounds();
  render();
}

const songHasNotes = () => song && song.parts.some((p) => TYPES.some((t) => hasPat(p.pat[t])));

async function beginTutorial() {
  if (songHasNotes() && !confirm(tr('Samouczek zrobi nowy, pusty utwór. Obecny przywrócisz przyciskiem „cofnij”.'))) return;
  if (player && player.playing) player.stop();
  const has = (id) => ui.opts.parts.has(id) && env.lib[id];
  ui.opts.parts = new Set(PARTS.map((p) => p.id).filter((id) => env.lib[id]));
  if (!has('drums')) ui.opts.parts.add('drums');
  await makeEmpty([{ type: 'zwrotka', bars: 4, on: true }, { type: 'refren', bars: 4, on: true }]);
  startTutorial(api);
}

function startOver() {
  if (player && player.playing) player.stop();
  history = [...history, song];
  song = null;
  ui.sel = null;
  save();
  render();
}

async function exportWav(btn) {
  btn.textContent = 'zgrywam…';
  try {
    const buf = await renderSong(song, rt);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(encodeWav(buf));
    a.download = `${r.title} - ${tr('utwór')} ${song.bpm} BPM.wav`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  } finally {
    renderBar();
  }
}

// Panel gra swoją część w kółko (przejście równo z taktem, bez urywania), chyba że
// ktoś sam ustawił pętlę ⟳ na innej części.
export function openPanel(pi, si) {
  ui.sel = { pi, si };
  if (ui.hold == null || ui.holdByPanel) {
    ui.hold = si;
    ui.holdByPanel = true;
  }
  renderBar();
  renderHint();
  renderBoard();
  renderPanelBox();
  app.querySelector('.panel')?.classList.add('enter');
  app.querySelector('.panel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

export function closePanel() {
  ui.sel = null;
  if (ui.holdByPanel) {
    ui.hold = null;
    ui.holdByPanel = false;
  }
  renderBar();
  renderHint();
  renderBoard();
  renderPanelBox();
}

// --- rysowanie ------------------------------------------------------------

// Wejście ekranu animuje się raz na pokazanie, nie przy każdym kliknięciu.
let introShown = '';
function intro(key) {
  if (introShown === key) return;
  introShown = key;
  app.classList.add('enter');
  setTimeout(() => app.classList.remove('enter'), 1100);
}

const LANG_BUTTON = '<button class="lang" data-jezyk title="English version">EN</button>';

function render() {
  if (!song) return renderStart();
  app.innerHTML = `<header>
      <a class="back" href="/">${icon('i-back')}paczki</a>
      <a class="back skos" href="/skos/${encodeURIComponent(jid)}">Na skos</a>
      <h1 translate="no">${esc(r.title)}</h1>
      ${LANG_BUTTON}
      <button class="ico" data-a="undo" title="cofnij (Cmd+Z)">${icon('i-undo')}</button>
      <div class="chip"><button data-a="slow" title="wolniej">−</button><input class="bpm" type="number" min="50" max="200" value="${song.bpm}" title="wpisz tempo i Enter" aria-label="tempo"> BPM<button data-a="fast" title="szybciej">+</button></div>
      <div class="chip">${esc(r.key || '?')}</div>
    </header>
    <div class="bar"></div>
    <p class="hint"></p>
    <section class="board"></section>
    <section class="panel-box"></section>`;
  renderAll();
  intro('song:' + Date.now());
}

function renderAll() {
  if (!song) return render();
  if (!app.querySelector('.board')) return render();
  const bpm = app.querySelector('.bpm');
  if (document.activeElement !== bpm) bpm.value = song.bpm;
  renderBar();
  renderHint();
  renderBoard();
  renderPanelBox();
}

const taktow = (n) => (n === 1 ? 'takt' : n < 5 ? 'takty' : 'taktów');
const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;

function renderStart() {
  const present = PARTS.filter((p) => env.lib[p.id]);
  const plan = ui.opts.plan;
  const total = planBars(plan);
  app.innerHTML = `<header>
      <a class="back" href="/">${icon('i-back')}paczki</a>
      <a class="back skos" href="/skos/${encodeURIComponent(jid)}">Na skos</a>
      <h1 translate="no">${esc(r.title)}</h1>
      ${LANG_BUTTON}
      <div class="chip">${Math.round(env.bpm)} BPM</div><div class="chip">${esc(r.key || '?')}</div>
    </header>
    <div class="hero start">
      <button class="tut-start" data-a="tutorial"><b>Pierwszy raz?</b> Samouczek: zrobimy razem nutę krok po kroku</button>
      <h3>1. Z jakich części ma być utwór</h3>
      <p class="sub">Kliknij część, żeby ją wyłączyć albo włączyć. Przyciski − i + zmieniają, ile trwa.</p>
      <div class="plan">${plan.map((row, i) => `
        <div class="pcard ${row.on ? 'on' : ''}">
          <button class="pname" data-prow="${i}" title="${row.on ? 'wyłącz' : 'włącz'} tę część"><span class="chk">${row.on ? '✓' : ''}</span>${SECTION[row.type].name}</button>
          <div class="pbars"><button data-pbars="${i}:-1" title="krócej">−</button><span><b>${row.bars}</b> ${taktow(row.bars)}</span><button data-pbars="${i}:1" title="dłużej">+</button></div>
        </div>`).join('')}
        <button class="padd" data-a="padd">+ część</button>
      </div>
      <p class="sub">razem <b>${total} ${taktow(total)}</b>, około ${mmss((total * 240) / env.bpm)}
        ${JSON.stringify(plan) !== JSON.stringify(defaultPlan()) ? ' · <button class="link inline" data-a="plan-reset">zwykły układ</button>' : ''}</p>
      <h3>2. Z jakich instrumentów</h3>
      <div class="opts">
        ${present.map((p) => `<button class="tog ${ui.opts.parts.has(p.id) ? 'on' : ''}" data-tog="${p.id}" style="--c:${p.color}">${p.name.toLowerCase()}</button>`).join('')}
      </div>
      <h3>3. Kto robi nuty</h3>
      <div class="choices">
        <div class="choice main">
          <button class="big" data-a="make">${icon('i-play')}zrób za mnie</button>
          <p>Ułożę wszystkie nuty z najlepszych dźwięków. Potem zmienisz, co chcesz.</p>
          <div class="opts small">
            <button class="tog ${ui.opts.loops ? 'on' : ''}" data-opt="loops" style="--c:#b79cff">pętle z piosenki</button>
            <button class="tog ${ui.opts.rev ? 'on' : ''}" data-opt="rev" style="--c:#b79cff">odwrócone dźwięki</button>
          </div>
        </div>
        <div class="choice">
          <button class="big alt" data-a="empty">${icon('i-pen')}sam robię</button>
          <p>Pusty utwór z wybranymi częściami i dobrymi dźwiękami. Nuty wstawiasz ty.</p>
        </div>
      </div>
      ${history.length ? `<button class="link" data-a="undo">wróć do poprzedniego utworu</button>` : ''}
    </div>`;
  intro('start');
}

function planPopup(btn) {
  closePopup();
  const pop = document.createElement('div');
  pop.className = 'pop';
  pop.innerHTML = `<div class="menu"><b>dodaj część</b>${TYPES.map((t) => `<button data-padd="${t}">${SECTION[t].name.toLowerCase()}</button>`).join('')}</div>`;
  document.body.appendChild(pop);
  placePopup(pop, btn);
  pop.onclick = (e) => {
    const t = e.target.closest('[data-padd]');
    if (!t) return;
    closePopup();
    ui.opts.plan = addPlanRow(ui.opts.plan, t.dataset.padd);
    renderStart();
  };
}

function renderBar() {
  const el = app.querySelector('.bar');
  if (!el) return;
  const playing = player && player.playing;
  el.innerHTML = `
    <button class="play ${playing ? 'on' : ''}" data-a="play" style="--beat:${(60 / song.bpm).toFixed(3)}s">${icon(playing ? 'i-stop' : 'i-play')}${playing ? 'stop' : 'graj'}</button>
    ${ui.hold != null && song.sections[ui.hold]
      ? `<button class="where on" data-a="unhold" title="wróć do całego utworu">w kółko: <b>${esc(secName(song, song.sections[ui.hold].type).toLowerCase())}</b> ${icon('i-x')}</button>`
      : '<span class="where">gra cały utwór</span>'}
    <span class="spacer"></span>
    <div class="groove" title="swing: co druga szesnastka gra później, jak w hip-hopie i funku">
      <span class="lbl">rytm</span>
      <div class="seg">${SWINGS.map((x) => `<button data-swing="${x.v}" class="${(song.swing || 0) === x.v ? 'on' : ''}">${x.name}</button>`).join('')}</div>
      <button class="tog ${song.human ? 'on' : ''}" data-a="human" style="--c:#b79cff" title="drobne nierówności w czasie i sile, jakby grał człowiek">jak człowiek</button>
    </div>
    <button class="act" data-a="tutorial" title="samouczek krok po kroku">?</button>
    <button class="act" data-a="again">${icon('i-dice')}zacznij od nowa</button>
    <button class="act" data-a="live" title="Zapisz ostatnie 30 sekund gry do WAV">↶ Ostatnie 30 s</button>
    <button class="act" data-a="wav">${icon('i-down')}zapisz utwór (WAV)</button>`;
}

function renderHint() {
  const el = app.querySelector('.hint');
  if (!el) return;
  el.innerHTML = ui.sel
    ? 'Zmieniasz jeden instrument w jednej części, a ona gra w kółko. <b>Esc</b> zamyka i wraca do całego utworu.'
    : !songHasNotes()
      ? `Pusty utwór. Kliknij ${icon('i-pen')} na kafelku i wstaw nuty. Nie wiesz jak? „?” uruchomi samouczek.`
      : `<span><b>kafelek</b> gra / nie gra</span><span>${icon('i-pen')} nuty</span><span><b>nazwa instrumentu</b> wycisz</span><span><b>nazwa części</b> przeskocz</span><span>${icon('i-loop')} w kółko</span><span class="keys"><kbd>1</kbd>–<kbd>${Math.min(9, song.parts.length)}</kbd> wycisz · <kbd>Q</kbd><kbd>W</kbd><kbd>E</kbd>… przeskocz · <kbd>spacja</kbd> graj</span>`;
}

function renderBoard() {
  const el = app.querySelector('.board');
  if (!el) return;
  el.innerHTML = boardHtml(api);
  el.style.setProperty('--nsec', song.sections.length);
  drawNow();
}

function renderPanelBox() {
  const el = app.querySelector('.panel-box');
  if (!el) return;
  if (!ui.sel) {
    el.innerHTML = '';
    return;
  }
  renderPanel(el, api);
}

// Kreska „teraz” na taśmie i podświetlenie grającej części utworu.
function drawNow() {
  const ph = app.querySelector('.ph');
  if (!ph || !song) return;
  const g = ui.now;
  const tiles = app.querySelector('.tiles');
  if (g < 0 || !tiles) {
    ph.style.display = 'none';
    app.querySelectorAll('.sh.now').forEach((x) => x.classList.remove('now'));
    panelStep(-1);
    return;
  }
  // kafelki mają minimalną szerokość, więc kreskę liczymy w obrębie grającej części
  const { si, ps } = locate(song, g);
  const cell = tiles.children[si];
  if (!cell) return;
  const box = cell.getBoundingClientRect();
  const host = app.querySelector('.brows').getBoundingClientRect();
  const into = (g - starts(song)[si]) / sectionSteps(song, song.sections[si]);
  ph.style.display = 'block';
  ph.style.left = `${box.left - host.left + into * box.width}px`;
  if (ui.next === si) {
    ui.next = null;
    app.querySelectorAll('.sh.next').forEach((x) => x.classList.remove('next'));
  }
  app.querySelectorAll('.sh').forEach((x, i) => x.classList.toggle('now', i === si));
  panelStep(ui.sel && ui.sel.si === si ? ps : -1);
}

// Instrument świeci, kiedy gra.
function meterLoop() {
  const live = player && player.playing;
  app.querySelectorAll('.pn').forEach((x) => x.style.setProperty('--lvl', live ? player.mixer.level(+x.dataset.pn).toFixed(2) : 0));
  if (live) requestAnimationFrame(meterLoop);
}

export function placePopup(pop, el) {
  const b = el.getBoundingClientRect();
  pop.style.left = Math.max(10, Math.min(b.left, innerWidth - pop.offsetWidth - 10)) + 'px';
  pop.style.top = Math.max(10, Math.min(b.bottom + 6, innerHeight - pop.offsetHeight - 10)) + 'px';
  setTimeout(() => addEventListener('pointerdown', outside, true), 0);
}
function outside(e) {
  if (!e.target.closest('.pop')) closePopup();
}
export function closePopup() {
  document.querySelector('.pop')?.remove();
  removeEventListener('pointerdown', outside, true);
}

// --- zdarzenia ------------------------------------------------------------

app.addEventListener('click', async (e) => {
  const t = e.target.closest('button');
  if (!t || t.closest('.panel')) return; // panel ma swoje
  const d = t.dataset;
  if (d.tog) {
    ui.opts.parts.has(d.tog) ? ui.opts.parts.delete(d.tog) : ui.opts.parts.add(d.tog);
    return renderStart();
  }
  if (d.opt) {
    ui.opts[d.opt] = !ui.opts[d.opt];
    return renderStart();
  }
  if (d.prow != null) {
    ui.opts.plan = togglePlanRow(ui.opts.plan, +d.prow);
    return renderStart();
  }
  if (d.pbars) {
    const [i, dir] = d.pbars.split(':').map(Number);
    ui.opts.plan = stepPlanBars(ui.opts.plan, i, dir);
    return renderStart();
  }
  if (d.swing != null) return commit({ ...song, swing: +d.swing });
  if (song && boardClick(api, t)) return;
  const a = d.a;
  if (a === 'make') makeSong();
  if (a === 'empty') makeEmpty();
  if (a === 'human') commit({ ...song, human: song.human ? 0 : 1 });
  if (a === 'tutorial') beginTutorial();
  if (a === 'padd') planPopup(t);
  if (a === 'plan-reset') {
    ui.opts.plan = defaultPlan();
    renderStart();
  }
  if (a === 'play') togglePlay();
  if (a === 'again' && confirm(tr('Zacząć od nowa? Obecny utwór da się przywrócić przyciskiem „cofnij”.'))) {
    stopTutorial();
    startOver();
  }
  if (a === 'wav') exportWav(t);
  if (a === 'live') {
    const recorder = await tape;
    if (recorder?.used) downloadFile(wavOf(recorder.take()), r.title + ' - ' + tr('na żywo') + '.wav');
    else {
      t.textContent = tape && !recorder ? 'Brak obsługi nagrywania' : 'Najpierw zagraj';
      setTimeout(() => { t.textContent = '↶ Ostatnie 30 s'; }, 1800);
    }
  }
  if (a === 'undo') undo();
  if (a === 'unhold') hold(ui.hold);
  if (a === 'slow' || a === 'fast') commit({ ...song, bpm: Math.max(50, Math.min(200, song.bpm + (a === 'fast' ? 1 : -1))) });
});

addEventListener('keydown', (e) => {
  if (!song || e.target.matches?.('input, textarea')) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    return undo();
  }
  if (e.repeat || e.metaKey || e.ctrlKey) return;
  if (e.key === ' ') {
    e.preventDefault();
    return togglePlay();
  }
  if (e.key === 'Escape' && ui.sel) return closePanel();
  if (JUMP_KEYS.includes(e.key.toLowerCase())) return boardKey(api, e);
  if (ui.sel) panelKey(e, api);
  else boardKey(api, e);
});

// Tempo wpisane ręcznie.
app.addEventListener('change', (e) => {
  if (!e.target.matches('.bpm') || !song) return;
  const v = Math.round(+e.target.value);
  if (v >= 50 && v <= 200) commit({ ...song, bpm: v });
  else e.target.value = song.bpm;
});
app.addEventListener('keydown', (e) => {
  if (e.target.matches?.('.bpm') && e.key === 'Enter') e.target.blur();
});

// Pierwsze dotknięcie budzi dźwięk, żeby pierwszy klik nie czekał.
addEventListener('pointerdown', () => song && audio(), { once: true, capture: true });

// --- na żywo: skoki i pętla części ------------------------------------------------

// Gra: przeskok do części od następnego taktu (przy pętli: pętla przechodzi tam).
// Nie gra: start od tej części.
function jump(si) {
  if (!song.sections[si]) return;
  const p = player;
  if (!p || !p.playing) {
    if (ui.hold != null && ui.hold !== si) {
      ui.hold = si;
      ui.holdByPanel = false;
    }
    if (ui.sel && ui.sel.si !== si) closePanel();
    return togglePlay(starts(song)[si]);
  }
  if (ui.sel && ui.sel.si !== si) {
    ui.sel = null;
    renderPanelBox();
  }
  if (ui.hold != null) {
    ui.hold = si;
    ui.holdByPanel = false;
  } else {
    p.queue(starts(song)[si]);
  }
  ui.next = si;
  renderBar();
  renderHint();
  renderBoard();
}

function hold(si) {
  if (ui.hold === si) {
    ui.hold = null;
    ui.holdByPanel = false;
  } else {
    ui.hold = si;
    ui.holdByPanel = false;
    if (player && player.playing) ui.next = si;
  }
  renderBar();
  renderBoard();
}

addEventListener('resize', () => drawNow());

// --- wspólne dla panelu -------------------------------------------------------

export const api = {
  get song() { return song; },
  get ui() { return ui; },
  get sel() { return ui.sel; },
  get rec() { return ui.rec; },
  set rec(v) { ui.rec = v; },
  get playing() { return !!(player && player.playing); },
  env, rt, commit, audio, loadSound, openPanel, closePanel, togglePlay, placePopup, closePopup, jump, hold,
  // przesunięta część: zaznaczenia idą razem z nią
  moved(si, dir, next) {
    const map = (x) => (x === si ? si + dir : x === si + dir ? si : x);
    if (ui.sel) ui.sel = { ...ui.sel, si: map(ui.sel.si) };
    if (ui.hold != null) ui.hold = map(ui.hold);
    commit(next);
  },
  removed(si, next) {
    const map = (x) => (x == null || x === si ? null : x > si ? x - 1 : x);
    if (ui.sel) ui.sel = ui.sel.si === si ? null : { ...ui.sel, si: map(ui.sel.si) };
    ui.hold = map(ui.hold);
    ui.next = null;
    commit(next);
  },
  nowPatStep: () => (player && player.playing && ui.sel ? locate(song, player.nowStep()).ps : null),
  isPitched,
};

// --- start ----------------------------------------------------------------

async function boot() {
  const jobs = await fetch('/api/zadania').then((x) => x.json());
  const job = jobs.find((j) => j.id === jid && j.result);
  if (!job) {
    app.innerHTML = '<div class="msg">Nie ma takiej paczki. <a href="/" style="color:var(--lav)">Wróć do listy</a></div>';
    return;
  }
  r = job.result;
  app.innerHTML = '<div class="msg">słucham dźwięków z paczki…</div>';
  env.lib = library(r.files);
  if (!env.lib.drums) env.lib.drums = SYNTH_DRUMS;
  env.key = packKey(r.key);
  rt.key = env.key;
  env.bpm = Math.round(r.bpm || 120);
  env.packBpm = r.bpm || 120;
  env.feat = await fetch(`/api/cechy/${encodeURIComponent(jid)}`).then((x) => (x.ok ? x.json() : {}));
  song = restore();
  await loadSongSounds();
  render();
}

boot().catch((e) => {
  app.innerHTML = `<div class="msg">Coś poszło nie tak: ${esc(e.message)}</div>`;
});

// do sprawdzania bez głośników
window._graj = {
  get song() { return song; },
  env, rt, ui, api,
  render: (range) => renderSong(song, rt, range),
  empty: (plan) => makeEmpty(plan),
  tutorial: () => beginTutorial(),
  make: (opts, seed) => {
    song = newSong(env, { ...ui.opts, ...opts }, seed);
    return loadSongSounds().then(() => render());
  },
};
