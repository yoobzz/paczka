// GRAJ: panel jednego instrumentu w jednej części utworu.
// Na górze melodia jak na pianinie (klik = nuta, ciągnij = dłuższa, ciągnij nutę = przesuń,
// klik w nutę = usuń). Pod nią WSZYSTKIE dźwięki instrumentu z paczki, każdy w swoim rzędzie,
// w grupach (stopy, werble, pętle…), najlepsze na górze. Klik w kratkę dowolnego rzędu od razu
// go używa; klik w nazwę gra dźwięk i pokazuje jego ustawienia.

import { partInfo, CAT_PLURAL, ladder, baseNote, noteName, isPitched } from './graj-logika.js';
import { describe, ranked } from './graj-cechy.js';
import { trimOf, onsetMarks, equalMarks, peaks } from './graj-ciecie.js';
import {
  secName as nameOf, typesOf, FX, patSteps, sectionSteps, spanOf, toggleOn, copyPat, hasPat, updPart, addNote, setNote, removeNote,
  addHit, setHit, removeHit, updSound, addLane, removeLane, setMelody, regenPart, randomPat, rowFill, setLaneHits, ROW_FILLS, LONG_FILLS, groupFill, GROUP_COUNTS, GROUP_LONG_FILLS, addSlices,
} from './graj-utwor.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const icon = (id) => `<svg class="i"><use href="#${id}"/></svg>`;
const MEL_KEYS = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k'];
const CAT_ORDER = ['slice', 'kick', 'snare', 'hat', 'cymbal', 'tom', 'shot', 'chop', 'phrase', 'loop'];

// wybrany dźwięk: 'melody', numer ścieżki albo { path } dźwięku jeszcze nieużytego
let chosen = 'melody';
let lastLen = { melody: 2 };
let drag = null;
let sliding = false;
let host = null;
let A = null; // api z graj.js
const folded = new Set(); // zwinięte grupy: `${part.id}:${cat}`
const preloaded = new Set();
let grpCount = 3; // z ilu różnych dźwięków losuje grupa
// edytor dźwięku: przycinanie i obróbka albo cięcie na kawałki
let editOpen = false;
let edMode = 'trim';
let marks = null; // granice kawałków (ułamki bufora)
let marksFor = '';
let edDrag = null;
let edEnter = false; // edytor właśnie otwarty: zagraj animację wejścia
let fresh = null; // nuta właśnie wstawiona: wskakuje na miejsce
const peakCache = new Map();

const ctxOf = () => {
  const s = A.song;
  const { pi, si } = A.sel;
  const part = s.parts[pi];
  const type = s.sections[si].type;
  const longest = Math.max(...s.sections.filter((x) => x.type === type).map((x) => sectionSteps(s, x)));
  return { s, pi, si, part, type, N: Math.min(patSteps(s), longest) };
};

const isLong = (snd) => snd && (snd.cat === 'loop' || snd.cat === 'phrase');
const libOf = (part) => A.env.lib[part.id] || [];
function soundOf(part, which) {
  if (which === 'melody') return part.melody;
  if (typeof which === 'number') return part.lanes[which];
  return which && libOf(part).find((i) => i.path === which.path);
}

function waveSvg(wave, cls = 'wave') {
  if (!wave || !wave.length) return `<svg class="${cls}" viewBox="0 0 48 20"><rect x="0" y="9" width="48" height="2" rx="1"/></svg>`;
  const bars = wave.map((v, i) => {
    const h = Math.max(1.5, (v / 100) * 18);
    return `<rect x="${i}" y="${10 - h / 2}" width="0.7" height="${h}"/>`;
  }).join('');
  return `<svg class="${cls}" viewBox="0 0 48 20" preserveAspectRatio="none">${bars}</svg>`;
}

function label(snd, part) {
  if (!snd.slice) return describe(snd, libOf(part), A.env.feat);
  const d = describe({ ...snd, cat: snd.src || 'shot' }, libOf(part), A.env.feat);
  return { title: `${d.title} · kawałek ${snd.slice}`, sub: snd.seconds ? `${snd.seconds.toFixed(2)} s` : '', wave: d.wave };
}

// Nazwy rzędów nut: drabinka skali od dźwięku melodii (z jego przestrojeniem).
function melodyLadder(part) {
  if (!part.melody) return [];
  const base = baseNote(part.melody.path, A.rt.key);
  return ladder(base, A.rt.key).map((n) => n + (part.melody.pitch || 0));
}

// Grupy rzędów: każdy dźwięk z paczki (najlepsze na górze); użyte ścieżki w miejscu swojego dźwięku.
function groupsOf(part) {
  const lib = libOf(part);
  const used = new Set();
  const groups = CAT_ORDER.map((cat) => {
    const rows = [];
    ranked(lib, cat, A.env.feat, A.rt.key).forEach((item) => {
      const lanes = part.lanes.map((l, j) => [l, j]).filter(([l]) => l.path === item.path && !l.slice);
      lanes.forEach(([, j]) => used.add(j));
      if (lanes.length) lanes.forEach(([l, j]) => rows.push({ snd: l, lane: j }));
      else rows.push({ snd: item, lane: null });
    });
    return { cat, rows };
  });
  const extra = part.lanes.map((l, j) => ({ snd: l, lane: j })).filter((r) => !used.has(r.lane));
  return groups
    .map((g, i) => ({ ...g, rows: [...extra.filter((r) => r.snd.cat === g.cat || (i === groups.length - 1 && !CAT_ORDER.includes(r.snd.cat))), ...g.rows] }))
    .filter((g) => g.rows.length);
}

