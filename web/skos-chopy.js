// CHOPY na ekranie Na skos: pasek pojedynczych dźwięków pod padami i lista, z której je wybierasz.
// Chop gra raz i od razu, także gdy muzyka stoi, wszystko jest wyłączone albo trwa nagrywanie.
// Nie należy do miksu, więc nie ruszają go Auto, losowanie, DNA ani „Cofnij”.

import { START, blob, chopsOf, gainOf, remembered, starter, toggle } from './chopy-logika.js';
import { packKey } from './graj-logika.js';
import { icon } from './ikony.js';
import { say, shake } from './skos-ekran.js';
import { mapping, showKeys } from './skos-klawisze.js';
import { S, two } from './skos-stan.js';

const LATE = 700; // dźwięk wczytany później niż tyle milisekund po naciśnięciu już nie zagra
const RATE = 44100;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

let app; // { sound, field, matrix }
const deckOf = (el) => S.decks.find((deck) => deck.el.contains(el));
const chopAt = ({ chops }, path) => chops.list.find((chop) => chop.path === path);
const keyOf = ({ id }, path) => id + ' ' + path;

// --- wczytanie ------------------------------------------------------------------------------

// Głośność, barwa i kształt każdej próbki. Liczy je serwer i pamięta.
const known = new Map();
async function features(id) {
  if (!known.has(id)) {
    const res = await fetch('/api/cechy/' + encodeURIComponent(id)).catch(() => null);
    if (!res?.ok) return {}; // bez nich chopy też zagrają, tylko nie widać ich kształtu
    known.set(id, await res.json());
  }
  return known.get(id);
}

function level(buffer) {
  let peak = 0,
    sum = 0;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++)
    for (const v of buffer.getChannelData(ch)) {
      sum += v * v;
      peak = Math.max(peak, Math.abs(v));
    }
  return gainOf(Math.sqrt(sum / buffer.length / buffer.numberOfChannels), peak);
}

async function fetchSound(id, path) {
  const res = await fetch('/api/probka/' + [id, ...path.split('/')].map(encodeURIComponent).join('/'));
  if (!res.ok) throw Error(res.status);
  const buffer = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(await res.arrayBuffer());
  return { buffer, gain: level(buffer) };
}

// Każdy dźwięk wczytuje się raz. Po błędzie następna próba zaczyna od nowa.
function load(deck, path) {
  const { jobs, ready } = deck.chops;
  if (!jobs.has(path)) {
    const job = fetchSound(deck.id, path).then((sound) => (ready.set(path, sound), sound));
    jobs.set(path, job);
    job.catch(() => jobs.delete(path));
  }
  return jobs.get(path);
}
async function loadAll(deck) {
  for (const { path } of deck.chops.list) {
    if (!deck.chops.shelf) return;
    await load(deck, path).catch(() => {});
  }
}

// --- wybór --------------------------------------------------------------------------------------

const placeOf = ({ song }) => 'skos-chopy:' + song.folder;
function recall(deck) {
  try {
    return remembered(JSON.parse(localStorage.getItem(placeOf(deck))), deck.chops.list);
  } catch {
    return null; // uszkodzony zapis to po prostu brak zapisu
  }
}
function keep(deck, slots) {
  deck.chops.slots = slots;
  try {
    localStorage.setItem(placeOf(deck), JSON.stringify(slots));
  } catch {
    say('Brak miejsca na zapis w przeglądarce. Pobierz WAV przed wyjściem.', true);
  }
  drawSlots(deck);
  mark(deck);
  showKeys();
}

// Dodaj chop na pasek albo go zdejmij.
function pick(deck, path, b) {
  const slots = toggle(deck.chops.slots, path);
  if (!slots) {
    shake(b);
    return say('Pasek jest pełny. Zdejmij któryś chop.', true);
  }
  keep(deck, slots);
  const at = slots.indexOf(path);
  if (at < 0) return say(chopAt(deck, path).name + ' · zdjęto z paska.');
  strike(deck.chops.el.querySelectorAll('.chop')[at]);
  say(chopAt(deck, path).name + ' · jest na pasku.');
}

// --- pasek -----------------------------------------------------------------------------------------

export function addChops(deck) {
  const el = document.createElement('div');
  el.className = 'chops';
  el.innerHTML =
    `<button class="choose" aria-expanded="false" aria-label="Chopy" data-name="Chopy"
      data-tip="Pojedyncze dźwięki. Grają od razu, nawet gdy muzyka stoi. Tu wybierasz, które masz na pasku.">${icon('chops')}</button>` +
    '<div class="slots" role="group" aria-label="Chopy"></div>' +
    `<button class="extend" aria-expanded="false" aria-label="Wybierz chopy">${icon('plus')}</button>`;
  deck.el.append(el);
  const list = chopsOf(deck.song.files ?? [], deck.parts, deck.names, deck.shift);
  deck.chops = { el, list, slots: [], feat: {}, ready: new Map(), jobs: new Map(), shelf: null };
  for (const b of el.children) if (b.matches('button')) b.disabled = !list.length;
  drawSlots(deck);
  fill(deck);
}

