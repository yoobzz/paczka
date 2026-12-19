// Każda kolumna odpowiada temu samemu miejscu we wszystkich ścieżkach.
export function makeMix(rows, column = null) {
  const picks = rows.map((row, i) => {
    const target = column ?? Math.round((i * (row.length - 1)) / Math.max(1, rows.length - 1));
    return row[target] ? target : row.findIndex(Boolean);
  });
  return {
    picks,
    muted: rows.map((row) => column != null && !row[column]),
    locks: rows.map(() => false),
    dna: 0,
  };
}

export function selectColumn(mix, rows, col) {
  rows.forEach((row, i) => {
    if (mix.locks[i]) return;
    mix.muted[i] = !row[col];
    if (row[col]) mix.picks[i] = col;
  });
}

export function shuffle(mix, rows, random = Math.random) {
  rows.forEach((row, i) => {
    if (mix.locks[i] || mix.muted[i]) return;
    const options = row.map((_, c) => c).filter((c) => row[c] && c !== mix.picks[i]);
    if (options.length) mix.picks[i] = options[Math.floor(random() * options.length)];
  });
}

export function valid(mix, rows) {
  return (
    Number.isInteger(mix?.dna) &&
    mix.dna >= 0 &&
    mix.dna <= 4 &&
    [mix.picks, mix.locks, mix.muted].every((a) => Array.isArray(a) && a.length === rows.length) &&
    rows.every(
      (row, i) =>
        typeof mix.muted[i] === 'boolean' &&
        typeof mix.locks[i] === 'boolean' &&
        Number.isInteger(mix.picks[i]) &&
        !!row[mix.picks[i]],
    )
  );
}

// 16 ósemek w dwóch taktach. Te same cięcia dla lewego i prawego kanału.
// Wyższe poziomy przestawiają, odwracają i powtarzają coraz krótsze fragmenty.
export function mutate(input, level) {
  if (!level) return input;
  const patterns = [
    null,
    [0, 1, 2, 3, 4, 5, 4, 5, 8, 9, 10, 11, 12, 13, 12, 13],
    [0, 1, 6, 7, 4, 5, 2, 3, 8, 9, 14, 15, 12, 13, 10, 11],
    [0, 0, 6, 7, 4, 5, 3, 3, 8, 8, 10, 6, 12, 1, 15, 15],
    [0, 4, 4, 3, 10, 14, 1, 1, 8, 6, 5, 15, 2, 2, 7, 7],
  ];
  const out = new Float32Array(input.length);
  const at = (i) => Math.round((i * input.length) / 16);
  patterns[level].forEach((part, i) => {
    const size = at(i + 1) - at(i),
      start = at(i);
    const n = level === 4 && i % 2 ? Math.ceil(size / 2) : size;
    const reverse = level >= 3 && i % 3 === 1;
    const origin = at(part);
    for (let j = 0; j < size; j++) {
      const k = j % n;
      const pos = origin + (reverse ? n - k - 1 : k);
      out[start + j] = (input[pos] || 0) * Math.min(1, k / 60, (n - k - 1) / 80);
    }
  });
  return out;
}

// Pętla zapisuje momenty uderzeń w klatkach źródła, bez kopiowania WAV do localStorage.
export function validLoop(loop, row, count, frames) {
  return (
    Number.isInteger(loop?.phase) &&
    loop.phase >= 0 &&
    loop.phase < frames &&
    Array.isArray(loop.hits) &&
    loop.hits.length > 0 &&
    loop.hits.every(
      (hit, i) =>
        Array.isArray(hit) &&
        hit.length === 2 &&
        Number.isInteger(hit[0]) &&
        (i === 0 ? hit[0] === 0 : hit[0] > loop.hits[i - 1][0]) &&
        hit[0] < frames &&
        Number.isInteger(hit[1]) &&
        hit[1] >= 0 &&
        hit[1] < count &&
        !!row[hit[1]],
    )
  );
}

export function addHit(hits, at, col) {
  if (hits.length && hits.at(-1)[0] === at) hits.pop();
  hits.push([at, col]);
}

// Wstaw każdy atak w fazie, w której został zagrany, również przez granicę taktów.
export function renderLoop(loop, frames, source) {
  const out = new Float32Array(frames);
  loop.hits.forEach(([at, col], i) => {
    const samples = source(col);
    const length = (loop.hits[i + 1]?.[0] ?? frames) - at;
    for (let j = 0; j < length; j++) {
      const gain = Math.min(1, j / 64, (length - 1 - j) / 128);
      out[(loop.phase + at + j) % frames] = samples[j] * gain;
    }
  });
  return out;
}

export function assignKey(bindings, action, letter) {
  const next = { ...bindings };
  for (const [k, v] of Object.entries(next)) {
    if (v === action || k === letter) delete next[k];
  }
  if (letter) next[letter] = action;
  return next;
}

export function defaultKeys(rows, count) {
  const keys = {};
  const layout = ['12345', 'QWERT', 'ASDFG', 'ZXCVB', '67890', 'YUIOP'];
  rows.forEach((row, r) => {
    for (let c = 0; c < count; c++) if (row[c]) keys[layout[r][c]] = 'pad-' + r + '-' + c;
  });
  return keys;
}

// Shift zmienia np. „1” na „!”. Odczytaj wówczas klawisz bazowy.
const symbols = {
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Semicolon: ';',
  Comma: ',',
  Period: '.',
  Slash: '/',
};
const available = '67890YUIOPHJKLMN12345QWERTASDFGZXCVB' + Object.values(symbols).join('');
export function shortcut({ key, code, shiftKey }) {
  if (shiftKey && /^Digit[0-9]$/.test(code)) return code.at(-1);
  if (shiftKey && Object.hasOwn(symbols, code)) return symbols[code];
  const letter = key.toUpperCase();
  return letter.length === 1 && available.includes(letter) ? letter : null;
}

export function freeKey(keys, r, record = false) {
  const preferred = record ? '0PLM-='[r] : ['6789', 'YUIO', 'HJK', 'N', '-=', '[]'][r];
  return [...(preferred + available)].find((k) => !Object.hasOwn(keys, k));
}

// Przy wczytywaniu starszego miksu zachowaj własne przypisania.
export function withLoopKeys(keys, rows, count) {
  const next = { ...keys };
  function add(action, r, record) {
    if (Object.values(next).includes(action)) return;
    const k = freeKey(next, r, record);
    if (k) next[k] = action;
  }
  rows.forEach((_, r) => add('loop-' + r, r, true));
  rows.forEach((row, r) =>
    row.forEach((clip, c) => {
      if (c >= count && clip) add('pad-' + r + '-' + c, r, false);
    }),
  );
  return next;
}
