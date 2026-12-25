// EKRAN Na skos: ikony, jedno miejsce na słowa, pomoc z nazwami i klawiszami, menu i miniatury miksów.
// Muzyką zajmuje się skos.js, a falami pole.js.

import { icon } from './ikony.js';
import { tr } from './jezyk.js';

const $ = (s) => document.querySelector(s);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const APART = 9; // odstęp dymka od przycisku i od brzegu okna

// --- ikony -------------------------------------------------------------------------

export function drawIcons() {
  const put = (el, ...names) => el.insertAdjacentHTML('afterbegin', names.map((name) => icon(name)).join(''));
  const own = ['wav', 'keys', 'help', 'editor', 'language', 'more', 'auto', 'undo', 'shuffle'];
  for (const id of own) put($('#' + id), id);
  put($('#saveLive'), 'live');
  put($('#cancel'), 'close');
  put($('#closeCard'), 'close');
  put($('#saveSound'), 'wav');
  put($('#saveTall'), 'reel');
  put($('#saveWide'), 'wide');
  put($('#resetKeys'), 'reset');
  put($('#doneKeys'), 'save');
  put($('.dna'), 'dna');
  for (const id of ['#play', '#listen']) $(id).innerHTML = icon('play', 'go') + icon('stop', 'halt');
  $('#beats').innerHTML = Array.from({ length: 8 }, (_, i) => `<i style="--i: ${i}"></i>`).join('');
  const waiting = Array.from({ length: 25 }, (_, i) => `<i style="--n: ${Math.floor(i / 5) + (i % 5)}"></i>`);
  $('#loading').insertAdjacentHTML('beforeend', waiting.join(''));
  for (const p of document.querySelectorAll('[data-icon]')) {
    if (p.dataset.icon === 'dot' || p.dataset.icon === 'line') p.prepend(document.createElement('i'));
    else put(p, p.dataset.icon);
  }
}

// --- reakcja przycisków ----------------------------------------------------------------

// Każdy przycisk ugina się pod palcem i pod klawiszem. Zwykle sama ikona, a wypełnione całe.
export function tap(el) {
  if (calm.matches || !el.animate) return;
  const icons = [...el.querySelectorAll('svg, i')];
  for (const x of icons.length && !el.matches('#play, #shuffle, .map') ? icons : [el])
    x.animate([{ scale: 0.72 }, { scale: 1.16, offset: 0.45 }, { scale: 1 }], { duration: 300, easing: 'ease-out' });
}

// Zablokowana kłódka się trzęsie.
export function shake(el) {
  if (calm.matches || !el.animate) return;
  el.animate(
    [0, -5, 5, -4, 3, 0].map((x) => ({ translate: x + 'px' })),
    { duration: 380 },
  );
}

// --- jedno miejsce na słowa --------------------------------------------------------------

let quiet;
// Komunikat. Cichy słyszy tylko czytnik ekranu, bo resztę widać. Głośny pokazuje się na chwilę.
export function say(text, loud = false, stay = false) {
  const hint = $('#hint');
  if (!loud && text && hint.classList.contains('loud')) return; // ostrzeżenie ma zostać do końca
  clearTimeout(quiet);
  hint.textContent = text;
  hint.classList.toggle('loud', loud && !!text);
  if (loud && !stay) quiet = setTimeout(() => hint.classList.remove('loud'), 2200 + 45 * text.length);
}

function nameOf(el) {
  if (!el.matches('.source')) return el.getAttribute('aria-label') || el.textContent.trim();
  return [...el.querySelectorAll('.song, .stats')]
    .map((x) => x.textContent)
    .filter(Boolean)
    .join(' · ');
}

let naming, leaving, last;
function write(text, key, tip) {
  const name = $('#name');
  const add = (tag, textContent) => Object.assign(document.createElement(tag), { textContent, translate: false });
  name.replaceChildren(add('b', text), ...(key ? [add('kbd', key)] : []), ...(tip ? [add('span', tip)] : []));
  name.classList.toggle('tip', !!tip);
  name.classList.add('on');
  name.style.left = name.style.top = '';
}
// Zdanie pomocy staje w dymku nad przyciskiem, a gdy nie ma tam miejsca, pod nim.
function place(el) {
  const { style, offsetWidth: w, offsetHeight: h } = $('#name');
  const { left, top, bottom, width } = el.getBoundingClientRect();
  style.left = Math.max(APART, Math.min(innerWidth - w - APART, left + (width - w) / 2)) + 'px';
  style.top = (top - h > 2 * APART ? top - h - APART : bottom + APART) + 'px';
}
function hide() {
  clearTimeout(naming);
  clearTimeout(leaving);
  last = null;
  $('#name').classList.remove('on');
}
// Krótko pokaż, co właśnie wybierasz, np. poziom DNA.
export function flash(text) {
  hide();
  write(tr(text));
  leaving = setTimeout(hide, 1100);
}
function show(el, wait) {
  clearTimeout(naming);
  clearTimeout(leaving);
  last = el;
  naming = setTimeout(() => {
    const text = el.isConnected && nameOf(el);
    const tip = helping() && el.dataset.tip;
    if (text) write(text, el.dataset.shortcut, tip);
    if (text && tip) place(el);
  }, wait);
}

