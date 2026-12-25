// Testy trybu Auto. Wszystkie piosenki są zmyślone tutaj, a mały odtwarzacz play() zastępuje ekran i pilnuje,
// żeby moduł nie wysyłał pustych akcji i nie ruszał cudzych rzędów.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Auto, MODES } from '../web/auto-logika.js';

const LOOP = 32;
const HOUR = 900; // pętli, przy 120 uderzeniach na minutę
const IDS = MODES.map(({ id }) => id);
const BAND = ['Drums', 'Bass', 'Guitar', 'Vocals', 'Keys'];
const steps = (count) => Array.from({ length: count }, (_, i) => i);

// Uderzenia na szesnastkach: każda kolumna ma inne, żeby pady dało się odróżnić.
const RHYTHM = {
  Drums: [[0, 4, 8, 12], [0, 3, 4, 8, 11, 12], [0, 2, 4, 6, 8, 10, 12, 14], [0, 4, 6, 8, 12, 14],
    [0, 4, 7, 8, 12, 15]],
  Bass: [[0, 8], [0, 6, 8, 14], [0, 3, 8, 11], [0, 4, 8, 12], [0, 10]],
  Vocals: [[0, 4, 6, 10], [0, 3, 6, 12], [2, 4, 8, 12], [0, 6, 8, 10], [0, 4, 8, 11]],
  other: [[0, 6, 12], [0, 3, 6, 12], [0, 4, 8, 12], [0, 6, 8, 14], [0, 3, 8, 11]],
};
// Akordy jednej tonacji: a, F, C, G. Pierwsze dwie kolumny piosenki grają to samo, dalsze są obrócone.
const CHORDS = [[9, 0, 4], [5, 9, 0], [0, 4, 7], [7, 11, 2]];
const TURN = [0, 0, 1, 0, 2];
const chroma = (chord) => steps(12).map((i) => (chord.includes(i) ? 1 : 0.1));

function clip(part, song, c) {
  const hits = (RHYTHM[part] ?? RHYTHM.other)[(c + song) % 5].flatMap((s) => [s, s + 16]);
  const near = (s) => Math.min(...hits.map((h) => (s - h + LOOP) % LOOP));
  return {
    at: 10 + c * (c < 2 ? 4 : 15),
    level: 0.95 - 0.08 * ((c * 2) % 5),
    env: steps(LOOP).map((s) => [1, 0.8, 0.5, 0.35][near(s)] ?? 0.2),
    hits: hits.map((s) => ({ at: s / LOOP, power: 0.8 })),
    notes: part === 'Drums' ? null : steps(4).map((q) => chroma(CHORDS[(q + TURN[c]) % 4])),
  };
}
const band = (parts = BAND, song = 0, columns = 5) => parts.map((part) => (
  { part, name: part, song, clips: steps(columns).map((c) => clip(part, song, c)) }));
const TWO_SONGS = [...band(), ...band(BAND, 1)];

function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    const t = Math.imul(a ^ (a >>> 15), 1 | a);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Gra moduł tak jak ekran. hands(n, stage) to ręce usera: może zmieniać stage przed każdą szesnastką.
function play({ tracks = band(), mode = 'numer', loops = 32, seed = 1, stage: preset = {}, hands = () => {} }) {
  const auto = new Auto({ tracks, mode, random: seeded(seed) });
  const stage = { tracks, picks: tracks.map(() => 0), muted: tracks.map(() => true),
    free: tracks.map(() => true), hand: false, ...preset };
  const fx = new Set();
  const log = [];
  for (let n = 0; n < loops * LOOP; n++) {
    hands(n, stage, auto);
    const actions = auto.step(n, { picks: [...stage.picks], muted: [...stage.muted], free: [...stage.free],
      open: stage.open && [...stage.open], hand: stage.hand });
    actions.forEach((action) => apply(action, stage, fx, n));
    log.push({ n, actions, fx: [...fx], view: auto.view,
      on: stage.tracks.map((_, r) => (stage.muted[r] ? null : stage.picks[r])) });
  }
  return log;
}
function apply({ r, c, off, fx: name, on }, stage, fx, n) {
  if (name) {
    assert.notEqual(fx.has(name), on, `krok ${n}: ${name} już jest w tym stanie`);
    return on ? fx.add(name) : fx.delete(name);
  }
  assert.ok(stage.free[r], `krok ${n}: ruszony cudzy rząd ${r}`);
  assert.ok(off ? !stage.muted[r] : stage.tracks[r].clips[c], `krok ${n}: rząd ${r} nie ma czego zagrać`);
  assert.ok(off || stage.muted[r] || stage.picks[r] !== c, `krok ${n}: rząd ${r} już gra pad ${c}`);
  stage.muted[r] = Boolean(off);
  if (!off) stage.picks[r] = c;
}

