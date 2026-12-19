import { partInfo, partOf, fmtTime } from './graj-logika.js';
import {
  makeMix,
  selectColumn,
  shuffle,
  valid,
  mutate,
  addHit,
  validLoop,
  renderLoop,
  defaultKeys,
  assignKey,
  shortcut,
  freeKey,
  withLoopKeys,
} from './skos-logika.js';
import { cover } from './okladka.js';
import { connectTape, downloadWav } from './magnetofon.js';

const $ = (s) => document.querySelector(s),
  matrix = $('#matrix'),
  play = $('#play'),
  hint = $('#hint');
const glyphs = {
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2q-2 1-2 3M12 17v.1',
  wav: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  play: 'M6 4v16l13-8z',
  stop: 'M5 5h14v14H5z',
  undo: 'M9 4 3 10l6 6M3 10h11q7 0 7 6v3',
  shuffle: 'M3 6h3c6 0 6 12 12 12h3m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-3-3 3 3-3 3',
  time: 'M12 3v17m-6-6 6 6 6-6',
  mute: 'M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6m3-9q5 6 0 12',
  off: 'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m-6 0 6-6',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  open: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0M12 14v3',
};
function icon(name) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + glyphs[name] + '"/></svg>';
}
for (const id of ['help', 'wav', 'undo', 'shuffle', 'play'])
  $('#' + id).insertAdjacentHTML('afterbegin', icon(id));

const jid = location.pathname.split('/').pop();
const other = new URLSearchParams(location.search).get('other') || '';
const labels = {
  Drums: 'Bębny',
  Bass: 'Bas',
  Guitar: 'Gitara',
  Vocals: 'Wokal',
  Keys: 'Klawisze',
  'Synths & Other': 'Inne',
};
const dnaLabels = ['Oryginał', 'Powtórki', 'Zamiana', 'Wstecz', 'Rozsypka'];
const beat = $('#beats');
beat.innerHTML = '<i></i>'.repeat(8);
let rows, names, pack, mixes, key, frames, rate, count;
let recording = null,
  mapping = false,
  target = null,
  bindings = {};
let side = 0,
  ctx,
  running = false,
  started = 0,
  master,
  raf,
  gesture,
  tape;
const undo = [[], []],
  voices = [],
  state = () => mixes[side];
const level = () => 0.97 / Math.max(1, rows.length * 0.81);
const pads = [],
  tracks = [];

function unpack(info, bytes) {
  const pcm = new Int16Array(bytes);
  const { columns } = info;
  frames = info.frames;
  rate = info.rate;
  count = columns.length;
  const parts = Object.keys(labels).filter((p) => columns.some((col) => col.parts.includes(p)));
  matrix.style.setProperty('--rows', Math.max(4, parts.length));
  names = parts.map((p) => labels[p]);
  rows = parts.map(() => Array(count).fill(null));
  let pos = 0;
  columns.forEach((col, c) => {
    for (const part of col.parts) {
      const sound = new AudioBuffer({ length: frames, sampleRate: rate, numberOfChannels: 2 });
      const left = sound.getChannelData(0),
        right = sound.getChannelData(1);
      for (let f = 0; f < frames; f++) {
        left[f] = pcm[pos++] / 32768;
        right[f] = pcm[pos++] / 32768;
      }
      rows[parts.indexOf(part)][c] = sound;
    }
  });
  if (pos !== pcm.length) throw Error('Niepełny dźwięk. Odśwież stronę.');
  const times = columns.map((col) => fmtTime(col.at));
  matrix.style.setProperty('--cols', count);
  matrix.innerHTML =
    '<div class="label">Fragment</div>' +
    times
      .map(
        (t, c) =>
          '<button class="head ' +
          (columns[c].source ? 'second' : '') +
          '" data-col="' +
          c +
          '" title="Zagraj fragment od ' +
          t +
          '">' +
          icon('time') +
          t +
          '</button>',
      )
      .join('') +
    '<div class="bank-label">Pętle</div><div></div>' +
    rows
      .map((row, r) => {
        const color = partInfo(partOf(parts[r])).color;
        return (
          '<div class="track" style="--c:' +
          color +
          '"><button class="mute"></button><button class="lock"></button></div>' +
          row
            .map(
              (clip, c) =>
                '<button class="pad" aria-label="' +
                names[r] +
                ' ' +
                times[c] +
                '" data-r="' +
                r +
                '" data-c="' +
                c +
                '" style="--c:' +
                color +
                '"' +
                (clip ? '' : ' disabled') +
                '>' +
                (clip ? wave(clip) : '–') +
                '</button>',
            )
            .join('') +
          '<div class="bank" style="--c:' +
          color +
          '"></div>' +
          '<button class="record" aria-label="Loop · ' +
          names[r] +
          '" title="Nagraj sekwencję · ' +
          names[r] +
          '">Loop</button>'
        );
      })
      .join('');
  pads.push(...matrix.querySelectorAll('.pad'));
  tracks.push(...matrix.querySelectorAll('.track'));
}

