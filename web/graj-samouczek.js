// GRAJ: samouczek. Prowadzi krok po kroku przez zrobienie nuty w pustym utworze:
// bębny, bas, melodia, refren, całość. Każdy krok podświetla, co kliknąć, sam
// zauważa, że się udało, i ma „zrób to za mnie”.

import { partInfo } from './graj-logika.js';
import { addHit, addNote, copyPat, hasPat } from './graj-utwor.js';

let A = null;
let steps = [];
let at = 0;
let card = null;
let timer = null;
let observer = null;
let advancing = false;
let scrolledFor = -1;

export const tutorialOn = () => !!card;

// --- kroki --------------------------------------------------------------------

const ZW = 0; // zwrotka
const RF = 1; // refren
const KICK = [0, 8, 16, 24];
const SNARE = [4, 12, 20, 28];
const HAT = [2, 6, 10, 14, 18, 22, 26, 30];
const MELODY = [{ s: 0, deg: 5, len: 2 }, { s: 4, deg: 4, len: 2 }, { s: 8, deg: 2, len: 4 }, { s: 16, deg: 4, len: 4 }];

const tile = (pi, si) => `[data-edit="${pi}:${si}"]`; // ołówek na kafelku
const laneCell = (j, s) => `.panel .rr.lane[data-row="${j}"] .bg[data-s="${s}"]`;
const melCell = (deg, s) => `.panel .rr.mel[data-deg="${deg}"] .bg[data-s="${s}"]`;
const span = (n) => Array.from({ length: n.len }, (_, k) => melCell(n.deg, n.s + k));

