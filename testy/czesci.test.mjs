// Własne części utworu, nazwy, rozdzielanie i bramka na żywo, na wzorze zapisu „Skin”.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { secName, typesOf, eventsAt, totalSteps, locate, regenPart, randomPat, sectionSteps } from '../web/graj-utwor.js';
import { addOwnSection, renameType, splitSection, duplicateSection, moveSection, fixPats, twinsOf, cleanName } from '../web/graj-czesci.js';

const saved = JSON.parse(readFileSync(new URL('./dane/zapis-skin.json', import.meta.url))).song;
const freeze = (o) => { if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
const song = freeze(JSON.parse(JSON.stringify(saved)));

test('stary zapis: bez zmian po fixPats i gra w każdej części', () => {
  assert.equal(fixPats(song), song);
  for (let g = 0; g < totalSteps(song); g++) {
    const { si, ps } = locate(song, g);
    eventsAt(song, si, ps, true);
  }
  assert.equal(secName(song, 'zwrotka'), 'ZWROTKA');
});

test('nowa własna część: pusta, z nazwą, w każdym instrumencie', () => {
  const s = addOwnSection(song, 2, { name: '  drop  ' });
  assert.equal(s.sections.length, 7);
  const t = s.sections[3].type;
  assert.equal(secName(s, t), 'DROP');
  assert.ok(typesOf(s).includes(t));
  s.parts.forEach((p) => {
    assert.equal(p.pat[t].notes.length, 0);
    assert.equal(p.pat[t].hits.length, p.lanes.length);
  });
  assert.equal(song.sections.length, 6, 'oryginał nietknięty');
});

test('własna część jako kopia: te same nuty, ale osobne', () => {
  const s = addOwnSection(song, 5, { name: 'bridge', from: 'zwrotka' });
  const t = s.sections[6].type;
  assert.deepEqual(s.parts[2].pat[t], s.parts[2].pat.zwrotka);
  assert.deepEqual(s.sections[6].on, song.sections[1].on);
});

test('zmiana nazwy dotyczy rodzaju, pusta nazwa nic nie zmienia', () => {
  const s = renameType(song, 'refren', 'hook');
  assert.equal(secName(s, 'refren'), 'HOOK');
  assert.equal(renameType(song, 'refren', '   '), song);
  assert.equal(cleanName('a'.repeat(40)).length, 24);
});

test('rozdziel: jedna zwrotka dostaje własne nuty, druga bez zmian', () => {
  assert.equal(twinsOf(song, 1), 2);
  const s = splitSection(song, 3);
  const t = s.sections[3].type;
  assert.notEqual(t, 'zwrotka');
  assert.equal(secName(s, t), 'ZWROTKA 2');
  assert.equal(twinsOf(s, 1), 1);
  assert.deepEqual(s.parts[2].pat[t], song.parts[2].pat.zwrotka);
  // nuty własnej części można zmienić osobno
  const env = { lib: { drums: song.parts[0].lanes.map((l) => ({ ...l })) }, feat: {}, key: { minor: true, root: 3 } };
  const r = randomPat(s, env, 0, t, 5);
  assert.deepEqual(r.parts[0].pat.zwrotka, song.parts[0].pat.zwrotka);
});

test('kopia obok i przesuwanie', () => {
  const d = duplicateSection(song, 0);
  assert.equal(d.sections[1].type, 'intro');
  const m = moveSection(song, 0, 1);
  assert.equal(m.sections[0].type, 'zwrotka');
  assert.equal(moveSection(song, 0, -1), song);
});

test('„inne dźwięki” nie gubi własnych części', () => {
  const s = addOwnSection(song, 1, { name: 'drop', from: 'refren' });
  const t = s.sections[2].type;
  const env = { lib: { drums: song.parts[0].lanes.map((l) => ({ ...l })) }, feat: {}, key: { minor: true, root: 3 } };
  const r = regenPart(s, env, 0, 3);
  assert.ok(r.parts[0].pat[t], 'wzór własnej części jest');
  assert.equal(r.parts[0].pat[t].hits.length, r.parts[0].lanes.length);
});

test('eventsAt: all planuje też wyciszone, bez all nie', () => {
  const muted = { ...song, parts: song.parts.map((p, i) => (i === 3 ? { ...p, mute: true } : p)) };
  const ev = eventsAt(muted, 0, 0);
  const evAll = eventsAt(muted, 0, 0, true);
  assert.ok(!ev.some((e) => e.pi === 3));
  assert.ok(evAll.some((e) => e.pi === 3));
  assert.ok(evAll.some((e) => e.pi === 0), 'bębny wyłączone w intro też zaplanowane');
});

test('brak wzoru dla rodzaju nie wywraca grania', () => {
  const broken = { ...song, sections: [...song.sections, { type: 'w9', reps: 1, on: ['drums'], riser: false }] };
  const fixed = fixPats(broken);
  assert.ok(fixed.parts[0].pat.w9);
  assert.deepEqual(eventsAt(broken, 6, 0, true), []);
  assert.equal(sectionSteps(broken, broken.sections[6]), 32);
});
