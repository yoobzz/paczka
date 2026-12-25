// AUTO w czasie: tuż przed każdą szesnastką pyta auto-logika.js, co zagrać, i zleca zmiany na jej
// dokładną chwilę. Nie rusza rzędów z kłódką ani tych, które właśnie grasz albo sam wyłączyłeś.

import { Auto, SOLO } from './auto-logika.js';

const LEAD = 0.08; // tyle sekund wcześniej zlecamy zmiany, żeby trafiły równo w rytm
const LOOP = 32; // szesnastek w dwóch taktach
const BAR = 16;
const MINE = 32; // tyle szesnastek po Twoim ruchu rząd jest Twój

// Do kogo należy rząd: liczba to szesnastka, do której jest Twój.
const FREE = -1;
const OFF = 'off'; // wyłączyłeś go sam
const NEW = 'new'; // przyszedł z nową piosenką i jeszcze nikt go nie włączył

const nothing = () => ({ rows: new Set(), fx: new Map() });
// Gdy zostaje sama nowa piosenka, nie ma już na kogo czekać.
const admit = (owners) => (owners.every((who) => who === NEW) ? owners.map(() => FREE) : owners);

// `studio` to ekran i dźwięk:
//  now(), running(), grid() – zegar audio, czy gra muzyka i { started, step } w sekundach,
//  mix(), side()            – bieżący miks, w którym Auto zmienia pady, i jego numer: 0 to A, 1 to B,
//  busy(), hand()           – nagrywasz pętlę albo zmieniasz klawisze, trzymasz efekt,
//  play(time, fx, rows)     – od chwili `time` zagraj efekty [[id, włączony]] i zmienione rzędy,
//  release()                – puść efekty trzymane przez Auto,
//  show(view, n, waiting)   – część utworu i szesnastka; `waiting`, gdy Auto dopiero czeka na wejście,
//  fail(error).
export class Autopilot {
  constructor(studio, { Brain = Auto, wait = setTimeout, drop = clearTimeout } = {}) {
    Object.assign(this, { studio, Brain, wait, drop, brain: null, tracks: [], n: 0 });
    this.playing = []; // rzędy, które już zagrały i dalej są w planie: gdy milczą, to tylko przerwa w motywie
    this.forget();
  }

  get on() {
    return !!this.brain;
  }
  // Właściciele rzędów w bieżącym miksie. Drugi miks ma swoich.
  get owners() {
    return this.sides[this.studio.side()];
  }

  // W ciszy Auto zaczyna od wstępu, od początku pętli, która teraz leci. Gdy muzyka już gra, pomija
  // wstęp i wchodzi równo z następnym taktem. Z `keep` Twoje rzędy dalej są Twoje.
  start(tracks, mode, { keep = false } = {}) {
    this.stop();
    const { studio } = this;
    const { started, step } = studio.grid();
    const passed = Math.max(0, (studio.now() - started) / step + 1e-6);
    this.first = Math.floor(passed / LOOP) * LOOP;
    // Licznik rusza od zera, więc zapamiętaj, ile szesnastek każdy rząd ma jeszcze być Twój.
    const rest = (who = FREE) => (typeof who === 'number' ? who - this.n : who);
    const left = this.sides.map((owners) => tracks.map((_, r) => (keep ? rest(owners[r]) : FREE)));
    const lend = (n) => (this.sides = left.map((owners) => owners.map((who) => (who >= 0 ? n + who : who))));
    this.n = 0;
    this.owed = nothing(); // zmiany, które jeszcze nie poszły do dźwięku
    this.held = {}; // efekty, które trzyma Auto
    this.tracks = tracks;
    this.playing = tracks.map(() => false);
    this.brain = new this.Brain({ tracks, mode, random: Math.random });
    lend(Infinity); // cichy wstęp nie zużywa Twojego czasu
    this.guarded(() => studio.mix().muted.includes(false) && this.join(Math.ceil(passed / BAR) * BAR));
    lend(this.n);
    this.tick();
  }

  // Przegraj po cichu wstęp i dołącz w szesnastce `bar`, liczonej od startu muzyki.
  join(bar) {
    const { picks, muted } = this.studio.mix();
    this.draft = { picks: [...picks], muted: [...muted] };
    let entry = 1;
    while (this.n < entry) {
      this.ask();
      if (this.n === 1) entry = Math.max(LOOP, this.brain.view.to) + (bar % LOOP);
    }
    this.first = bar - entry;
    const { view } = this.brain;
    this.studio.show({ ...view, name: entry < view.to ? view.name : view.next }, this.n, true);
  }
  // Chwila wejścia: to, co wstęp ułożył po cichu, trafia do miksu.
  enter() {
    const { draft, owed } = this;
    this.draft = null;
    const { free } = this.look();
    const mix = this.studio.mix();
    this.playing = mix.muted.map((off) => !off); // wstępu nikt nie słyszał
    for (const r of free.keys()) {
      const same = draft.muted[r] ? mix.muted[r] : !mix.muted[r] && mix.picks[r] === draft.picks[r];
      const gone = !this.tracks[r].clips[draft.picks[r]]; // pętla usunięta w czasie czekania
      if (!free[r] || same || gone) continue;
      mix.picks[r] = draft.picks[r];
      mix.muted[r] = draft.muted[r];
      owed.rows.add(r);
    }
  }

  // Zwraca, czy włączyło rzędy, które były akurat w przerwie.
  stop() {
    this.drop.call(null, this.timer);
    const filled = this.fill();
    if (this.brain) this.studio.release();
    this.brain = null;
    this.draft = null;
    return filled;
  }