function wave(clip) {
  const peaks = [],
    left = clip.getChannelData(0),
    right = clip.getChannelData(1);
  for (let j = 0; j < 76; j++) {
    let p = 0;
    for (let k = Math.floor((j * frames) / 76); k < ((j + 1) * frames) / 76; k += 4)
      p = Math.max(p, Math.abs(left[k]), Math.abs(right[k]));
    peaks.push(p);
  }
  const max = Math.max(0.0001, ...peaks);
  return (
    '<svg viewBox="0 0 228 60" preserveAspectRatio="none" aria-hidden="true">' +
    peaks
      .map((v, i) => {
        const h = 1 + 28 * (v / max) ** 0.75;
        return '<rect x="' + 3 * i + '" y="' + (30 - h) + '" width="2.15" height="' + 2 * h + '" rx="1"/>';
      })
      .join('') +
    '</svg>'
  );
}

function restoreTools(saved) {
  rows.forEach((row, r) => {
    const loops = saved?.loops?.[r];
    if (Array.isArray(loops))
      for (const loop of loops) row.push(validLoop(loop, row, count, frames) ? loop : null);
  });
  const targets = ['play', 'shuffle', 'undo', 'a', 'b', 'wav', 'saveLive'];
  for (const id of targets) $('#' + id).dataset.binding = id;
  matrix.querySelectorAll('.head').forEach((el, c) => (el.dataset.binding = 'col-' + c));
  tracks.forEach((track, r) => {
    track.querySelector('.mute').dataset.binding = 'mute-' + r;
    track.querySelector('.lock').dataset.binding = 'lock-' + r;
    const record = track.parentElement.querySelectorAll('.record')[r];
    record.dataset.binding = 'loop-' + r;
    record.dataset.r = r;
    record.onclick = (e) => (e.shiftKey ? toggleMute(r) : toggleRecord(r));
  });
  for (const p of pads) if (!p.disabled) p.dataset.binding = 'pad-' + p.dataset.r + '-' + p.dataset.c;
  drawLoops();
  bindings = defaultKeys(rows, count);
  if (saved?.bindings && typeof saved.bindings === 'object' && !Array.isArray(saved.bindings)) {
    const allowed = new Set([...document.querySelectorAll('[data-binding]')].map((b) => b.dataset.binding));
    bindings = {};
    for (const [letter, action] of Object.entries(saved.bindings)) {
      if (shortcut({ key: letter }) === letter && allowed.has(action))
        bindings = assignKey(bindings, action, letter);
    }
  }
  if (!saved?.autoLoopKeys) bindings = withLoopKeys(bindings, rows, count);
  showKeys();
}