// --- rysowanie ----------------------------------------------------------------

export function renderPanel(el, api) {
  A = api;
  host = el;
  const { s, si, part, type, N } = ctxOf();
  if (typeof chosen === 'number' && chosen >= part.lanes.length) chosen = part.melody ? 'melody' : null;
  if (chosen === 'melody' && !part.melody) chosen = null;
  if (chosen && typeof chosen === 'object' && !soundOf(part, chosen)) chosen = null;
  preload(part);
  const info = partInfo(part.id);
  const on = s.sections[si].on.includes(part.id);
  const same = s.sections.filter((x) => x.type === type).length;
  const secName = esc(nameOf(s, type).toLowerCase());
  el.innerHTML = `<div class="panel ${on ? '' : 'off'}" style="--c:${info.color}">
    <div class="p-head">
      <b>${info.name}</b><span class="in">w części: <em>${secName}</em>${same > 1 ? ` · zmiana dotyczy każdej (${same}×)` : ''}</span>
      <span class="spacer"></span>
      <button class="switch ${on ? 'on' : ''}" data-p="on"><span class="knob"></span>${on ? 'gra tutaj' : 'nie gra tutaj'}</button>
      <button class="act" data-p="random" title="nowe nuty tego instrumentu w tej części, te same dźwięki">${icon('i-dice')}losuj nuty</button>
      <button class="act" data-p="copy" title="weź nuty tego instrumentu z innej części utworu">skopiuj z…</button>
      <button class="act" data-p="inny" title="inne dźwięki i nowe nuty we wszystkich częściach">inne dźwięki</button>
      <button class="ico" data-p="close" title="zamknij (Esc)">${icon('i-x')}</button>
    </div>
    <div class="p-mix">
      <span class="lbl">głośność</span><input type="range" min="0" max="150" value="${Math.round(part.vol * 100)}" data-p="vol">
      <span class="lbl">efekt</span><div class="seg">${FX.map((f) => `<button data-fx="${f}" class="${part.fx === f ? 'on' : ''}">${f}</button>`).join('')}</div>
    </div>
    ${soundControls(part)}${editorHtml(part)}
    <div class="roll" style="--n:${N}">${rollRows(part, type, N)}</div>
    <div class="p-foot">
      ${part.melody ? '<span>klawisze <b>A S D F G H J K</b> grają melodię</span>' : ''}
      ${part.lanes.length ? `<span>klawisze <b>1–${Math.min(9, part.lanes.length)}</b> grają użyte dźwięki</span>` : ''}
      <span class="spacer"></span>
      <button class="act rec ${A.rec ? 'on' : ''}" data-p="rec" title="zapisuje to, co grasz klawiszami, kiedy gra muzyka"><span class="dot"></span>nagrywaj granie</button>
    </div>
  </div>`;
  if (editOpen) requestAnimationFrame(drawEditor);
  fresh = null;
}

// Krótkie dźwięki instrumentu ładują się od razu, żeby odsłuch był natychmiastowy.
function preload(part) {
  if (preloaded.has(part.id)) return;
  preloaded.add(part.id);
  libOf(part).filter((i) => !isLong(i)).forEach((i) => A.loadSound(i).catch(() => {}));
}

function soundControls(part) {
  const snd = soundOf(part, chosen);
  if (!snd) return '<div class="p-snd hint-row">Kliknij nazwę dźwięku po lewej, żeby go posłuchać i zmienić. Kliknij kratkę, żeby go wstawić.</div>';
  const d = label(snd, part);
  const head = `<span class="cur">${waveSvg(d.wave, 'wave mini')}<b>${esc(chosen === 'melody' ? 'Melodia: ' + d.title : d.title)}</b><i>${esc(d.sub)}</i></span>`;
  if (typeof chosen === 'object') {
    return `<div class="p-snd">${head}<button class="act" data-p="listen">${icon('i-play')}posłuchaj</button>
      <button class="act" data-p="edit">${icon('i-cut')}obróbka i cięcie</button>
      <span class="lbl">jeszcze nieużyty: kliknij kratkę w jego rzędzie</span></div>`;
  }
  const step = chosen === 'melody' ? 12 : 1;
  const stepName = chosen === 'melody' ? 'oktawa' : 'pół tonu';
  return `<div class="p-snd">${head}
    <button class="act" data-p="listen">${icon('i-play')}posłuchaj</button>
    <button class="act ${snd.rev ? 'on' : ''}" data-p="rev" title="graj od końca do początku">${icon('i-rev')}odwróć</button>
    <span class="pitch"><button data-p="down" title="${stepName} niżej">−</button><span>wysokość ${snd.pitch ? (snd.pitch > 0 ? '+' : '') + snd.pitch : '0'}</span><button data-p="up" title="${stepName} wyżej">+</button></span>
    <input type="range" min="0" max="150" value="${Math.round((snd.vol ?? 1) * 100)}" data-p="svol" title="głośność tego dźwięku">
    <button class="act ${editOpen ? 'on' : ''}" data-p="edit" title="przytnij, wycisz brzegi, zmień barwę albo potnij na kawałki">${icon('i-cut')}obróbka i cięcie</button>
    ${chosen === 'melody' ? '<button class="act" data-p="swap">czym grać melodię…</button>' : `<button class="act danger" data-p="rmlane" title="usuń ten dźwięk ze wszystkich części">${icon('i-trash')}</button>`}
  </div>`;
}