function build() {
  const song = A.song;
  const idx = (id) => song.parts.findIndex((p) => p.id === id);
  const D = idx('drums');
  const B = idx('bass');
  const M = ['keys', 'synth', 'guitar', 'vocals'].map(idx).find((i) => i >= 0 && song.parts[i].melody);
  const lane = (cat) => song.parts[D].lanes.findIndex((l) => l.cat === cat);
  const K = lane('kick');
  const S = lane('snare');
  const H = lane('hat');
  const name = (pi) => partInfo(song.parts[pi].id).name;
  const sel = (pi, si) => A.sel && A.sel.pi === pi && A.sel.si === si;
  const hitsAt = (pi, type, j) => (A.song.parts[pi].pat[type].hits[j] || []).map((x) => x.s);
  const hasAll = (pi, j, list) => list.every((s) => hitsAt(pi, 'zwrotka', j).includes(s));
  const fillHits = (j, list) => () => {
    let s = A.song;
    list.filter((x) => !hitsAt(D, 'zwrotka', j).includes(x)).forEach((x) => { s = addHit(s, D, 'zwrotka', j, { s: x, len: 1 }); });
    A.commit(s);
  };
  const notes = (pi, type) => A.song.parts[pi].pat[type].notes;
  const open = (pi, si) => () => A.openPanel(pi, si);

  const out = [
    {
      say: 'Zrobimy razem prosty kawałek: <b>bębny, bas i melodię</b>. Utwór ma dwie części, zwrotkę i refren, po 4 takty. To, co masz kliknąć, zawsze świeci na fioletowo. Jak nie chcesz klikać sam, jest <b>„zrób to za mnie”</b>.',
    },
    {
      say: `Zaczynamy od rytmu. Kliknij świecący <b>ołówek</b> na kafelku <b>${name(D)} w ZWROTCE</b>. (Sam kafelek włącza i wyłącza instrument w tej części.)`,
      target: () => [tile(D, ZW)], done: () => sel(D, ZW), auto: open(D, ZW),
    },
    {
      say: 'To panel bębnów. Każdy rząd to inny dźwięk z paczki, najlepsze są na górze każdej grupy. Kratki idą w prawo jak czas: 2 takty, w każdym 16 kratek. Kliknij nazwę <b>Stopa</b> po lewej, żeby jej posłuchać.',
      target: () => ['.panel .rr.lane[data-row="' + K + '"] .rl'],
    },
    K >= 0 && {
      say: '<b>Stopa</b> to „bum”. Kliknij 4 świecące kratki w rzędzie Stopa: na początku każdego pół taktu. Druga kratka w tym samym miejscu usuwa dźwięk.',
      cells: () => KICK.map((s) => laneCell(K, s)), done: () => hasAll(D, K, KICK), auto: fillHits(K, KICK),
    },
    S >= 0 && {
      say: '<b>Werbel</b> to „klap”, gra pomiędzy stopami. Kliknij świecące kratki w rzędzie Werbel.',
      cells: () => SNARE.map((s) => laneCell(S, s)), done: () => hasAll(D, S, SNARE), auto: fillHits(S, SNARE),
    },
    H >= 0 && {
      say: '<b>Hi-hat</b> to „ts”, gra w przerwach i trzyma tempo. Kliknij świecące kratki w rzędzie Hi-hat.',
      cells: () => HAT.map((s) => laneCell(H, s)), done: () => hasAll(D, H, HAT), auto: fillHits(H, HAT),
    },
    {
      say: 'Posłuchaj rytmu: kliknij <b>graj</b> (albo spację). Gra w kółko tylko zwrotka bębnów. Biała kolumna pokazuje, gdzie jesteś.',
      target: () => ['[data-a="play"]'], done: () => A.playing, auto: () => A.togglePlay(),
    },
  ];
  if (B >= 0) {
    out.push(
      {
        say: `Teraz bas. Kliknij ołówek na kafelku <b>${name(B)} w ZWROTCE</b>. Muzyka może grać dalej.`,
        target: () => [tile(B, ZW)], done: () => sel(B, ZW), auto: open(B, ZW),
      },
      {
        say: 'Tu rzędy to wysokości nut. Wszystkie są w tonacji piosenki, więc nie da się trafić źle. <b>Kliknij pierwszą świecącą kratkę i przeciągnij w prawo</b> do końca świecenia: powstanie długa nuta.',
        cells: () => span({ s: 0, deg: 0, len: 8 }),
        done: () => notes(B, 'zwrotka').some((n) => n.len >= 4),
        auto: () => A.commit(addNote(A.song, B, 'zwrotka', { s: 0, deg: 0, len: 8 })),
      },
      {
        say: 'Druga nuta, w drugim takcie i wyżej. Znowu: kliknij i przeciągnij do końca świecenia. Nutę przesuniesz, łapiąc ją za środek, a skrócisz za prawy brzeg.',
        cells: () => span({ s: 16, deg: 3, len: 8 }),
        done: () => notes(B, 'zwrotka').some((n) => n.s >= 16),
        auto: () => A.commit(addNote(A.song, B, 'zwrotka', { s: 16, deg: 3, len: 8 })),
      },
    );
  }
  if (M != null) {
    out.push(
      {
        say: `Melodia będzie w refrenie. Kliknij ołówek na kafelku <b>${name(M)} w REFRENIE</b>.`,
        target: () => [tile(M, RF)], done: () => sel(M, RF), auto: open(M, RF),
      },
      {
        say: 'Naciśnij na klawiaturze <b>A, S, D, F, G, H, J, K</b>: każdy klawisz to jedna nuta z tych rzędów. Potem wstaw nuty: kliknij świecące miejsca (wystarczą 3). Możesz też układać po swojemu.',
        cells: () => MELODY.flatMap(span),
        done: () => notes(M, 'refren').length >= 3,
        auto: () => {
          let s = A.song;
          MELODY.forEach((n) => { s = addNote(s, M, 'refren', n); });
          A.commit(s);
        },
      },
    );
  }
  out.push(
    {
      say: `W refrenie bębny są jeszcze puste. Kliknij ołówek na kafelku <b>${name(D)} w REFRENIE</b>.`,
      target: () => [tile(D, RF)], done: () => sel(D, RF), auto: open(D, RF),
    },
    {
      say: 'Nie trzeba klikać wszystkiego od nowa: kliknij <b>„skopiuj z…”</b> i wybierz <b>zwrotka</b>. Potem możesz w refrenie coś dodać, np. więcej hi-hatu.',
      target: () => ['.panel [data-p="copy"]', '.pop [data-copy="zwrotka"]'],
      done: () => hasPat(A.song.parts[D].pat.refren),
      auto: () => A.commit(copyPat(A.song, D, 'zwrotka', 'refren')),
    },
  );
  if (B >= 0) {
    out.push(
      {
        say: `To samo z basem: ołówek na kafelku <b>${name(B)} w REFRENIE</b>, potem „skopiuj z…” i zwrotka.`,
        target: () => [tile(B, RF), '.panel [data-p="copy"]', '.pop [data-copy="zwrotka"]'],
        done: () => hasPat(A.song.parts[B].pat.refren),
        auto: () => A.commit(copyPat(A.song, B, 'zwrotka', 'refren')),
      },
    );
  }
  out.push(
    {
      say: 'Posłuchaj całości. Zamknij panel (<b>×</b> albo Esc) i kliknij <b>graj</b>: usłyszysz zwrotkę, a po niej refren.',
      target: () => (A.sel ? ['.panel [data-p="close"]'] : ['[data-a="play"]']),
      done: () => !A.sel && A.playing,
      auto: () => {
        A.closePanel();
        if (A.playing) A.togglePlay();
        A.togglePlay(0);
      },
    },
    {
      say: 'Gotowe, to twoja pierwsza nuta. Możesz ją zapisać przyciskiem <b>„zapisz utwór (WAV)”</b> albo zmieniać dalej: klik w kafelek włącza i wyłącza instrument w części (także w trakcie grania), ołówek otwiera nuty. Przy nazwie części: ⟳ gra ją w kółko, ⋯ zmienia nazwę i długość. „+” obok taśmy dodaje nową część, np. DROP.',
      target: () => ['[data-a="wav"]'], last: true,
    },
  );
  return out.filter(Boolean);
}