  // Czy rząd milczy tylko dlatego, że motyw ma przerwę. Rząd, którego instrument gra już z innego
  // rzędu, nie wróci, bo dwa wokale naraz to bałagan.
  resting(r) {
    const { muted, locks } = this.studio.mix();
    if (!this.brain || this.draft || !this.playing[r] || !muted[r] || locks[r]) return false;
    const { part } = this.tracks[r];
    return !SOLO.includes(part) || !this.tracks.some((track, i) => track.part === part && !muted[i]);
  }
  // Włącz rzędy, które są w przerwie, bo Auto już tego nie zrobi. Zwraca, czy jakieś były.
  fill() {
    const { muted } = this.studio.mix();
    const rows = [...muted.keys()].filter((r) => this.resting(r));
    for (const r of rows) muted[r] = false;
    return rows.length > 0;
  }

  // Auto włączone od nowa może ruszać wszystko.
  forget() {
    this.sides = [[], []];
  }
  // Miks `side` stał się kopią bieżącego, razem z tym, co w nim wyłączyłeś.
  copy(side) {
    this.sides = this.sides.with(side, [...this.owners]);
  }

  // Twój ruch w rzędzie `r`. Włączony rząd nowej piosenki wpuszcza Auto do pozostałych.
  took(r, on) {
    if (!this.brain) return;
    const { song } = this.tracks[r];
    const letIn = (who, i) => (who === NEW && this.tracks[i].song === song ? FREE : who);
    if (on) this.sides = this.sides.map((owners) => owners.map(letIn));
    this.owners[r] = on ? this.n + MINE : OFF;
    this.playing[r] = on;
  }

  // Zmieniłeś naraz wszystkie rzędy od `from` do `to`. Te, które sam wyłączyłeś, zostają wyłączone.
  tookAll(from = 0, to = this.owners.length) {
    const { muted } = this.studio.mix();
    for (let r = from; r < to; r++) {
      if (!muted[r]) this.took(r, true);
      else if (typeof this.owners[r] === 'number') this.owners[r] = this.n + MINE;
      this.playing[r] = !muted[r];
    }
  }

  // Rzędy innej piosenki: `gone` od `from` ustąpiło `extra` nowym. Miks już je ma.
  exchange(from, gone, extra) {
    const swap = (list, fresh) => list.toSpliced(from, gone, ...fresh);
    this.sides = this.sides.map((owners) => admit(swap(owners, Array(extra).fill(NEW))));
    this.playing = swap(this.playing, Array(extra).fill(false));
    this.owed?.rows.clear(); // stare numery rzędów, a cały miks i tak zaraz wchodzi od nowa
    if (!this.draft) return;
    const mix = this.studio.mix();
    const redo = (name) => swap(this.draft[name], mix[name].slice(from, from + extra));
    this.draft = { picks: redo('picks'), muted: redo('muted') };
  }
  setTracks(tracks) {
    this.tracks = tracks;
    this.brain?.setTracks(tracks);
  }

  // --- zegar ----------------------------------------------------------------------------

  tick() {
    this.drop.call(null, this.timer);
    const { studio } = this;
    if (!this.brain || !studio.running()) return;
    const { started, step } = studio.grid();
    const left = () => started + (this.first + this.n) * step - studio.now();
    // Budzik bywa o włos za wcześnie.
    if (!this.guarded(() => {
      while (left() <= LEAD + 0.001) this.advance(studio.now() + left());
    })) return;
    this.timer = this.wait.call(null, () => this.tick(), (left() - LEAD) * 1000);
  }
  guarded(action) {
    try {
      action();
      return true;
    } catch (error) {
      this.stop();
      this.studio.fail(error);
      return false;
    }
  }

  // Szesnastka `n`, która zabrzmi w chwili `time`. Spóźnione zmiany czekają na następną,
  // bo zagrane teraz wypadłyby obok rytmu.
  advance(time) {
    const { studio } = this;
    if (this.draft) this.enter();
    this.ask();
    const { rows, fx } = this.owed;
    if ((rows.size || fx.size) && time > studio.now()) {
      for (const [id, on] of fx) if (on === !!this.held[id]) fx.delete(id);
      Object.assign(this.held, Object.fromEntries(fx));
      this.owed = nothing();
      if (rows.size || fx.size) studio.play(time, fx, rows);
    }
    studio.show(this.brain.view, this.n - 1, false);
  }

  // Co zagrać w szesnastce `n`.
  ask() {
    const now = this.look();
    for (const move of this.brain.step(this.n, now)) this.take(move, now);
    const { planned } = this.brain;
    const stays = (r) => !planned || !now.free[r] || planned[r];
    this.playing = now.muted.map((off, r) => (!off || this.playing[r]) && stays(r));
    this.n++;
  }

  look() {
    const { studio, owners, n } = this;
    const { locks } = studio.mix();
    const { picks, muted } = this.draft ?? studio.mix();
    const busy = studio.busy();
    return {
      picks: [...picks],
      muted: [...muted],
      free: locks.map((locked, r) => !busy && !locked && typeof owners[r] === 'number' && owners[r] < n),
      open: locks.map((locked, r) => !locked && typeof owners[r] === 'number'), // także te na chwilę zajęte
      hand: busy || studio.hand(),
    };
  }

  take({ r, c, off, fx, on }, { free }) {
    if (fx) return this.owed.fx.set(fx, on);
    if (!free[r]) return;
    const mix = this.draft ?? this.studio.mix();
    if (!off) mix.picks[r] = c;
    mix.muted[r] = !!off;
    if (!this.draft) this.owed.rows.add(r);
  }
}