const sounding = (on) => on.filter((c) => c !== null).length;
const rowMoves = ({ actions }) => actions.filter((a) => a.r !== undefined);
const perLoop = (log, value) => log.reduce((sum, x) => sum + value(x), 0) / (log.length / LOOP);
const loopText = (log, k) => JSON.stringify(
  log.slice(k * LOOP, (k + 1) * LOOP).map(({ on, fx }) => [on, fx]));
// Najdłuższa cisza w szesnastkach poza taśmą, która ma prawo zatrzymać wszystko.
function longestSilence(log) {
  let [now, longest] = [0, 0];
  for (const { on, fx } of log) {
    now = sounding(on) || fx.includes('tape') ? 0 : now + 1;
    longest = Math.max(longest, now);
  }
  return longest;
}
const eachMode = (check) => IDS.forEach((mode) => check(mode));

test('są cztery tryby z krótkimi opisami', () => {
  assert.deepEqual(IDS, ['numer', 'impreza', 'siekanka', 'spokojnie']);
  MODES.forEach(({ name, tip }) => assert.ok(name && tip.length < 60, tip));
});

test('po starcie z ciszy coś gra już na pierwszej szesnastce', () => eachMode((mode) => {
  const [first] = play({ mode, loops: 1 });
  assert.ok(sounding(first.on) >= 1, mode);
}));

test('rzędy grające przy starcie zostają bez zmian przez całą pierwszą pętlę', () => eachMode((mode) => {
  const muted = [false, true, false, true, true];
  const log = play({ mode, loops: 3, stage: { picks: [2, 0, 2, 0, 0], muted } });
  log.slice(0, LOOP).forEach(({ actions, on }) => {
    assert.deepEqual(actions, []);
    assert.deepEqual(on, [2, null, 2, null, null]);
  });
  assert.ok(log.slice(LOOP).some(({ actions }) => actions.length), `${mode}: Auto w końcu przejmuje granie`);
}));

test('zablokowane i trzymane rzędy nie są nigdy ruszane', () => eachMode((mode) => {
  // Zakazu pilnuje apply(), a tutaj sprawdzamy, że wartości rzeczywiście się nie zmieniły.
  const log = play({ mode, stage: { picks: [0, 3, 0, 0, 0], muted: [true, false, true, true, true],
    free: [true, false, true, true, true] },
  hands: (n, stage) => {
    if (n === 200) Object.assign(stage, { free: [true, false, true, false, true] });
    if (n === 200) stage.picks[3] = 4;
    if (n === 200) stage.muted[3] = false;
    if (n === 500) stage.free[3] = true;
  } });
  log.forEach(({ on }) => assert.equal(on[1], 3));
  log.slice(200, 500).forEach(({ on }) => assert.equal(on[3], 4));
  assert.ok(log.slice(500).some(({ on }) => on[3] !== 4), `${mode}: oddany rząd wraca do gry`);
}));

test('gdy wszystko jest zablokowane, Auto nic nie robi', () => eachMode((mode) => {
  const log = play({ mode, stage: { free: BAND.map(() => false) } });
  assert.ok(log.every(({ actions }) => actions.length === 0), mode);
}));

test('z dwiema piosenkami gra naraz najwyżej jeden bas, jeden wokal i jedne bębny', () => eachMode((mode) => {
  const log = play({ mode, tracks: TWO_SONGS, loops: 128 });
  for (const part of ['Bass', 'Vocals', 'Drums']) {
    const rows = TWO_SONGS.flatMap((track, r) => (track.part === part ? [r] : []));
    const pairs = log.filter(({ on }) => rows.filter((r) => on[r] !== null).length > 1);
    assert.deepEqual(pairs.map(({ n }) => n), [], `${mode}: ${part}`);
  }
  const heard = (song) => log.slice(0, 16 * LOOP).some(({ on }) => (
    on.some((c, r) => c !== null && TWO_SONGS[r].song === song)));
  assert.ok(heard(0) && heard(1), `${mode}: w pierwszych 32 taktach słychać obie piosenki`);
}));

