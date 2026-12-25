// KLAWISZE ekranu Na skos: który co robi i jak go zmienić. Każda piosenka ma własne przypisania.
// Pierwszą grasz samymi literami, a drugą tymi samymi z Shiftem.

import { MOST, START } from './chopy-logika.js';
import { EFFECTS } from './efekty-logika.js';
import { tr } from './jezyk.js';
import { hideLetters, showLetters, toggleHelp } from './skos-ekran.js';
import {
  assignKey,
  defaultKeys,
  isArrow,
  shortcut,
  withChopKeys,
  withEffectKeys,
  withLoopKeys,
  withToolKeys,
} from './skos-logika.js';
import { S, state, two } from './skos-stan.js';

const $ = (s) => document.querySelector(s);
const FIXED = { play: 'spacja', rec: 'Enter', undo: '⌫', help: '/' }; // tych nie trzeba przypisywać
const isRow = (action) => /^(pad|mute|lock|loop|col|chop)-/.test(action ?? '');
const songOf = (el) => (el.closest('.set') ? S.decks.findIndex((deck) => deck.el === el.closest('.set')) : 0);
const buttonOf = (action, song) =>
  [...document.querySelectorAll(`[data-binding="${action}"]`)].find((el) => songOf(el) === song);

let app; // { choose, strikeChop, toggleMute, react, setDna, save, update, cancel }
let target = null, // przycisk, który czeka na nowy klawisz
  clicked = null; // co ostatnio kliknięto
export let mapping = false;

// --- przypisania ------------------------------------------------------------------------

export const freshKeys = ({ rows, count }) =>
  withChopKeys(withToolKeys(withEffectKeys(withLoopKeys(defaultKeys(rows, count), rows, count), EFFECTS)), START);

// Zapisane przypisania piosenki, bez tych, których przycisków już nie ma. Nowsze funkcje
// dostają swoje klawisze raz, żeby nie wracały do kogoś, kto je usunął.
export function savedKeys({ rows, count }, saved) {
  if (!saved?.bindings || typeof saved.bindings !== 'object' || Array.isArray(saved.bindings))
    return freshKeys({ rows, count });
  const exists = (action) => {
    const [, kind, r, c] = /^(pad|mute|lock|loop|col|chop)-(\d+)(?:-(\d+))?$/.exec(action) ?? [];
    if (!kind) return !!$(`[data-binding="${action}"]`);
    if (kind === 'col') return +r < count;
    if (kind === 'chop') return +r < MOST;
    return +r < rows.length && (kind !== 'pad' || !!rows[r][c]);
  };
  let keys = {};
  for (const [letter, action] of Object.entries(saved.bindings))
    if (shortcut({ key: letter }) === letter && exists(action)) keys = assignKey(keys, action, letter);
  if (!saved.autoLoopKeys) keys = withLoopKeys(keys, rows, count);
  if (!saved.effectKeys) keys = withEffectKeys(keys, EFFECTS);
  if (!saved.toolKeys) keys = withToolKeys(keys);
  return saved.chopKeys ? keys : withChopKeys(keys, START);
}

// Wypisz klawisze na przyciskach.
export function showKeys() {
  // Klawisz pomocy i DNA znika, gdy ktoś dał go padowi.
  const taken = S.decks[0]?.bindings ?? {};
  if (taken[FIXED.help]) delete $('#help').dataset.shortcut;
  else $('#help').dataset.shortcut = FIXED.help;
  for (const key of document.querySelectorAll('.dna kbd')) key.hidden = !!taken[key.textContent];
  for (const b of document.querySelectorAll('[data-binding]')) {
    const song = songOf(b);
    const keys = S.decks[song]?.bindings ?? {};
    const letter = Object.keys(keys).find((k) => keys[k] === b.dataset.binding);
    b.removeAttribute('aria-keyshortcuts');
    if (letter) {
      b.dataset.shortcut = (song ? '⇧' : '') + letter;
      b.setAttribute('aria-keyshortcuts', (song ? 'Shift+' : '') + letter);
    } else if (FIXED[b.id]) b.dataset.shortcut = tr(FIXED[b.id]);
    else delete b.dataset.shortcut;
    b.classList.toggle('target', b === target);
  }
}

// --- zmiana klawiszy ------------------------------------------------------------------------

export function setMapping(on) {
  app.effects.clear();
  mapping = on;
  target = null;
  document.body.classList.toggle('mapping', on);
  $('#keys').setAttribute('aria-pressed', on);
  $('#keybar').hidden = !on;
  $('#keyStatus').textContent = 'Kliknij przycisk, potem naciśnij klawisz.';
  if (on) showLetters(true);
  else hideLetters();
  showKeys();
  app.update();
}

