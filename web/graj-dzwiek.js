// GRAJ: dźwięk. Próbki (też odwrócone), nuty z długością, instrument = własna szyna
// z głośnością, efektem i wskaźnikiem; granie utworu na żywo i zgrywanie do WAV.

import { isPitched, ladder, rateFor, baseNote, STEPS_BAR } from './graj-logika.js';
import { eventsAt, locate, totalSteps, starts, stepSec, groove } from './graj-utwor.js';
import { playWindow } from './graj-ciecie.js';

// Przycięcie, wyciszenia i barwa dźwięku dla danego bufora.
export const shapeOf = (sound, buffer) => (buffer ? playWindow(sound, buffer.duration) : {});

const SR = 44100;
const RELEASE = 0.04;

// Proste bębny liczone wprost (dla piosenek bez bębnów).
export function synthDrum(ctx, cat) {
  const len = { kick: 0.5, snare: 0.25, hat: 0.08 }[cat] || 0.2;
  const buf = ctx.createBuffer(1, Math.floor(len * SR), SR);
  const d = buf.getChannelData(0);
  let ph = 0;
  let lp = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / SR;
    if (cat === 'kick') {
      ph += (2 * Math.PI * (45 + 110 * Math.exp(-t * 28))) / SR;
      d[i] = Math.sin(ph) * Math.exp(-t * 7) * 0.95;
    } else if (cat === 'snare') {
      ph += (2 * Math.PI * 190) / SR;
      const n = Math.random() * 2 - 1;
      lp += 0.35 * (n - lp);
      d[i] = (Math.sin(ph) * Math.exp(-t * 30) * 0.5 + (n - lp) * Math.exp(-t * 18) * 0.7) * 0.9;
    } else {
      const n = Math.random() * 2 - 1;
      lp += 0.6 * (n - lp);
      d[i] = (n - lp) * Math.exp(-t * 60) * 0.7;
    }
  }
  return buf;
}

// Bufor dźwięku; odwrócony liczony raz i trzymany obok.
export function bufferFor(rt, sound) {
  const base = rt.buffers.get(sound.path);
  if (!base || !sound.rev) return base;
  const k = sound.path + '#rev';
  if (!rt.buffers.has(k)) {
    const out = new AudioBuffer({ length: base.length, numberOfChannels: base.numberOfChannels, sampleRate: base.sampleRate });
    for (let c = 0; c < base.numberOfChannels; c++) out.copyToChannel(base.getChannelData(c).slice().reverse(), c);
    rt.buffers.set(k, out);
  }
  return rt.buffers.get(k);
}

// Tempo odtwarzania: pętla nadąża za tempem, nuta gra stopień skali, plus przestrojenie dźwięku.
export function soundRate(sound, deg, song, key) {
  if (sound.cat === 'loop') return song.bpm / song.packBpm;
  const shift = Math.pow(2, (sound.pitch || 0) / 12);
  if (!isPitched(sound.cat) || deg == null) return shift;
  const base = baseNote(sound.path, key);
  return rateFor(ladder(base, key)[deg], base) * shift;
}

// Jeden dźwięk. `gate` = jak długo gra (sekundy), `cut` ucina poprzedni głos o tym samym id.
// `from`/`len` = który kawałek bufora (sekundy), `fadeIn`/`fadeOut` = wyciszenia, `tone` = barwa (-1 ciemniej, +1 jaśniej).
export function voice(ctx, dest, buffer, { when, rate = 1, gain = 0.55, gate = null, cut, id, from = 0, len = null, fadeIn = 0, fadeOut = 0, tone = 0 }) {
  if (!buffer) return;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  const span = Math.max(0.005, Math.min(len ?? buffer.duration - from, buffer.duration - from));
  const natural = span / rate;
  const fin = Math.min(Math.max(0.003, fadeIn), natural * 0.5);
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(gain, when + fin);
  const gated = gate != null && gate < natural;
  const end = gated ? when + Math.max(0.03, gate) : when + natural;
  let node = src;
  if (tone) {
    const f = ctx.createBiquadFilter();
    f.type = tone < 0 ? 'lowpass' : 'highpass';
    f.frequency.value = tone < 0 ? 18000 * Math.pow(0.035, -tone) : 40 * Math.pow(75, tone);
    src.connect(f);
    node = f;
  }
  node.connect(g).connect(dest);
  src.start(when, from);
  if (gated) {
    g.gain.setValueAtTime(gain, Math.max(when + fin, end));
    g.gain.linearRampToValueAtTime(0, end + RELEASE);
    src.stop(end + RELEASE + 0.01);
  } else if (from + span < buffer.duration - 1e-4 || fadeOut > 0) {
    const fo = Math.min(Math.max(0.004, fadeOut), natural - fin);
    g.gain.setValueAtTime(gain, Math.max(when + fin, end - fo));
    g.gain.linearRampToValueAtTime(0, end);
    src.stop(end + 0.01);
  }
  if (cut) {
    const prev = cut[id];
    if (prev && prev.end > when) {
      prev.g.gain.cancelScheduledValues(when);
      prev.g.gain.setValueAtTime(prev.g.gain.value, when);
      prev.g.gain.linearRampToValueAtTime(0, when + 0.012);
      prev.src.stop(when + 0.015);
    }
    cut[id] = { src, g, end };
  }
}