function drawLoops() {
  const banks = matrix.querySelectorAll('.bank');
  let max = 0;
  banks.forEach((bank, r) => {
    bank.replaceChildren();
    rows[r].forEach((loop, c) => {
      if (c < count || !loop) return;
      const tile = document.createElement('div');
      tile.className = 'take';
      const p = document.createElement('button');
      p.className = 'pad';
      p.dataset.r = r;
      p.dataset.c = c;
      p.dataset.binding = 'pad-' + r + '-' + c;
      const number = c - count + 1;
      p.setAttribute('aria-label', names[r] + ' · Pętla ' + number);
      p.innerHTML = '<span>↻' + number + '</span>' + wave(loopBuffer(r, loop, 0));
      const remove = document.createElement('button');
      remove.className = 'remove';
      remove.textContent = '×';
      remove.setAttribute('aria-label', 'Usuń pętlę ' + number + ' · ' + names[r]);
      remove.onclick = () => removeLoop(r, c);
      tile.append(p, remove);
      bank.append(tile);
    });
    max = Math.max(max, bank.childElementCount);
  });
  matrix.classList.toggle('has-loops', max > 0);
  matrix.style.setProperty('--bank-width', max > 1 ? 'clamp(90px,22vw,210px)' : 'clamp(48px,11vw,137px)');
  pads.splice(0, pads.length, ...matrix.querySelectorAll('.pad'));
}
function removeLoop(r, c) {
  if (
    recording ||
    mapping ||
    !confirm('Usunąć pętlę ' + (c - count + 1) + ' z rzędu „' + names[r] + '” z obu wersji?')
  )
    return;
  rows[r][c] = null;
  const repair = (mix) => {
    if (mix.picks[r] === c) mix.picks[r] = rows[r].findIndex(Boolean);
    return mix;
  };
  mixes.forEach(repair);
  undo.forEach((list, i) => {
    undo[i] = list.map((entry) => JSON.stringify(repair(JSON.parse(entry))));
  });
  bindings = assignKey(bindings, 'pad-' + r + '-' + c, null);
  drawLoops();
  showKeys();
  update();
  hint.textContent = 'Usunięto pętlę. Oryginalne fragmenty są nadal dostępne.';
}

function showKeys() {
  for (const b of document.querySelectorAll('[data-binding]')) {
    const letter = Object.keys(bindings).find((k) => bindings[k] === b.dataset.binding);
    if (letter) {
      b.dataset.shortcut = letter;
      b.setAttribute('aria-keyshortcuts', b.dataset.r !== undefined ? letter + ' Shift+' + letter : letter);
    } else {
      delete b.dataset.shortcut;
      b.removeAttribute('aria-keyshortcuts');
    }
    b.classList.toggle('target', b === target);
  }
}
function setMapping(on) {
  mapping = on;
  target = null;
  document.body.classList.toggle('mapping', on);
  $('#keys').setAttribute('aria-pressed', on);
  $('#keybar').hidden = !on;
  $('#keyStatus').textContent = 'Kliknij przycisk i naciśnij klawisz. Backspace usuwa skrót.';
  showKeys();
  update();
}
function editKeys(e) {
  if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || $('dialog').open) return;
  if (e.key === 'Escape') {
    if (mapping) setMapping(false);
    else if (recording) finishRecording(true);
    return;
  }
  if (e.target.matches('input:not([type=range]),select,textarea,[contenteditable=true]')) return;
  const letter = shortcut(e);
  if (mapping) {
    if (!target || (!letter && !['Backspace', 'Delete'].includes(e.key))) return;
    e.preventDefault();
    if (e.repeat) return;
    const clear = ['Backspace', 'Delete'].includes(e.key);
    const moved = !clear && bindings[letter] && bindings[letter] !== target.dataset.binding;
    bindings = assignKey(bindings, target.dataset.binding, clear ? null : letter);
    $('#keyStatus').textContent =
      (clear ? 'Usunięto skrót.' : (moved ? 'Przeniesiono klawisz ' : 'Przypisano klawisz ') + letter + '.') +
      ' Wybierz kolejny przycisk lub kliknij „Gotowe”.';
    target = null;
    showKeys();
    save();
    return;
  }
  if (e.code === 'Space' && !e.target.matches('button,a')) {
    e.preventDefault();
    if (!e.repeat) play.click();
    return;
  }
  if (!letter || !Object.hasOwn(bindings, letter)) return;
  e.preventDefault();
  if (e.repeat) return;
  const b = document.querySelector('[data-binding="' + bindings[letter] + '"]');
  if (!b) return;
  if (e.shiftKey && b.dataset.r !== undefined) {
    toggleMute(+b.dataset.r);
    return;
  }
  if (b.disabled) return;
  if (b.classList.contains('pad')) choose(b);
  else b.click();
}
function bindKeys() {
  $('#keys').disabled = false;
  $('#keys').onclick = () => setMapping(!mapping);
  $('#doneKeys').onclick = () => setMapping(false);
  $('#resetKeys').onclick = () => {
    bindings = withLoopKeys(defaultKeys(rows, count), rows, count);
    target = null;
    showKeys();
    save();
    $('#keyStatus').textContent = 'Przywrócono domyślne klawisze.';
  };
  document.addEventListener(
    'click',
    (e) => {
      if (!mapping) return;
      const button = e.target.closest('[data-binding]');
      if (!button) return;
      e.preventDefault();
      e.stopPropagation();
      target = button;
      showKeys();
      $('#keyStatus').textContent =
        (button.getAttribute('aria-label') || button.textContent.trim()) +
        ' · wybierz klawisz lub naciśnij Backspace.';
    },
    true,
  );
  document.addEventListener('keydown', editKeys);
}