// --- edytor dźwięku ------------------------------------------------------------

const toneName = (t) => (!t || Math.abs(t) < 0.05 ? 'bez zmian' : t < 0 ? 'ciemniej' : 'jaśniej');
const pct = (x) => (x * 100).toFixed(3) + '%';

function editKey() {
  const { pi, part } = ctxOf();
  const snd = soundOf(part, chosen);
  return snd ? `${pi}:${chosen}:${snd.path}:${snd.start ?? 0}:${snd.end ?? 1}:${snd.rev ? 1 : 0}` : '';
}

function editorHtml(part) {
  const snd = soundOf(part, chosen);
  if (!editOpen || !snd || typeof chosen === 'object') return '';
  if (marksFor !== editKey()) { marks = null; marksFor = editKey(); }
  const { a, b } = trimOf(snd);
  const shade = `<span class="ed-shade" style="left:0;width:${pct(a)}"></span><span class="ed-shade" style="left:${pct(b)};right:0"></span>`;
  const ms = (v) => Math.round((v || 0) * 1000);
  let over;
  let ctl;
  if (edMode === 'trim') {
    over = `${shade}<i class="ed-h" data-h="a" style="left:${pct(a)}"><b>początek</b></i><i class="ed-h" data-h="b" style="left:${pct(b)}"><b data-en="end">koniec</b></i>`;
    ctl = `<div class="ed-ctl">
        <label class="ed-sl"><span>wejście</span><input type="range" min="0" max="500" value="${ms(snd.fadeIn)}" data-p="fadein"><em>${ms(snd.fadeIn)} ms</em></label>
        <label class="ed-sl"><span>wyjście</span><input type="range" min="0" max="2000" value="${ms(snd.fadeOut)}" data-p="fadeout"><em>${ms(snd.fadeOut)} ms</em></label>
        <label class="ed-sl"><span>barwa</span><input type="range" min="-100" max="100" value="${Math.round((snd.tone || 0) * 100)}" data-p="tone"><em>${toneName(snd.tone)}</em></label>
        <button class="act" data-p="trimreset">od nowa</button>
      </div>
      <p class="ed-hint">Ciągnij uchwyty „początek” i „koniec”, żeby przyciąć. Wejście i wyjście łagodnie wyciszają brzegi, barwa robi dźwięk ciemniejszym albo jaśniejszym.</p>`;
  } else {
    const m = marks || [];
    over = shade + m.slice(1, -1).map((x, k) => `<i class="ed-m" data-m="${k + 1}" style="left:${pct(x)}"></i>`).join('')
      + m.slice(0, -1).map((x, k) => `<em class="ed-n" style="left:${pct((x + m[k + 1]) / 2)}">${k + 1}</em>`).join('');
    ctl = `<div class="ed-ctl">
        <button class="act" data-cut="auto">${icon('i-cut')}po uderzeniach</button>
        <span class="lbl">albo równo na</span><div class="seg">${[2, 4, 8, 16].map((n) => `<button data-cut="${n}" class="${m.length - 1 === n ? 'on' : ''}">${n}</button>`).join('')}</div>
        <span class="lbl"><b>${Math.max(0, m.length - 1)}</b> kawałków</span>
      </div>
      <div class="ed-slices">${m.slice(0, -1).map((_, k) => `<button data-sl="${k}" title="posłuchaj kawałka ${k + 1}">${icon('i-play')}${k + 1}</button>`).join('')}</div>
      <div class="ed-ctl">
        <button class="big ed-go" data-p="sladd">${icon('i-cut')}dodaj kawałki jako dźwięki</button>
        <button class="big alt ed-go" data-p="slplace">dodaj i ułóż po kolei</button>
      </div>
      <p class="ed-hint">Kliknij falę, żeby dodać cięcie. Ciągnij kreskę, żeby je przesunąć, dwuklik ją usuwa. Kawałki pojawią się w grupie „kawałki” i grasz nimi jak każdym dźwiękiem.</p>`;
  }
  const enter = edEnter ? ' enter' : '';
  edEnter = false;
  return `<div class="ed${enter}">
    <div class="ed-top"><div class="seg"><button data-ed="trim" class="${edMode === 'trim' ? 'on' : ''}">przytnij i obrób</button><button data-ed="cut" class="${edMode === 'cut' ? 'on' : ''}">potnij na kawałki</button></div>
      <span class="spacer"></span><button class="ico" data-p="edit" title="zamknij edytor">${icon('i-x')}</button></div>
    <div class="ed-wave ${edMode}"><canvas></canvas>${over}</div>${ctl}</div>`;
}

async function bufOf(snd) {
  return A.rt.buffers.get(snd.path) || A.loadSound(snd).catch(() => null);
}

