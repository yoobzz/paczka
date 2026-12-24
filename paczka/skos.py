"""Dwutaktowe fragmenty z gotowych ścieżek. Bez zapisu na dysk."""
from __future__ import annotations

import re
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

from .audio import SR, fade

PARTS = ("Drums", "Bass", "Vocals", "Guitar", "Keys", "Synths & Other")


def transpose(source: str, target: str) -> int:
    """Najkrótszy skok między tonacjami, z uwzględnieniem równoległego dur/moll."""
    def root(key):
        m = re.fullmatch(r"([CDEFGAB])([#b]?)(m?)", key or "")
        if not m:
            return None
        return (dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)[m[1]]
                + {"#": 1, "b": -1, "": 0}[m[2]] + (3 if m[3] else 0))

    a, b = root(source), root(target)
    return 0 if a is None or b is None else (b - a + 6) % 12 - 6


def tempo(pack):
    bpm = float(pack.get("bpm") or 0)
    if not 50 <= bpm <= 220:
        raise ValueError("Brakuje wiarygodnego tempa utworu.")
    return bpm


def _stems(pack):
    root = Path(pack["folder"]).resolve()
    stems = {}
    for part in PARTS:
        tag = part.replace(" & ", "_")
        for path in sorted((root / "Stems").glob(f"*_{tag}_Stem_*bpm.wav")):
            if root in path.resolve().parents and path.is_file():
                stems[part] = path
                break
    if not stems:
        raise ValueError("Brakuje ścieżek w folderze Stems. Utwórz tę paczkę ponownie.")
    return stems


def bars_for(guest, base):
    """Ile taktów gościa zagrać w dwóch taktach bazy. Dzięki temu 149 i 86 BPM spotykają się
    w połowie tempa i żadnej piosenki nie trzeba rozciągać prawie dwa razy."""
    return min((2, 4, 1), key=lambda bars: abs(np.log2(tempo(guest) * 2 / bars / tempo(base))))


def _windows(pack, duration, count, bars=2):
    """Stare paczki nie mają siatki. W nich początki pętli wskazują pierwszy beat."""
    bar = 240 / tempo(pack)
    grid = pack.get("downbeats", [])
    starts = grid or sorted({f["at"] for f in pack["files"] if f["kind"] == "loop"})
    if not starts or (len(starts) < count and pack.get("steady")):
        starts = np.arange(starts[0] % bar if starts else 0, duration, bar)
    windows = []
    for i, t in enumerate(starts):
        length = bars * bar
        if not pack.get("steady") and i + bars < len(grid):
            actual = grid[i + bars] - t
            if abs(actual - length) < 0.18 * length:
                length = actual
        if t >= 0 and t + length <= duration + 0.005:
            windows.append((float(t), float(length)))
    if not windows:
        raise ValueError("Potrzebuję co najmniej dwóch pełnych taktów.")
    # Ograniczony koszt także przy długich nagraniach.
    return [windows[i] for i in np.linspace(0, len(windows)-1, min(72, len(windows)), dtype=int)]


def _select(stems, windows, count):
    """Wybierz głośne miejsca, premiując różne części piosenki i brakujące głosy."""
    levels = np.zeros((len(windows), len(stems)))
    for r, path in enumerate(stems.values()):
        with sf.SoundFile(path) as f:
            if f.samplerate != SR or f.channels not in (1, 2):
                raise ValueError("Potrzebne są ścieżki WAV 44,1 kHz mono lub stereo.")
            for i, (start, length) in enumerate(windows):
                f.seek(round(start * SR))
                data = f.read(round(length * SR), dtype="float32")
                levels[i, r] = np.mean(data[::24] ** 2)
    relative = np.sqrt(levels / np.maximum(levels.max(axis=0), 1e-8))
    audible = (relative > .16) & (levels > 1e-9)
    times = np.array([w[0] for w in windows])
    span = max(1, np.ptp(times) / count)
    chosen = []
    for _ in range(min(count, len(times))):
        distance = np.minimum(1, abs(times[:, None] - times[chosen]).min(axis=1) / span) if chosen else 1
        score = (audible * (1 + 3 / (1 + audible[chosen].sum(axis=0))) + relative).sum(axis=1)
        score *= .6 + .4 * distance
        score[chosen] = -1
        best = int(score.argmax())
        if not audible[best].any():
            break
        chosen.append(best)
    if not chosen:
        raise ValueError("Nie znalazłem słyszalnego fragmentu.")
    return [(windows[i], {part: float(level) for part, level, ok in zip(stems, relative[i], audible[i]) if ok})
            for i in sorted(chosen)]


