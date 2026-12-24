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

// Włącz całe miejsce piosenki, której rzędy leżą od `from` do `to`.
export function selectColumn(mix, rows, col, from = 0, to = rows.length) {
  rows.forEach((row, i) => {
    if (i < from || i >= to || mix.locks[i]) return;
    mix.muted[i] = !row[col];
    if (row[col]) mix.picks[i] = col;
  });
}

// --- dwie piosenki ---------------------------------------------------------------------

const LISTS = ['picks', 'muted', 'locks'];

// Miks, w którym `n` rzędów od miejsca `from` ustąpiło rzędom `extra`: piosenka doszła, zmieniła się
// albo zeszła z ekranu. Reszta miksu zostaje bez zmian. `lost` to pętla, którą odda „Cofnij”.
export function exchange(mix, from, n, extra = null) {
  const next = { ...mix };
  for (const name of LISTS) next[name] = mix[name].toSpliced(from, n, ...(extra?.[name] ?? []));
  if (mix.lost && mix.lost.r >= from) {
    const r = mix.lost.r + next.picks.length - mix.picks.length;
    next.lost = mix.lost.r < from + n ? undefined : { ...mix.lost, r };
  }
  return next;
}

// Rzędy jednej piosenki. Tak zapisuje się każda z osobna.
export const portion = (mix, from, n) => ({
  ...mix,
  ...Object.fromEntries(LISTS.map((name) => [name, mix[name].slice(from, from + n)])),
});

// Każdy rząd gra tak samo głośno bez względu na to, ile ich jest, więc nowa piosenka nie ścisza
// starej. Do KNEE dźwięk przechodzi bez zmian, a głośniejszy zagina się łagodnie poniżej 1.
export const LEVEL = 0.4;
const KNEE = 0.8;
export function soften(x) {
  const over = Math.abs(x) - KNEE;
  return over <= 0 ? x : Math.sign(x) * (KNEE + (1 - KNEE) * Math.tanh(over / (1 - KNEE)));
}

// --- wspólne dla miksów ------------------------------------------------------------------

// Ekran otwiera się w ciszy. Wybrane pady zostają, żeby było co włączyć.
export const silence = (mix) => ({ ...mix, muted: mix.muted.map(() => true) });

// Co grało ostatnio w każdym miksie: do zapisu, bo ciche otwarcie nie może tego skasować.
export const remembered = (mixes, before) =>
  mixes.map(({ muted }, i) => {
    if (!muted.every(Boolean)) return muted;
    const old = before?.[i];
    return Array.isArray(old) && old.length === muted.length ? old : null;
  });

// `parts` to instrumenty rzędów. W ciszy zaczyna grać po jednym rzędzie na instrument,
// więc z dwóch piosenek nie zagrają naraz dwa basy ani dwa wokale.
export function shuffle(mix, rows, random = Math.random, parts = rows.map((_, r) => r)) {
  if (mix.muted.every(Boolean))
    for (const part of new Set(parts)) {
      const same = parts.map((_, r) => r).filter((r) => parts[r] === part && !mix.locks[r]);
      if (same.length) mix.muted[same[Math.floor(random() * same.length)]] = false;
    }
  rows.forEach((row, i) => {
    if (mix.locks[i] || mix.muted[i]) return;
    const options = row.map((_, c) => c).filter((c) => row[c] && c !== mix.picks[i]);
    if (options.length) mix.picks[i] = options[Math.floor(random() * options.length)];
  });
}

// Miks, w którym rząd grający usuniętą pętlę wraca do pierwszego fragmentu.
export const repair = (mix, rows) => ({
  ...mix,
  picks: mix.picks.map((c, r) => (rows[r][c] ? c : rows[r].findIndex(Boolean))),
});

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

// DNA: która ósemka gra na miejscu której. Dwa takty to 16 ósemek.
const CUTS = [
  null,
  [0, 1, 2, 3, 4, 5, 4, 5, 8, 9, 10, 11, 12, 13, 12, 13],
  [0, 1, 6, 7, 4, 5, 2, 3, 8, 9, 14, 15, 12, 13, 10, 11],
  [0, 0, 6, 7, 4, 5, 3, 3, 8, 8, 10, 6, 12, 1, 15, 15],
  [0, 4, 4, 3, 10, 14, 1, 1, 8, 6, 5, 15, 2, 2, 7, 7],
];
// Wyższe poziomy przestawiają, odwracają i powtarzają coraz krótsze fragmenty.
// `half`: ósemka gra dwa razy swoją pierwszą połowę, `reverse`: od tyłu.
export const cuts = (level) =>
  CUTS[level].map((part, i) => ({ part, half: level === 4 && i % 2 === 1, reverse: level >= 3 && i % 3 === 1 }));