test('wokal wzięty przez usera od razu ucisza wokal drugiej piosenki', () => eachMode((mode) => {
  let taken = null;
  const log = play({ mode, tracks: TWO_SONGS, loops: 100, hands: (n, stage) => {
    if (taken !== null || stage.muted[8] || n % LOOP !== 10) return;
    taken = n;
    stage.free[3] = false;
    stage.muted[3] = false;
  } });
  assert.ok(taken !== null, `${mode}: druga piosenka zdążyła zaśpiewać`);
  log.slice(taken).forEach(({ n, on }) => assert.equal(on[8], null, `${mode} ${n}`));
}));

test('efekty wchodzą na ósemkach, puszczają na beatach i nie ma ich w pierwszych trzech taktach', () => {
  eachMode((mode) => {
    const log = play({ mode, loops: 200 });
    const presses = log.flatMap(({ n, actions }) => actions.filter((a) => a.fx).map((a) => ({ ...a, n })));
    presses.forEach(({ n, on, fx }) => assert.equal(n % (on ? 2 : 4), 0, `${mode} ${n} ${fx}`));
    assert.ok(presses.length > 0 && presses[0].n >= 48, mode);
    log.forEach(({ n, fx }) => assert.ok(fx.filter((x) => x !== 'lift').length <= 1, `${mode} ${n}: ${fx}`));
    const share = log.filter(({ fx }) => fx.length).length / log.length;
    assert.ok(share <= ({ siekanka: 0.25, spokojnie: 0.2 }[mode] ?? 0.15), `${mode}: ${share}`);
    assert.ok(new Set(presses.map(({ fx }) => fx)).size >= 2, `${mode}: efekty są różne`);
  });
});

test('efekt trwa tyle beatów, ile mu wolno', () => {
  const LIMITS = { stutter: [4, 16], back: [4, 16], tape: [4, 12], lift: [16, 64] };
  eachMode((mode) => {
    const since = {};
    play({ mode, tracks: TWO_SONGS, loops: 200 }).forEach(({ n, actions }) => actions.filter((a) => a.fx)
      .forEach(({ fx, on }) => {
        if (on) return Object.assign(since, { [fx]: n });
        const [least, most] = LIMITS[fx];
        return assert.ok(n - since[fx] >= least && n - since[fx] <= most, `${mode} ${n} ${fx}`);
      }));
  });
});

test('gdy user trzyma efekt, Auto nie zaczyna swojego', () => eachMode((mode) => {
  const log = play({ mode, stage: { hand: true }, loops: 64 });
  assert.ok(log.every(({ fx }) => fx.length === 0), mode);
}));

test('części mają 2, 4, 8 albo 16 pętli i zmieniają się na kresce', () => eachMode((mode) => {
  const log = play({ mode, loops: 100 });
  log.forEach(({ n, view }, i) => {
    assert.ok([2, 4, 8, 16].includes((view.to - view.from) / LOOP), `${mode}: ${view.name}`);
    assert.ok(view.from % LOOP === 0 && n >= view.from && n < view.to && view.next, `${mode} ${n}`);
    if (i && view.from !== log[i - 1].view.from) assert.equal(n % LOOP, 0);
  });
}));

test('duże zmiany wypadają na początku pętli', () => {
  eachMode((mode) => {
    const big = play({ mode, loops: 200 }).filter((x) => rowMoves(x).length >= 4);
    assert.ok(big.every(({ n }) => n % LOOP === 0), `${mode}: ${big.map(({ n }) => n % LOOP)}`);
  });
  const calm = play({ mode: 'spokojnie', loops: 200 }).filter((x) => rowMoves(x).length);
  const onLine = calm.filter(({ n }) => n % LOOP === 0).length / calm.length;
  assert.ok(onLine > 0.9, `Spokój zmienia na kresce: ${onLine}`);
});

test('w Siekance motyw wraca wewnątrz taktów, a jego końcówka się zmienia', () => {
  const log = play({ mode: 'siekanka', loops: 64 });
  const from = log.find(({ view }) => view.name === 'Motyw').n;
  const [first, second, third] = [0, 1, 2].map((k) => log.slice(from + k * LOOP, from + (k + 1) * LOOP)
    .map(({ on }) => JSON.stringify(on)));
  assert.deepEqual(third, first, 'pierwsza i trzecia pętla są takie same');
  assert.deepEqual(second.slice(0, 16), first.slice(0, 16), 'druga zaczyna się tak samo');
  assert.notDeepEqual(second, first, 'ale kończy inaczej');
  assert.deepEqual(first.slice(16), first.slice(0, 16), 'rytm taktu się powtarza');
  assert.ok(first.filter((x, s) => s && x !== first[s - 1]).length >= 6, 'motyw siedzi w środku taktu');
});