async function drawEditor() {
  const cv = host && host.querySelector('.ed-wave canvas');
  if (!cv) return;
  const { part } = ctxOf();
  const snd = soundOf(part, chosen);
  if (!snd) return;
  const buf = await bufOf(snd);
  if (!buf || !cv.isConnected) return;
  const w = Math.max(1, Math.floor(cv.clientWidth));
  const h = cv.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  cv.width = w * dpr;
  cv.height = h * dpr;
  const g = cv.getContext('2d');
  g.scale(dpr, dpr);
  const key = `${snd.path}:${w}:${snd.rev ? 1 : 0}`;
  let pk = peakCache.get(key);
  if (!pk) {
    pk = peaks(buf.getChannelData(0), w);
    if (snd.rev) pk.reverse();
    peakCache.set(key, pk);
  }
  let max = 1e-4;
  for (const v of pk) if (v > max) max = v;
  g.fillStyle = getComputedStyle(host.querySelector('.panel')).getPropertyValue('--c').trim() || '#b79cff';
  for (let x = 0; x < w; x++) {
    const v = (pk[x] / max) * (h / 2 - 6);
    g.fillRect(x, h / 2 - v, 1, Math.max(1, v * 2));
  }
  if (edMode === 'trim') {
    const { a, b } = trimOf(snd);
    const W = buf.duration;
    const xa = a * w;
    const xb = b * w;
    const fi = Math.min(((snd.fadeIn || 0) / W) * w, (xb - xa) / 2);
    const fo = Math.min(((snd.fadeOut || 0) / W) * w, (xb - xa) / 2);
    g.strokeStyle = '#1d1a2e';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(xa, h - 4);
    g.lineTo(xa + fi, 4);
    g.lineTo(xb - fo, 4);
    g.lineTo(xb, h - 4);
    g.stroke();
  }
}

async function makeMarks(kind) {
  const { part } = ctxOf();
  const snd = soundOf(part, chosen);
  const buf = snd && (await bufOf(snd));
  if (!buf) return;
  const { a, b } = trimOf(snd);
  if (kind === 'auto') {
    let d = buf.getChannelData(0);
    if (snd.rev) d = d.slice().reverse();
    marks = onsetMarks(d, buf.sampleRate, a, b, 16);
    if (marks.length < 3) marks = equalMarks(a, b, 4);
  } else marks = equalMarks(a, b, +kind);
  marksFor = editKey();
  renderPanel(host, A);
}

const waveFrac = (x) => {
  const r = host.querySelector('.ed-wave').getBoundingClientRect();
  return Math.max(0, Math.min(1, (x - r.left) / r.width));
};

function onEdDown(e) {
  if (e.button !== 0) return;
  e.preventDefault();
  const h = e.target.closest('.ed-h');
  if (h) { edDrag = { kind: 'h', which: h.dataset.h, moved: false }; return; }
  if (edMode !== 'cut' || !marks) return;
  const m = e.target.closest('.ed-m');
  if (m) { edDrag = { kind: 'm', k: +m.dataset.m, el: m }; return; }
  const x = waveFrac(e.clientX);
  if (x <= marks[0] + 0.002 || x >= marks[marks.length - 1] - 0.002) return;
  marks = [...marks, x].sort((p, q) => p - q);
  renderPanel(host, A);
}

function onEdMove(e) {
  const x = waveFrac(e.clientX);
  const { s, pi, part } = ctxOf();
  if (edDrag.kind === 'h') {
    const { a, b } = trimOf(soundOf(part, chosen));
    const patch = edDrag.which === 'a' ? { start: Math.min(x, b - 0.005) } : { end: Math.max(x, a + 0.005) };
    A.commit(updSound(s, pi, chosen, (q) => ({ ...q, ...patch })), { keep: edDrag.moved });
    edDrag.moved = true;
    return;
  }
  const k = edDrag.k;
  const v = Math.max(marks[k - 1] + 0.002, Math.min(marks[k + 1] - 0.002, x));
  marks = marks.map((y, i) => (i === k ? v : y));
  edDrag.el.style.left = pct(v);
}

function onEdUp() {
  const was = edDrag;
  edDrag = null;
  if (was.kind === 'm') renderPanel(host, A);
  else if (was.moved) play(chosen, chosen === 'melody' ? 0 : null);
}

function bgCells(N) {
  return Array.from({ length: N }, (_, s) => `<span class="bg ${s % 16 === 0 ? 'b1' : s % 4 === 0 ? 'q' : ''}" data-s="${s}" style="grid-column:${s + 1}"></span>`).join('');
}

function laneRow(part, pt, row, N) {
  const { snd, lane } = row;
  const d = label(snd, part);
  const used = lane != null;
  const sel = used ? chosen === lane : chosen && typeof chosen === 'object' && chosen.path === snd.path;
  const hits = used ? (pt.hits[lane] || []).map((x, i) =>
    `<span class="nt hit ${isLong(snd) ? 'long' : ''} ${fresh === `${lane}:${x.s}` ? 'fresh' : ''}" data-i="${i}" style="grid-column:${x.s + 1}/span ${isLong(snd) ? Math.max(1, Math.min(x.len, N - x.s)) : 1}">${isLong(snd) ? '<em class="h"></em>' : ''}</span>`).join('') : '';
  const attrs = used ? `data-row="${lane}"` : `data-row="new" data-path="${esc(snd.path)}"`;
  const pick = used ? `data-pick="${lane}"` : `data-pickpath="${esc(snd.path)}"`;
  const kn = used && lane < 9 ? `<b class="kn">${lane + 1}</b>` : '';
  return `<div class="rr lane ${used ? 'used' : 'ghost'} ${sel ? 'sel' : ''}" ${attrs}>
    <button class="rl" ${pick} title="${esc(d.title + ' · ' + d.sub)} (kliknij, żeby posłuchać)">${kn}${waveSvg(d.wave, 'wave mini')}<span class="rt">${esc(d.title)}${snd.rev ? ' ↩' : ''}</span><span class="rs">${esc(d.sub)}</span></button>
    <button class="rx" ${used ? `data-rowmenu="${lane}"` : `data-rowmenupath="${esc(snd.path)}"`} title="gotowe wzory i losowanie tylko dla tego dźwięku">${icon('i-dice')}</button>
    <div class="rg">${bgCells(N)}${hits}</div></div>`;
}

