// EKRAN Na skos bez napisów: ikony, jedno miejsce na słowa, menu, litery klawiszy i miniatury miksów.
// Muzyką zajmuje się skos.js, a falami pole.js.

import { icon } from './ikony.js';

const $ = (s) => document.querySelector(s);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// --- ikony -------------------------------------------------------------------------

export function drawIcons() {
  const put = (el, ...names) => el.insertAdjacentHTML('afterbegin', names.map((name) => icon(name)).join(''));
  const own = ['reel', 'wav', 'keys', 'help', 'editor', 'language', 'more', 'auto', 'undo', 'shuffle'];
  for (const id of own) put($('#' + id), id);
  put($('#saveLive'), 'live');
  put($('#cancel'), 'close');
  put($('#resetKeys'), 'reset');
  put($('#doneKeys'), 'save');
  put($('.dna'), 'dna');
  $('#play').innerHTML = icon('play', 'go') + icon('stop', 'halt');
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
  for (const x of icons.length && !el.matches('#play, #shuffle, .map, #menu *') ? icons : [el])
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
  clearTimeout(quiet);
  hint.textContent = text;
  hint.classList.toggle('loud', loud && !!text);
  if (loud && !stay) quiet = setTimeout(() => hint.classList.remove('loud'), 2200 + 45 * text.length);
}

function nameOf(el) {
  if (!el.matches('.source')) return el.getAttribute('aria-label');
  return [...el.querySelectorAll('.song, .stats')]
    .map((x) => x.textContent)
    .filter(Boolean)
    .join(' · ');
}

let naming, leaving, last;
function write(text, key) {
  const add = (tag, textContent) => Object.assign(document.createElement(tag), { textContent, translate: false });
  $('#name').replaceChildren(add('span', text), ...(key ? [add('kbd', key)] : []));
  $('#name').classList.add('on');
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
  write(text);
  leaving = setTimeout(hide, 1100);
}
function show(el, wait) {
  clearTimeout(naming);
  clearTimeout(leaving);
  last = el;
  naming = setTimeout(() => {
    const text = el.isConnected && nameOf(el);
    if (text) write(text, el.dataset.shortcut);
  }, wait);
}

// Nazwa tego, czego dotykasz: myszą po chwili, palcem od razu i jeszcze moment po puszczeniu.
export function showNames() {
  const spot = $('#name');
  let focused = false;
  const named = (e) => e.target.closest?.('button[aria-label], a[aria-label], .source');
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const el = named(e);
    if (el === last) return;
    if (el) show(el, el.matches('.pad') ? 500 : spot.classList.contains('on') ? 0 : 160);
    else hide();
  });
  document.addEventListener('pointerdown', (e) => {
    const el = named(e);
    if (e.pointerType === 'mouse' || !el || el.matches('.pad, #more')) return hide();
    show(el, 0);
    leaving = setTimeout(hide, 1500);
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

// --- menu ------------------------------------------------------------------------------

export function bindMenu() {
  const menu = $('#menu'),
    more = $('#more');
  const toggle = (open) => {
    menu.hidden = !open;
    more.setAttribute('aria-expanded', open);
  };
  more.onclick = () => toggle(menu.hidden);
  document.addEventListener('pointerdown', (e) => menu.hidden || e.target.closest('#menu, #more') || toggle(false));
  // Przy zmianie skrótów menu zostaje, bo jego przyciski też mają klawisze.
  menu.addEventListener('click', (e) => {
    const item = e.target.closest('button, a');
    if (item && (item.id === 'keys' || !document.body.classList.contains('mapping'))) toggle(false);
  });
  // Esc zamyka menu, zanim zrobi cokolwiek innego.
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || menu.hidden) return;
      e.stopImmediatePropagation();
      toggle(false);
      more.focus();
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
export function drawMap(button, colors, count) {
  const grid = colors.flatMap((_, r) =>
    Array.from({ length: count }, (_, c) => `<circle cx="${DOT * (c + 0.5)}" cy="${DOT * (r + 0.5)}" r="1.700"/>`),
  );
  const picks = colors.map((color) => `<circle class="pick" r="4.200" style="--c: ${color}"/>`);
  const size = `0 0 ${DOT * count} ${DOT * colors.length}`;
  button.innerHTML = `<svg viewBox="${size}" aria-hidden="true">${grid.join('')}${picks.join('')}</svg>`;
}
// Pętle nie mają własnej kolumny, więc stoją przy prawym brzegu.
export function moveMap(button, { picks, muted }, count) {
  button.querySelectorAll('.pick').forEach((dot, r) => {
    const x = DOT * (Math.min(count - 0.35, picks[r] + 0.5) || 0.5);
    dot.style.transform = `translate(${x}px, ${DOT * (r + 0.5)}px) scale(${muted[r] ? 0 : 1})`;
  });
}
