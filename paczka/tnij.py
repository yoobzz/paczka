"""Cięcie ścieżek na próbki: pętle w takcie, pojedyncze uderzenia, nuty, frazy, chopy."""
from __future__ import annotations

from dataclasses import dataclass, field

import librosa
import numpy as np

from .analiza import AN_SR, HOP, Grid
from .audio import SR, db, fade, frame_rms, mono, nearest_zero_crossing, peak_normalize, trim_tail


@dataclass
class Sample:
    folder: str          # np. "Drums/Kick"
    stem: str            # np. "Kick"
    kind: str            # "loop", "shot", "phrase", "chop"
    audio: np.ndarray
    start_s: float
    score: float
    bars: int = 0
    note: str = ""
    meta: dict = field(default_factory=dict)


# --- podobieństwo -------------------------------------------------------------

def fingerprint(x: np.ndarray, frames: int = 32) -> np.ndarray:
    """Odcisk barwy i rytmu: log-mel 40 pasm, przeskalowany do stałej liczby okien."""
    y = librosa.resample(mono(x), orig_sr=SR, target_sr=AN_SR)
    if len(y) < 2048:
        y = np.pad(y, (0, 2048 - len(y)))
    mel = librosa.power_to_db(
        librosa.feature.melspectrogram(y=y, sr=AN_SR, n_mels=40, hop_length=HOP), ref=1.0)
    idx = np.linspace(0, mel.shape[1] - 1, frames).astype(int)
    v = mel[:, idx].flatten()
    v = v - v.mean()
    n = np.linalg.norm(v)
    return v / n if n > 0 else v


def pick_distinct(cands: list[Sample], limit: int, max_sim: float) -> list[Sample]:
    """Najlepsze kandydatki, które nie są do siebie podobne (zachłannie po wyniku)."""
    chosen: list[Sample] = []
    prints: list[np.ndarray] = []
    for c in sorted(cands, key=lambda s: s.score, reverse=True):
        fp = fingerprint(c.audio)
        if any(float(fp @ p) > max_sim for p in prints):
            continue
        chosen.append(c)
        prints.append(fp)
        if len(chosen) >= limit:
            break
    return sorted(chosen, key=lambda s: s.start_s)


# --- pętle --------------------------------------------------------------------

