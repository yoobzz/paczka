// GRAJ: obróbka i cięcie próbek. Czyste funkcje (bez Web Audio), testowane w node.
// Granice dźwięku trzymamy jako ułamki długości bufora (0 = początek, 1 = koniec),
// więc działają tak samo dla każdej długości i dla dźwięku odwróconego.

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export function trimOf(sound) {
  const a = clamp(sound.start ?? 0, 0, 1);
  const b = clamp(sound.end ?? 1, a + 0.001, 1);
  return { a, b };
}

// Co dokładnie zagrać z bufora o długości `duration` sekund.
export function playWindow(sound, duration) {
  const { a, b } = trimOf(sound);
  return {
    from: a * duration,
    len: Math.max(0.005, (b - a) * duration),
    fadeIn: Math.max(0, sound.fadeIn || 0),
    fadeOut: Math.max(0, sound.fadeOut || 0),
    tone: clamp(sound.tone || 0, -1, 1),
  };
}

export const isTrimmed = (sound) => (sound.start ?? 0) > 0 || (sound.end ?? 1) < 1 || !!sound.fadeIn || !!sound.fadeOut || !!sound.tone;

// Równe cięcia między a i b: n kawałków = n+1 granic.
export function equalMarks(a, b, n) {
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
}

// Cięcia w miejscach uderzeń: skoki głośności w krótkich oknach, z minimalnym odstępem.
// Zwraca granice [a, ...uderzenia, b] jako ułamki całego bufora.
export function onsetMarks(data, sr, a = 0, b = 1, max = 16, minGap = 0.07) {
  const n = data.length;
  const i0 = Math.floor(a * n);
  const i1 = Math.floor(b * n);
  const hop = 256;
  const win = 512;
  const env = [];
  for (let i = i0; i + win <= i1; i += hop) {
    let e = 0;
    for (let k = i; k < i + win; k++) e += data[k] * data[k];
    env.push(Math.log(1e-7 + e / win));
  }
  if (env.length < 4) return [a, b];
  const flux = env.map((v, k) => (k ? Math.max(0, v - env[k - 1]) : 0));
  const sorted = [...flux].sort((x, y) => x - y);
  const floor = Math.max(0.3, sorted[Math.floor(sorted.length * 0.9)] * 0.6);
  const cands = [];
  for (let k = 1; k < flux.length - 1; k++) {
    if (flux[k] < floor || flux[k] < flux[k - 1] || flux[k] < flux[k + 1]) continue;
    const local = flux.slice(Math.max(0, k - 8), k).reduce((s, v) => s + v, 0) / 8;
    if (flux[k] > local * 1.4) cands.push([flux[k], (i0 + k * hop) / n]);
  }
  const gap = (minGap * sr) / n;
  const picked = [];
  for (const [, x] of cands.sort((p, q) => q[0] - p[0])) {
    if (picked.length >= max - 1) break;
    if (x - a < gap || b - x < gap) continue;
    if (picked.every((y) => Math.abs(y - x) >= gap)) picked.push(x);
  }
  return [a, ...picked.sort((x, y) => x - y), b];
}

export function slicesFrom(marks) {
  const m = [...new Set(marks)].sort((x, y) => x - y);
  return m.slice(0, -1).map((x, i) => [x, m[i + 1]]).filter(([x, y]) => y - x > 0.0005);
}

// Najgłośniejsza próbka w każdej kolumnie obrazka fali.
export function peaks(data, width) {
  const out = new Float32Array(width);
  const per = data.length / width;
  for (let c = 0; c < width; c++) {
    let m = 0;
    const s = Math.floor(c * per);
    const e = Math.min(data.length, Math.floor((c + 1) * per));
    for (let i = s; i < e; i++) {
      const v = Math.abs(data[i]);
      if (v > m) m = v;
    }
    out[c] = m;
  }
  return out;
}
