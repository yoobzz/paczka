// GRAJ: taśma utworu jako pulpit do grania na żywo.
//  - kafelek: klik = instrument gra / nie gra w tej części (od razu, też w trakcie grania)
//  - ołówek na kafelku: nuty (panel instrumentu)
//  - nazwa instrumentu: wycisz w całym utworze (klawisze 1–9)
//  - nazwa części: graj od niej, a gdy gra: przeskocz tam od następnego taktu (Q W E R…)
//  - ⟳ przy części: graj ją w kółko
//  - ⋯ przy części: nazwa, długość, kopia, osobne nuty, przesuwanie, usuwanie

import { tr } from './jezyk.js';
import { partInfo } from './graj-logika.js';
import {
  TYPES, secName, typesOf, patSteps, sectionSteps, secBars, setSecBars, BAR_CHOICES, addSection, removeSection, updSection, toggleOn, updPart,
} from './graj-utwor.js';
import { addOwnSection, renameType, splitSection, duplicateSection, moveSection, twinsOf } from './graj-czesci.js';

export const JUMP_KEYS = ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const icon = (id) => `<svg class="i"><use href="#${id}"/></svg>`;
const taktow = (n) => (n === 1 ? 'takt' : n < 5 ? 'takty' : 'taktów');

let A = null; // wspólne z graj.js

// Miniatura wzoru w kafelku: nuty i uderzenia jako kreski.
function tileMarks(song, part, type) {
  const pt = part.pat[type];
  if (!pt) return '';
  const N = patSteps(song);
  const rows = Math.max(1, part.lanes.length);
  const marks = [];
  if (part.melody) pt.notes.forEach((n) => marks.push([n.s, n.len, 0.1 + (1 - n.deg / 7) * 0.5]));
  pt.hits.forEach((h, j) => h.forEach((x) => {
    const y = part.melody ? 0.68 + (j / rows) * 0.22 : 0.12 + (j / rows) * 0.76;
    marks.push([x.s, x.len, y]);
  }));
  return marks.slice(0, 90).map(([s, len, y]) =>
    `<i style="left:${(s / N) * 100}%;width:max(3px,${(Math.min(len, N - s) / N) * 100}%);top:${y * 100}%"></i>`).join('');
}

// Jak dużą część kafelka zajmuje przejście (długość odwróconego dźwięku).
function riseWidth(song, sec) {
  const buf = song.riser && A.rt.buffers.get(song.riser.path);
  const secSec = (sectionSteps(song, sec) * 15) / song.bpm;
  return Math.max(12, Math.min(100, buf ? (buf.duration / secSec) * 100 : 30));
}

function head(song, ui) {
  return song.sections.map((s, si) => {
    const key = JUMP_KEYS[si];
    const cls = [ui.sel && ui.sel.si === si ? 'sel' : '', ui.hold === si ? 'hold' : '', ui.next === si ? 'next' : ''].join(' ');
    return `<div class="sh ${cls}">
      <button class="sname" data-from="${si}" title="${A.playing ? 'przeskocz tu od następnego taktu' : 'graj od tej części'}${key ? ` (klawisz ${key.toUpperCase()})` : ''}">${key ? `<kbd>${key.toUpperCase()}</kbd>` : ''}<span>${esc(secName(song, s.type))}</span></button>
      <div class="srow">
        <span class="sbars">${secBars(song, s)} ${taktow(secBars(song, s))}</span>
        <button class="shold ${ui.hold === si ? 'on' : ''}" data-hold="${si}" title="${ui.hold === si ? 'graj cały utwór' : 'graj tę część w kółko'}">${icon('i-loop')}</button>
        <button class="smore" data-secmenu="${si}" title="nazwa, długość, kopia, przesuń, usuń">${icon('i-more')}</button>
      </div>
    </div>`;
  }).join('');
}