def loops(stem: np.ndarray, grid: Grid, folder: str, name: str, bars: int,
          limit: int, max_sim: float = 0.92, min_fill: float = 0.7) -> list[Sample]:
    """Pętle o długości `bars` taktów, zaczynające się na pierwszej mierze taktu.

    Długość jest dokładnie bars * takt przy wykrytym tempie, więc w DAW zapętlają się równo.
    Odrzuca pętle, w których ścieżka gra w mniej niż `min_fill` ćwierćnut (rzadki rytm
    z ciszą między uderzeniami dalej się liczy, długie dziury nie).
    """
    length = int(round(bars * grid.bar_s * SR))
    quarter = max(1, length // (4 * bars))
    peak_db = db(np.max(np.abs(stem))) if stem.size else -120
    cands = []
    for i in range(0, len(grid.downbeats), max(1, bars // 2)):
        s = int(round(grid.downbeats[i] * SR))
        if s + length > len(stem):
            break
        seg = stem[s:s + length]
        env = db(frame_rms(seg, hop=441))
        per_q = max(1, quarter // 441)
        q_peaks = [env[j:j + per_q].max() for j in range(0, len(env) - per_q + 1, per_q)]
        fill = float(np.mean(np.array(q_peaks) > peak_db - 30)) if q_peaks else 0.0
        if fill < min_fill:
            continue
        loud = float(np.sqrt(np.mean(seg ** 2)))
        cands.append(Sample(folder, name, "loop", seg, s / SR, score=loud * fill, bars=bars))
    out = pick_distinct(cands, limit, max_sim)
    for smp in out:
        smp.audio = peak_normalize(fade(smp.audio, 0.002, 0.004))
    return out


# --- pojedyncze uderzenia i nuty ---------------------------------------------

def onsets(stem: np.ndarray) -> np.ndarray:
    y = librosa.resample(mono(stem), orig_sr=SR, target_sr=AN_SR)
    t = librosa.onset.onset_detect(y=y, sr=AN_SR, hop_length=HOP, backtrack=True, units="time")
    return np.asarray(t)


def brightness(x: np.ndarray) -> float:
    """Środek widma pierwszych 120 ms w Hz (stopa ok. 100-800, hi-hat powyżej 8000)."""
    m = mono(x)[: int(0.12 * SR)]
    if len(m) < 512:
        return 0.0
    return float(np.mean(librosa.feature.spectral_centroid(y=m, sr=SR, n_fft=1024, hop_length=256)))


def shots(stem: np.ndarray, folder: str, name: str, limit: int, max_len: float,
          min_len: float = 0.06, max_sim: float = 0.97, isolation_db: float = 12.0,
          bright: tuple[float, float] | None = None) -> list[Sample]:
    """Pojedyncze uderzenia / nuty: od początku dźwięku do następnego albo do `max_len`.

    Wynik premiuje głośne i czyste trafienia: przed uderzeniem musi być co najmniej
    `isolation_db` ciszej (inaczej to ogon poprzedniego dźwięku). `bright` to zakres
    środka widma typowy dla danego instrumentu; trafienia spoza niego (przeciek talerzy
    w stopie itp.) spadają na koniec kolejki.
    """
    times = onsets(stem)
    if times.size == 0:
        return []
    m = mono(stem)
    peak_db = db(np.max(np.abs(m)))
    cands = []
    bounds = list(times) + [len(m) / SR]
    for t0, t1 in zip(bounds[:-1], bounds[1:]):
        s = nearest_zero_crossing(m, max(0, int((t0 - 0.004) * SR)))
        e = min(int(min(t1, t0 + max_len) * SR), len(m))
        if (e - s) / SR < min_len:
            continue
        seg = trim_tail(stem[s:e], rel_db=-45)
        if len(seg) / SR < min_len:
            continue
        hit_db = db(np.max(np.abs(mono(seg[: int(0.05 * SR)]))))
        if hit_db < peak_db - 24:
            continue
        pre = m[max(0, s - int(0.03 * SR)):s]
        pre_db = db(np.sqrt(np.mean(pre ** 2))) if pre.size else -120
        clean = hit_db - pre_db
        score = (hit_db - peak_db + 30) + min(clean, 30) * 0.7
        if clean < isolation_db:
            score -= 20
        if bright is not None:
            c = brightness(seg)
            if not bright[0] <= c <= bright[1]:
                score -= 25
        cands.append(Sample(folder, name, "shot", seg, s / SR, score=score))
    out = pick_distinct(cands, limit, max_sim)
    for smp in out:
        smp.audio = peak_normalize(fade(smp.audio, 0.0005, min(0.03, len(smp.audio) / SR / 4)))
    return out


def label_pitch(samples: list[Sample], fmin: float, fmax: float) -> list[Sample]:
    """Dopisuje nazwę nuty (np. A1) do próbek, gdy wysokość jest pewna."""
    for smp in samples:
        y = librosa.resample(mono(smp.audio), orig_sr=SR, target_sr=AN_SR)
        if len(y) < 4096:
            continue
        f0, voiced, _ = librosa.pyin(y, fmin=fmin, fmax=fmax, sr=AN_SR, frame_length=4096)
        f = f0[voiced] if voiced is not None else np.array([])
        if f.size >= 3:
            smp.note = librosa.hz_to_note(float(np.median(f)), unicode=False).replace("♯", "#")
    return samples


# --- wokal ---------------------------------------------------------------------

def phrases(vocal: np.ndarray, folder: str, limit: int,
            min_len: float = 1.2, max_len: float = 12.0) -> list[Sample]:
    """Frazy wokalu rozdzielone ciszą."""
    y = librosa.resample(mono(vocal), orig_sr=SR, target_sr=AN_SR)
    iv = librosa.effects.split(y, top_db=38, frame_length=2048, hop_length=HOP)
    merged: list[list[int]] = []
    for a, b in iv:  # skleja krótkie przerwy (oddech) < 250 ms
        if merged and (a - merged[-1][1]) / AN_SR < 0.25:
            merged[-1][1] = int(b)
        else:
            merged.append([int(a), int(b)])
    m = mono(vocal)
    cands = []
    for a, b in merged:
        dur = (b - a) / AN_SR
        if dur < min_len:
            continue
        s = nearest_zero_crossing(m, max(0, int(a / AN_SR * SR) - int(0.03 * SR)))
        e = min(len(m), int(min(b / AN_SR, a / AN_SR + max_len) * SR) + int(0.08 * SR))
        seg = vocal[s:e]
        loud = float(np.sqrt(np.mean(seg ** 2)))
        cands.append(Sample(folder, "Vocal", "phrase", seg, s / SR, score=loud * min(dur, 6)))
    out = pick_distinct(cands, limit, max_sim=0.9)
    for smp in out:
        smp.audio = peak_normalize(fade(smp.audio, 0.01, 0.06))
    return out


def chops(vocal: np.ndarray, folder: str, limit: int) -> list[Sample]:
    """Krótkie kawałki wokalu (sylaby, okrzyki) 0,15–0,9 s."""
    out = shots(vocal, folder, "Vocal", limit, max_len=0.9, min_len=0.15, max_sim=0.9,
                isolation_db=8.0)
    for smp in out:
        smp.kind = "chop"
    return out