function remember() {
  const h = undo[side];
  h.push(JSON.stringify(state()));
  if (h.length > 60) h.shift();
}

function save() {
  const loops = rows.map((row) => row.slice(count));
  try {
    localStorage.setItem(key, JSON.stringify({ mixes, side, loops, bindings, autoLoopKeys: true }));
  } catch {
    $('#note').textContent = 'Brak miejsca na zapis w przeglądarce. Pobierz WAV przed wyjściem.';
  }
}

function update() {
  const s = state();
  for (const p of pads) {
    const r = +p.dataset.r,
      c = +p.dataset.c;
    const live = recording?.r === r && recording.hits.length;
    const picked = live ? recording.hits.at(-1)[1] : s.picks[r];
    if (c >= count && picked === c && p.getAttribute('aria-pressed') !== 'true') {
      const tile = p.parentElement,
        bank = tile.parentElement;
      const left = tile.offsetLeft,
        right = left + tile.offsetWidth;
      if (left < bank.scrollLeft) bank.scrollLeft = left;
      else if (right > bank.scrollLeft + bank.clientWidth) bank.scrollLeft = right - bank.clientWidth;
    }
    p.setAttribute('aria-pressed', picked === c);
    p.classList.toggle('armed', recording?.r === r && c < count);
    if (c >= count) p.disabled = !!recording && recording.r === r;
    p.classList.toggle('off', !live && s.muted[r]);
    p.classList.toggle('frozen', s.locks[r]);
    p.setAttribute('aria-disabled', (!mapping && s.locks[r]) || p.disabled);
  }
  tracks.forEach((track, r) => {
    const [m, l] = track.children;
    m.disabled = l.disabled = recording?.r === r;
    const rec = matrix.querySelectorAll('.record')[r];
    const active = recording?.r === r;
    rec.disabled = !mapping && (s.locks[r] || (!!recording && !active));
    rec.classList.toggle('active', active);
    rec.setAttribute('aria-pressed', active);
    rec.textContent = active ? (recording.hits.length ? 'Zapisz' : 'Czekam') : 'Loop';
    rec.setAttribute('aria-label', rec.textContent + ' · ' + names[r]);
    m.innerHTML = icon(s.muted[r] ? 'off' : 'mute') + names[r];
    l.innerHTML = icon(s.locks[r] ? 'lock' : 'open');
    m.setAttribute('aria-pressed', s.muted[r]);
    l.setAttribute('aria-pressed', s.locks[r]);
    m.title = (s.muted[r] ? 'Włącz ' : 'Wycisz ') + names[r];
    l.title = (s.locks[r] ? 'Odblokuj ' : 'Zablokuj ') + names[r];
    m.setAttribute('aria-label', m.title);
    l.setAttribute('aria-label', l.title);
  });
  $('#a').setAttribute('aria-pressed', side === 0);
  $('#b').setAttribute('aria-pressed', side === 1);
  $('#undo').disabled = !mapping && (!!recording || !undo[side].length);
  $('#a').disabled = $('#b').disabled = $('#keys').disabled = !!recording;
  $('#dna').disabled = !!recording || mapping;
  $('#other').disabled = !!recording || mapping || $('#other').length === 1;
  matrix.querySelectorAll('.remove').forEach((b) => (b.disabled = !!recording));

  $('#shuffle').disabled =
    !mapping &&
    (!!recording || rows.every((row, i) => s.muted[i] || s.locks[i] || row.filter(Boolean).length < 2));
  $('#wav').disabled = !mapping && (!!recording || s.muted.every(Boolean));
  $('#dna').value = s.dna;
  $('output').textContent = dnaLabels[s.dna];
  document
    .querySelectorAll('.head')
    .forEach((el) => (el.disabled = !mapping && (!!recording || s.locks.every(Boolean))));
  save();
  if (running) sync();
}