function rollRows(part, type, N) {
  const pt = part.pat[type];
  const out = [];
  out.push(`<div class="rr head"><span class="rl"></span><div class="rg">${Array.from({ length: N }, (_, s) =>
    `<span class="num" style="grid-column:${s + 1}">${s % 16 === 0 ? 'takt ' + (s / 16 + 1) : s % 4 === 0 ? '·' : ''}</span>`).join('')}</div></div>`);
  if (part.melody) {
    const lad = melodyLadder(part);
    const d = label(part.melody, part);
    out.push(`<div class="rgrp mel"><button class="rgt" data-pick="melody">Melodia <span>${esc(d.title)}${part.melody.rev ? ' ↩' : ''} · każda nuta w tonacji</span></button></div>`);
    for (let k = 7; k >= 0; k--) {
      const notes = pt.notes.map((n, i) => [n, i]).filter(([n]) => n.deg === k).map(([n, i]) =>
        `<span class="nt ${fresh === `m${k}:${n.s}` ? 'fresh' : ''}" data-i="${i}" style="grid-column:${n.s + 1}/span ${Math.max(1, Math.min(n.len, N - n.s))}"><em class="h"></em></span>`).join('');
      out.push(`<div class="rr mel ${k === 0 || k === 7 ? 'tonic' : ''}" data-row="melody" data-deg="${k}"><span class="rl">${noteName(lad[k])}</span><div class="rg">${bgCells(N)}${notes}</div></div>`);
    }
  }
  groupsOf(part).forEach((g) => {
    const key = `${part.id}:${g.cat}`;
    const isFolded = folded.has(key);
    const usedN = g.rows.filter((r) => r.lane != null && (pt.hits[r.lane] || []).length).length;
    const many = libOf(part).filter((i) => i.cat === g.cat).length > 1;
    out.push(`<div class="rgrp"><button class="rgt" data-fold="${g.cat}">${isFolded ? '▸' : '▾'} ${CAT_PLURAL[g.cat]} <span>${g.rows.length} ${usedN ? `· ${usedN} gra tutaj` : ''}</span></button>${many ? `<button class="gx" data-grpmenu="${g.cat}" title="wzór dla całej grupy, każde uderzenie z innego dźwięku">${icon('i-dice')}losuj z różnych</button>` : ''}</div>`);
    if (isFolded) {
      // zwinięta grupa i tak pokazuje dźwięki, które grają w tej części
      g.rows.filter((r) => r.lane != null && (pt.hits[r.lane] || []).length).forEach((r) => out.push(laneRow(part, pt, r, N)));
      return;
    }
    g.rows.forEach((r) => out.push(laneRow(part, pt, r, N)));
  });
  return out.join('');
}

// Podświetlenie kroku, który teraz gra.
export function panelStep(ps) {
  if (!host) return;
  host.querySelectorAll('.bg.now').forEach((x) => x.classList.remove('now'));
  if (ps >= 0) host.querySelectorAll(`.bg[data-s="${ps}"]`).forEach((x) => x.classList.add('now'));
}

// --- granie palcem -------------------------------------------------------------

function playSnd(snd, deg = null) {
  if (!snd) return;
  const { pi } = ctxOf();
  A.loadSound(snd).then(() => A.audio().hit(snd, deg, pi, isLong(snd) ? 4 : null)).catch(() => {});
}
const play = (which, deg = null) => {
  const { part } = ctxOf();
  playSnd(soundOf(part, which), which === 'melody' ? deg ?? 0 : null);
};

export function panelKey(e, api) {
  A = api;
  const k = e.key.toLowerCase();
  const { pi, part, type } = ctxOf();
  const mi = MEL_KEYS.indexOf(k);
  if (mi >= 0 && part.melody) {
    play('melody', mi);
    flashRow(`[data-row="melody"][data-deg="${mi}"]`);
    const at = A.rec ? A.nowPatStep() : null;
    if (at != null) A.commit(addNote(A.song, pi, type, { s: at, deg: mi, len: lastLen.melody }));
    return;
  }
  const li = +k - 1;
  if (k >= '1' && k <= '9' && li < part.lanes.length) {
    play(li);
    flashRow(`[data-row="${li}"]`);
    const at = A.rec ? A.nowPatStep() : null;
    if (at != null) A.commit(addHit(A.song, pi, type, li, { s: at, len: isLong(part.lanes[li]) ? spanOf(part.lanes[li], A.song.bpm) : 1 }));
  }
}

function flashRow(sel) {
  const el = host && host.querySelector(`.rr${sel} .rl`);
  if (!el) return;
  el.classList.add('hit');
  setTimeout(() => el.classList.remove('hit'), 140);
}

// --- nuty myszką ----------------------------------------------------------------

// Wszystkie rzędy mają tę samą siatkę, więc krok liczymy z pierwszej.
function stepAt(x) {
  const rg = host.querySelector('.rr:not(.head) .rg');
  const b = rg.getBoundingClientRect();
  const { N } = ctxOf();
  return Math.max(0, Math.min(N - 1, Math.floor(((x - b.left) / b.width) * N)));
}

function degAt(x, y) {
  const el = document.elementFromPoint(x, y)?.closest('.rr.mel');
  return el ? +el.dataset.deg : null;
}