// Te same cięcia dla lewego i prawego kanału.
export function mutate(input, level) {
  if (!level) return input;
  const out = new Float32Array(input.length);
  const at = (i) => Math.round((i * input.length) / 16);
  cuts(level).forEach(({ part, half, reverse }, i) => {
    const size = at(i + 1) - at(i),
      start = at(i);
    const n = half ? Math.ceil(size / 2) : size;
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
  Quote: "'",
};
const known = '67890YUIOPHJKLMN12345QWERTASDFGZXCVB' + Object.values(symbols).join('');
// Pętle dostają same litery, cyfry, minus i równa się. Reszta znaków należy do narzędzi.
const available = '67890YUIOPHJKLMN12345QWERTASDFGZXCVB-=';
const tools = { a: '[', b: ']', auto: ';', shuffle: "'" };
// Strzałki trzymają efekty, więc nowe pętle ich nie dostają.
const arrows = { ArrowLeft: '←', ArrowDown: '↓', ArrowUp: '↑', ArrowRight: '→' };
export const isArrow = (letter) => Object.values(arrows).includes(letter);
export function shortcut({ key, code, shiftKey }) {
  if (Object.hasOwn(arrows, key)) return arrows[key];
  if (isArrow(key)) return key;
  if (shiftKey && /^Digit[0-9]$/.test(code)) return code.at(-1);
  if (shiftKey && Object.hasOwn(symbols, code)) return symbols[code];
  const letter = key.toUpperCase();
  return letter.length === 1 && known.includes(letter) ? letter : null;
}

export function freeKey(keys, r, record = false) {
  const preferred = record ? '0PLM-='[r] : ['6789', 'YUIO', 'HJK', 'N', '-='][r];
  return [...((preferred ?? '') + available)].find((k) => !Object.hasOwn(keys, k));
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

// Dopisz stałe klawisze, o ile nie robią już czegoś innego.
function withKeys(keys, wanted) {
  const next = { ...keys };
  for (const [action, key] of wanted)
    if (!Object.hasOwn(next, key) && !Object.values(next).includes(action)) next[key] = action;
  return next;
}
// Efekty dostają strzałki, a miksy A i B, Auto i mieszanie znaki obok Entera.
export const withEffectKeys = (keys, effects) => withKeys(keys, effects.map(({ id, key }) => ['fx-' + id, key]));
export const withToolKeys = (keys) => withKeys(keys, Object.entries(tools));

// Które rzędy mają zagrać coś innego niż teraz. `liveRow` gra akurat na żywo do nagrywanej pętli.
export function voiceChanges(voices, mix, liveRow = null) {
  const changes = [];
  mix.picks.forEach((c, i) => {
    const id = mix.muted[i] ? null : c + '-' + mix.dna;
    if (i !== liveRow && id !== (voices[i]?.id ?? null)) changes.push({ i, id });
  });
  return changes;
}

// Frazy z gry na żywo. Każdy znak to jeden beat, kropka podtrzymuje miks.
// Wersaliki wracają do poprzedniego padu. + i - idą do sąsiedniego fragmentu.
const phrases = [
  'w...w...W...w...w.W.w...W...w...',
  'g...G...g...G...w.W.wwWwW.w.w...',
  'g.w.g.w.b.b.w.W.wwggb---d.g.w...',
  'ggw.g...wggb.d--d...d...bbd.d...',
  'wgw.bb++gwgwgwgwgwgwgwgwbbg.w...',
  'w...w...g.b.bbg.w.W.wWwWwWwWw...',
];
const instruments = { w: 'Wokal', g: 'Gitara', b: 'Bas', d: 'Bębny' };
const score = phrases.join('');
export const autoLength = score.length;

export function autoMove(step, names, rows, mix, memory, random = Math.random) {
  const symbol = score[step % autoLength];
  if (symbol === '.') return null;
  const direction = symbol === '-' ? -1 : symbol === '+' ? 1 : 0;
  const preferred = direction ? memory.row : names.indexOf(instruments[symbol.toLowerCase()]);
  const eligible = (r) =>
    r >= 0 &&
    r < rows.length &&
    !mix.locks[r] &&
    !mix.muted[r] &&
    !(memory.hold[r] > step) &&
    rows[r].filter(Boolean).length > 1;
  let r = preferred;
  if (!eligible(r)) {
    r = ['Wokal', 'Gitara', 'Klawisze', 'Inne', 'Bas', 'Bębny'].map((n) => names.indexOf(n)).find(eligible);
    if (r === undefined) return null;
  }
  const available = rows[r].map((_, c) => c).filter((c) => rows[r][c]);
  const current = mix.picks[r],
    previous = memory.previous[r];
  let c;
  if (direction)
    c = available[(available.indexOf(current) + direction + available.length) % available.length];
  else if (symbol === symbol.toUpperCase() && previous !== current && rows[r][previous]) c = previous;
  else {
    const options = available.filter((c) => c !== current);
    c = options[Math.floor(random() * options.length)];
  }
  memory.previous[r] = current;
  memory.row = r;
  return { r, c };
}
