// Mózg trybu Auto. Najpierw układa formę z tabel, potem rozpisuje każdą pętlę na 32 szesnastki (numer padu
// albo cisza dla każdego rzędu), a step() wysyła tylko różnicę między tym zapisem a tym, co słychać.
export const MODES = [
  { id: 'numer', name: 'Numer', tip: 'Cały utwór: zwrotki, podbicia i wracający refren' },
  { id: 'impreza', name: 'Impreza', tip: 'Set DJ-a: równy bit, riff, cięcie basu i drop' },
  { id: 'siekanka', name: 'Siekanka', tip: 'Pady jak na MPC: motyw, powtórka, odpowiedź, rolka' },
  { id: 'spokojnie', name: 'Spokój', tip: 'Dwie, trzy warstwy, powolne zmiany, długie odloty' },
];
export const SOLO = ['Drums', 'Bass', 'Vocals']; // z dwóch piosenek gra naraz tylko jeden taki rząd
const LOOP = 32;
const QUIET = 0.3; // poniżej tej głośności cięcie jest niesłyszalne
const BLEED = 0.3; // pady cichsze w oryginale to głównie przesłuch z innych instrumentów
const FITS = 0.55; // zgodność dźwięków, od której dwa miejsca piosenki można na siebie nałożyć
const PAIR = [2.6, 8.5]; // tyle sekund mogą trwać dwa takty, więc o tyle dalej leży ciąg dalszy fragmentu

