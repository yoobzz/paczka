// STAN ekranu Na skos: piosenki, ich rzędy i dwa miksy. Czytają go dźwięk, klawisze i ekran.

export const S = {
  grid: null, // piosenka, która daje tempo i tonację: { id, song, frames, rate }
  decks: [], // piosenki na ekranie, najwyżej dwie (makeDeck w skos-piosenki.js)
  rows: [], // rzędy obu po kolei; w rzędzie najpierw fragmenty, potem nagrane pętle
  mixes: [], // A i B: { picks, muted, locks, dna }
  side: 0,
  undo: [[], []],
  recording: null, // nagrywana pętla: { r, hits, start, phase }
  scene: null, // ekran w postaci, której potrzebuje rolka
};

export const state = () => S.mixes[S.side];
export const two = () => S.decks.length > 1;
export const deckAt = (r) => S.decks.find(({ from, rows }) => r < from + rows.length);
export const isLoop = (r, c) => c >= deckAt(r).count;
export function nameAt(r) {
  const { names, from } = deckAt(r);
  return names[r - from];
}
