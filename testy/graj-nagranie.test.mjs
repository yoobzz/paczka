// GRAJ zapisuje „Ostatnie 30 s” tym samym magnetofonem co Na skos.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Tape, wavOf } from '../web/magnetofon.js';

test('GRAJ woła tylko to, co magnetofon naprawdę ma', () => {
  const code = readFileSync(new URL('../web/graj.js', import.meta.url), 'utf8');
  const tape = new Tape(10);
  const used = [...code.matchAll(/\brecorder\??\.(\w+)/g)].map(([, name]) => name);
  assert.ok(used.includes('take'));
  for (const name of used) assert.ok(name in tape, `Tape nie ma „${name}”`);
});

test('Ostatnie 30 s to gotowy plik WAV', async () => {
  const tape = new Tape(10);
  tape.push(new Float32Array(40).fill(0.5), 0);
  const wav = wavOf(tape.take());
  assert.equal(wav.size, 44 + 80);
  assert.equal(new TextDecoder().decode((await wav.arrayBuffer()).slice(0, 4)), 'RIFF');
});
