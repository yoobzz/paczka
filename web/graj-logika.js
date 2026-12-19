// GRAJ: podstawy bez dźwięku i bez strony — nuty, tonacja, rodzaje dźwięków paczki.
// (testy: node --test testy/)

export const STEPS_BAR = 16;

const NOTE_IDX = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11, H: 11 };
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'H'];
const MOLL = [0, 2, 3, 5, 7, 8, 10];
const DUR = [0, 2, 4, 5, 7, 9, 11];

export const noteName = (m) => NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
export const notePc = (m) => NAMES[((m % 12) + 12) % 12];

// "..._Shot_03_A#1.wav" -> 34 (MIDI); bez nuty w nazwie -> null
export function noteFromName(path) {
  const base = path.split('/').pop().replace(/\.[^.]+$/, '');
  const m = base.match(/_([A-H])(#?)(-?\d)$/);
  if (!m) return null;
  return (+m[3] + 1) * 12 + NOTE_IDX[m[1]] + (m[2] ? 1 : 0);
}

export const barsFromName = (path) => +((path.match(/_(\d)bar_/) || [])[1] || 1);

// "A#m" -> { root: 10, minor: true }
export function packKey(str) {
  const m = (str || '').match(/^([A-H])([#b]?)(m?)$/);
  if (!m) return { root: 0, minor: true };
  const r = NOTE_IDX[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return { root: (r + 12) % 12, minor: !!m[3] };
}

export const scaleOf = (key) => (key.minor ? MOLL : DUR);
export const inKey = (midi, key) => scaleOf(key).includes((((midi - key.root) % 12) + 12) % 12);

// --- części i rodzaje dźwięków --------------------------------------------

export const PARTS = [
  { id: 'drums', name: 'BĘBNY', color: '#ff9a76' },
  { id: 'bass', name: 'BAS', color: '#6fcfff' },
  { id: 'vocals', name: 'WOKAL', color: '#b79cff' },
  { id: 'keys', name: 'KLAWISZE', color: '#5fe3b4' },
  { id: 'synth', name: 'SYNTH', color: '#ff8ad8' },
  { id: 'guitar', name: 'GITARA', color: '#f0d64f' },
];
export const partInfo = (id) => PARTS.find((p) => p.id === id);

const TOP_PART = { Drums: 'drums', Bass: 'bass', Vocals: 'vocals', Guitar: 'guitar', Keys: 'keys', 'Synths & Other': 'synth' };
export const partOf = (folder) => TOP_PART[folder.split('/')[0]] || null;

const CAT_RULES = [
  [/^Drums\/Kicks/, 'kick'], [/^Drums\/Snares/, 'snare'], [/^Drums\/Hi-Hats/, 'hat'],
  [/^Drums\/Cymbals/, 'cymbal'], [/^Drums\/Toms/, 'tom'], [/\/Loops$/, 'loop'],
  [/^Vocals\/Chops/, 'chop'], [/^Vocals\/Phrases/, 'phrase'],
];

// Rodzaj dźwięku: bęben (kick...), pętla, chop, fraza albo nuta instrumentu (shot).
export function catOf(folder) {
  for (const [re, c] of CAT_RULES) if (re.test(folder)) return c;
  return 'shot';
}

export const CAT_NAME = {
  kick: 'Stopa', snare: 'Werbel', hat: 'Hi-hat', cymbal: 'Talerz', tom: 'Tom',
  loop: 'Pętla', chop: 'Chop', phrase: 'Fraza', shot: 'Nuta', slice: 'Kawałek',
};
export const CAT_PLURAL = {
  kick: 'stopy', snare: 'werble', hat: 'hi-haty', cymbal: 'talerze', tom: 'tomy',
  loop: 'pętle', chop: 'chopy', phrase: 'frazy', shot: 'nuty', slice: 'kawałki',
};
export const DRUM_CATS = ['kick', 'snare', 'hat', 'cymbal', 'tom'];

// Melodię gra się tym, co ma wysokość: nutami instrumentów i chopami.
export const isPitched = (cat) => cat === 'shot' || cat === 'chop';

// Wszystkie dźwięki paczki pogrupowane po częściach (bez pełnych ścieżek).
export function library(files) {
  const lib = {};
  for (const f of files) {
    if (!f.path.endsWith('.wav')) continue;
    const part = partOf(f.folder);
    if (!part) continue;
    const cat = catOf(f.folder);
    (lib[part] = lib[part] || []).push({
      path: f.path, cat, bars: cat === 'loop' ? barsFromName(f.path) : 0, seconds: f.seconds || 0, at: f.at ?? null,
    });
  }
  return lib;
}

export const SYNTH_DRUMS = ['kick', 'snare', 'hat'].map((c) => ({ path: '#' + c, cat: c, bars: 0, seconds: 0.4, at: null, synth: true }));

// --- wysokość ----------------------------------------------------------------

// Wysokość, na której próbka brzmi „naturalnie” (bez przestrajania).
export function baseNote(path, key) {
  const n = noteFromName(path);
  if (n != null) return n;
  return 60 + (key.root > 6 ? key.root - 12 : key.root); // bez nuty: tonika obok C4
}

// Osiem stopni skali piosenki od toniki tuż pod próbką, przez oktawę.
export function ladder(base, key) {
  const tonic = base - ((((base - key.root) % 12) + 12) % 12);
  return [...scaleOf(key), 12].map((s) => tonic + s);
}

export const rateFor = (target, base) => Math.pow(2, (target - base) / 12);

// --- losowanie powtarzalne -----------------------------------------------------

export function rng32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];

export const fmtTime = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