function onDown(e) {
  const rr = e.target.closest('.rr');
  if (!rr || rr.classList.contains('head') || e.button !== 0 || e.target.closest('.rl')) return;
  e.preventDefault();
  let { s, pi, part, type, N } = ctxOf();
  const step = stepAt(e.clientX);
  const nt = e.target.closest('.nt');
  if (rr.dataset.row === 'melody') {
    chosen = 'melody';
    const pt = part.pat[type];
    const deg = +rr.dataset.deg;
    if (nt) {
      const i = +nt.dataset.i;
      drag = { row: 'melody', i, mode: e.target.classList.contains('h') ? 'len' : 'move', grab: step - pt.notes[i].s, moved: false };
      return;
    }
    fresh = `m${deg}:${step}`;
    A.commit(addNote(s, pi, type, { s: step, deg, len: Math.min(lastLen.melody, N - step) }));
    play('melody', deg);
    drag = { row: 'melody', i: pt.notes.length, mode: 'len', moved: true };
    return;
  }
  // nieużyty dźwięk: pierwsze kliknięcie w jego kratkę dokłada go do instrumentu
  let row;
  if (rr.dataset.row === 'new') {
    const item = libOf(part).find((i) => i.path === rr.dataset.path);
    if (!item) return;
    s = addLane(s, pi, item);
    part = s.parts[pi];
    row = part.lanes.length - 1;
  } else row = +rr.dataset.row;
  chosen = row;
  const snd = part.lanes[row];
  const hits = part.pat[type].hits[row] || [];
  if (nt) {
    const i = +nt.dataset.i;
    if (!isLong(snd)) return A.commit(removeHit(s, pi, type, row, i));
    drag = { row, i, mode: e.target.classList.contains('h') ? 'len' : 'move', grab: step - hits[i].s, moved: false };
    return;
  }
  fresh = `${row}:${step}`;
  if (!isLong(snd)) {
    A.commit(addHit(s, pi, type, row, { s: step, len: 1 }));
    playSnd(snd);
    return;
  }
  A.commit(addHit(s, pi, type, row, { s: step, len: Math.min(spanOf(snd, s.bpm), N - step) }));
  drag = { row, i: hits.length, mode: 'len', moved: true };
}

function onMove(e) {
  if (edDrag) return onEdMove(e);
  if (!drag) return;
  const { s, pi, part, type, N } = ctxOf();
  const step = stepAt(e.clientX);
  const list = drag.row === 'melody' ? part.pat[type].notes : part.pat[type].hits[drag.row];
  const cur = list && list[drag.i];
  if (!cur) return;
  let patch = null;
  if (drag.mode === 'len') {
    const len = Math.max(1, Math.min(N - cur.s, step - cur.s + 1));
    if (len !== cur.len) patch = { len };
  } else {
    const ns = Math.max(0, Math.min(N - 1, step - drag.grab));
    const deg = drag.row === 'melody' ? degAt(e.clientX, e.clientY) : null;
    if (ns !== cur.s) patch = { s: ns };
    if (deg != null && deg !== cur.deg) patch = { ...(patch || {}), deg };
  }
  if (!patch) return;
  const keep = drag.moved; // pierwszy ruch idzie do historii, reszta nie
  drag.moved = true;
  const next = drag.row === 'melody' ? setNote(s, pi, type, drag.i, patch) : setHit(s, pi, type, drag.row, drag.i, patch);
  A.commit(next, { keep });
  if (patch.deg != null) play('melody', patch.deg);
}

function onUp() {
  if (edDrag) return onEdUp();
  if (!drag) return;
  const { s, pi, part, type } = ctxOf();
  if (!drag.moved) {
    // klik w nutę bez ciągnięcia = usuń
    A.commit(drag.row === 'melody' ? removeNote(s, pi, type, drag.i) : removeHit(s, pi, type, drag.row, drag.i));
  } else if (drag.mode === 'len' && drag.row === 'melody') {
    const n = part.pat[type].notes[drag.i];
    if (n) lastLen.melody = n.len;
  }
  drag = null;
}

// --- przyciski ------------------------------------------------------------------

function libraryPopup(btn, filter, onPick, title) {
  const { part } = ctxOf();
  const items = libOf(part).filter(filter);
  const groups = {};
  items.forEach((it) => (groups[it.cat] = groups[it.cat] || []).push(it));
  A.closePopup();
  const pop = document.createElement('div');
  pop.className = 'pop';
  pop.innerHTML = `<div class="lib"><b class="lt">${title}</b>${Object.entries(groups).map(([cat, list]) =>
    `<div class="lg"><b>${CAT_PLURAL[cat]}</b>${list.map((it) => {
      const d = describe(it, libOf(part), A.env.feat);
      return `<div class="li" data-path="${esc(it.path)}"><button class="lp" title="posłuchaj">${icon('i-play')}</button>
        <button class="lc"><span class="t">${esc(d.title)}</span><span class="s">${esc(d.sub)}</span>${waveSvg(d.wave)}</button></div>`;
    }).join('')}</div>`).join('')}</div>`;
  document.body.appendChild(pop);
  A.placePopup(pop, btn);
  pop.onclick = async (e) => {
    const li = e.target.closest('.li');
    if (!li) return;
    const it = items.find((i) => i.path === li.dataset.path);
    const buf = await A.loadSound(it);
    if (e.target.closest('.lp')) return A.audio().preview(buf, it.cat === 'loop' ? A.song.bpm / A.song.packBpm : 1);
    A.closePopup();
    onPick(it);
  };
}