function loopBuffer(i, loop, dna) {
  const out = new AudioBuffer({ length: frames, sampleRate: rate, numberOfChannels: 2 });
  for (let ch = 0; ch < 2; ch++) {
    const cache = [];
    const channel = renderLoop(
      loop,
      frames,
      (col) => (cache[col] ??= mutate(rows[i][col].getChannelData(ch), dna)),
    );
    out.copyToChannel(channel, ch);
  }
  return out;
}

function soundAt(i, col = state().picks[i]) {
  const original = rows[i][col],
    dna = state().dna;
  if (col >= count) return loopBuffer(i, original, dna);
  if (!dna) return original;
  const altered = new AudioBuffer({ length: frames, sampleRate: rate, numberOfChannels: 2 });
  for (let c = 0; c < 2; c++) altered.copyToChannel(mutate(original.getChannelData(c), dna), c);
  return altered;
}

function toggleRecord(r) {
  if (recording) {
    if (recording.r === r) finishRecording(!recording.hits.length);
    return;
  }
  if (state().locks[r]) return;
  recording = { r, hits: [], start: null, phase: 0 };
  $('#recStatus').hidden = false;
  $('#recText').textContent = names[r] + ' · zagraj pierwszy pad w tym rzędzie. Masz dwa takty.';
  update();
}
function strike(c) {
  if (!running) start();
  const take = recording;
  const when = Math.max(started, ctx.currentTime + 0.008);
  if (take.start === null) {
    take.start = when;
    // W tle przeglądarka może wstrzymać animację, gdy dźwięk dalej gra.
    const checkEnd = () => {
      if (recording !== take) return;
      const left = take.start + frames / rate - ctx.currentTime;
      if (left <= 0) finishRecording(false);
      else take.timer = setTimeout(checkEnd, Math.max(10, left * 1000));
    };
    checkEnd();
    take.phase = Math.round((when - started) * rate) % frames;
  }
  const at = Math.round((when - take.start) * rate);
  if (at >= frames) {
    finishRecording(false);
    return;
  }
  addHit(take.hits, at, c);
  $('#recText').textContent =
    names[take.r] +
    ' · nagrywam (' +
    take.hits.length +
    '). Kliknij „Zapisz” lub graj do końca dwóch taktów.';
  replaceVoice(take.r, 'hit', soundAt(take.r, c), when, 0);
  update();
}

