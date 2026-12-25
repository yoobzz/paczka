import test from 'node:test';
import assert from 'node:assert/strict';
import { MOST, START, blob, chopsOf, gainOf, remembered, ringing, starter, toggle } from '../web/chopy-logika.js';
import { defaultKeys, freeKey, shortcut, withChopKeys, withEffectKeys, withLoopKeys, withToolKeys } from '../web/skos-logika.js';
import { EFFECTS } from '../web/efekty-logika.js';
import { packKey } from '../web/graj-logika.js';

// --- paczka na niby -------------------------------------------------------------------

const file = (folder, name, at, kind) => ({ path: `${folder}/X_${name}.wav`, folder, kind, seconds: 0.4, at });
const many = (n, folder, name, kind = 'shot') =>
  Array.from({ length: n }, (_, i) => file(folder, `${name}_${String(i + 1).padStart(2, '0')}`, 10 * i + 2, kind));
const FILES = [
  ...many(6, 'Vocals/Chops', 'Vocal_Chop', 'chop'),
  ...many(3, 'Vocals/Phrases', 'Vocal_Phrase', 'phrase'),
  ...many(4, 'Drums/Loops', 'Drum_Loop', 'loop'),
  ...many(3, 'Drums/Hi-Hats', 'HiHat'),
  ...many(3, 'Drums/Kicks', 'Kick'),
  ...many(3, 'Drums/Snares', 'Snare'),
  file('Bass/One-Shots', 'Bass_Shot_01_F#1', 69.4, 'shot'),
  file('Bass/One-Shots', 'Bass_Shot_02_B1', 12, 'shot'),
  file('Guitar/One-Shots', 'Guitar_Shot_01', 75, 'shot'),
  file('Stems', 'Drums_Stem_86bpm', 0, 'stem'),
];
const PARTS = ['Drums', 'Bass', 'Guitar', 'Vocals'];
const NAMES = ['Bębny', 'Bas', 'Gitara', 'Wokal'];
const all = (parts = PARTS, shift = 0) => chopsOf(FILES, parts, NAMES, shift);
const KEY = packKey('G#m');
const features = (list) =>
  Object.fromEntries(list.map(({ path }, i) => [path, { dur: 0.4, rms: 0.05 + 0.01 * i, peak: 0.8, bright: 500 * i, attack: 0.01, wave: [] }]));

// --- lista ------------------------------------------------------------------------------

test('Lista: same pojedyncze dźwięki, bez pętli, fraz i całych ścieżek, w kolejności rzędów', () => {
  const list = all();
  assert.equal(list.length, 6 + 9 + 3);
  assert.deepEqual([...new Set(list.map(({ part }) => part))], PARTS);
  assert.ok(list.every(({ path }) => !/Loops|Phrases|Stems/.test(path)));
  const kinds = [...new Set(list.filter(({ part }) => part === 'Drums').map(({ cat }) => cat))];
  assert.deepEqual(kinds, ['kick', 'snare', 'hat'], 'bębny od stopy do hi-hatu');
});

test('Lista: instrument, którego nie ma na ekranie, też nie ma chopów', () => {
  assert.ok(all(['Vocals']).every(({ part }) => part === 'Vocals'));
  assert.deepEqual(chopsOf([], PARTS, NAMES), []);
});

test('Podpis mówi, co to za dźwięk: rodzaj bębna, nuta albo miejsce w piosence', () => {
  const by = (part) => all().filter((chop) => chop.part === part);
  assert.equal(by('Drums')[0].label, 'Stopa');
  assert.equal(by('Drums')[0].name, 'Bębny · Stopa · z 0:02');
  assert.deepEqual(by('Bass').map(({ label }) => label), ['H1', 'F#1'], 'po kolei, jak w piosence');
  assert.equal(by('Vocals')[1].label, '0:12');
  assert.equal(by('Vocals')[1].name, 'Wokal · Chop · z 0:12');
  assert.equal(by('Guitar')[0].label, '1:15', 'bez nuty w nazwie zostaje czas');
});

test('Druga piosenka: nuta w podpisie jest już po zmianie tonacji', () => {
  assert.deepEqual(all(PARTS, 2).filter(({ part }) => part === 'Bass').map(({ label }) => label), ['C#2', 'G#1']);
});