// Menu jednego rzędu: gotowe wzory (1/4, 1/8, 1/16…) i losowanie tylko tego dźwięku.
// Zostaje otwarte, żeby losować do skutku.
function rowMenu(btn, which) {
  const { part } = ctxOf();
  const snd = soundOf(part, which);
  if (!snd) return;
  const fills = isLong(snd) ? LONG_FILLS : ROW_FILLS;
  const d = label(snd, part);
  A.closePopup();
  const pop = document.createElement('div');
  pop.className = 'pop';
  pop.innerHTML = `<div class="menu rowmenu"><b>${esc(d.title)}: zastąp nuty w tym rzędzie</b>
    ${fills.map((f) => `<button data-fill="${f.id}" class="${f.dens ? 'rnd' : ''}">${f.dens ? icon('i-dice') : ''}${f.name}${f.hint ? `<i>${f.hint}</i>` : ''}</button>`).join('')}
    <button data-fill="clear" class="clear">wyczyść ten rząd</button></div>`;
  document.body.appendChild(pop);
  A.placePopup(pop, btn);
  pop.onclick = (e) => {
    const t = e.target.closest('[data-fill]');
    if (!t) return;
    let { s, pi, type, N } = ctxOf();
    let lane = which;
    if (typeof which === 'object') {
      s = addLane(s, pi, snd);
      lane = s.parts[pi].lanes.length - 1;
      which = lane; // kolejne kliknięcia w tym menu działają już na dodanym rzędzie
    }
    const hits = t.dataset.fill === 'clear' ? [] : rowFill(t.dataset.fill, N, Math.random, spanOf(snd, s.bpm));
    chosen = lane;
    A.commit(setLaneHits(s, pi, type, lane, hits));
    if (hits.length) playSnd(soundOf(s.parts[pi], lane));
  };
}

// Menu grupy: ten sam rytm co w menu rzędu, ale uderzenia idą na kilka różnych dźwięków.
function groupMenu(btn, cat) {
  const { part } = ctxOf();
  const long = cat === 'loop' || cat === 'phrase';
  const fills = long ? GROUP_LONG_FILLS : ROW_FILLS;
  const total = libOf(part).filter((i) => i.cat === cat).length;
  const counts = GROUP_COUNTS.filter((c) => c < total).concat(total);
  if (!counts.includes(grpCount)) grpCount = counts[Math.min(1, counts.length - 1)];
  A.closePopup();
  const pop = document.createElement('div');
  pop.className = 'pop';
  const draw = () => {
    pop.innerHTML = `<div class="menu rowmenu grp"><b>${CAT_PLURAL[cat]}: każde uderzenie z innego dźwięku</b>
      <div class="gcount"><span>z ilu różnych</span>${counts.map((c) => `<button data-gcount="${c}" class="${c === grpCount ? 'on' : ''}">${c === total && c > 4 ? 'wszystkich' : c}</button>`).join('')}</div>
      ${fills.map((f) => `<button data-gfill="${f.id}" class="${f.dens ? 'rnd' : ''}">${f.dens ? icon('i-dice') : ''}${f.name}${f.hint ? `<i>${f.hint}</i>` : ''}</button>`).join('')}
      <button data-gfill="clear" class="clear">wyczyść całą grupę</button></div>`;
  };
  draw();
  document.body.appendChild(pop);
  A.placePopup(pop, btn);
  pop.onclick = (e) => {
    const c = e.target.closest('[data-gcount]');
    if (c) { grpCount = +c.dataset.gcount; return draw(); }
    const t = e.target.closest('[data-gfill]');
    if (!t) return;
    const { s, pi, type, N } = ctxOf();
    A.commit(groupFill(s, A.env, pi, type, cat, t.dataset.gfill, grpCount, N));
  };
}

function copyPopup(btn) {
  const { part, type } = ctxOf();
  const from = typesOf(A.song).filter((t) => t !== type && part.pat[t] && hasPat(part.pat[t]));
  A.closePopup();
  const pop = document.createElement('div');
  pop.className = 'pop';
  pop.innerHTML = `<div class="menu"><b>skopiuj nuty z części</b>${from.length
    ? from.map((t) => `<button data-copy="${t}">${esc(nameOf(A.song, t).toLowerCase())}</button>`).join('')
    : '<span class="none">Ten instrument nie ma jeszcze nut w innej części.</span>'}</div>`;
  document.body.appendChild(pop);
  A.placePopup(pop, btn);
  pop.onclick = (e) => {
    const t = e.target.closest('[data-copy]');
    if (!t) return;
    A.closePopup();
    const { s, pi } = ctxOf();
    A.commit(copyPat(s, pi, t.dataset.copy, type));
  };
}