// --- karta i podświetlenie ---------------------------------------------------------

function draw() {
  if (!card) return;
  const st = steps[at];
  card.innerHTML = `<div class="tut-top"><span>samouczek · krok ${at + 1} z ${steps.length}</span>
      <button class="tut-x" data-t="end" title="zakończ samouczek">×</button></div>
    <div class="tut-bar"><i style="width:${((at + 1) / steps.length) * 100}%"></i></div>
    <p>${st.say}</p>
    <div class="tut-btns">
      ${at > 0 ? '<button data-t="back">wstecz</button>' : ''}
      <span class="spacer"></span>
      ${st.auto ? '<button data-t="auto">zrób to za mnie</button>' : ''}
      <button class="go" data-t="${st.last ? 'end' : 'next'}"${st.last ? ' data-en="finish"' : ''}>${st.last ? 'koniec' : st.done ? 'pomiń' : 'dalej'}</button>
    </div>`;
  highlight();
}

function highlight() {
  document.querySelectorAll('.tut-on').forEach((x) => x.classList.remove('tut-on'));
  document.querySelectorAll('.tut-cell').forEach((x) => x.classList.remove('tut-cell'));
  if (!card) return;
  const st = steps[at];
  const els = (st.target ? st.target() : []).flatMap((q) => [...document.querySelectorAll(q)]);
  els.forEach((x) => x.classList.add('tut-on'));
  const cells = (st.cells ? st.cells() : []).flatMap((q) => [...document.querySelectorAll(q)]);
  cells.forEach((x) => x.classList.add('tut-cell'));
  const first = els[0] || cells[0];
  if (first && scrolledFor !== at) {
    scrolledFor = at;
    first.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  // karta nie może zasłaniać tego, co trzeba kliknąć
  const box = card.getBoundingClientRect();
  const W = box.width;
  const covers = (left) => [...els, ...cells].some((x) => {
    const b = x.getBoundingClientRect();
    return b.right > left && b.left < left + W && b.bottom > box.top && b.top < box.bottom;
  });
  const rightFree = !covers(innerWidth - 20 - W);
  card.classList.toggle('left', !rightFree && !covers(20));
}

function go(n) {
  at = Math.max(0, Math.min(steps.length - 1, n));
  advancing = false;
  draw();
}

function tick() {
  if (!card || advancing) return;
  const st = steps[at];
  if (st.done && st.done()) {
    advancing = true;
    card.classList.add('ok');
    setTimeout(() => {
      card?.classList.remove('ok');
      go(at + 1);
    }, 700);
  }
}

function onCard(e) {
  const t = e.target.closest('[data-t]');
  if (!t) return;
  const what = t.dataset.t;
  if (what === 'end') return stopTutorial();
  if (what === 'back') return go(at - 1);
  if (what === 'next') return go(at + 1);
  if (what === 'auto') {
    steps[at].auto();
    setTimeout(highlight, 50);
  }
}

export function startTutorial(api) {
  stopTutorial();
  A = api;
  steps = build();
  at = 0;
  scrolledFor = -1;
  card = document.createElement('div');
  card.className = 'tut';
  card.addEventListener('click', onCard);
  document.body.appendChild(card);
  document.body.classList.add('tut-pad');
  draw();
  timer = setInterval(tick, 250);
  // po każdym przerysowaniu ekranu podświetlenie wraca od razu
  let queued = false;
  observer = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      highlight();
    });
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

export function stopTutorial() {
  clearInterval(timer);
  observer?.disconnect();
  card?.remove();
  document.body.classList.remove('tut-pad');
  card = null;
  document.querySelectorAll('.tut-on, .tut-cell').forEach((x) => x.classList.remove('tut-on', 'tut-cell'));
}