// --- miks: szyna na instrument ------------------------------------------------

function impulse(ctx) {
  const len = Math.floor(2.2 * ctx.sampleRate);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  return buf;
}

export class Mixer {
  constructor(ctx) {
    this.ctx = ctx;
    this.buses = [];
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -8;
    lim.knee.value = 2;
    lim.ratio.value = 20;
    lim.attack.value = 0.002;
    lim.release.value = 0.12;
    const out = ctx.createGain();
    out.gain.value = 0.9;
    lim.connect(out).connect(ctx.destination);
    this.master = lim;
    this.output = out;
    this.ir = null;
  }

  bus(pi) {
    if (!this.buses[pi]) {
      const ctx = this.ctx;
      const input = ctx.createGain();
      const dry = ctx.createGain();
      // bramka: wyciszenie i wyłączenie instrumentu działa od razu, też w środku pętli
      const gate = ctx.createGain();
      const an = ctx.createAnalyser();
      an.fftSize = 512;
      input.connect(dry).connect(gate).connect(an).connect(this.master);
      this.buses[pi] = { input, dry, gate, an, fx: null, fxNodes: [], bpm: 0 };
    }
    return this.buses[pi];
  }

  // Głośność i efekt instrumentu zgodnie z utworem.
  sync(song) {
    song.parts.forEach((p, pi) => {
      const b = this.bus(pi);
      b.input.gain.value = p.vol;
      if (b.fx !== p.fx || (p.fx === 'echo' && b.bpm !== song.bpm)) this.setFx(b, p.fx, song.bpm);
    });
  }

  setFx(b, fx, bpm) {
    const ctx = this.ctx;
    b.fxNodes.forEach((n) => n.disconnect());
    b.fxNodes = [];
    b.input.disconnect();
    b.input.connect(b.dry);
    b.fx = fx;
    b.bpm = bpm;
    b.dry.gain.value = fx === 'filtr' ? 0 : 1;
    const wet = ctx.createGain();
    if (fx === 'pogłos') {
      this.ir = this.ir || impulse(ctx);
      const conv = ctx.createConvolver();
      conv.buffer = this.ir;
      wet.gain.value = 0.35;
      b.input.connect(conv).connect(wet).connect(b.gate);
      b.fxNodes = [conv, wet];
    } else if (fx === 'echo') {
      const d = ctx.createDelay(2);
      d.delayTime.value = 3 * stepSec(bpm);
      const fb = ctx.createGain();
      fb.gain.value = 0.38;
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = 3000;
      wet.gain.value = 0.35;
      b.input.connect(d);
      d.connect(tone).connect(fb).connect(d);
      d.connect(wet).connect(b.gate);
      b.fxNodes = [d, fb, tone, wet];
    } else if (fx === 'filtr') {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 280;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1900;
      wet.gain.value = 1.1;
      b.input.connect(hp).connect(lp).connect(wet).connect(b.gate);
      b.fxNodes = [hp, lp, wet];
    }
  }

  // Poziom instrumentu teraz (0..1), do świecenia na taśmie.
  level(pi) {
    const b = this.buses[pi];
    if (!b) return 0;
    const d = new Float32Array(b.an.fftSize);
    b.an.getFloatTimeDomainData(d);
    let s = 0;
    for (const v of d) s += v * v;
    return Math.min(1, Math.sqrt(s / d.length) * 4);
  }
}

// --- utwór na osi czasu ------------------------------------------------------