// Nazwa tego, czego dotykasz: myszą po chwili, palcem od razu i jeszcze moment po puszczeniu.
// Przy włączonej pomocy jest też zdanie, co to robi.
export function showNames() {
  const spot = $('#name');
  let focused = false;
  const named = (e) => e.target.closest?.('button:not(#card *), header a, .source, .dna'); // karta ma swoje napisy
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const el = named(e);
    if (el === last) return;
    if (el) show(el, el.matches('.pad, .chop, .hear') ? 500 : spot.classList.contains('on') ? 0 : 160);
    else hide();
  });
  document.addEventListener('pointerdown', (e) => {
    const el = named(e);
    if (e.pointerType === 'mouse' || !el || el.matches('.pad, .chop, .hear, #more')) return hide();
    show(el, 0);
    leaving = setTimeout(hide, helping() ? 3500 : 1500);
  });
  document.addEventListener('focusin', (e) => {
    const el = named(e);
    focused = !!el && e.target.matches(':focus-visible');
    if (focused) show(el, 0);
  });
  document.addEventListener('focusout', () => {
    if (focused) hide();
    focused = false;
  });
  document.documentElement.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && hide());
  // Komunikat znika od dotknięcia, bo na telefonie zasłania piosenki.
  $('#hint').onclick = () => $('#hint').classList.remove('loud');
}

// --- pomoc --------------------------------------------------------------------------------

const HELP = 'skos-pomoc';
export const helping = () => document.body.classList.contains('help');
export function toggleHelp(on = !helping()) {
  document.body.classList.toggle('help', on);
  $('#help').setAttribute('aria-pressed', on);
  if (!on) hide();
  try {
    localStorage.setItem(HELP, on ? 1 : 0);
  } catch {} // bez zapisu pomoc po prostu włączy się znowu
}
// Za pierwszym razem nazwy i klawisze widać od razu. Potem tak, jak ktoś zostawił.
export function bindHelp() {
  let saved = null;
  try {
    saved = localStorage.getItem(HELP);
  } catch {}
  toggleHelp(saved !== '0');
  $('#help').onclick = () => toggleHelp();
}

// --- menu ------------------------------------------------------------------------------

// Na szerokim ekranie narzędzia stoją obok siebie, a na wąskim chowają się pod trzema kropkami.
export function bindMenu() {
  const menu = $('#menu'),
    more = $('#more');
  const open = () => menu.classList.contains('open');
  const toggle = (on) => {
    menu.classList.toggle('open', on);
    more.setAttribute('aria-expanded', on);
  };
  more.onclick = () => toggle(!open());
  document.addEventListener('pointerdown', (e) => open() && !e.target.closest('#menu, #more') && toggle(false));
  // Przy zmianie skrótów menu zostaje, bo jego przyciski też mają klawisze.
  menu.addEventListener('click', (e) => {
    const item = e.target.closest('button, a');
    if (item && (item.id === 'keys' || !document.body.classList.contains('mapping'))) toggle(false);
  });
  // Esc zamyka menu, zanim zrobi cokolwiek innego.
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || !open()) return;
      e.stopImmediatePropagation();
      const inside = menu.contains(document.activeElement);
      toggle(false);
      if (inside) more.focus(); // inaczej spacja otwierałaby menu, zamiast zatrzymać muzykę
    },
    true,
  );
}

// --- litery klawiszy -----------------------------------------------------------------------

let typing;
// Pokazują się, gdy grasz z klawiatury, i znikają, gdy przestaniesz.
export function showLetters(stay = false) {
  clearTimeout(typing);
  document.body.classList.add('letters');
  if (!stay) typing = setTimeout(() => document.body.classList.remove('letters'), 5000);
}
export function hideLetters() {
  clearTimeout(typing);
  document.body.classList.remove('letters');
}

// --- miniatury miksów A i B --------------------------------------------------------------------

const DOT = 10;
// Druga piosenka stoi obok pierwszej, tak jak na szerokim ekranie.
export function drawMap(button, decks) {
  const dots = [],
    picks = [];
  let left = 0;
  for (const { colors, count } of decks) {
    colors.forEach((color, r) => {
      for (let c = 0; c < count; c++)
        dots.push(`<circle cx="${left + DOT * (c + 0.5)}" cy="${DOT * (r + 0.5)}" r="1.700"/>`);
      const place = `data-left="${left}" data-row="${r}" data-count="${count}"`;
      picks.push(`<circle class="pick" r="4.200" ${place} style="--c: ${color}"/>`);
    });
    left += DOT * (count + 0.6);
  }
  const size = `0 0 ${left - 0.6 * DOT} ${DOT * Math.max(...decks.map(({ colors }) => colors.length))}`;
  button.innerHTML = `<svg viewBox="${size}" aria-hidden="true">${dots.join('')}${picks.join('')}</svg>`;
}
// Pętle nie mają własnej kolumny, więc stoją przy prawym brzegu.
export function moveMap(button, { picks, muted }) {
  button.querySelectorAll('.pick').forEach((dot, r) => {
    const { left, row, count } = dot.dataset;
    const x = +left + DOT * (Math.min(count - 0.35, picks[r] + 0.5) || 0.5);
    dot.style.transform = `translate(${x}px, ${DOT * (+row + 0.5)}px) scale(${muted[r] ? 0 : 1})`;
  });
}
