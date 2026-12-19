// GRAJ: mądry dobór i podpisy dźwięków na podstawie cech z serwera
// (feat[path] = { dur, rms, peak, bright, attack, wave[] }).

import { CAT_NAME, isPitched, noteFromName, noteName, inKey, fmtTime } from './graj-logika.js';

const NEUTRAL = { dur: 0.4, rms: 0.1, peak: 0.5, bright: 1500, attack: 0.01, wave: [] };
export const featOf = (feat, item) => (item.synth ? SYNTH_FEAT[item.cat] || NEUTRAL : feat[item.path] || NEUTRAL);

const SYNTH_FEAT = {
  kick: { dur: 0.5, rms: 0.3, peak: 0.95, bright: 90, attack: 0.002, wave: [] },
  snare: { dur: 0.25, rms: 0.2, peak: 0.9, bright: 2500, attack: 0.002, wave: [] },
  hat: { dur: 0.08, rms: 0.1, peak: 0.7, bright: 8000, attack: 0.001, wave: [] },
};

// Miejsce wartości wśród innych (0 = najmniej, 1 = najwięcej).
function rankOf(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  return (v) => (n < 2 ? 0.5 : sorted.indexOf(v) / (n - 1));
}

// Ocena: jak dobrze dźwięk nadaje się na swoją rolę (wyżej = lepiej).
function scorer(items, feat, key) {
  const f = items.map((i) => featOf(feat, i));
  const pr = rankOf(f.map((x) => x.rms));
  const pb = rankOf(f.map((x) => x.bright));
  const pa = rankOf(f.map((x) => x.attack));
  const pd = rankOf(f.map((x) => x.dur));
  return (item) => {
    const x = featOf(feat, item);
    const loud = pr(x.rms);
    const bright = pb(x.bright);
    const sharp = 1 - pa(x.attack);
    const long = pd(x.dur);
    const note = noteFromName(item.path);
    const fits = note == null ? 0.5 : inKey(note, key) ? 1 : 0;
    switch (item.cat) {
      case 'kick': return loud + (1 - bright) + 0.5 * sharp;
      case 'snare': return loud + 0.5 * sharp + 0.4 * (1 - Math.abs(bright - 0.6));
      case 'hat': return bright + sharp + 0.3 * (1 - long);
      case 'cymbal': return loud + long;
      case 'shot': return loud + 1.5 * fits + 0.5 * long;
      case 'chop': return loud + 0.5 * sharp;
      case 'phrase': return loud + 0.3 * long;
      default: return loud; // pętle i tomy: najpełniejsze
    }
  };
}

// Dźwięki jednego rodzaju od najlepszego.
export function ranked(items, cat, feat, key) {
  const same = items.filter((i) => i.cat === cat);
  const score = scorer(same, feat, key);
  return same.map((i) => [score(i), i]).sort((a, b) => b[0] - a[0]).map(([, i]) => i);
}

// Najlepszy z przesunięciem: „inny” bierze kolejny z czołówki.
export function best(items, cat, feat, key, alt = 0) {
  const list = ranked(items, cat, feat, key);
  if (!list.length) return null;
  const top = Math.min(list.length, 5);
  return list[alt % top];
}

// Podpis po ludzku: tytuł + kilka słów o brzmieniu + skąd w piosence.
export function describe(item, items, feat) {
  const same = items.filter((i) => i.cat === item.cat);
  const f = same.map((i) => featOf(feat, i));
  const x = featOf(feat, item);
  const words = [];
  if (same.length > 2) {
    const pb = rankOf(f.map((y) => y.bright))(x.bright);
    const pr = rankOf(f.map((y) => y.rms))(x.rms);
    if (pb < 0.34) words.push('ciemny');
    else if (pb > 0.66) words.push('jasny');
    if (pr > 0.66) words.push('mocny');
    else if (pr < 0.34) words.push('cichy');
  }
  if (item.cat !== 'loop') {
    if (x.dur < 0.25) words.push('krótki');
    else if (x.dur > 1.2) words.push('długi');
  }
  if (item.at != null) words.push('z ' + fmtTime(item.at));
  const note = noteFromName(item.path);
  const num = (item.path.match(/_(\d\d)(?:_|\.)/) || [])[1];
  let title = CAT_NAME[item.cat];
  if (item.synth) title += ' (syntezator)';
  else if (item.cat === 'loop') title += ` ${item.bars} takt${item.bars > 1 ? 'y' : ''}`;
  else if (isPitched(item.cat) && note != null) title += ' ' + noteName(note);
  else if (num) title += ' ' + +num;
  return { title, sub: words.join(' · '), wave: x.wave || [] };
}
