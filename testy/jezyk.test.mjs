import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { english, lang, misses, tr } from '../web/jezyk.js';
import { EN, GENERAL } from '../web/jezyk-en.js';
import { EN_GRAJ } from '../web/jezyk-en-graj.js';
import { EFFECTS } from '../web/efekty-logika.js';
import { MODES } from '../web/auto-logika.js';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const ALL = { ...EN, ...EN_GRAJ, ...GENERAL };
const isTemplate = (key) => /\{\d\}|[$#@]\d/.test(key);

// Teksty, których nie ma w słowniku, trafiają do `misses`. Pusty wynik znaczy: wszystko przetłumaczone.
function missing(texts) {
  misses.clear();
  texts.forEach(english);
  return [...misses];
}

test('Bez przeglądarki teksty zostają po polsku', () => {
  assert.equal(lang, 'pl');
  assert.equal(tr('Losuj'), 'Losuj');
});

// --- słownik -----------------------------------------------------------------------

test('Słownik: każdy wpis ma tłumaczenie z tymi samymi miejscami na liczby i nazwy', () => {
  const slots = (text) => (text.match(/\{\d\}|[$#@]\d/g) ?? []).map((x) => x.replace(/[^\d]/g, '')).sort();
  for (const [pl, en] of Object.entries(ALL)) {
    assert.ok(en.trim(), 'puste tłumaczenie: ' + pl);
    assert.deepEqual(slots(en), slots(pl), pl);
  }
});

test('Słownik: ten sam polski tekst nie ma dwóch różnych tłumaczeń', () => {
  for (const pl of Object.keys(EN)) if (pl in EN_GRAJ) assert.equal(EN[pl], EN_GRAJ[pl], pl);
});

test('Tłumaczenie już przetłumaczonego tekstu niczego nie psuje', () => {
  for (const [pl, en] of Object.entries(ALL)) if (!isTemplate(pl)) assert.equal(english(english(pl)), en, pl);
});

// --- kompletność -------------------------------------------------------------------

const visible = (html) => html.replace(/<(style|script|svg)\b[\s\S]*?<\/\1>/g, '').replace(/<!--[\s\S]*?-->/g, '');
const clean = (text) => text.replace(/\s+/g, ' ').trim();

for (const page of ['index', 'skos', 'graj'])
  test('Wszystkie stałe teksty strony ' + page + ' mają tłumaczenie', () => {
    const html = visible(read(`web/${page}.html`));
    const texts = html.split(/<[^>]+>/).map(clean).filter(Boolean);
    const labels = [...html.matchAll(/\s(?:title|aria-label|placeholder|data-name|data-tip)="([^"]+)"/g)].map((m) => clean(m[1]));
    assert.ok(texts.length > 1);
    assert.deepEqual(missing([...texts, ...labels]), []);
  });

test('Nazwa i opis każdego efektu mają tłumaczenie', () => {
  assert.deepEqual(missing(EFFECTS.flatMap(({ name, tip }) => [name, tip, 'Trzymaj. ' + tip])), []);
  assert.notEqual(english('Od tyłu'), english('Wstecz'), 'efekt i poziom DNA muszą się różnić');
});

test('Każdy komunikat ekranu Na skos ma tłumaczenie', () => {
  const source = ['', '-ekran', '-klawisze', '-piosenki', '-dzwiek', '-nagranie', '-auto', '-petle', '-chopy'].map((name) => read(`web/skos${name}.js`)).join('\n');
  const said = [...source.matchAll(/(?:say|flash)\(\s*'([^']+)'(?:, true)?\)/g)].map((m) => m[1]);
  assert.ok(said.length > 10, 'znalezione komunikaty: ' + said.length);
  const tips = [...source.matchAll(/data-tip="([^"$]+)"/g)].map((m) => m[1]);
  assert.ok(tips.length > 3);
  // Każde zdanie i każda nazwa w kodzie ekranu. Początki sklejanych zdań sprawdza test niżej.
  const texts = [...source.matchAll(/'([A-ZĆŁŚŻŹ][^'\\\n]*)'/g)].map((m) => m[1]).filter((x) => /[ąćęłńóśźż]|[a-z] [a-z„]/.test(x) && !x.endsWith(' '));
  assert.ok(texts.length > 35, 'znalezione teksty: ' + texts.length);
  const labels = [...source.matchAll(/>([A-ZĆŁŚŻŹ][^<>$'"`]+)</g)].map((m) => m[1]);
  assert.ok(labels.includes('Pętla'));
  assert.deepEqual(missing([...said, ...tips, ...texts, ...labels]), []);
});

test('Style Auto i części utworu mają tłumaczenia', () => {
  const source = read('web/auto-logika.js');
  const parts = [...source.matchAll(/^ {2}\w+: \['([^']+)', '/gm)].map((m) => m[1]);
  assert.ok(parts.length > 15, 'znalezione części: ' + parts.length);
  const modes = MODES.flatMap(({ name, tip }) => [name, tip]);
  assert.deepEqual(missing([...modes, ...parts, ...parts.map((name) => 'potem ' + name)]), []);
});

test('Każdy krok samouczka ma tłumaczenie całego akapitu', () => {
  const source = read('web/graj-samouczek.js');
  const steps = [...source.matchAll(/say: (['`])(.+?)\1,\n/g)].map((m) => m[2].replace(/\$\{name\(\w\)\}/g, 'BAS'));
  assert.ok(steps.length > 12);
  assert.deepEqual(missing(steps), []);
  assert.match(english(steps[1]), /<b>pencil<\/b> on the <b>BASS<\/b>/);
});

test('Każdy błąd i każdy etap z serwera ma tłumaczenie', () => {
  const files = ['serwer.py', 'paczka/audio.py', 'paczka/pobierz.py', 'paczka/potok.py', 'paczka/skos.py'];
  const source = files.map(read).join('\n').replace(/"\n\s+"/g, ''); // tekst w dwóch linijkach
  const texts = [
    ...source.matchAll(/raise \w+\((?:\d+, )?f?"([^"]+)"/g),
    ...source.matchAll(/(?:Event\(|say\(|message(?:: str)? = |message=)f?"([^"]+)"/g),
    ...source.matchAll(/\n\s+"([A-Z][^"]+[.])"\)/g), // powody z yt-dlp
    ...source.matchAll(/SEP_STEPS[\s\S]*?\n\n/g),
  ].flatMap((m) => (m[1] ? [m[1]] : [...m[0].matchAll(/\("([^"]+)"/g)].map((x) => x[1])));
  assert.ok(texts.length > 30, 'znalezione teksty: ' + texts.length);
  assert.deepEqual(missing(texts.map((x) => x.replace(/\{[^}]+\}/g, 'X'))), []);
});

// --- wzory -------------------------------------------------------------------------

test('Teksty z liczbami, nazwami i tytułami', () => {
  const cases = {
    // Na skos
    'Bębny 0:12': 'Drums 0:12',
    'Bębny 0:12 · Gitara': 'Drums 0:12 · Guitar',
    'Wyłącz Gitara': 'Turn off Guitar',
    'Zagraj fragment od 1:04 · Lustro': 'Play everything from 1:04 · Lustro',
    'Usuń pętlę 2 · Wokal': 'Delete loop 2 · Vocals',
    'Bas · pętla 1 · klawisz 7.': 'Bass · loop 1 · key 7.',
    'Bas · nagrywam (3)': 'Bass · recording (3)',
    'Nagraj pętlę · Bębny': 'Record a loop · Drums',
    'Włącz Bębny · naciśnij klawisz': 'Turn on Drums · press a key',
    'Bas · wyłączono.': 'Bass · off.',
    'Wczytuję Moja piosenka × Druga…': 'Loading Moja piosenka × Druga…',
    '99 → 86 BPM · G#m · +2 półt.': '99 → 86 BPM · G#m · +2 st',
    'Moja piosenka × Druga — Na skos': 'Moja piosenka × Druga — Slant',
    'Nie udało się wczytać piosenki. Potrzebuję co najmniej dwóch pełnych taktów.':
      'Couldn’t load the song. I need at least two full bars.',
    'Zdejmij piosenkę · Druga': 'Remove song · Druga',
    'Wokal 0:54 · Druga': 'Vocals 0:54 · Druga',
    'Bębny · Stopa · z 0:12': 'Drums · Kick · at 0:12',
    'Bas · C#1 · z 1:04 · jest na pasku.': 'Bass · C#1 · at 1:04 · is on the strip.',
    'Zdejmij z paska · Wokal · Chop · z 0:26': 'Take off the strip · Vocals · Chop · at 0:26',
    // biblioteka
    '86 BPM · G#m · 131 próbek': '86 BPM · G#m · 131 samples',
    'jeszcze ok. 2:05': 'about 2:05 left',
    'bębny / hi-haty': 'drums / hi-hats',
    'Tnę: Vocals': 'Cutting: Vocals',
    'Wgrywam moje demo.m4a…': 'Uploading moje demo.m4a…',
    // GRAJ
    'Stopa 3': 'Kick 3',
    'Nuta H2 ↩': 'Note B2 ↩',
    'H2': 'B2',
    'Pętla 2 takty': 'Loop 2 bars',
    'Pętla 1 takt · kawałek 5': 'Loop 1 bar · slice 5',
    'Werbel (syntezator)': 'Snare (synthetic)',
    'ciemny · krótki · z 0:42': 'dark · short · at 0:42',
    'Stopa 3 · ciemny · z 0:42 (kliknij, żeby posłuchać)': 'Kick 3 · dark · at 0:42 (click to listen)',
    'bębny w: refren · klik: wyłącz': 'drums in: chorus · click: turn off',
    'nuty: bas w: drop': 'notes: bass in: drop',
    'przeskocz tu od następnego taktu (klawisz W)': 'jump here at the next bar (key W)',
    'ZWROTKA 2': 'VERSE 2',
    'część 1': 'section 1',
    '▾ hi-haty': '▾ hi-hats',
    '12 · 3 gra tutaj': '12 · 3 play here',
    'samouczek · krok 3 z 16': 'tutorial · step 3 of 16',
    'takt 2': 'bar 2',
    'wycisz ·': 'mute ·',
  };
  for (const [pl, en] of Object.entries(cases)) assert.equal(english(pl), en);
});

test('Tytułów i nieznanych tekstów nie rusza', () => {
  assert.equal(english('Lustro i golenie twarzy'), 'Lustro i golenie twarzy');
  assert.equal(english('Ciszej-czuc'), 'Ciszej-czuc');
  assert.equal(english('0:42'), '0:42');
});