function finishRecording(cancel) {
  const take = recording;
  if (!take) return;
  clearTimeout(take.timer);
  recording = null;
  $('#recStatus').hidden = true;
  const { r, hits, phase } = take;
  matrix.querySelectorAll('.record')[r].style.removeProperty('--progress');
  if (cancel || !hits.length) {
    hint.textContent = 'Nagranie anulowane.';
  } else {
    remember();
    const c = rows[r].push({ phase, hits }) - 1;
    const letter = freeKey(bindings, r);
    if (letter) bindings[letter] = 'pad-' + r + '-' + c;
    state().picks[r] = c;
    state().muted[r] = false;
    drawLoops();
    showKeys();
    hint.textContent =
      names[r] +
      ' · pętla ' +
      (c - count + 1) +
      (letter
        ? ' · klawisz ' + letter + '. Shift + ' + letter + ' wycisza ścieżkę.'
        : ' · brak wolnych klawiszy. Zmień przypisania w „Klawiszach”.');
  }
  update();
}

// Wszystkie zmiany startują w tej samej fazie pętli. Krótka rampa chroni przed trzaskiem.
function sync() {
  const s = state();
  const changes = [];
  rows.forEach((row, i) => {
    if (recording?.r === i && recording.hits.length) return;
    const id = s.muted[i] ? null : s.picks[i] + '-' + s.dna;
    if ((voices[i]?.id ?? null) === id) return;
    changes.push({ i, id, buffer: id ? soundAt(i) : null });
  });
  const time = Math.max(started, ctx.currentTime + 0.008);
  const offset = (time - started) % (frames / rate);
  for (const { i, id, buffer } of changes) replaceVoice(i, id, buffer, time, offset);
}

function replaceVoice(i, id, buffer, time, offset) {
  const old = voices[i];
  if (old) {
    old.gain.gain.setTargetAtTime(0, time, 0.005);
    old.src.stop(time + 0.04);
    voices[i] = null;
  }
  if (buffer) {
    const src = ctx.createBufferSource(),
      gain = ctx.createGain();
    src.buffer = buffer;
    src.loop = true;
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(level(), time, 0.005);
    src.connect(gain).connect(master);
    src.start(time, offset);
    voices[i] = { id, src, gain };
  }
}
function frame() {
  if (!running) return;
  const fraction = ((Math.max(0, ctx.currentTime - started) * rate) / frames) % 1;
  matrix.style.setProperty('--pos', fraction * 100 + '%');
  for (let i = 0; i < 8; i++) beat.children[i].classList.toggle('lit', i === Math.floor(fraction * 8));
  if (recording?.hits.length) {
    const progress = Math.max(0, ((ctx.currentTime - recording.start) * rate) / frames);
    if (progress >= 1) finishRecording(false);
    else
      matrix.querySelectorAll('.record')[recording.r].style.setProperty('--progress', progress * 100 + '%');
  }
  raf = requestAnimationFrame(frame);
}