async function fill(deck) {
  const { chops, song } = deck;
  chops.feat = await features(deck.id);
  if (!deck.el.isConnected) return; // w międzyczasie ktoś zmienił piosenkę
  chops.slots = recall(deck) ?? starter(chops.list, chops.feat, packKey(song.key));
  drawSlots(deck);
  showKeys();
  for (const path of chops.slots) if (path) load(deck, path).catch(() => {});
}

export function removeChops(deck) {
  app.sound.shots.cut((key) => key.startsWith(keyOf(deck, '')));
}

// Kształt dźwięku, ten sam jeszcze raz na część, która już zabrzmiała, i krótki podpis.
function face({ path, label }, feat) {
  const shape = `viewBox="0 -1 1 2" preserveAspectRatio="none" aria-hidden="true"><path d="${blob(feat[path]?.wave ?? [])}"/></svg>`;
  return `<svg ${shape}<svg class="gone" ${shape}<span>${label}</span>`;
}

function makeSlot(deck, i) {
  const { list, slots, feat } = deck.chops;
  const chop = slots[i] && chopAt(deck, slots[i]);
  const box = document.createElement('div');
  box.className = 'slot';
  if (!chop) {
    box.innerHTML = `<button class="chop empty" data-binding="chop-${i}" aria-label="Dodaj chop">${icon('plus')}</button>`;
    box.firstElementChild.disabled = !list.length;
    return box;
  }
  box.style.setProperty('--c', deck.colors[chop.row]);
  box.innerHTML =
    `<button class="chop" data-binding="chop-${i}">${face(chop, feat)}</button>` +
    `<button class="drop" aria-label="Zdejmij z paska · ${chop.name}">${icon('close')}</button>`;
  box.firstElementChild.dataset.path = box.lastElementChild.dataset.path = chop.path;
  return box;
}

function drawSlots(deck) {
  const { el, slots } = deck.chops;
  const n = Math.max(START, slots.length);
  el.classList.toggle('many-chops', n > START);
  el.style.setProperty('--n', n);
  el.style.setProperty('--half', Math.ceil(n / 2));
  el.querySelector('.slots').replaceChildren(...Array.from({ length: n }, (_, i) => makeSlot(deck, i)));
  nameChops();
}

// Przy dwóch piosenkach nazwa mówi też, z której jest dźwięk.
export function nameChops() {
  for (const deck of S.decks)
    for (const b of deck.chops?.el.querySelectorAll('.chop[data-path]') ?? [])
      b.setAttribute('aria-label', chopAt(deck, b.dataset.path).name + (two() ? ' · ' + deck.song.title : ''));
}

// --- lista ------------------------------------------------------------------------------------------

// Lista leży na padach: każdy instrument ma swoje chopy w tym samym rzędzie, w którym ma pady.
function openShelf(deck) {
  const { el, list, feat } = deck.chops;
  const shelf = document.createElement('div');
  shelf.className = 'shelf';
  shelf.setAttribute('role', 'group');
  shelf.setAttribute('aria-label', 'Wybór chopów');
  shelf.append(
    ...deck.parts.map((_, row) => {
      const line = document.createElement('div');
      line.className = 'line';
      line.style.setProperty('--c', deck.colors[row]);
      line.innerHTML = '<div class="tiles"></div>';
      line.firstElementChild.append(...list.filter((chop) => chop.row === row).map((chop) => makeTile(chop, feat)));
      return line;
    }),
  );
  el.before(shelf);
  deck.chops.shelf = shelf;
  mark(deck);
  loadAll(deck);
}

function makeTile(chop, feat) {
  const tile = document.createElement('div');
  tile.className = 'tile';
  tile.innerHTML =
    `<button class="hear" aria-label="${chop.name}">${face(chop, feat)}</button>` +
    `<button class="add" aria-label="Na pasek · ${chop.name}">${icon('plus', 'loose')}${icon('save', 'shut')}</button>`;
  for (const b of tile.children) b.dataset.path = chop.path;
  return tile;
}

// Zaznacz na liście te, które są na pasku.
function mark({ chops: { shelf, slots } }) {
  for (const b of shelf?.querySelectorAll('.add') ?? []) b.setAttribute('aria-pressed', slots.includes(b.dataset.path));
}

function toggleShelf(deck, on = !deck.chops.shelf) {
  if (on === !!deck.chops.shelf) return;
  const { el } = deck.chops;
  if (on) openShelf(deck);
  else {
    const inside = deck.chops.shelf.contains(document.activeElement);
    deck.chops.shelf.remove();
    deck.chops.shelf = null;
    if (inside) el.querySelector('.choose').focus();
  }
  deck.el.classList.toggle('choosing', on);
  for (const b of el.querySelectorAll('[aria-expanded]')) b.setAttribute('aria-expanded', on);
  if (on) say('Klik gra. Plus daje chop na pasek.', true);
}
export function closeShelves() {
  for (const deck of S.decks) if (deck.chops?.shelf) toggleShelf(deck, false);
}