// Forma: limit efektów, gęstość motywów, części przebiegów (@ zmienia miejsce), steady: jeden refren.
// duets to przebiegi na dwie piosenki: bit z jednej pod głosem drugiej, a potem zamiana.
const FORMS = {
  numer: { fx: 0.14, hits: 5, steady: true, orders: [
    'intro verse build hook bridge build@A3 hook@A/G verse@A3 rise hook final outro',
    'intro verse@A2/G build hook verse@A3 build@A3 hook@A/G bridge rise hook final outro'], duets: [
    'intro@A2/A2/G verse@A2/A2/G build@A2/A2/G hook bridge@B/A build@B2/B2/A hook@A/G verse@B2/A3/A rise hook final@A/G outro@A/A/G',
    'intro@A2/A2/G verse@A2/G build hook verse@B2/B2/A build@B2/B2/A hook@A/G bridge@B/A rise hook final@A/G outro@A/A/G'] },
  impreza: { fx: 0.14, hits: 8, orders: ['warm vocal drop swapV swapB groove tension drop@G/A',
    'warm groove@A tension@A drop swapB swapV@B/A tension drop@G'], duets: [
    'warm@A2/A2/G vocal@A2/A2/G drop swapV swapB groove@B/A tension@B/A drop@G/A',
    'warm@A2/A2/G groove@A/G tension@A/G/G drop swapB swapV@B/A tension@B/B/A drop@G/A/A'] },
  siekanka: { fx: 0.22, hits: 10, orders: ['beat chop talk@A/B stack breath chop solo talk@B stack@B',
    'beat talk chop@B stack@B solo@A2 chop talk@B breath stack'], duets: [
    'beat@A/A/G chop@A/A/G talk@A/G stack@B/A breath@A2/G chop solo@B talk@B/A stack@B/A/A',
    'beat@A/A/G talk@A/G chop@B/A stack@B/B/A solo@A2 chop@A/G/G talk@B/A breath@B2/A stack'] },
  spokojnie: { fx: 0.17, hits: 4, orders: ['dawn voice ebb@B pulse wave voice@B', 'ebb wave@B pulse voice@B'],
    duets: ['dawn@A/G voice@A/G ebb@B/A pulse@A2/A2/G wave@B/A voice@B/A',
      'dawn@A2/G voice@B/A pulse@A2/A2/G ebb@B2/A wave@A3 voice@A/G'] },
};
// Część: [nazwa, miejsce[/miejsce wokalu[/miejsce bębnów]], efekty, plan, plan następnej wizyty...].
// Miejsca: A refren, A2 i A3 inne z tej piosenki, B z drugiej (albo dalsze z tej samej), G gość z drugiej,
// B2 inne miejsce drugiej.
// Plan: | dzieli pętle, *3 powtarza pętlę, + przenosi zespół do ciągu dalszego. Role: D bębny, B bas,
// H harmonia, C kolor, E dodatek, V głos, a mała litera gra motyw; dalej gesty. Efekty: "4 S1 L8S2" to jeden
// z nich na końcu czwartej pętli: litera to efekt, liczba to beaty, "-4" puszcza 4 beaty wcześniej.
const PARTS = {
  intro: ['Intro', 'A2', '2 S1 B1', 'H|DHC fill', 'HC|DBHC fill'],
  verse: ['Zwrotka', 'A2', '4 S1 B1', 'DBV|DBV+ fill|DBHC|DBHV+ mute:B28', 'DBV|DBHV+ fill|DBHC|DHV+ fill'],
  build: ['Podbicie', 'A2', '2 L8S2 S4 L4', 'DHC|hV!', 'DHV fill|DhV! mute:D28', 'HC|DhCV!'],
  hook: ['Refren', 'A', '4 B1 S1', 'DBHCV|DBHCV+ fill|DBHCEV|DBHCEV+ sign fill!'],
  bridge: ['Przerwa', 'B', '4 T2 B2', 'HC|HCV|HCV+|BHCV+', 'HV|HV+|BHV|HC+'],
  rise: ['Narastanie', 'A', '2 L16S4 L8S2 S4', 'DH|DhC+! mute:D28'],
  final: ['Finał', 'A', '4 T2 B2', 'dBHCEV|dBHCEV+|dBHCEV sign|dBHCEV+!'],
  outro: ['Wyjście', 'A', '2 L4', 'DBC|DB+ mute:DB28', 'DBH|BH+ fill'],
  warm: ['Rozgrzewka', 'A2', '2 S1 B1', 'D|DBH fill mute:B16', 'DB|DBH fill mute:B16'],
  vocal: ['Wokal', 'A2', '4 L8 S2 L4', 'DBV|DBV+ fill|DBHV|DHV+ mute:H16'],
  drop: ['Drop', 'A', '4 S1 B2 T1', 'DBHcV|DBHcV fill|DBHcEV+|DBHcEV+ fill! mute:B16'],
  swapV: ['Zmiana głosu', 'A/B', '4 S2 L8 T2', 'DBV|DBV+ fill|DBHV|DV+ mute:D28'],
  swapB: ['Zmiana basu', 'B/B/A', '4 B1 S1', 'DBH|DBH fill|DBHc+|DBHc+ fill! mute:B16'],
  groove: ['Groove', 'B', '4 S1 B1 B2', 'DBhV|DBhV fill|DBhV+|DBhV+ mute:B16'],
  tension: ['Napięcie', 'B', '2 L16S4 L8S2 L8 S4', 'DHV|DhV+! mute:D28', 'DH|hV+!'],
  beat: ['Bit', 'A', '2 S1 B1', 'd|dB!', 'dB|dB!'],
  chop: ['Motyw', 'A', '4 S1 B1 T1', 'DBh|DBh!|DBh|DBhC!', 'DBhV|DBhV!|DBhcV|DBhcV!'],
  talk: ['Rozmowa', 'A', '2 B1 S1, 4 S1 B1 T1', 'DBV*3 talk|DBV talk!'],
  stack: ['Siekanka', 'A', '2 B1-4S1 S1-4S1, 4 S4 T2 S2', 'dBhV|dBhV!|dBhv|dBhv!'],
  breath: ['Oddech', 'A2', '2 L8S2 L4 T2', 'HV|BHV+', 'CV|HV+'],
  solo: ['Solo', 'A3', '1 S1-4S1 B1-4S1, 2 S2 S4 T1', 'd|d!'],
  dawn: ['Świt', 'A', '', 'H|HC', 'HC|HC'],
  voice: ['Głos', 'A', '4 L8 L6, 8 L12 L8', 'HV*2|HV+*2|BHV*2|BHV+*2', 'H*2|HV+*2|BHV*2|CV+*2'],
  ebb: ['Odpływ', 'A2', '4 L12 L8 L4', 'H*2|HC+*2', 'CV*2|H+*2'],
  pulse: ['Puls', 'A2', '8 L16 L12 T2', 'DH*2|DHC*2|DBH+*2|DBH*2', 'H*2|DH+*2|DBH*2|BH+*2'],
  wave: ['Fala', 'A3', '', 'HB*2|HBC*2|HC+*2|H*2', 'HC*2|HB+*2|HBV*2|HV+*2'],
};
// Czego nie ma w piosence, zastępuje pierwszy obecny z listy (V tylko wtedy, gdy głosem jest instrument).
const STAND_IN = { D: 'CBVH', C: 'BV', B: 'V', H: 'CB' };
const PRESS = { S: 'stutter', B: 'back', T: 'tape', L: 'lift' };
// Rytmy uderzeń w jednym takcie: tresillo, kropkowany, clave, spóźniony i prostsze.
const RHYTHMS = [[0, 3, 6, 8, 11, 14], [0, 3, 6, 12], [0, 3, 6, 10, 12], [0, 4, 6, 12], [0, 4, 10, 12],
  [0, 3, 8, 11], [0, 4, 8, 14], [0, 6, 10, 12]];
const SWAPS = ['ab', 'aab', 'abb']; // kolejność padów w motywie: a domowy, b drugi
// Końcówki pętli: w tych miejscach dwa pady zmieniają się na przemian, w dużych już od połowy.
const FILLS = [[28], [26], [27], [24, 28], [24, 28, 30], [26, 28, 30], [24, 26, 28]];
const BIG_FILLS = [[24], [20], [20, 24, 28], [16, 20, 24], [22, 24, 28, 30]];
const range = (a, b) => Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);
const ALL = range(0, LOOP);
const NONE = ALL.map(() => -1);
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
const dict = (list, entry) => Object.fromEntries(list.map(entry));
const paint = (line, from, to, c) => (line ?? NONE).map((v, s) => (s >= from && s < to ? c : v));
const inside = (s, [from, to]) => s >= from && s < to;
const pickRoles = (roles, seats) => [...roles].map((key) => seats[key]).filter(Boolean);
// Najlepszy element listy razem z oceną; przy remisie wygrywa pierwszy.
const best = (list, score) => list.map((x) => ({ x, value: score(x) }))
  .reduce((top, one) => (one.value > top.value ? one : top), { x: undefined, value: -Infinity });