function rows(song, ui) {
  return song.parts.map((p, pi) => {
    const info = partInfo(p.id);
    const tiles = song.sections.map((s, si) => {
      const on = s.on.includes(p.id);
      const sel = ui.sel && ui.sel.pi === pi && ui.sel.si === si;
      const next = song.sections[si + 1];
      const rise = next && next.riser && song.riser && song.riser.part === p.id && !p.mute
        ? `<em class="rise" style="width:${riseWidth(song, s)}%" title="przejście przed następną częścią">↗</em>` : '';
      const marks = on ? tileMarks(song, p, s.type) : '';
      return `<div class="tile ${on ? 'on' : ''} ${sel ? 'sel' : ''}">
          <button class="tsw" data-tile="${pi}:${si}" title="${info.name.toLowerCase()} w: ${esc(secName(song, s.type).toLowerCase())} · klik: ${on ? 'wyłącz' : 'włącz'}">${marks || `<span class="plus">${on ? '' : '+'}</span>`}</button>
          <button class="ted" data-edit="${pi}:${si}" title="nuty: ${info.name.toLowerCase()} w: ${esc(secName(song, s.type).toLowerCase())}">${icon('i-pen')}</button>${rise}
        </div>`;
    }).join('');
    return `<div class="pn ${p.mute ? 'muted' : ''}" style="--c:${info.color}" data-pn="${pi}">
        <button class="iname" data-mute="${pi}" title="${p.mute ? 'włącz' : 'wycisz'} cały instrument (klawisz ${pi + 1})">${pi < 9 ? `<kbd>${pi + 1}</kbd>` : ''}<span class="nm">${info.name}</span>${p.mute ? '<em>cisza</em>' : ''}</button>
      </div>
      <div class="tiles ${p.mute ? 'muted' : ''}" style="--c:${info.color};grid-template-columns:${cols(song)}">${tiles}</div>`;
  }).join('');
}

const cols = (song) => song.sections.map((s) => `minmax(100px, ${s.reps}fr)`).join(' ');

export function boardHtml(api) {
  A = api;
  const { song, ui } = api;
  return `<div class="bhead"><span></span><div class="secs" style="grid-template-columns:${cols(song)}">${head(song, ui)}</div>
      <button class="addsec" data-a="addsec" title="dodaj część utworu">+</button></div>
    <div class="brows">${rows(song, ui)}<div class="ph"></div></div>`;
}

// --- okienka ------------------------------------------------------------------

function popup(api, btn, html) {
  api.closePopup();
  const pop = document.createElement('div');
  pop.className = 'pop';
  pop.innerHTML = html;
  document.body.appendChild(pop);
  api.placePopup(pop, btn);
  return pop;
}

function sectionMenu(api, btn, si) {
  const { song } = api;
  const sec = song.sections[si];
  const twins = twinsOf(song, si);
  const bars = secBars(song, sec);
  const pop = popup(api, btn, `<div class="menu secmenu">
    <label class="sm-name"><span>nazwa</span><input data-rename value="${esc(tr(secName(song, sec.type)))}" maxlength="24" spellcheck="false"></label>
    ${twins > 1 ? `<p class="note">Ta sama nazwa i te same nuty w ${twins} częściach tego rodzaju.</p>` : ''}
    <div class="sm-len"><span>długość</span>${BAR_CHOICES.map((n) => `<button data-setbars="${n}" class="${n === bars ? 'cur' : ''}">${n}</button>`).join('')}<span>${taktow(bars)}</span></div>
    <button data-sm="dup">${icon('i-copy')}jeszcze raz obok <i>te same nuty</i></button>
    <button data-sm="own">${icon('i-plus')}kopia obok z osobnymi nutami <i>do zmiany bez psucia tej</i></button>
    ${twins > 1 ? `<button data-sm="split">${icon('i-cut')}osobne nuty tylko tutaj <i>inne ${esc(secName(song, sec.type).toLowerCase())} bez zmian</i></button>` : ''}
    ${si > 0 && song.riser ? `<button data-sm="riser">↗ przejście przed tą częścią: <b>${sec.riser ? 'jest' : 'brak'}</b></button>` : ''}
    <div class="sm-move"><button data-sm="left" ${si === 0 ? 'disabled' : ''}>← w lewo</button><button data-sm="right" ${si === song.sections.length - 1 ? 'disabled' : ''}>w prawo →</button></div>
    ${song.sections.length > 1 ? `<button class="danger" data-sm="del">${icon('i-x')}usuń tę część</button>` : ''}
  </div>`);
  const input = pop.querySelector('[data-rename]');
  const rename = () => {
    if (input.value === input.defaultValue) return;
    const next = renameType(api.song, api.song.sections[si].type, input.value);
    if (next === api.song) return;
    api.commit(next);
    input.defaultValue = input.value;
  };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      rename();
      api.closePopup();
    }
    if (e.key === 'Escape') api.closePopup();
  });
  input.addEventListener('change', rename);
  pop.onclick = (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    const s = api.song;
    if (t.dataset.setbars) {
      api.commit(setSecBars(s, si, +t.dataset.setbars));
      return sectionMenu(api, document.querySelector(`[data-secmenu="${si}"]`) || btn, si);
    }
    const act = t.dataset.sm;
    api.closePopup();
    if (act === 'dup') api.commit(duplicateSection(s, si));
    if (act === 'own') api.commit(addOwnSection(s, si, { name: `${secName(s, sec.type)} ${twins + 1}`, from: sec.type }));
    if (act === 'split') api.commit(splitSection(s, si));
    if (act === 'riser') api.commit(updSection(s, si, (x) => ({ ...x, riser: !x.riser })));
    if (act === 'left' || act === 'right') api.moved(si, act === 'left' ? -1 : 1, moveSection(s, si, act === 'left' ? -1 : 1));
    if (act === 'del') api.removed(si, removeSection(s, si));
  };
}

