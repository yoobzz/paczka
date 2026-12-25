// DŹWIĘK chopów: każdy gra raz, od razu i do końca, także wtedy, gdy muzyka stoi.
// Idzie przez te same efekty, to samo nagranie i ten sam dziennik co pady.

import { ringing } from './chopy-logika.js';
import { LEVEL } from './skos-logika.js';

const SOON = 0.005; // tyle sekund potrzeba, żeby zdążyć przed dźwiękiem
const FADE = 0.004; // ucięty chop cichnie bez trzasku

// Chop od tyłu powstaje raz.
const turned = new WeakMap();
function backwards(buffer) {
  if (!turned.has(buffer)) {
    const { length, sampleRate } = buffer;
    const out = new AudioBuffer({ length, sampleRate, numberOfChannels: 2 });
    for (const ch of [0, 1]) out.copyToChannel(buffer.getChannelData(ch).toReversed(), ch);
    turned.set(buffer, out);
  }
  return turned.get(buffer);
}

export class Shots {
  constructor(sound) {
    Object.assign(this, { sound, list: [] });
  }

  // `rate` zmienia wysokość, a `about` trafia do dziennika i do wideo: czyj to chop i jak wygląda.
  strike(key, { buffer, gain, rate = 1 }, about) {
    const { sound } = this;
    if (!sound.ctx) sound.open();
    const { ctx } = sound;
    ctx.resume(); // przeglądarka mogła wstrzymać dźwięk
    const t = ctx.currentTime + SOON;
    this.cut((other) => other === key, t);
    const back = sound.effect?.id === 'back' && sound.effect.at <= t;
    const src = ctx.createBufferSource(),
      volume = ctx.createGain();
    src.buffer = back ? backwards(buffer) : buffer;
    src.playbackRate.value = rate;
    volume.gain.value = LEVEL * gain;
    src.connect(volume).connect(sound.master);
    src.start(t);
    const hit = { ...about, key, t, end: t + buffer.duration / rate, back };
    this.list = [...this.list.filter((shot) => shot.hit.end > t), { hit, src, volume }];
    if (!sound.running) for (const strip of sound.strips) strip.resume(sound.frame(t));
    sound.log.shot(hit, sound.oldest);
  }

  // Ucisz te chopy, których klucz spełnia `which`.
  cut(which, t = this.sound.ctx?.currentTime) {
    for (const { hit, src, volume } of this.list) {
      if (hit.end <= t || hit.cut || !which(hit.key)) continue;
      hit.cut = t;
      volume.gain.setTargetAtTime(0, t, FADE);
      src.stop(t + 8 * FADE);
    }
  }

  // Co teraz słychać. Z tego ruszają się pady.
  ringing() {
    return this.list.length ? ringing(this.list.map(({ hit }) => hit), this.sound.reaching) : [];
  }
}
