// JĘZYK. W kodzie wszystkie teksty są po polsku. W wersji angielskiej ten plik pilnuje strony
// i podmienia każdy tekst, który się na niej pojawi, według słownika z jezyk-en.js.
//
// Nowy napis? Dopisz go do słownika. Bez wpisu zostanie po polsku, nic się nie zepsuje.
// translate="no"  na elemencie: nie ruszać (tytuły piosenek i inne cudze teksty)
// data-en="…"     tłumaczenie tylko tutaj, gdy to samo słowo znaczy gdzie indziej co innego
// Czego brakuje:  (await import('/web/jezyk.js')).misses  w konsoli przeglądarki

import { EN, GENERAL } from './jezyk-en.js';
import { EN_GRAJ } from './jezyk-en-graj.js';

const KEY = 'paczka-jezyk';
const ATTRIBUTES = ['title', 'aria-label', 'placeholder', 'data-name', 'data-tip'];
const SKIP = 'script, style, [translate="no"]';

// Wybór z pierwszego wejścia zostaje na stałe, dopóki ktoś nie kliknie przełącznika.
function choose() {
  if (typeof document === 'undefined') return 'pl'; // testy w Node
  const polish = navigator.languages.some((l) => /^pl\b/i.test(l));
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return saved === 'en' ? 'en' : 'pl';
    // Kto grał tu, zanim pojawił się angielski, zna polską wersję.
    const known = Object.keys(localStorage).some((k) => /^(graj3|skos1):/.test(k));
    const first = polish || known ? 'pl' : 'en';
    localStorage.setItem(KEY, first);
    return first;
  } catch {
    return polish ? 'pl' : 'en';
  }
}

export const lang = choose();

// --- słownik --------------------------------------------------------------------

const WORDS = { ...EN, ...EN_GRAJ };
const SLOT = /(\{\d\}|[$#@]\d)/;
const SHAPE = { '{': '.+?', $: '.+?', '#': '\\d+', '@': '\\d+:\\d\\d' };

// „Wczytuję $1…” -> /^Wczytuję (?<s1>.+?)…$/
function pattern(text) {
  const parts = text.split(SLOT).map((part, i) =>
    i % 2 ? `(?<s${part.match(/\d/)[0]}>${SHAPE[part[0]]})` : part.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'),
  );
  return new RegExp(`^${parts.join('')}$`);
}

const patterns = (words) =>
  Object.entries(words)
    .filter(([text]) => SLOT.test(text))
    .map(([text, out]) => [pattern(text), out]);
const PRECISE = patterns(WORDS);
const PARAGRAPHS = patterns(Object.fromEntries(Object.entries(WORDS).filter(([text]) => text.includes('<'))));
const LOOSE = patterns(GENERAL);

const fill = (out, slots) =>
  out
    .split(SLOT)
    .map((part, i) => {
      if (i % 2 === 0) return part;
      const value = slots['s' + part.match(/\d/)[0]];
      return part[0] === '{' ? english(value) : value;
    })
    .join('');

function match(list, text) {
  for (const [shape, out] of list) {
    const found = shape.exec(text);
    if (found) return fill(out, found.groups);
  }
  return null;
}

function lookup(text) {
  if (Object.hasOwn(WORDS, text)) return WORDS[text];
  const precise = match(PRECISE, text);
  if (precise !== null) return precise;
  // „Gitara · wyciszono.”: każdy kawałek osobno. Nieznane, np. tytuł, zostają.
  if (!text.includes('·')) return match(LOOSE, text);
  const pieces = text.split(/(\s*·\s*)/);
  return pieces.map((piece, i) => (i % 2 ? piece : english(piece))).join('');
}

const cache = new Map();
const done = new Set(); // gotowe tłumaczenia, żeby nie szukać ich drugi raz
export const misses = new Set(); // teksty bez wpisu w słowniku

export function english(text) {
  if (!/\p{L}/u.test(text) || done.has(text)) return text;
  if (!cache.has(text)) {
    if (cache.size > 5000) cache.clear(); // odliczanie czasu daje wciąż nowe teksty
    const found = lookup(text);
    if (found === null && /\p{L}{2}/u.test(text)) misses.add(text);
    if (found !== null) done.add(found);
    cache.set(text, found ?? text);
  }
  return cache.get(text);
}

// Do tekstów poza stroną: okienka confirm(), nazwy plików, napisy na wideo.
export const tr = (text) => (lang === 'en' ? english(text) : text);

// --- strona ------------------------------------------------------------------------

const clean = (text) => text.replace(/\s+/g, ' ').trim();

function translateText(node) {
  const text = clean(node.data);
  const parent = node.parentElement;
  if (!text || parent?.closest(SKIP)) return;
  const out = parent?.dataset.en ?? english(text);
  if (out !== text) node.data = node.data.match(/^\s*/)[0] + out + node.data.match(/\s*$/)[0];
}

function translateAttributes(el) {
  if (el.closest(SKIP)) return;
  for (const name of ATTRIBUTES) {
    const text = el.getAttribute(name);
    if (!text) continue;
    const out = english(clean(text));
    if (out !== text) el.setAttribute(name, out);
  }
}

// Akapit z pogrubieniami w środku zdania tłumaczymy w całości, bo szyk się zmienia.
function translateParagraph(p) {
  if (!p.childElementCount) return;
  const html = clean(p.innerHTML);
  const out = WORDS[html] ?? match(PARAGRAPHS, html);
  if (!out) return;
  p.innerHTML = out;
  out.split(/<[^>]+>/).forEach((piece) => done.add(clean(piece)));
}

function translate(root) {
  if (root.nodeType === Node.TEXT_NODE) return translateText(root);
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  translateAttributes(root);
  root.querySelectorAll(ATTRIBUTES.map((name) => `[${name}]`).join()).forEach(translateAttributes);
  (root.matches('p') ? [root] : root.querySelectorAll('p')).forEach(translateParagraph);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) translateText(walker.currentNode);
}

function watch() {
  const page = document.documentElement;
  page.lang = 'en';
  translate(page);
  // Zdąża, zanim przeglądarka narysuje zmianę, więc polski tekst nie miga.
  const observer = new MutationObserver((changes) => {
    for (const { type, target, addedNodes } of changes) {
      if (type === 'attributes') translateAttributes(target);
      else if (type === 'characterData') translateText(target);
      else for (const node of addedNodes) if (node.isConnected) translate(node);
    }
    observer.takeRecords(); // własne poprawki nie wracają do tłumaczenia
  });
  observer.observe(page, {
    subtree: true,
    childList: true,
    characterData: true,
    attributeFilter: ATTRIBUTES,
  });
}

if (typeof document !== 'undefined') {
  if (lang === 'en') watch();
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-jezyk]')) return;
    try {
      localStorage.setItem(KEY, lang === 'en' ? 'pl' : 'en');
    } catch {
      return; // bez pamięci przeglądarki nie ma czego przełączyć
    }
    location.reload();
  });
}