function onClick(e) {
  const t = e.target.closest('button');
  if (!t || !host.contains(t)) return;
  const { s, pi, si, part, type } = ctxOf();
  const d = t.dataset;
  if (d.pick != null || d.pickpath != null) {
    chosen = d.pick === 'melody' ? 'melody' : d.pick != null ? +d.pick : { path: d.pickpath };
    play(chosen, chosen === 'melody' ? 0 : null);
    return renderPanel(host, A);
  }
  if (d.grpmenu) return groupMenu(t, d.grpmenu);
  if (d.rowmenu != null) return rowMenu(t, +d.rowmenu);
  if (d.rowmenupath != null) return rowMenu(t, { path: d.rowmenupath });
  if (d.fold) {
    const key = `${part.id}:${d.fold}`;
    folded.has(key) ? folded.delete(key) : folded.add(key);
    return renderPanel(host, A);
  }
  if (d.fx) return A.commit(updPart(s, pi, (p) => ({ ...p, fx: d.fx })));
  if (d.ed) {
    edMode = d.ed;
    if (edMode === 'cut' && !marks) return makeMarks('auto');
    return renderPanel(host, A);
  }
  if (d.cut) return makeMarks(d.cut);
  if (d.sl != null && marks) {
    const k = +d.sl;
    return playSnd({ ...soundOf(part, chosen), cat: 'slice', start: marks[k], end: marks[k + 1], fadeIn: 0, fadeOut: 0.006 });
  }
  const snd = soundOf(part, chosen);
  switch (d.p) {
    case 'close': return A.closePanel();
    case 'on': return A.commit(toggleOn(s, si, part.id));
    case 'inny': return A.commit(regenPart(s, A.env, pi, Date.now() & 0xffff));
    case 'random': return A.commit(randomPat(s, A.env, pi, type, (Date.now() & 0xffff) + 1));
    case 'rec': A.rec = !A.rec; return renderPanel(host, A);
    case 'copy': return copyPopup(t);
    case 'listen': return play(chosen, chosen === 'melody' ? 0 : null);
    case 'rev': return A.commit(updSound(s, pi, chosen, (x) => ({ ...x, rev: !x.rev })));
    case 'down':
    case 'up': {
      const step = chosen === 'melody' ? 12 : 1;
      const pitch = Math.max(-24, Math.min(24, (snd.pitch || 0) + (d.p === 'up' ? step : -step)));
      A.commit(updSound(s, pi, chosen, (x) => ({ ...x, pitch })));
      return setTimeout(() => play(chosen, chosen === 'melody' ? 0 : null), 30);
    }
    case 'rmlane':
      A.commit(removeLane(s, pi, chosen));
      chosen = null;
      return;
    case 'edit': {
      if (typeof chosen === 'object') {
        const it = soundOf(part, chosen);
        chosen = part.lanes.length;
        editOpen = true;
        edEnter = true;
        return A.commit(addLane(s, pi, it));
      }
      editOpen = !editOpen;
      edEnter = editOpen;
      return renderPanel(host, A);
    }
    case 'trimreset':
      return A.commit(updSound(s, pi, chosen, (x) => (x.slice ? { ...x, fadeIn: 0, fadeOut: 0.006, tone: 0 } : { ...x, start: 0, end: 1, fadeIn: 0, fadeOut: 0, tone: 0 })));
    case 'sladd':
    case 'slplace': {
      if (!marks || marks.length < 3) return;
      const buf = A.rt.buffers.get(snd.path);
      const n0 = part.lanes.length;
      const { type, N } = ctxOf();
      const next = addSlices(s, pi, type, snd, marks, { place: d.p === 'slplace', N, dur: buf ? buf.duration : snd.seconds, lane: typeof chosen === 'number' ? chosen : null });
      chosen = n0;
      editOpen = false;
      edMode = 'trim';
      A.commit(next);
      return host.querySelector('.rgrp')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    case 'swap':
      return libraryPopup(t, (it) => isPitched(it.cat), (it) => A.commit(setMelody(A.song, pi, it)), 'czym grać melodię');
    default:
  }
}

function onInput(e) {
  const t = e.target;
  if (!host.contains(t) || t.type !== 'range') return;
  const { s, pi } = ctxOf();
  const v = +t.value / 100;
  // pierwszy ruch suwaka idzie do historii, kolejne nie; puszczenie odświeża ekran
  const keep = e.type === 'change' || sliding;
  sliding = e.type === 'input';
  if (t.dataset.p === 'vol') A.commit(updPart(s, pi, (p) => ({ ...p, vol: v })), { keep, redraw: e.type === 'change' });
  const ed = { fadein: (x) => ({ fadeIn: x / 1000 }), fadeout: (x) => ({ fadeOut: x / 1000 }), tone: (x) => ({ tone: x / 100 }) }[t.dataset.p];
  if (ed && typeof chosen !== 'object') {
    const patch = ed(+t.value);
    const em = t.nextElementSibling;
    if (em) em.textContent = t.dataset.p === 'tone' ? toneName(patch.tone) : `${+t.value} ms`;
    A.commit(updSound(s, pi, chosen, (x) => ({ ...x, ...patch })), { keep, redraw: e.type === 'change' });
    if (e.type === 'change') play(chosen, chosen === 'melody' ? 0 : null);
    return;
  }
  if (t.dataset.p === 'svol' && typeof chosen !== 'object') A.commit(updSound(s, pi, chosen, (x) => ({ ...x, vol: v })), { keep, redraw: e.type === 'change' });
}

document.addEventListener('pointerdown', (e) => {
  if (!host || !host.contains(e.target)) return;
  if (e.target.closest('.ed-wave')) return onEdDown(e);
  if (e.target.closest('.roll')) onDown(e);
});
document.addEventListener('dblclick', (e) => {
  const m = host && e.target.closest && e.target.closest('.ed-m');
  if (!m || !marks) return;
  marks = marks.filter((_, i) => i !== +m.dataset.m);
  renderPanel(host, A);
});
document.addEventListener('pointermove', onMove);
document.addEventListener('pointerup', onUp);
document.addEventListener('click', (e) => host && onClick(e));
document.addEventListener('input', (e) => host && onInput(e));
document.addEventListener('change', (e) => host && onInput(e));