// Przejścia: odwrócony dźwięk kończący się dokładnie na początku części utworu.
export function riserPlan(song, rt) {
  if (!song.riser) return [];
  // przejście należy do instrumentu: gra przez jego tor, milknie razem z nim
  const pi = song.parts.findIndex((p) => p.id === (song.riser.part || 'vocals'));
  if (pi < 0 || song.parts[pi].mute) return [];
  const buf = bufferFor(rt, song.riser);
  if (!buf) return [];
  const sd = stepSec(song.bpm);
  const lead = Math.ceil(buf.duration / sd);
  const st = starts(song);
  return song.sections.map((s, si) => (s.riser && si > 0 ? { g: Math.max(0, st[si] - lead), at: st[si] } : null)).filter(Boolean)
    .map((r) => ({ ...r, pi, offset: (r.at - r.g) * sd - buf.duration }));
}

// Wszystko, co zaczyna grać na kroku utworu `g`.
export function scheduleStep(ctx, mixer, rt, song, g, when, cut, risers, all = false) {
  const sd = stepSec(song.bpm);
  const { si, ps } = locate(song, g);
  for (const ev of eventsAt(song, si, ps, all)) {
    const snd = ev.sound;
    const gated = ev.lane === 'melody' || snd.cat === 'loop' || snd.cat === 'phrase';
    // pętle i frazy trzymają siatkę; swing i „jak człowiek” dotyczą pojedynczych uderzeń i nut
    const gr = snd.cat === 'loop' || snd.cat === 'phrase' ? { dt: 0, gain: 1 } : groove(song, ps);
    const buf = bufferFor(rt, snd);
    voice(ctx, mixer.bus(ev.pi).input, buf, {
      ...shapeOf(snd, buf),
      when: Math.max(0, when + gr.dt), rate: soundRate(snd, ev.deg, song, rt.key), gain: 0.55 * (snd.vol ?? 1) * gr.gain,
      gate: gated ? ev.len * sd : null, cut, id: ev.lane === 'melody' ? `${ev.pi}:m:${ev.deg}` : `${ev.pi}:${ev.lane}`,
    });
  }
  for (const r of risers) {
    if (r.g === g && r.offset >= 0) {
      voice(ctx, mixer.bus(r.pi).input, bufferFor(rt, song.riser), { when: when + r.offset, gain: 0.5 * (song.riser.vol ?? 1) });
    }
  }
}

// Zgrany plik nigdy nie przekracza 0,95 (limiter w Web Audio przepuszcza pierwsze ms).
export function safePeak(buf, ceiling = 0.95) {
  let peak = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    for (const v of buf.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
  }
  if (peak <= ceiling) return peak;
  const k = ceiling / peak;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] *= k;
  }
  return ceiling;
}

// Zgranie utworu (albo kawałka [od, do) w krokach) do bufora, bez głośników.
export async function renderSong(song, rt, range = null) {
  const [a, b] = range || [0, totalSteps(song)];
  const sd = stepSec(song.bpm);
  const ctx = new OfflineAudioContext(2, Math.ceil(((b - a) * sd + 2.5) * SR), SR);
  const mixer = new Mixer(ctx);
  mixer.sync(song);
  const cut = {};
  const risers = riserPlan(song, rt);
  for (let g = a; g < b; g++) scheduleStep(ctx, mixer, rt, song, g, (g - a) * sd, cut, risers);
  const buf = await ctx.startRendering();
  safePeak(buf);
  return buf;
}

export function encodeWav(buf) {
  const ch = buf.numberOfChannels;
  const n = buf.length;
  const out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const str = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  out.setUint32(4, 36 + n * ch * 2, true);
  str(8, 'WAVEfmt ');
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, ch, true);
  out.setUint32(24, buf.sampleRate, true);
  out.setUint32(28, buf.sampleRate * ch * 2, true);
  out.setUint16(32, ch * 2, true);
  out.setUint16(34, 16, true);
  str(36, 'data');
  out.setUint32(40, n * ch * 2, true);
  const chans = [...Array(ch)].map((_, c) => buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const v = Math.max(-1, Math.min(1, chans[c][i]));
      out.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([out], { type: 'audio/wav' });
}

// Granie na żywo z wyprzedzeniem. get() -> { song, rt, range: [od, do) | null }.
export class Player {
  constructor(ctx, get, onStep) {
    this.ctx = ctx;
    this.get = get;
    this.onStep = onStep;
    this.mixer = new Mixer(ctx);
    this.cut = {};
    this.timer = null;
    this.g = 0;
    this.synced = null;
    this.queued = null; // skok do kroku utworu na początku następnego taktu
    this.fresh = false;
    this.gv = []; // ostatnia zaplanowana wartość bramki każdego instrumentu
  }

  get playing() {
    return this.timer != null;
  }

  start(from = 0) {
    if (this.timer) this.stop();
    this.g = from;
    this.queued = null;
    this.fresh = true;
    this.gv = [];
    this.next = this.ctx.currentTime + 0.06;
    this.timer = setInterval(() => this.tick(), 25);
    this.tick();
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    this.queued = null;
    this.hush();
    this.onStep(-1);
  }