function addSecMenu(api, btn) {
  const { song } = api;
  const pop = popup(api, btn, `<div class="menu secmenu">
    <b>nowa część na końcu</b>
    <label class="sm-name"><input data-newname placeholder="nazwa, np. DROP" maxlength="24" spellcheck="false"><button data-newsec>dodaj</button></label>
    <p class="note">Pusta, ze wszystkimi instrumentami. Nuty wstawisz ołówkiem.</p>
    <b>albo jeszcze raz</b>
    ${typesOf(song).filter((t) => TYPES.includes(t) || song.sections.some((s) => s.type === t))
      .map((t) => `<button data-add="${t}">${esc(secName(song, t).toLowerCase())}</button>`).join('')}
  </div>`);
  const input = pop.querySelector('[data-newname]');
  const make = () => {
    api.closePopup();
    api.commit(addOwnSection(api.song, api.song.sections.length - 1, { name: input.value }));
  };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') make();
    if (e.key === 'Escape') api.closePopup();
  });
  pop.onclick = (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.newsec != null) return make();
    if (t.dataset.add) {
      api.closePopup();
      api.commit(addSection(api.song, t.dataset.add, api.song.sections.length - 1));
    }
  };
}

// Klik na taśmie. Zwraca true, gdy obsłużony.
export function boardClick(api, t) {
  A = api;
  const d = t.dataset;
  const { song } = api;
  if (d.tile) {
    const [pi, si] = d.tile.split(':').map(Number);
    api.commit(toggleOn(song, si, song.parts[pi].id));
    return true;
  }
  if (d.edit) {
    const [pi, si] = d.edit.split(':').map(Number);
    api.openPanel(pi, si);
    return true;
  }
  if (d.mute != null) {
    api.commit(updPart(song, +d.mute, (p) => ({ ...p, mute: !p.mute })));
    return true;
  }
  if (d.from != null) {
    api.jump(+d.from);
    return true;
  }
  if (d.hold != null) {
    api.hold(+d.hold);
    return true;
  }
  if (d.secmenu != null) {
    sectionMenu(api, t, +d.secmenu);
    return true;
  }
  if (d.a === 'addsec') {
    addSecMenu(api, t);
    return true;
  }
  return false;
}

// Klawisze na żywo (gdy panel instrumentu zamknięty): 1–9 wycisz, Q W E… przeskocz.
export function boardKey(api, e) {
  const k = e.key.toLowerCase();
  const song = api.song;
  if (k >= '1' && k <= '9' && +k - 1 < song.parts.length) {
    api.commit(updPart(song, +k - 1, (p) => ({ ...p, mute: !p.mute })));
    return true;
  }
  const j = JUMP_KEYS.indexOf(k);
  if (j >= 0 && j < song.sections.length) {
    api.jump(j);
    return true;
  }
  return false;
}