test('refren Numeru wraca z tymi samymi padami', () => {
  const log = play({ mode: 'numer', loops: 64 });
  const starts = log.filter(({ n, view }) => view.name === 'Refren' && view.from === n);
  assert.ok(starts.length >= 3);
  starts.forEach(({ on }) => assert.deepEqual(on, starts[0].on));
});

test('tryby różnią się liczbą zmian i gęstością', () => {
  const logs = Object.fromEntries(IDS.map((mode) => [mode, play({ mode, loops: 160 })]));
  const changes = (mode) => perLoop(logs[mode], (x) => rowMoves(x).length);
  const layers = (mode) => logs[mode].reduce((sum, { on }) => sum + sounding(on), 0) / logs[mode].length;
  assert.ok(changes('spokojnie') < 2, `Spokój: ${changes('spokojnie')}`);
  assert.ok(changes('numer') > 1.5 * changes('spokojnie'));
  assert.ok(changes('impreza') > 1.3 * changes('numer'));
  assert.ok(changes('siekanka') > 1.3 * changes('impreza'));
  assert.ok(layers('numer') > layers('spokojnie') + 0.7, 'Numer jest gęstszy od Spokoju');
});

test('jeden pad wystarcza, żeby grać', () => {
  ['Drums', 'Vocals', 'Guitar'].forEach((part) => eachMode((mode) => {
    const log = play({ mode, tracks: band([part], 0, 1), loops: 80 });
    assert.equal(sounding(log[0].on), 1, `${mode} ${part}`);
    assert.ok(longestSilence(log) <= 4, `${mode} ${part}: cisza ${longestSilence(log)}`);
  }));
});

test('bez bębnów i bez wokalu nie ma dziur', () => {
  const sets = [['Bass', 'Guitar', 'Vocals'], ['Guitar', 'Keys'], ['Drums', 'Bass'],
    ['Bass', 'Keys', 'Synths & Other']];
  sets.forEach((parts) => eachMode((mode) => {
    const log = play({ mode, tracks: band(parts), loops: 120 });
    assert.ok(longestSilence(log) <= 4, `${mode} ${parts}: cisza ${longestSilence(log)}`);
  }));
});

test('Spokój na dwóch rzędach nie trzyma tego samego składu dłużej niż pięć pętli', () => {
  const log = play({ mode: 'spokojnie', tracks: band(['Guitar', 'Keys']), loops: 200 });
  const lines = steps(200).map((k) => JSON.stringify(log[k * LOOP + 4].on));
  const still = steps(194).filter((k) => steps(6).every((i) => lines[k + i] === lines[k]));
  assert.deepEqual(still, []);
});

test('nagrane pętle bez opisu i pusta tablica nie psują grania', () => eachMode((mode) => {
  const loops = band(['Guitar', 'Vocals']).map((track) => ({ ...track,
    clips: [null, null, null, null, null, { at: 0, loop: true }] }));
  assert.ok(sounding(play({ mode, tracks: loops, loops: 40 })[0].on) >= 1, mode);
  assert.ok(play({ mode, tracks: [], loops: 4 }).every(({ actions }) => actions.length === 0), mode);
}));

// Które piosenki słychać w kolejnych pętlach, np. ['0', '01'].
const songsIn = (log, tracks) => steps(log.length / LOOP).map((k) => {
  const heard = log.slice(k * LOOP, (k + 1) * LOOP).flatMap(({ on }) => on.flatMap((c, r) => (c === null ? [] : [tracks[r].song])));
  return [...new Set(heard)].sort().join('');
});

test('dwie piosenki grają razem najpóźniej od trzeciej pętli i przez co najmniej połowę czasu', () => eachMode((mode) => {
  for (const seed of steps(6)) {
    const heard = songsIn(play({ tracks: TWO_SONGS, mode, loops: 48, seed }), TWO_SONGS);
    const both = heard.map((x) => x === '01');
    assert.ok(both.indexOf(true) >= 0 && both.indexOf(true) <= 2, `${mode}, ziarno ${seed}: ${heard.join(' ')}`);
    assert.ok(both.filter(Boolean).length >= 24, `${mode}, ziarno ${seed}: ${heard.join(' ')}`);
  }
}));