  // Przeskok w inne miejsce utworu, równo z początkiem następnego taktu.
  queue(g) {
    this.queued = g;
  }

  // Które instrumenty słychać na kroku utworu g (1 = gra, 0 = cisza).
  audible(song, g) {
    const sec = song.sections[locate(song, g).si];
    return song.parts.map((p) => (!p.mute && sec.on.includes(p.id) ? 1 : 0));
  }

  gateAt(song, g, when) {
    this.audible(song, g).forEach((x, pi) => {
      if (this.gv[pi] === x) return;
      this.mixer.bus(pi).gate.gain.setTargetAtTime(x, when, 0.004);
      this.gv[pi] = x;
    });
  }

  // Po zmianie utworu (wycisz, włącz, wyłącz): bramki od razu, bez czekania na krok.
  refresh() {
    if (!this.timer) return;
    const { song } = this.get();
    const now = this.ctx.currentTime;
    const sd = stepSec(song.bpm);
    const total = totalSteps(song);
    const k0 = this.nowStep();
    this.gv = [];
    song.parts.forEach((_, pi) => this.mixer.bus(pi).gate.gain.cancelScheduledValues(now));
    this.gateAt(song, Math.min(k0, total - 1), now);
    for (let k = k0 + 1; k < this.g; k++) this.gateAt(song, Math.min(k, total - 1), this.next - (this.g - k) * sd);
  }

  sync(song) {
    if (this.synced !== song) {
      this.mixer.sync(song);
      this.synced = song;
    }
  }

  tick() {
    const { song, rt, range } = this.get();
    this.sync(song);
    const total = totalSteps(song);
    const sd = stepSec(song.bpm);
    const risers = range ? [] : riserPlan(song, rt);
    while (this.next < this.ctx.currentTime + 0.12) {
      // zmiany miejsca (skok, pętla części) zawsze równo z taktem, bez urywania
      const bar = this.g % STEPS_BAR === 0;
      if (this.queued != null && (bar || this.fresh)) {
        this.g = this.queued;
        this.queued = null;
      } else if (range && (this.g < range[0] || this.g >= range[1]) && (bar || this.fresh)) {
        this.g = range[0];
      }
      if (this.g >= total) this.g = range ? range[0] : 0;
      this.fresh = false;
      this.gateAt(song, this.g, this.next);
      scheduleStep(this.ctx, this.mixer, rt, song, this.g, this.next, this.cut, risers, true);
      const g = this.g;
      setTimeout(() => this.timer && this.onStep(g), Math.max(0, (this.next - this.ctx.currentTime) * 1000));
      this.g += 1;
      this.next += sd;
    }
  }

  // Krok utworu, który słychać teraz (do nagrywania granego na żywo).
  nowStep() {
    const { song } = this.get();
    const back = (this.next - this.ctx.currentTime) / stepSec(song.bpm);
    return Math.max(0, this.g - Math.round(back));
  }

  // Dźwięk grany palcem przez szynę instrumentu (z jego efektem).
  hit(sound, deg, pi, gate = null) {
    const { song, rt } = this.get();
    this.sync(song);
    const buf = bufferFor(rt, sound);
    // instrument wyciszony bramką: granie palcem i tak słychać (wprost, bez efektu)
    const into = this.timer && this.gv[pi] === 0 ? this.mixer.master : this.mixer.bus(pi).input;
    voice(this.ctx, into, buf, {
      ...shapeOf(sound, buf),
      when: this.ctx.currentTime + 0.005, rate: soundRate(sound, deg, song, rt.key), gain: 0.55 * (sound.vol ?? 1),
      gate, cut: this.cut, id: `hit:${pi}:${deg}`,
    });
  }

  // Podgląd dźwięku z listy (bez efektów, krótko przy długich pętlach).
  preview(buffer, rate = 1) {
    voice(this.ctx, this.mixer.master, buffer, { when: this.ctx.currentTime + 0.005, rate, gate: 4, cut: this.cut, id: 'preview' });
  }

  hush() {
    const t = this.ctx.currentTime;
    for (const v of Object.values(this.cut)) {
      if (v.end <= t) continue;
      v.g.gain.cancelScheduledValues(t);
      v.g.gain.setValueAtTime(v.g.gain.value, t);
      v.g.gain.linearRampToValueAtTime(0, t + 0.03);
      v.src.stop(t + 0.04);
    }
    this.cut = {};
  }
}