// --- wybór -------------------------------------------------------------------------------

test('Na start: cztery wokale, stopa, werbel i po jednym z reszty, w kolejności rzędów', () => {
  const list = all();
  const chosen = starter(list, features(list), KEY);
  assert.equal(chosen.length, START);
  assert.equal(new Set(chosen).size, START, 'bez powtórek');
  const at = chosen.map((path) => list.findIndex((chop) => chop.path === path));
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
  const parts = chosen.map((path) => path.split('/')[0]);
  assert.deepEqual(parts, ['Drums', 'Drums', 'Bass', 'Guitar', 'Vocals', 'Vocals', 'Vocals', 'Vocals']);
  assert.ok(chosen[0].includes('Kick') && chosen[1].includes('Snare'));
});

test('Na start: bez wokalu i bębnów pasek też jest pełny', () => {
  const list = chopsOf(
    [...many(10, 'Guitar/One-Shots', 'Guitar_Shot'), ...many(10, 'Synths & Other/One-Shots', 'Synth_Shot')],
    ['Guitar', 'Synths & Other'],
    ['Gitara', 'Inne'],
  );
  const parts = starter(list, {}, KEY).map((path) => path.split('/')[0]);
  assert.deepEqual(parts, [...Array(4).fill('Guitar'), ...Array(4).fill('Synths & Other')]);
});

test('Na start: mała paczka daje tyle, ile ma', () => {
  const list = all(['Guitar']);
  assert.deepEqual(starter(list, {}, KEY), [list[0].path]);
  assert.deepEqual(starter([], {}, KEY), []);
});

test('Klik dodaje chop na pierwsze wolne miejsce, drugi klik go zdejmuje, a reszta stoi, gdzie stała', () => {
  const one = toggle(['a', 'b', 'c'], 'd');
  assert.deepEqual(one, ['a', 'b', 'c', 'd']);
  const two = toggle(one, 'b');
  assert.deepEqual(two, ['a', null, 'c', 'd']);
  assert.deepEqual(toggle(two, 'e'), ['a', 'e', 'c', 'd']);
  assert.deepEqual(toggle(['a', 'b'], 'b'), ['a'], 'puste miejsca na końcu znikają');
  assert.deepEqual(one, ['a', 'b', 'c', 'd'], 'bez zmieniania oryginału');
});

test('Na pełny pasek nic już nie wejdzie, ale zdjąć można', () => {
  const full = Array.from({ length: MOST }, (_, i) => 'x' + i);
  assert.equal(toggle(full, 'nowy'), null);
  assert.equal(toggle(full, 'x3')[3], null);
});

test('Zapisany wybór wraca bez dźwięków, których już nie ma, i bez powtórek', () => {
  const list = all();
  const [a, b] = list.map(({ path }) => path);
  assert.deepEqual(remembered([a, null, 'nie ma.wav', b, a], list), [a, null, null, b]);
  assert.deepEqual(remembered([], list), [], 'pusty pasek to też wybór');
  for (const bad of [null, undefined, 'tekst', {}, ['nie ma.wav'], [1, 2]]) assert.equal(remembered(bad, list), null);
  assert.ok(remembered(list.map(({ path }) => path), list).length <= MOST);
});

// --- dźwięk i kształt -----------------------------------------------------------------------

test('Głośność: ciche chopy w górę, głośne w dół, a szczyt nigdy ponad 0,8', () => {
  assert.ok(gainOf(0.5, 0.89) < 0.5);
  assert.ok(gainOf(0.05, 0.2) > 2);
  for (const [rms, peak] of [[0.01, 0.9], [0.3, 0.89], [0.17, 0.8], [0.0001, 0.0002]]) {
    assert.ok(gainOf(rms, peak) * peak <= 0.8 + 1e-9, `${rms} ${peak}`);
    assert.ok(gainOf(rms, peak) <= 12);
  }
  assert.equal(gainOf(0, 0), 0, 'cisza zostaje ciszą');
});