test('gdy tylko jedna piosenka ma bębny i wokal, druga gra pod nimi harmonię od początku', () => eachMode((mode) => {
  const small = band(['Guitar', 'Keys'], 0);
  for (const tracks of [[...small, ...band(BAND, 1)], [...band(BAND, 0), ...band(['Guitar', 'Keys'], 1)]]) {
    const heard = songsIn(play({ tracks, mode, loops: 12, seed: 3 }), tracks);
    assert.ok(heard.slice(0, 4).includes('01'), `${mode}: ${heard.join(' ')}`);
  }
}));

test('piosenka, której jeszcze nie wolno ruszać, nic nie zmienia, a po oddaniu plan układa się od nowa z obiema', () => eachMode((mode) => {
  const mine = TWO_SONGS.map(({ song }) => song === 0);
  const give = 9 * LOOP + 5;
  const log = play({ tracks: TWO_SONGS, mode, loops: 14, stage: { free: [...mine], open: [...mine] },
    hands: (n, stage) => n === give && Object.assign(stage, { free: mine.map(() => true), open: mine.map(() => true) }) });
  const alone = play({ mode, loops: 9 });
  assert.deepEqual(log.slice(0, 9 * LOOP).map((x) => x.on.slice(0, 5)), alone.map((x) => x.on), mode);
  const heard = songsIn(log, TWO_SONGS);
  assert.ok(heard.slice(0, 10).every((x) => x === '0'), `${mode}: ${heard.join(' ')}`);
  assert.ok(heard.slice(10, 13).includes('01'), `${mode}: ${heard.join(' ')}`);
  assert.equal(log[10 * LOOP].view.from, 10 * LOOP, mode + ': nowa część zaczyna się na kresce');
}));

test('rząd zajęty na chwilę nie przewraca planu', () => eachMode((mode) => {
  const busy = TWO_SONGS.map(({ song }) => song === 0);
  const hands = (n, stage) => {
    if (n === 5 * LOOP) stage.free = busy; // cała druga piosenka na dwa takty w rękach usera
    if (n === 6 * LOOP) stage.free = busy.map(() => true);
  };
  const names = (log) => log.map(({ view }) => view.name).join();
  const open = busy.map(() => true);
  assert.equal(names(play({ tracks: TWO_SONGS, mode, loops: 12, stage: { open }, hands })),
    names(play({ tracks: TWO_SONGS, mode, loops: 12, stage: { open } })), mode);
}));

test('piosenkę można dodać i zabrać w trakcie grania', () => eachMode((mode) => {
  const setBand = (stage, auto, tracks) => {
    const keep = (list, fill) => tracks.map((_, r) => (r < BAND.length ? list[r] : fill));
    Object.assign(stage, { tracks, picks: keep(stage.picks, 0), muted: keep(stage.muted, true),
      free: keep(stage.free, true) });
    auto.setTracks(tracks);
  };
  const log = play({ mode, loops: 160, hands: (n, stage, auto) => {
    if (n === 330) setBand(stage, auto, TWO_SONGS);
    if (n === 100 * LOOP + 7) setBand(stage, auto, band());
  } });
  assert.ok(log.some(({ on }) => sounding(on.slice(BAND.length))), `${mode}: nowa piosenka gra`);
  assert.ok(longestSilence(log) <= 4, `${mode}: cisza ${longestSilence(log)}`);
}));

test('gdy user wyłączy jedyny grający rząd, od razu wchodzi następny', () => eachMode((mode) => {
  const log = play({ mode, loops: 8, hands: (n, stage) => {
    if (n !== 10) return;
    stage.muted.forEach((muted, r) => { if (!muted) Object.assign(stage.free, { [r]: false }); });
    stage.muted = stage.muted.map(() => true);
  } });
  assert.ok(log.slice(10, 14).some(({ on }) => sounding(on)), `${mode}: następca w ciągu beatu`);
}));