// --- granie --------------------------------------------------------------------------------------------

// Zagraj chop spod przycisku: z paska, z listy albo z klawisza.
export function strike(b) {
  const deck = deckOf(b);
  const chop = chopAt(deck, b.dataset.path);
  if (!chop) return b.disabled || toggleShelf(deck, true);
  bounce(b);
  app.field.splashFrom(b, 0.8);
  const ready = deck.chops.ready.get(chop.path);
  if (ready) return sing(deck, chop, ready);
  const asked = performance.now();
  load(deck, chop.path).then(
    (sound) => performance.now() - asked < LATE && S.decks.includes(deck) && sing(deck, chop, sound),
    () => say('Nie udało się odtworzyć próbki.', true),
  );
}

function sing(deck, chop, { buffer, gain }) {
  const rate = chop.part === 'Drums' ? 1 : 2 ** (deck.shift / 12);
  app.sound.shots.strike(keyOf(deck, chop.path), { buffer, gain, rate }, { scene: S.scene, song: S.decks.indexOf(deck) });
  app.field.wake();
}

function bounce(b) {
  if (calm.matches || !b.animate) return;
  b.animate([{ scale: 0.88 }, { scale: 1.06, offset: 0.4 }, { scale: 1 }], { duration: 260, easing: 'ease-out' });
}

// Z każdą klatką: chopy, które brzmią, mają pełny kolor i wypełniają się w miarę grania.
let lit = false;
export function showChops() {
  const heard = app?.sound.shots.ringing() ?? []; // obraz rusza chwilę przed przyciskami
  if (!heard.length && !lit) return false;
  lit = heard.length > 0;
  for (const deck of S.decks)
    for (const b of deck.el.querySelectorAll('.chop, .hear')) {
      const now = b.dataset.path && heard.find(({ key }) => key === keyOf(deck, b.dataset.path));
      b.classList.toggle('on', !!now);
      if (!now) continue;
      const side = (100 * (now.back ? now.pos : 1 - now.pos)).toFixed(1) + '%';
      b.style.setProperty('--left', now.back ? side : '0%');
      b.style.setProperty('--right', now.back ? '0%' : side);
    }
  return lit;
}

// --- przyciski i gesty --------------------------------------------------------------------------------------

const CLICKS = {
  add: (deck, b) => pick(deck, b.dataset.path, b),
  drop: (deck, b) => pick(deck, b.dataset.path, b),
  choose: (deck) => toggleShelf(deck),
  extend: (deck) => toggleShelf(deck),
};

export function bindChops(actions) {
  app = actions;
  const { matrix, sound } = app;
  const fingers = new Map(); // który palec na którym chopie: przejazd gra następne
  let played = null; // to samo naciśnięcie nie może zagrać drugi raz jako kliknięcie
  matrix.addEventListener('pointerdown', (e) => {
    played = null;
    const b = e.target.closest('.chop, .hear');
    // Listę przewija się palcem, więc tam dotyk gra dopiero po puszczeniu.
    if (mapping || !b || e.button !== 0 || (b.matches('.hear') && e.pointerType !== 'mouse')) return;
    if (b.dataset.path) played = b;
    if (b.matches('.chop[data-path]')) fingers.set(e.pointerId, b);
    if (b.dataset.path) strike(b);
  });
  matrix.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    if (!e.buttons) return fingers.delete(e.pointerId);
    const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('.chop[data-path]');
    if (!b || b === fingers.get(e.pointerId)) return;
    fingers.set(e.pointerId, b);
    strike(b);
  });
  for (const type of ['pointerup', 'pointercancel'])
    document.addEventListener(type, (e) => {
      fingers.delete(e.pointerId);
      if (sound.ctx?.state === 'suspended') sound.ctx.resume(); // telefon pozwala na dźwięk dopiero teraz
    });
  matrix.addEventListener('click', (e) => {
    const b = e.target.closest('.chop, .hear, .add, .drop, .choose, .extend');
    if (!b || mapping || b === played) return;
    if (b.matches('.chop, .hear')) return strike(b);
    CLICKS[b.className](deckOf(b), b);
  });
  // Zwykła mysz przewija tylko w pionie, a rzędy listy są poziome.
  matrix.addEventListener(
    'wheel',
    (e) => {
      const line = e.target.closest('.tiles');
      if (!line || Math.abs(e.deltaX) > Math.abs(e.deltaY) || line.scrollWidth <= line.clientWidth) return;
      line.scrollLeft += e.deltaY;
      e.preventDefault();
    },
    { passive: false },
  );
  document.querySelector('#keys').addEventListener('click', closeShelves);
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || !S.decks.some(({ chops }) => chops?.shelf)) return;
      e.stopImmediatePropagation();
      closeShelves();
    },
    true,
  );
}