function start() {
  if (running) return;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.connect(ctx.destination);
    tape = connectTape(ctx, master);
  }
  ctx.resume();
  started = ctx.currentTime + (recording ? 0.01 : 0.05);
  running = true;
  sync();
  play.innerHTML = icon('stop') + 'Stop';
  matrix.style.setProperty('--tick', '2px');
  frame();
}
function stop() {
  running = false;
  if (recording) finishRecording(false);
  cancelAnimationFrame(raf);
  for (const v of voices)
    if (v) {
      v.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.005);
      v.src.stop(ctx.currentTime + 0.04);
    }
  voices.length = 0;
  matrix.style.removeProperty('--pos');
  matrix.style.removeProperty('--tick');
  for (const b of beat.children) b.classList.remove('lit');
  play.innerHTML = icon('play') + 'Graj';
}
play.onclick = () => (running ? stop() : start());
function choose(p) {
  if (p.disabled) return;
  const r = +p.dataset.r,
    c = +p.dataset.c,
    s = state();
  if (s.locks[r]) {
    hint.textContent = 'Odblokuj ścieżkę, żeby zmienić jej fragment.';
    return;
  }
  if (recording?.r === r) {
    if (c < count) strike(c);
    return;
  }
  if (s.picks[r] !== c || s.muted[r]) {
    if (!gesture || !gesture.saved) remember();
    if (gesture) gesture.saved = true;
    s.picks[r] = c;
    s.muted[r] = false;
    update();
  }
  hint.textContent = p.getAttribute('aria-label') + '. Kliknij kłódkę, żeby zachować ten fragment.';
  start();
}
function toggleMute(r) {
  if (recording?.r === r) finishRecording(!recording.hits.length);
  tracks[r].querySelector('.mute').click();
}
function bind() {
  bindKeys();
  $('#cancel').onclick = () => finishRecording(true);
  matrix.onpointerdown = (e) => {
    const p = e.target.closest('.pad');
    if (mapping || e.shiftKey || !p || p.disabled || e.button !== 0 || !e.isPrimary) return;
    if (p.closest('.bank') && e.pointerType === 'touch') return;
    gesture = { id: e.pointerId, saved: false, last: p };
    matrix.setPointerCapture(e.pointerId);
    choose(p);
  };
  matrix.onpointermove = (e) => {
    if (!gesture || e.pointerId !== gesture.id) return;
    const p = document.elementFromPoint(e.clientX, e.clientY)?.closest('.pad');
    if (p && p !== gesture.last) {
      gesture.last = p;
      choose(p);
    }
  };
  matrix.onlostpointercapture = () => (gesture = null);
  matrix.addEventListener('click', (e) => {
    const p = e.target.closest('.pad');
    if (!p) return;
    if (e.shiftKey) toggleMute(+p.dataset.r);
    else if (!e.detail || p.closest('.bank')) choose(p);
  });
  tracks.forEach((track, r) => {
    const [m, l] = track.children;
    m.onclick = () => {
      remember();
      state().muted[r] = !state().muted[r];
      update();
      hint.textContent = state().muted.every(Boolean)
        ? 'Wszystkie ścieżki są wyciszone. Kliknij nazwę, żeby ją włączyć.'
        : names[r] + (state().muted[r] ? ' · wyciszono.' : ' · włączono.');
    };
    l.onclick = () => {
      remember();
      state().locks[r] = !state().locks[r];
      update();
      hint.textContent =
        names[r] + (state().locks[r] ? ' · fragment zablokowany.' : ' · możesz znów zmieniać fragment.');
    };
  });

  document.querySelectorAll('.head').forEach(
    (el, c) =>
      (el.onclick = () => {
        remember();
        selectColumn(state(), rows, c);
        update();
        start();
        hint.textContent =
          'Fragment od ' +
          el.textContent +
          (state().locks.some(Boolean)
            ? ' z zachowaniem blokad.'
            : '. Przeciągnij po skosie, żeby zrobić własną wersję.');
      }),
  );
  $('#shuffle').onclick = () => {
    remember();
    shuffle(state(), rows);
    update();
    start();
    hint.textContent = 'Nowy miks. Kliknij „Cofnij”, żeby wrócić do poprzedniego.';
  };
  $('#dna').oninput = (e) => {
    remember();
    state().dna = +e.target.value;
    update();
    start();
  };
  $('#undo').onclick = () => {
    if (undo[side].length) {
      mixes[side] = JSON.parse(undo[side].pop());
      update();
      hint.textContent = 'Przywrócono poprzedni miks.';
    }
  };
  ['a', 'b'].forEach(
    (id, i) =>
      ($('#' + id).onclick = () => {
        side = i;
        update();
        hint.textContent = 'Wersja ' + id.toUpperCase() + '. Zmiany dotyczą tylko tej wersji.';
      }),
  );

  document.addEventListener('click', (e) => {
    if (e.detail && document.activeElement?.tagName === 'BUTTON') document.activeElement.blur();
  });

  $('#wav').onclick = () => {
    const out = new AudioBuffer({ length: frames, sampleRate: rate, numberOfChannels: 2 });
    rows.forEach((_, i) => {
      if (state().muted[i]) return;
      const sound = soundAt(i);
      const gain = level();
      for (let c = 0; c < 2; c++) {
        const dst = out.getChannelData(c),
          src = sound.getChannelData(c);
        for (let j = 0; j < frames; j++) dst[j] += gain * src[j];
      }
    });
    downloadWav(out, pack.title + ' - Na skos ' + (side ? 'B' : 'A') + ' ' + pack.bpm + 'bpm');
  };
  $('#saveLive').onclick = async () => {
    if (!tape) {
      hint.textContent = 'Najpierw zagraj kilka dźwięków.';
      return;
    }
    const rec = await tape;
    hint.textContent = !rec
      ? 'Ta przeglądarka nie obsługuje magnetofonu.'
      : rec.save(pack.title)
        ? 'Zapisano ostatni fragment gry.'
        : 'Zagraj przez chwilę i spróbuj ponownie.';
  };
}

