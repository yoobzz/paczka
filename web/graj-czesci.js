// GRAJ: części utworu. Własne części (poza intro, zwrotką, refrenem, końcem),
// nazwy, kopie, rozdzielanie i przesuwanie. Wszystko bez mutacji.
//
// Części tego samego rodzaju (np. dwie zwrotki) mają wspólne nuty. Własna część
// to nowy rodzaj: song.custom[typ] mówi, z czego losować nuty, song.names[typ]
// to nazwa na taśmie.

import { typesOf, secName, baseType, updSection } from './graj-utwor.js';

const emptyLike = (p) => ({ notes: [], hits: p.lanes.map(() => []) });

export const cleanName = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 24).toUpperCase();

// Ile części utworu ma ten sam rodzaj (i wspólne nuty) co część si.
export const twinsOf = (song, si) => song.sections.filter((x) => x.type === song.sections[si].type).length;

// Nowy rodzaj części: pusty albo z kopią nut z rodzaju `from`.
export function newType(song, { name = '', from = null, like = 'zwrotka' } = {}) {
  const used = new Set(typesOf(song));
  let n = 1;
  while (used.has('w' + n)) n++;
  const type = 'w' + n;
  return {
    type,
    song: {
      ...song,
      custom: { ...(song.custom || {}), [type]: from ? baseType(song, from) : like },
      names: { ...(song.names || {}), [type]: cleanName(name) || `CZĘŚĆ ${n}` },
      parts: song.parts.map((p) => ({ ...p, pat: { ...p.pat, [type]: from && p.pat[from] ? p.pat[from] : emptyLike(p) } })),
    },
  };
}

// Własna część zaraz za częścią `after`: pusta albo kopia nut części rodzaju `from`.
export function addOwnSection(song, after, { name = '', from = null } = {}) {
  const { song: next, type } = newType(song, { name, from });
  const like = from ? song.sections.find((x) => x.type === from) : null;
  const sec = { type, reps: like ? like.reps : 2, on: like ? like.on : song.parts.map((p) => p.id), riser: false };
  const at = after + 1;
  return { ...next, sections: [...next.sections.slice(0, at), sec, ...next.sections.slice(at)] };
}

// Nowa nazwa rodzaju części (zmienia się na wszystkich częściach tego rodzaju).
export function renameType(song, type, name) {
  const nm = cleanName(name);
  if (!nm || nm === secName(song, type)) return song;
  return { ...song, names: { ...(song.names || {}), [type]: nm } };
}

// Ta jedna część dostaje własne nuty (kopię); inne części tego rodzaju bez zmian.
export function splitSection(song, si) {
  const sec = song.sections[si];
  const k = song.sections.slice(0, si + 1).filter((x) => x.type === sec.type).length;
  const { song: next, type } = newType(song, { name: `${secName(song, sec.type)} ${k}`, from: sec.type });
  return updSection(next, si, (s) => ({ ...s, type }));
}

// Jeszcze raz ta sama część zaraz za nią (te same nuty).
export function duplicateSection(song, si) {
  const sec = song.sections[si];
  return { ...song, sections: [...song.sections.slice(0, si + 1), { ...sec, riser: false }, ...song.sections.slice(si + 1)] };
}

export function moveSection(song, si, dir) {
  const to = si + dir;
  if (to < 0 || to >= song.sections.length) return song;
  const secs = [...song.sections];
  [secs[si], secs[to]] = [secs[to], secs[si]];
  return { ...song, sections: secs };
}

// Każdy instrument ma wzór dla każdego rodzaju części (stare zapisy, własne części).
export function fixPats(song) {
  const need = new Set([...typesOf(song), ...song.sections.map((s) => s.type)]);
  let changed = false;
  const parts = song.parts.map((p) => {
    const miss = [...need].filter((t) => !p.pat[t]);
    if (!miss.length) return p;
    changed = true;
    return { ...p, pat: { ...p.pat, ...Object.fromEntries(miss.map((t) => [t, emptyLike(p)])) } };
  });
  return changed ? { ...song, parts } : song;
}