def _fit(audio, frames, shift):
    """Rozciągnij w czasie niezależnie od zmiany wysokości. Perkusja dostaje shift=0."""
    if shift or abs(len(audio) - frames) > 0.002 * frames:
        rate = round(SR * 2 ** (shift / 12))
        speed = len(audio) * SR / (frames * rate)
        filters = [f"asetrate={rate}", f"aresample={SR}"]
        while speed < .5:
            filters.append("atempo=0.5")
            speed *= 2
        while speed > 2:
            filters.append("atempo=2")
            speed /= 2
        filters.append(f"atempo={speed}")
        src = np.concatenate((audio, audio[:SR // 4]))
        # Przy niemal przeciwnych fazach atempo przełącza kanał odniesienia
        # na kolejnych próbkach skwantowanego WAV. Przywracamy fazę po obróbce.
        invert = np.mean(src[:, 0] * src[:, 1]) < -.8 * np.mean(src ** 2)
        if invert:
            src[:, 1] *= -1
        result = subprocess.run(
            ["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "2",
             "-i", "pipe:0", "-af", ",".join(filters), "-f", "f32le", "pipe:1"],
            input=src.astype("<f4", copy=False).tobytes(), capture_output=True, check=True, timeout=15)
        audio = np.frombuffer(result.stdout, dtype="<f4").reshape(-1, 2)
        if invert:
            audio = audio.copy()
            audio[:, 1] *= -1
    if len(audio) < frames:
        audio = np.pad(audio, ((0, frames - len(audio)), (0, 0)))
    return fade(audio[:frames], .002, .005)


def _notes(sound):
    """Które dźwięki skali słychać w kolejnych połowach taktu: 4 razy 12 cyfr od 0 do 9."""
    step, size = 8, 2048
    low = sound[:len(sound) // step * step].reshape(-1, step, 2).mean(axis=1)
    at = np.arange(0, len(low) - size + 1, size // 2)
    frames = np.stack([low[i:i + size] for i in at]) * np.hanning(size)[None, :, None]
    power = np.sqrt((abs(np.fft.rfft(frames, axis=1)) ** 2).sum(axis=2))
    freq = np.fft.rfftfreq(size, step / SR)
    # Liczą się same wierzchołki widma, bo ich boki rozlewają się na sąsiednie dźwięki.
    peaks = np.zeros_like(power)
    middle = power[:, 1:-1]
    peaks[:, 1:-1] = middle * ((middle > power[:, :-2]) & (middle >= power[:, 2:]))
    band = (freq > 75) & (freq < 1400)
    tone = np.round(69 + 12 * np.log2(freq[band] / 440)).astype(int) % 12
    quarter = np.minimum(3, (at + size / 2) * 4 // len(low)).astype(int)
    out = np.zeros((4, 12))
    for row, q in zip(peaks[:, band], quarter):
        out[q] += np.bincount(tone, row, 12)
    out /= np.maximum(out.max(axis=1, keepdims=True), 1e-3)
    return "".join(str(int(v)) for v in np.round(9 * out).ravel())


def _clips(pack, count, base):
    """Do `count` miejsc piosenki w tempie i tonacji `base`: kolejno (start, instrument, głośność, dźwięk)."""
    stems = _stems(pack)
    frames = round(SR * 480 / tempo(base))
    shift = transpose(pack.get("key"), base.get("key"))
    duration = min(sf.info(path).duration for path in stems.values())
    windows = _windows(pack, duration, count, bars_for(pack, base))
    for (start, length), parts in _select(stems, windows, count):
        for part, level in parts.items():
            audio, _ = sf.read(stems[part], start=round(start * SR), frames=round(length * SR),
                               dtype="float32", always_2d=True)
            if audio.shape[1] == 1:
                audio = np.repeat(audio, 2, axis=1)
            sound = _fit(audio, frames, shift if part != "Drums" else 0)
            rms = float(np.sqrt(np.mean(sound ** 2)))
            gain = min(.085 / max(rms, 1e-6), .8 / max(float(abs(sound).max()), 1e-6), 12)
            yield round(start, 2), part, level, sound * gain


def build(first, other=None, base=None, count=5):
    """Pady piosenki `first`. Z `base` w tempie i tonacji tamtej piosenki.
    Kolejność PCM określają kolejne kolumny i ich listy instrumentów."""
    base = base or first
    columns, levels, notes, chunks = [], [], [], []
    for source, (pack, n) in enumerate([(first, 3), (other, 2)] if other else [(first, count)]):
        last = None
        for start, part, level, sound in _clips(pack, n, base):
            if start != last:
                columns.append({"at": start, "source": source, "parts": []})
                last = start
            columns[-1]["parts"].append(part)
            levels.append(round(level, 2))
            notes.append("" if part == "Drums" else _notes(sound))
            chunks.append((sound * 32767).astype("<i2").tobytes())
    guest = other or first
    return {"columns": columns, "frames": round(SR * 480 / tempo(base)), "rate": SR,
            "shift": transpose(guest.get("key"), base.get("key")), "levels": levels, "notes": notes}, b"".join(chunks)