test('godzina grania bez wyjątku i bez powtarzania w kółko tych samych 16 taktów', () => {
  const sets = { zespół: band(), 'dwa rzędy': band(['Guitar', 'Keys']),
    'bez bębnów': band(['Bass', 'Guitar', 'Vocals']) };
  Object.entries(sets).forEach(([name, tracks]) => eachMode((mode) => {
    const log = play({ mode, tracks, loops: HOUR });
    const texts = steps(HOUR).map((k) => loopText(log, k));
    const stuck = steps(HOUR - 16).find((k) => steps(8).every((i) => texts[k + i] === texts[k + 8 + i]));
    assert.equal(stuck, undefined, `${name}, ${mode}: te same takty od pętli ${stuck}`);
    assert.ok(longestSilence(log) <= 4, `${name}, ${mode}: cisza ${longestSilence(log)}`);
  }));
});

test('pierwszy efekt słychać najpóźniej przed ósmym taktem, bez względu na przebieg', () => {
  for (const mode of ['numer', 'impreza', 'siekanka']) {
    for (const value of [0, 0.3, 0.6, 0.95]) {
      const auto = new Auto({ tracks: band(), mode, random: () => value });
      const silent = { picks: BAND.map(() => 0), muted: BAND.map(() => true), free: BAND.map(() => true), hand: false };
      const first = steps(8 * 16).find((n) => auto.step(n, silent).some(({ fx, on }) => fx && on));
      assert.ok(first >= 48, `${mode} ${value}: ${first}`);
    }
  }
});

test('kolejne włączenia układają różne utwory', () => eachMode((mode) => {
  const start = (random) => {
    const auto = new Auto({ tracks: TWO_SONGS, mode, random });
    const silent = { picks: TWO_SONGS.map(() => 0), muted: TWO_SONGS.map(() => true), free: TWO_SONGS.map(() => true), hand: false };
    return JSON.stringify(steps(12 * LOOP).map((n) => auto.step(n, silent)));
  };
  assert.ok(new Set(steps(12).map((i) => start(seeded(i + 1)))).size >= 3, mode);
}));

test('grająca piosenka cała na kłódkach nie przewraca Auto, które układa plan z drugiej', () => eachMode((mode) => {
  const mine = TWO_SONGS.map(({ song }) => song === 0);
  for (const seed of steps(8)) {
    // Kłódki są na drugiej piosence, a ostatni grający rząd należy do niej.
    const log = play({ tracks: TWO_SONGS, mode, loops: 8, seed, stage: { free: [...mine], open: [...mine],
      picks: TWO_SONGS.map(() => seed % 5), muted: TWO_SONGS.map((_, r) => ![0, 9].includes(r)) } });
    assert.ok(log.every(({ on }) => on[9] === seed % 5), `${mode}: rząd na kłódce gra dalej`);
    assert.ok(log.slice(LOOP).some(({ actions }) => actions.length), `${mode}: Auto gra pierwszą piosenką`);
  }
}));

test('po wymianie piosenki na kłódkach plan nie szuka jej dawnych miejsc', () => eachMode((mode) => {
  const second = TWO_SONGS.map(({ song }) => song === 1);
  for (const seed of steps(12)) {
    play({ tracks: TWO_SONGS, mode, loops: 4, seed, hands: (n, stage, auto) => {
      if (n === LOOP + 5) Object.assign(stage, { free: [...second], open: [...second] });
      if (n !== LOOP + 9) return;
      // W nowej piosence nie ma już miejsca, w którym stara miała refren.
      const shorter = band().map((track) => ({ ...track, clips: track.clips.with(seed % 5, null) }));
      const tracks = [...shorter, ...band(BAND, 1)];
      Object.assign(stage, { tracks });
      auto.setTracks(tracks);
    } });
  }
}));

test('plan mówi, które rzędy grają w tej pętli, także te w przerwie motywu', () => {
  const auto = new Auto({ tracks: band(), mode: 'siekanka', random: seeded(1) });
  const stage = { tracks: band(), picks: BAND.map(() => 0), muted: BAND.map(() => true), free: BAND.map(() => true) };
  assert.equal(auto.planned, null, 'przed pierwszą szesnastką nie ma planu');
  const gaps = steps(32 * LOOP).filter((n) => {
    auto.step(n, { ...stage, picks: [...stage.picks], muted: [...stage.muted], hand: false })
      .forEach((action) => action.fx ?? apply(action, stage, new Set(), n));
    stage.muted.forEach((off, r) => assert.ok(off || auto.planned[r], `krok ${n}: gra rząd ${r} spoza planu`));
    return stage.muted.some((off, r) => off && auto.planned[r]);
  });
  assert.ok(gaps.length > 0, 'są przerwy');
  auto.setTracks(band());
  assert.equal(auto.planned, null, 'po zmianie rzędów plan powstaje od nowa');
});