$('#help').onclick = () => $('dialog').showModal();
function openOther(id) {
  const url = new URL(location.href);
  if (id) url.searchParams.set('other', id);
  else url.searchParams.delete('other');
  location.assign(url);
}

async function boot() {
  const jobs = await fetch('/api/zadania').then((r) => r.json());
  pack = jobs.find((j) => j.id === jid)?.result;
  if (!pack) throw Error('Nie znaleziono paczki.');
  const second = jobs.find((j) => j.id === other && j.id !== jid)?.result;
  const res = await fetch('/api/skos/' + jid + (second ? '?other=' + encodeURIComponent(other) : ''));
  if (!res.ok) throw Error((await res.json()).detail);
  const info = JSON.parse(res.headers.get('X-Skos'));
  unpack(info, await res.arrayBuffer());
  $('.art').innerHTML = cover(pack);
  $('h1').textContent = pack.title;
  $('h1').title = pack.title;
  $('#tempo').textContent = pack.bpm + ' BPM';
  $('#key').textContent = pack.key || '–';
  $('#editor').href = '/graj/' + jid;
  key = 'skos1:' + JSON.stringify([pack.folder, second?.folder, info.columns]);
  mixes = [makeMix(rows), makeMix(rows, Math.floor(count / 2))];
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(key));
  } catch {}
  restoreTools(saved);
  if (Array.isArray(saved?.mixes) && saved.mixes.length === 2 && saved.mixes.every((m) => valid(m, rows))) {
    mixes = saved.mixes;
    side = saved.side === 1 ? 1 : 0;
  }
  for (const j of jobs)
    if (j.result && j.id !== jid) $('#other').add(new Option(j.result.title, j.id, false, j.id === other));
  $('#other').onchange = (e) => openOther(e.target.value);
  $('#other').disabled = $('#other').length === 1;
  const notes = [];
  if (second)
    notes.push(
      'Fioletowe kolumny · ' +
        second.title +
        ' · ' +
        (info.shift > 0 ? '+' : '') +
        info.shift +
        ' ' +
        (Math.abs(info.shift) === 1
          ? 'półton'
          : [2, 3, 4].includes(Math.abs(info.shift))
            ? 'półtony'
            : 'półtonów'),
    );
  if (pack.steady === false || second?.steady === false)
    notes.push('Zmienne tempo. Niektóre uderzenia mogą się rozchodzić.');
  $('#note').textContent = notes.join(' · ');
  bind();
  $('#loading').hidden = true;
  $('#studio').hidden = false;
  update();
}
boot().catch((error) => {
  const msg = $('#loading');
  msg.textContent = error.message + ' ';
  const back = document.createElement('a');
  back.href = other ? '/skos/' + jid : '/';
  back.textContent = other ? 'Wróć do jednej paczki' : 'Wróć do biblioteki';
  msg.append(back);
});