test('Kształt chopa: zamknięta plama od 0 do 1, szersza tam, gdzie głośno', () => {
  const wave = Array.from({ length: 48 }, (_, i) => (i < 12 ? 100 : 10));
  const path = blob(wave);
  assert.match(path, /^M[\d.-]+ [\d.-]+(Q[\d.-]+ [\d.-]+ [\d.-]+ [\d.-]+)+Z$/);
  const points = [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]);
  assert.ok(points.every(([x, y]) => x >= 0 && x <= 1 && Math.abs(y) <= 1));
  const tall = (from, to) => Math.max(...points.filter(([x]) => x >= from && x <= to).map(([, y]) => Math.abs(y)));
  assert.ok(tall(0.05, 0.25) > 2 * tall(0.5, 0.9));
  assert.ok(blob([]).endsWith('Z'), 'bez fali zostaje cienka kreska');
});

test('Co brzmi w tej chwili: miejsce w dźwięku, także od tyłu, i nic po końcu', () => {
  const shots = [
    { key: 'a', t: 1, end: 2 },
    { key: 'b', t: 1.5, end: 2.5, back: true },
  ];
  assert.deepEqual(ringing(shots, 0.9), []);
  assert.deepEqual(ringing(shots, 1.25), [{ key: 'a', pos: 0.25, back: false }]);
  assert.deepEqual(ringing(shots, 1.75), [
    { key: 'a', pos: 0.75, back: false },
    { key: 'b', pos: 0.75, back: true },
  ]);
  assert.deepEqual(ringing(shots, 2.5), []);
});

test('Ucięty chop milknie od razu, a do tej chwili jest w tym samym miejscu, co bez ucinania', () => {
  const whole = { key: 'a', t: 1, end: 3 };
  assert.deepEqual(ringing([{ ...whole, cut: 1.5 }], 1.4), ringing([whole], 1.4));
  assert.deepEqual(ringing([{ ...whole, cut: 1.5 }], 1.6), []);
});

// --- klawisze ----------------------------------------------------------------------------------

const keysFor = (rows, cols = 5) => {
  const pads = Array.from({ length: rows }, () => Array(cols).fill({}));
  return withToolKeys(withEffectKeys(withLoopKeys(defaultKeys(pads, cols), pads, cols), EFFECTS));
};
const chopKeys = (keys) => Object.entries(keys).filter(([, action]) => action.startsWith('chop-'));

test('Osiem chopów dostaje wolne klawisze, a dotychczasowe zostają na swoim miejscu', () => {
  for (const rows of [2, 3, 4, 5]) {
    const before = keysFor(rows);
    const after = withChopKeys(before, 8);
    for (const [key, action] of Object.entries(before)) assert.equal(after[key], action);
    assert.equal(chopKeys(after).length, 8, rows + ' rzędów');
    assert.equal(after.U, 'chop-0');
    assert.equal(after.I, 'chop-1');
    assert.equal(after.O, 'chop-2');
  }
});

test('Przy sześciu rzędach chopy biorą tyle klawiszy, ile zostało', () => {
  const after = withChopKeys(keysFor(6), 8);
  assert.ok(chopKeys(after).length >= 2);
  assert.equal(new Set(Object.values(after)).size, Object.keys(after).length, 'jeden klawisz, jeden przycisk');
});

test('Własny klawisz chopa zostaje, a nowa pętla też jeszcze jakiś znajdzie', () => {
  const after = withChopKeys({ ...keysFor(5), U: 'chop-5' }, 8);
  assert.equal(after.U, 'chop-5');
  assert.equal(chopKeys(after).length, 8);
  assert.ok(freeKey(after, 1), 'klawisz dla nagranej pętli');
});

test('Każdy klawisz z domyślnych da się nacisnąć, także z Shiftem', () => {
  assert.equal(shortcut({ key: '\\', code: 'Backslash' }), '\\');
  assert.equal(shortcut({ key: '|', code: 'Backslash', shiftKey: true }), '\\');
  assert.equal(shortcut({ key: '`', code: 'Backquote' }), '`');
  for (const key of Object.keys(withChopKeys(keysFor(5), 8)))
    if (!'←↓↑→'.includes(key)) assert.equal(shortcut({ key, code: '' }), key);
});