function assign(e, letter) {
  const clear = ['Backspace', 'Delete'].includes(e.key);
  if (!target || (!letter && !clear)) return;
  e.preventDefault();
  if (e.repeat) return;
  const deck = S.decks[songOf(target)];
  const action = target.dataset.binding;
  const moved = !clear && deck.bindings[letter] && deck.bindings[letter] !== action;
  deck.bindings = assignKey(deck.bindings, action, clear ? null : letter);
  $('#keyStatus').textContent = clear
    ? 'Usunięto skrót.'
    : (moved ? 'Przeniesiono klawisz ' : 'Przypisano klawisz ') + letter + '.';
  target = null;
  showKeys();
  app.save();
}

// --- granie -----------------------------------------------------------------------------------

function onKey(e) {
  if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
  if (e.key === 'Escape') {
    if (mapping) setMapping(false);
    else if (S.recording) app.cancel();
    return;
  }
  if (e.key === 'Tab') clicked = null;
  const letter = shortcut(e);
  // Pole kliknięte myszą zostaje aktywne, ale klawisze mają dalej grać. Gdy ktoś dojdzie do niego
  // Tabem, klawisze zmieniają pole.
  const { target: field } = e;
  if (field === clicked && clicked.matches('select, input[type=range]')) clicked.blur();
  else if (field.matches('input:not([type=range]), select, textarea') || (field.matches('input') && isArrow(letter)))
    return;
  if (mapping) return assign(e, letter);
  if (!field.matches('button, a')) {
    if (e.code === 'Space') return click(e, $('#play'));
    if (e.key === 'Enter') return click(e, $('#rec'));
  }
  if (e.key === 'Backspace') return click(e, $('#undo'));
  play(e, letter);
}
function click(e, button) {
  e.preventDefault();
  if (e.repeat || button.disabled) return;
  app.react(button);
  button.click();
}

// Która piosenka i który przycisk. Z Shiftem najpierw druga, a gdy jej nie ma, Shift wyłącza rząd.
function find(e, letter) {
  const own = S.decks[0].bindings[letter];
  if (!e.shiftKey || !two()) return { action: own, song: 0 };
  const other = S.decks[1].bindings[letter];
  if (isRow(other)) return { action: other, song: 1 };
  return { action: isRow(own) ? undefined : own, song: 0 };
}

function play(e, letter) {
  const { action, song } = letter ? find(e, letter) : {};
  if (!action) return helper(e, letter);
  e.preventDefault();
  if (e.repeat) return;
  showLetters();
  const b = buttonOf(action, song);
  if (!b) return;
  if (e.shiftKey && !two() && b.dataset.r !== undefined) return app.toggleMute(+b.dataset.r);
  if (b.disabled) return;
  if (b.classList.contains('pad')) return app.choose(b);
  if (b.classList.contains('chop')) return app.strikeChop(b);
  app.react(b);
  if (b.dataset.fx) app.effects.press(e.code, b.dataset.fx);
  else b.click();
}

// Znaki, które działają, dopóki ktoś nie przypisał do nich czegoś innego: pomoc i poziom DNA.
function helper(e, letter) {
  if (letter === '/') toggleHelp();
  else if (letter === ',' || letter === '.') app.setDna(state().dna + (letter === '.' ? 1 : -1));
  else return;
  e.preventDefault();
}

export function bindKeys(actions) {
  app = actions;
  $('#keys').disabled = false;
  $('#keys').onclick = () => setMapping(!mapping);
  $('#doneKeys').onclick = () => setMapping(false);
  $('#resetKeys').onclick = () => {
    for (const deck of S.decks) deck.bindings = freshKeys(deck);
    target = null;
    showKeys();
    app.save();
    $('#keyStatus').textContent = 'Przywrócono domyślne klawisze.';
  };
  document.addEventListener(
    'click',
    (e) => {
      const button = mapping && e.target.closest('[data-binding]');
      if (!button) return;
      e.preventDefault();
      e.stopPropagation();
      target = button;
      showKeys();
      const name = button.getAttribute('aria-label') || button.textContent.trim();
      $('#keyStatus').textContent = name + ' · naciśnij klawisz';
    },
    true,
  );
  document.addEventListener('pointerdown', (e) => (clicked = e.target), true);
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', (e) => {
    // Puszczenia klawisza trzymanego razem z Cmd macOS nie zgłasza.
    if (e.key === 'Meta') app.effects.letGo();
    else app.effects.release(e.code);
  });
}