// Zgodność dźwięków, półtakt po półtakcie: 1 to samo, 0 nic wspólnego. Pad bez danych raczej pasuje.
function agree(a, b) {
  if (!a || !b) return FITS + 0.1;
  const flat = (v) => v.map((x) => x - mean(v));
  const dot = (x, y) => x.reduce((sum, v, i) => sum + v * y[i], 0);
  const alike = (x, y) => dot(x, y) / Math.sqrt(dot(x, x) * dot(y, y) || 1);
  return mean(a.map((half, q) => alike(flat(half), flat(b[q]))));
}
// Opis padu pod granie: uderzenia na każdej szesnastce i jakość (głośny w oryginale, nie w połowie pusty).
function describe({ at, env = NONE.map(() => 0.5), hits = [], level = 0.8, notes, loop }, place) {
  const near = (s) => hits.filter((hit) => Math.round(hit.at * LOOP) % LOOP === s);
  const on = ALL.map((s) => Math.max(0, ...near(s).map(({ power }) => 0.6 + 0.4 * power)));
  const quality = (level < BLEED ? 0.2 : 1) * level * (0.3 + 0.7 * Math.min(1, mean(env) / 0.4));
  return { ...place, at, env, on, quality, clear: level >= BLEED, notes, loop };
}
// Jak czysto brzmi zmiana x -> y na szesnastce s: wejście na uderzeniu albo w ciszy tego, co schodzi.
function cutScore(x, y, s) {
  if (x === y) return 1;
  const gone = !x || x.env[s % LOOP] < QUIET;
  if (y) return y.on[s % LOOP] || (!gone ? -0.6 : x || y.env[s % LOOP] < QUIET ? 0.75 : 0.35);
  return gone ? 1 : x.on[s % LOOP] ? 0.6 : 0.2;
}
const follows = (p, q) => p.song === q.song && q.at - p.at >= PAIR[0] && q.at - p.at <= PAIR[1];
// Co z czego da się złożyć: opisy padów, miejsca (kolumny) piosenek i ich pokrewieństwo dźwiękowe.
class Catalog {
  constructor(tracks) {
    this.rows = tracks.map(({ part, song, clips }, r) => {
      const place = { r, song, kind: SOLO.includes(part) ? part : 'Tonal' };
      const raw = clips.map((x, c) => x && describe(x, { ...place, c, id: `${song}/${c}` }));
      // Przesłuch gra tylko tam, gdzie instrument nie ma ani jednego porządnego padu.
      return { ...place, pads: raw.map((x) => x && { ...x, clear: x.clear || !raw.some((y) => y?.clear) }) };
    });
    // Od najmocniejszego: ten sam instrument prowadzi riff przez cały wieczór, a nie skacze z padu na pad.
    const power = ({ pads }) => mean(pads.filter(Boolean).map((pad) => pad.quality));
    this.ranked = [...this.rows].sort((a, b) => power(b) - power(a));
    const all = this.rows.flatMap((x) => x.pads.map((_, c) => this.#place(x.song, c))).filter(Boolean);
    const unique = Object.values(dict(all, (place) => [place.id, place]));
    this.places = unique.some((p) => !p.loop) ? unique.filter((p) => !p.loop) : unique;
  }
  #place(song, c) {
    const pads = this.rows.filter((x) => x.song === song && x.pads[c]?.clear).map((x) => x.pads[c]);
    const [played, sung] = [false, true].map((yes) => pads.filter((x) => (x.kind === 'Vocals') === yes));
    const tonal = played.filter((x) => x.notes);
    const sum = (q, i) => tonal.reduce((total, x) => total + x.notes[q][i] * x.quality, 0);
    const notes = tonal.length ? range(0, 4).map((q) => range(0, 12).map((i) => sum(q, i))) : null;
    const hook = Math.max(0, ...sung.map((x) => x.quality)) + mean(played.map((x) => x.quality));
    return pads.length && { ...pads[0], notes, hook, loop: pads.every((x) => x.loop) };
  }
  place(song, c) { return this.places.find((p) => p.song === song && p.c === c); }
  // Odpowiedź: ciąg dalszy, a gdy go nie wycięto albo jest zajęty, miejsce o najbliższej harmonii.
  sequel(place, barred = []) {
    const free = this.places.filter((p) => p.song === place.song && ![place.id, ...barred].includes(p.id));
    const { x, value } = best(free, (p) => agree(p.notes, place.notes) + (follows(place, p) ? 1 : 0));
    return value >= FITS ? x : place;
  }
  // Jedna kolumna pasuje z definicji, inne porównujemy całe, a z drugiej piosenki musi pasować sam pad.
  fit(pad, home) {
    if (pad.kind === 'Drums' || pad.id === home.id) return 1;
    const whole = pad.song === home.song && !pad.loop ? this.place(pad.song, pad.c) : pad;
    return agree(whole.notes, home.notes);
  }
  // Pad rzędu na dane miejsce. Pętla nagrana przez usera ma pierwszeństwo tam, gdzie gra refren albo drop.
  choose({ kind, pads }, home, barred) {
    const open = pads.filter((x) => x?.clear)
      .filter((x) => (kind === 'Vocals' ? !barred.includes(x.id) : this.fit(x, home) >= FITS));
    return best(open, (x) => this.fit(x, home) + (x.id === home.id ? 0.25 : 0)
      + (x.loop && home.key === 'A' ? 0.8 : 0) + 0.6 * Math.min(x.quality, 0.7)).x;
  }
  // Obsadza role: miejsce harmonii, wokalu i bębnów może być różne. rows to rzędy, które wolno ruszać.
  cast([home, voice, beat], rows, taken, barred) {
    const seats = (kind, place) => rows.filter((row) => row.kind === kind)
      .sort((a, b) => (b.song === place.song) - (a.song === place.song))
      .map((row) => this.choose(row, place, barred)).filter(Boolean);
    const [[D], [B], near] = [seats('Drums', beat), seats('Bass', home), seats('Tonal', home)];
    // Harmonię gra piosenka tego miejsca, a kolor do niej ta druga, o ile pasuje.
    const guest = near.find((x) => x.song !== home.song);
    const tonal = guest ? [...new Set([near[0], guest, ...near])] : near;
    // Gdy nie ma kto śpiewać, prowadzi najbardziej ruchliwy instrument.
    const spare = tonal.length > 1 && !taken.includes('Vocals') ? tonal : [];
    const V = seats('Vocals', voice)[0] ?? best(spare, (x) => x.on.filter(Boolean).length).x;
    // Gdy nikt nie pasuje do tego miejsca, lepszy jakikolwiek wolny pad niż cisza.
    const lone = D ?? B ?? V ? undefined : rows.flatMap((x) => x.pads).find((x) => x?.clear);
    const [H = lone, C, E] = tonal.filter((x) => x !== V);
    return { D, B, V, H, C, E };
  }
  // Ocena wzoru w rzędzie r: czyste wejścia, słyszalność, mocne raz i tyle uderzeń, ile chce tryb.
  rate(line, r, density) {
    const { pads } = this.rows[r];
    const cuts = ALL.filter((s) => line[s] !== line[(s + 31) % LOOP]);
    const hits = cuts.filter((s) => line[s] >= 0);
    const clean = (list) => mean(list.map((s) => cutScore(pads[line[(s + 31) % LOOP]], pads[line[s]], s)));
    const heard = mean(line.flatMap((c, s) => (c >= 0 ? [pads[c].env[s]] : []))) + (line[0] >= 0 ? 0.4 : 0);
    return clean(hits) + 0.2 * clean(cuts) + 0.5 * heard - 0.08 * Math.abs(hits.length - density);
  }
  // Inne pady tego rzędu, którymi można tu siekać bez zgrzytu i które naprawdę brzmią inaczej.
  partners(own, home) {
    const differs = (x, s) => Math.abs(x.env[s] - own.env[s]) + (!x.on[s] !== !own.on[s] ? 0.5 : 0);
    const contrast = (x) => mean(ALL.map((s) => differs(x, s)));
    return this.rows[own.r].pads.filter((x) => x?.clear && x.c !== own.c && contrast(x) > 0.15
      && (x.kind === 'Vocals' || this.fit(x, home) >= FITS)).sort((x, y) => contrast(y) - contrast(x));
  }
}
// Rytm taktu zagrany dwa razy: a to pad domowy, b drugi, a length ucina dźwięk jak palec zdjęty z pada.
const spell = (cuts, letters, seat, other, length) => ALL.map((s) => {
  const i = cuts.filter((x) => x <= s % 16).length - 1;
  if (s % 16 - cuts[i] >= length) return -1;
  return letters[i % letters.length] === 'a' ? seat.c : other.c;
});
// Gest dostaje scenę (siatka, obsada, miejsce) i zwraca tylko te rzędy, które zmienia.
const GESTURES = {
  // Przejście na innym padzie bębnów, z wykrzyknikiem dłuższe. Bez bębnów rwie się instrument.
  fill({ grid, seats, home, auto }, { bang }) {
    const seat = pickRoles('DHV', seats).find((x) => x.kind !== 'Vocals');
    if (!seat || grid[seat.r][31] !== seat.c) return {};
    const others = seat === seats.D ? auto.catalog.partners(seat, home).map((x) => x.c) : undefined;
    return { [seat.r]: auto.ending(grid[seat.r], seat, bang ? BIG_FILLS : FILLS, others) };
  },
  // Role milkną do końca pętli: bas przed dropem albo wszyscy na ostatni beat, tam gdzie jest najciszej.
  mute({ grid, seats, zones }, { roles, at }) {
    const steps = at < 28 ? [at, at - 1, at - 2] : zones.length ? [] : [28, 29, 30];
    const from = (seat) => best(steps, (s) => cutScore(seat, null, s) - Math.abs(s - at) * 0.2).x ?? LOOP;
    return dict(pickRoles(roles, seats), (seat) => [seat.r, paint(grid[seat.r], from(seat), LOOP, -1)]);
  },
  // Rozmowa: głos i wolny instrument (albo drugi pad grającego) na zmianę, na końcu frazy dwa razy szybciej.
  talk(scene, { bang }) {
    const { seats, seats: { V: voice }, all, home, auto } = scene;
    const idle = pickRoles('CEH', all).find((x) => Object.values(seats).every((seat) => seat.r !== x.r));
    const reply = idle ?? (seats.H && auto.catalog.partners(seats.H, home)[0]);
    if (!voice || !reply) return GESTURES.motif(scene, { roles: 'V', bang });
    const turn = (near) => best(range(0, 4).map((i) => near - i), (s) => cutScore(voice, null, s)
      + cutScore(null, reply, s) - (near - s) * 0.12).x;
    const turns = bang ? [[turn(8), 16], [turn(24), LOOP]] : [[turn(16), LOOP]];
    const answers = ALL.map((s) => turns.some((span) => inside(s, span)));
    const line = auto.motif([reply], home)[reply.r].map((c, s) => (answers[s] ? c : -1));
    // Pojedyncza szesnastka między dwiema ciszami brzmi jak trzask, a nie jak nuta.
    const tidy = line.map((c, s) => (line[s - 1] >= 0 || line[s + 1] >= 0 ? c : -1));
    return { [voice.r]: answers.map((x) => (x ? -1 : voice.c)), [reply.r]: tidy };
  },
  // Motyw: jeden rytm dla wskazanych rzędów. Z wykrzyknikiem ma gęstszą końcówkę.
  motif({ seats, home, auto }, { roles, bang }) {
    const asked = pickRoles(roles, seats);
    const group = asked.length ? asked : pickRoles('HBVCED', seats).slice(0, 1);
    const lines = group.length ? auto.motif(group, home) : {};
    return bang ? dict(group, (x) => [x.r, auto.ending(lines[x.r], x, [...FILLS, ...BIG_FILLS])]) : lines;
  },
  // Podpis refrenu: głos wystukany w pierwszym takcie zawsze tym samym rytmem, a potem puszczony.
  sign({ seats: { V: voice }, auto }) {
    if (!voice) return {};
    const stamps = RHYTHMS.map((cuts) => paint(spell(cuts, 'a', voice, voice, 3), 16, LOOP, voice.c));
    return { [voice.r]: best(stamps, (line) => auto.catalog.rate(line, voice.r, 4)).x };
  },
};
// Zapis pętli na obsadę i gesty. Głos ma w motywie swój rytm, reszta małych liter gra jeden wspólny.
const parse = (plan) => plan.split('|').flatMap((text) => {
  const [, cast, plus, bang, times, rest] = text.match(/^(\w+)(\+?)(!?)\*?(\d?)(.*)$/);
  const motifs = [/[^a-uw-z]/g, /[^v]/g].map((not) => cast.replace(not, '').toUpperCase()).filter(Boolean);
  const moves = [...motifs.map((roles) => ({ name: 'motif', roles, bang })), ...rest.split(' ').slice(1)
    .map((move) => move.match(/^(?<name>[a-z]+):?(?<roles>[A-Z]*)(?<at>\d*)(?<bang>!?)$/).groups)];
  return Array(Number(times || 1)).fill({ roles: cast.toUpperCase(), onward: plus, moves });
});
// Zapis efektu na naciśnięcia: ile szesnastek przed końcem frazy zacząć i ile przed nim puścić.
const presses = (name) => [...name.matchAll(/([SBTL])(\d+)(?:-(\d+))?/g)].map(([, key, beats, early = 0]) => (
  { fx: PRESS[key], before: 4 * (Number(beats) + Number(early)), release: 4 * early }));
// Wykonawca: raz na pętlę pisze partyturę, a co szesnastkę odgrywa różnicę.
export class Auto {
  constructor({ tracks, mode, random = () => 0.5 }) {
    const form = FORMS[mode] ?? FORMS.numer;
    // Każde włączenie to inny przebieg. Los nie decyduje tylko o tym, kiedy coś się zmienia.
    const cycle = Math.floor(random() * form.orders.length);
    Object.assign(this, { form, random, n: 0, cycle, spent: 0, still: 0 });
    Object.assign(this, { queue: [], held: [], shapes: [], songs: [], used: {}, visits: {}, lastFx: {} });
    this.setTracks(tracks);
  }
  // Numery rzędów mogły się przesunąć, więc stary plan przestaje obowiązywać, ale część gra dalej u siebie.
  setTracks(tracks) {
    Object.assign(this, { catalog: new Catalog(tracks), grid: null, mine: [] });
    const parts = this.catalog.places.length ? this.queue : [];
    this.queue = parts.map((part) => ({ ...part, homes: this.#homes(part.homes) }));
  }
  get view() {
    const [{ name, from, to } = { name: 'Cisza', from: this.n, to: this.n + 1 }, next] = this.queue;
    return { name, from, to, next: next?.name ?? '' };
  }
  // Rzędy, które mają coś do zagrania w tej pętli, choćby teraz milkły w motywie. Bez planu: null.
  get planned() {
    return this.grid && this.catalog.rows.map(({ r }) => !!this.grid[r]?.some((c) => c >= 0));
  }
  step(n, now) {
    // Gdy user zabierze albo odda rząd i zrobi się cisza, nie czekamy z nowym planem do kreski.
    Object.assign(this, { n, lost: this.lost || now.free.some((free, r) => free !== !!this.mine[r]) });
    const due = this.held.filter((x) => x.until <= n).map(({ fx }) => ({ fx, on: false }));
    this.held = this.held.filter((x) => x.until > n);
    if (!this.catalog.places.length) return due;
    this.#advance(n, now);
    if (n % LOOP === 0 || ((this.lost || !this.grid) && now.muted.every(Boolean))) this.#write(n, now);
    this.mine = this.mine.map((mine, r) => mine && now.free[r]);
    const start = now.hand || !now.free.includes(true) ? [] : this.queue[0].fx.filter((x) => x.from === n);
    this.held = [...this.held, ...start];
    return [...due, ...this.#moves(n % LOOP, now), ...start.map(({ fx }) => ({ fx, on: true }))];
  }
  // Różnica między planem a tym, co słychać. Najpierw wyłączenia, żeby dwa basy nigdy się nie spotkały.
  #moves(s, now) {
    const { rows } = this.catalog;
    const plan = rows.map(({ r }) => (this.mine[r] && this.grid ? this.grid[r]?.[s] ?? -1 : undefined));
    // Rząd trzymany przez usera wygrywa ze swoim odpowiednikiem w planie.
    const alien = rows.filter(({ r }) => plan[r] === undefined && !now.muted[r])
      .sort((a, b) => now.free[a.r] - now.free[b.r]);
    const boss = ({ r, kind }) => (kind === 'Tonal' ? r : alien.find((x) => x.kind === kind)?.r) ?? r;
    const wish = rows.map((x) => (now.free[x.r] && boss(x) !== x.r ? -1 : plan[x.r]));
    const off = rows.filter(({ r }) => wish[r] === -1 && !now.muted[r]).map(({ r }) => ({ r, off: true }));
    const changed = ({ r }) => wish[r] >= 0 && (now.muted[r] || now.picks[r] !== wish[r]);
    return [...off, ...rows.filter(changed).map(({ r }) => ({ r, c: wish[r] }))];
  }
  // Doszła albo odpadła cała piosenka: ta część kończy się z pętlą, a po niej, już bez wstępu, idzie nowy plan.
  #meet(n, now) {
    const open = now.open ?? now.free;
    const songs = [...new Set(this.catalog.rows.filter(({ r }) => open[r]).map((x) => x.song))];
    if (!songs.length || songs.join() === this.songs.join()) return;
    this.songs = songs;
    const [part] = this.queue;
    if (!part) return;
    const to = Math.min(part.to, Math.ceil(n / LOOP) * LOOP);
    const [intro, ...rest] = this.#round(to, null);
    const skip = intro.to - intro.from;
    this.queue = [{ ...part, to }, ...rest.map((x) => ({ ...x, from: x.from - skip, to: x.to - skip }))];
  }
  #advance(n, now) {
    this.#meet(n, now);
    if (this.queue.length && n < this.queue[0].to) return;
    const start = this.queue.at(-1)?.to ?? n - (n % LOOP);
    const rest = this.queue.slice(1);
    const [first, ...others] = rest.length < 2 ? [...rest, ...this.#round(start, n ? null : now)] : rest;
    this.queue = [{ ...first, fx: this.#effects(first) }, ...others];
  }
  #round(start, now) {
    const orders = this.form[this.songs.length > 1 ? 'duets' : 'orders'];
    const parts = orders[this.cycle % orders.length].split(' ').map((entry) => {
      const [key, place] = entry.split('@');
      const [name, where, ends, ...plans] = PARTS[key];
      this.visits[key] = (this.visits[key] ?? -1) + 1;
      const loops = parse(plans[this.visits[key] % plans.length]);
      return { name, where: (place ?? where).split('/'), ends, loops };
    });
    // Gdy coś już gra, zaczynamy z miejsca, z którego pochodzi grający instrument.
    const heard = this.catalog.rows.map(({ r, song }) => now && !now.muted[r]
      && this.catalog.place(song, now.picks[r])).findLast(Boolean);
    const homes = this.#homes(heard ? { [parts[0].where[0]]: heard } : {});
    this.cycle++;
    return parts.reduce((list, part) => {
      const from = list.at(-1)?.to ?? start;
      return [...list, { ...part, homes, from, to: from + part.loops.length * LOOP }];
    }, []);
  }
  // Miejsca przebiegu: refren to najmocniejszy moment, reszta go omija. Po zmianie rzędów zostają te z old.
  #homes(old) {
    const { catalog, form: { steady }, used } = this;
    const open = catalog.places.filter((p) => this.songs.includes(p.song));
    const places = open.length ? open : catalog.places;
    const songs = [...new Set(places.map((p) => p.song))];
    // Piosenka cała na kłódkach może dalej grać, ale planu z jej miejsc nie ułożymy.
    const kept = (key) => (songs.includes(old[key]?.song) ? catalog.place(old[key].song, old[key].c) : undefined);
    // Gość wnosi bit i głos, więc gospodarzem jest ta piosenka, której gość ma co dać.
    const gives = (id) => catalog.rows.some((x) => x.song === id && ['Drums', 'Vocals'].includes(x.kind));
    const hosts = songs.filter((id) => songs.some((x) => x !== id && gives(x)));
    const turn = hosts.length ? hosts : songs;
    const song = (kept('A') ?? kept('A2'))?.song ?? turn[this.cycle % turn.length];
    const worn = (p) => 0.3 * (used[p.id] ??= this.random());
    const peak = (p) => p.hook + (places.some((q) => follows(p, q)) ? 0.25 : 0) - worn(p);
    const top = (of, score) => best(places.filter((p) => p.song === of), score).x;
    const A = kept('A') ?? top(song, (p) => peak(p) + (steady ? worn(p) : 0));
    const hook = [A, catalog.sequel(A)];
    const near = (p) => hook.some((x) => p.id === x.id || Math.abs(p.at - x.at) < PAIR[0]);
    const rest = places.filter((p) => p.song === song)
      .sort((p, q) => near(p) - near(q) || q.hook - worn(q) - p.hook + worn(p));
    const other = songs.find((x) => x !== song);
    const G = top(other, peak);
    const B2 = top(other, (p) => peak(p) - (p.id === G?.id || Math.abs(p.at - G?.at) < PAIR[0] ? 2 : 0));
    const wanted = { A, A2: kept('A2') ?? rest[0], A3: kept('A3') ?? rest[1 % rest.length],
      B: G ?? kept('B') ?? rest[2 % rest.length], G, B2 };
    const homes = dict(Object.entries(wanted).filter(([, place]) => place), ([key, place]) => {
      used[place.id] = (used[place.id] ?? 0) + (key === 'A' ? 1 : 0.6);
      const onward = catalog.sequel(place, key === 'A' ? [] : hook.map((x) => x.id));
      return [key, { ...place, key, onward: { ...onward, key } }];
    });
    return { ...homes, memory: new Map() };
  }
  // Efekt dostaje tylko koniec frazy, w granicach budżetu, i to ten, którego najdawniej nie było.
  #effects({ from, ends }) {
    return ends.split(', ').filter(Boolean).flatMap((text) => {
      const [loop, ...names] = text.split(' ');
      const end = from + loop * LOOP;
      const cost = (name) => new Set(presses(name).flatMap((p) => range(p.release, p.before))).size;
      const open = names.filter((x) => this.spent + cost(x) <= this.form.fx * end);
      const { x: name } = best(open, (x) => -(this.lastFx[x] ??= -this.random()));
      if (!name) return [];
      this.spent += cost(name);
      this.lastFx[name] = end;
      return presses(name).map((p) => ({ fx: p.fx, from: end - p.before, until: end - p.release }));
    });
  }
  // Kto gra w tej pętli: seats to role z planu, all to cała dostępna obsada.
  #scene({ where, homes }, { roles, onward }, now) {
    const { catalog, form } = this;
    const outside = catalog.rows.filter(({ r }) => !now.free[r] && !now.muted[r]);
    const taken = outside.map((x) => x.kind).filter((kind) => kind !== 'Tonal');
    const rows = catalog.ranked.filter(({ r, kind }) => now.free[r] && !taken.includes(kind));
    const [own, voice = own, beat = own] = where.map((key) => homes[key] ?? homes[where[0]] ?? homes.A);
    // Odpowiedź przenosi harmonię i głos, ale bębny trzymają swój bit.
    const [band, sung] = [own, voice].map((place) => (onward ? place.onward : place));
    // Gdy user trzyma instrument w innej tonacji, reszta idzie za nim.
    const leader = outside.find((x) => x.kind === 'Tonal' || x.kind === 'Bass');
    const held = leader && catalog.place(leader.song, now.picks[leader.r]);
    const home = held && agree(held.notes, band.notes) < FITS ? { ...held, key: 'A' } : band;
    // Zwrotka nie zdradza wokalu refrenu, a zamiana wokalu naprawdę go zmienia.
    const verse = form.steady && own.key !== 'A' && own.song === homes.A.song;
    const barred = voice !== own ? [own.id, own.onward.id] : verse ? [homes.A.id, homes.A.onward.id] : [];
    const all = catalog.cast([home, sung, beat], rows, taken, barred);
    const spare = (key) => all[key] && (key !== 'V' || all.V.kind === 'Tonal');
    const filled = (key) => (all[key] ? key : [...(STAND_IN[key] ?? '')].find(spare));
    const seats = dict([...roles].map(filled).filter(Boolean), (key) => [key, all[key]]);
    return { seats: this.#rested(seats, all), all, home, auto: this };
  }
  // Ten sam skład ponad cztery pętle nuży: co dwie schodzi inny instrument, a po solo wchodzi ktoś zamiast.
  #rested(seats, all) {
    const keys = Object.keys(seats);
    const lineup = keys.map((key) => `${seats[key].r}/${seats[key].c}`).sort().join();
    this.still = lineup === this.lineup ? this.still + 1 : 0;
    this.lineup = lineup;
    const away = this.still < 4 ? -1 : Math.floor(this.still / 2 - 2) % (keys.length + 1);
    const left = keys.filter((_, i) => i !== away);
    const others = Object.keys(all).filter((key) => all[key] && !keys.includes(key));
    return dict(left.length ? left : [...others, ...keys].slice(0, 1), (key) => [key, all[key]]);
  }
  // Partytura jednej pętli: podstawa z obsady, potem gesty, na końcu porządek pod efektami i w dziurach.
  #write(n, now) {
    const [[part], start] = [this.queue, n - (n % LOOP)];
    // Co user zostawił włączone, gra bez zmian do końca pierwszej pętli.
    if (!start && now.muted.includes(false)) return;
    Object.assign(this, { mine: [...now.free], memory: part.homes.memory, lost: false });
    const loop = part.loops[(start - part.from) / LOOP];
    const zones = part.fx.filter(({ fx, from }) => fx !== 'lift' && from >= start && from < start + LOOP)
      .map(({ fx, from, until }) => ({ fx, span: [from - start, until - start] }));
    const scene = { ...this.#scene(part, loop, now), zones };
    const base = dict(Object.values(scene.seats), ({ r, c }) => [r, Array(LOOP).fill(c)]);
    const play = (first, late) => loop.moves.filter(({ name }) => (name === 'mute') === late)
      .reduce((grid, move) => ({ ...grid, ...GESTURES[move.name]({ ...scene, grid }, move) }), first);
    // Efekt chwyta to, co właśnie gra, i nic się pod nim nie zmienia poza rolami, które znikną przed dropem.
    const caught = (line, [from]) => line.slice(from - 3, from + 1).findLast((c) => c >= 0) ?? -1;
    const frozen = (line, zone) => paint(line, ...zone.span, caught(line, zone.span));
    const full = dict(Object.entries(play(base, false)), ([r, line]) => [r, zones.reduce(frozen, line)]);
    this.grid = this.#mend(play(full, true), scene);
  }
  // Cisza dłuższa niż beat, także ta ukryta w pustej połowie padu, dostaje wsparcie z obsady.
  #mend(grid, { all, zones }) {
    const { rows } = this.catalog;
    // Rolka powtarza ósemkę, którą złapała, więc liczy się tylko to, czy ta ósemka coś zawiera.
    const caught = (s) => zones.find((x) => x.fx === 'stutter' && inside(s, x.span))?.span[0] ?? s;
    const loud = (g, s) => rows.some((x) => x.pads[g[x.r]?.[s]]?.env[caught(s)] >= 0.12);
    const from = range(0, LOOP - 4).find((a) => range(a, a + 5).every((s) => !loud(grid, s)));
    if (from === undefined) return grid;
    const rival = (x, { r, kind }) => grid[x.r] && x.r !== r && x.kind === kind && x.kind !== 'Tonal';
    const helpers = pickRoles('HCBVDE', all).filter((seat) => !rows.some((x) => rival(x, seat)));
    const fix = ({ r, c }) => ({ ...grid, [r]: paint(grid[r], grid[r] ? from : 0, LOOP, c) });
    return best([grid, ...helpers.map(fix)], (g) => range(from, LOOP).filter((s) => loud(g, s)).length).x;
  }
  // Ostatnio granych rytmów i przejść unikamy, żeby kolejne nie wypadały zawsze tak samo.
  worn(cuts) { return this.shapes.filter((x) => x === cuts).length; }
  // Końcówka pętli: ostatnie beaty dwoma padami na zmianę, coraz innym rytmem. Zawsze brzmi do kreski.
  ending(line, { r, c: own }, shapes, others = [line.find((c) => c >= 0 && c !== own) ?? -1]) {
    const turn = (cuts, c, s) => (cuts.filter((x) => x <= s).length % 2 ? c : own);
    const woven = (cuts, c) => line.map((x, s) => (s < cuts[0] ? x : turn(cuts, c, s)));
    const options = others.flatMap((c) => shapes.map((cuts) => ({ cuts, line: woven(cuts, c) })))
      .filter((x) => x.line[LOOP - 1] >= 0 && x.line.join() !== line.join());
    const value = (o) => this.catalog.rate(o.line, r, this.form.hits + 2) - this.worn(o.cuts) / 5;
    const { x } = best(options, value);
    if (x) this.shapes = [...this.shapes, x.cuts].slice(-6);
    return x ? x.line : line;
  }
  // Rytm, który najlepiej trafia w uderzenia tych padów. Do końca przebiegu te rzędy już się go trzymają.
  motif(group, home) {
    const [key, team] = [group.map(({ r, c }) => `${r}/${c}`).join(), group.map(({ r }) => r).join()];
    if (this.memory.has(key)) return this.memory.get(key);
    const write = (cuts, seat) => {
      const others = this.catalog.partners(seat, home);
      // Bębny siekamy drugim padem, bo bramka zabrałaby rytm. Reszta gra krótkie uderzenia.
      const drums = seat.kind === 'Drums' && others.length > 0;
      const pairs = [...(drums ? [] : [['a', seat]]), ...others.flatMap((b) => SWAPS.map((x) => [x, b]))];
      const lines = (drums ? [LOOP] : [2, 3, 4])
        .flatMap((length) => pairs.map(([letters, other]) => spell(cuts, letters, seat, other, length)));
      return best(lines, (line) => this.catalog.rate(line, seat.r, this.form.hits));
    };
    const options = RHYTHMS.map((cuts) => ({ cuts, lines: group.map((seat) => write(cuts, seat)) }));
    const taste = ({ cuts, lines }) => mean(lines.map((x) => x.value))
      + (this.memory.get(team) === cuts ? 0.4 : -0.2 * this.worn(cuts));
    // Los wybiera tylko spośród prawie równie dobrych, nigdy o tym, kiedy coś się dzieje.
    const near = options.filter((x) => taste(x) > best(options, taste).value - 0.06);
    const { cuts, lines } = near[Math.floor(this.random() * near.length)];
    this.shapes = [...this.shapes, cuts].slice(-6);
    this.memory.set(team, cuts).set(key, dict(group, ({ r }, i) => [r, lines[i].x]));
    return this.memory.get(key);
  }
}
