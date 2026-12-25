// Płótno pod padami: czy wie, gdzie leżą rzędy, gdy zmienia się układ ekranu.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const watched = [];
globalThis.matchMedia = () => ({ matches: false });
globalThis.devicePixelRatio = 1;
globalThis.ResizeObserver = class {
  constructor(changed) {
    this.changed = changed;
  }
  observe(el) {
    watched.push({ el, changed: this.changed });
  }
};
const { Field } = await import('../web/pole.js');

const rect = (left, top, width, height) => ({ left, top, width, height });
const place = (at) => ({ at, getBoundingClientRect: () => at });

test('gdy karta z nagraniem ścieśni rzędy, klocki idą za padami', () => {
  const g = new Proxy({}, { get: () => () => {}, set: () => true });
  const canvas = { width: 0, height: 0, getContext: () => g };
  const box = place(rect(0, 0, 400, 300)); // pole razem z efektami i kartą, stale tej samej wysokości
  const rows = place(rect(0, 0, 400, 240));
  const key = { ...place(null), closest: () => null };
  key.getBoundingClientRect = () => rect(0, rows.at.height - 40, 80, 40);

  const field = new Field(canvas, box, () => {}, rows);
  field.draw = () => false;
  const pad = { key };
  field.rows = [{ pads: [pad] }];
  field.measure();
  assert.equal(pad.y, 200);

  rows.at = rect(0, 0, 400, 180);
  for (const { changed } of watched.filter(({ el }) => el === rows)) changed();
  assert.equal(pad.y, 140);
});
