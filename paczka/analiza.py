"""Analiza utworu: tempo i siatka taktów, tonacja, wykrywanie, które ścieżki naprawdę grają."""
from __future__ import annotations

from dataclasses import dataclass

import librosa
import numpy as np

from .audio import SR, db, frame_rms, mono

AN_SR = 22050
HOP = 512

NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
# Profile Krumhansla-Kesslera.
MAJOR = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
MINOR = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])


@dataclass(frozen=True)
class Grid:
    bpm: float
    beats: np.ndarray      # czasy uderzeń w sekundach
    downbeats: np.ndarray  # czasy pierwszych ćwierćnut taktu (4/4)
    steady: bool = True    # False: granie bez metronomu, pętle nie zapętlą się równo

    @property
    def bar_s(self) -> float:
        return 4 * 60.0 / self.bpm


def _resample(x: np.ndarray) -> np.ndarray:
    return librosa.resample(mono(x), orig_sr=SR, target_sr=AN_SR)


def fold_bpm(bpm: float, lo: float = 75.0, hi: float = 170.0) -> float:
    """Sprowadza tempo do zakresu, w którym producenci je podają (bez 60 zamiast 120)."""
    if bpm <= 0:
        return 120.0
    while bpm < lo:
        bpm *= 2
    while bpm > hi:
        bpm /= 2
    return bpm


def beat_grid(rhythm: np.ndarray, low: np.ndarray | None = None) -> Grid:
    """Siatka uderzeń z `rhythm` (najlepiej ścieżka bębnów lub cały miks).

    `low` (stopa albo bas) służy do wyboru, które uderzenie jest pierwszym w takcie.
    """
    y = _resample(rhythm)
    env = librosa.onset.onset_strength(y=y, sr=AN_SR, hop_length=HOP, aggregate=np.median)
    tempo, frames = librosa.beat.beat_track(onset_envelope=env, sr=AN_SR, hop_length=HOP)
    beats = librosa.frames_to_time(frames, sr=AN_SR, hop_length=HOP)
    if len(beats) < 8:
        bpm = fold_bpm(float(np.atleast_1d(tempo)[0]))
        beats = np.arange(0, len(y) / AN_SR, 60.0 / bpm)
    else:
        bpm = 60.0 / float(np.median(np.diff(beats)))
        folded = fold_bpm(bpm)
        if folded > bpm * 1.5:  # tracker złapał półnuty: wstaw uderzenia pomiędzy
            mids = (beats[:-1] + beats[1:]) / 2
            beats = np.sort(np.concatenate([beats, mids]))
        elif folded < bpm / 1.5:  # złapał ósemki: co drugie
            beats = beats[::2]
        bpm = 60.0 / _period(beats)
    bpm = _snap_bpm(beats, bpm)
    raw = beats
    beats = _quantize(beats, 60.0 / bpm)
    beats = beats[beats >= 0]
    onsets = librosa.onset.onset_detect(onset_envelope=env, sr=AN_SR, hop_length=HOP, units="time")
    steady = beats is not raw and _on_grid(onsets, beats, 60.0 / bpm)
    phase = _downbeat_phase(beats, low if low is not None else rhythm)
    return Grid(bpm=bpm, beats=beats, downbeats=beats[phase::4], steady=steady)


def _on_grid(onsets: np.ndarray, beats: np.ndarray, period: float) -> bool:
    """Czy dźwięki naprawdę trafiają w siatkę ósemek (tracker wygładza nawet granie z wolnej ręki)."""
    if len(onsets) < 16 or len(beats) < 2:
        return False
    half = period / 2
    ph = ((onsets - beats[0]) / half) % 1
    dev = np.minimum(ph, 1 - ph) * half
    return float(np.median(dev)) < 0.06 * period


def _jitter(beats: np.ndarray, period: float) -> float:
    """Mediana odchyłki uderzeń od idealnej siatki o danym okresie (s)."""
    idx = np.round((beats - beats[0]) / period)
    offset = float(np.median(beats - idx * period))
    return float(np.median(np.abs(beats - (offset + idx * period))))


def _snap_bpm(beats: np.ndarray, bpm: float) -> float:
    """Tempo okrągłe, jeśli pasuje do uderzeń prawie tak dobrze jak zmierzone (143,6 -> 144)."""
    whole = float(round(bpm))
    if len(beats) < 8 or abs(bpm - whole) > 0.6:
        return round(bpm, 1)
    if _jitter(beats, 60.0 / whole) <= _jitter(beats, 60.0 / bpm) * 1.25 + 0.003:
        return whole
    return round(bpm, 1)


def _period(beats: np.ndarray) -> float:
    """Okres uderzenia z prostej dopasowanej do wszystkich uderzeń.

    Odporne na drżenie pojedynczych uderzeń (mediana odstępów potrafi się mylić o 2-3 BPM,
    gdy uderzenia na zmianę spóźniają się i przyspieszają). Odstające odstępy (zgubione
    uderzenia) są pomijane.
    """
    d = np.diff(beats)
    med = float(np.median(d))
    ok = np.abs(d - med) < 0.25 * med
    if ok.sum() < 4:
        return med
    # numer uderzenia liczony od zera; zgubione uderzenia zostawiają lukę w numeracji
    idx = np.concatenate([[0], np.cumsum(np.maximum(1, np.round(d / med)))])
    slope = float(np.polyfit(idx, beats, 1)[0])
    return slope if 0.5 * med < slope < 1.5 * med else med


def _quantize(beats: np.ndarray, period: float, max_jitter: float = 0.025) -> np.ndarray:
    """Muzyka nagrana do metronomu: zastępuje drżące uderzenia idealną siatką.

    Pętle cięte z idealnej siatki mają zawsze ten sam punkt startu względem rytmu.
    Gdy utwór faluje (granie na żywo), siatka zostaje taka, jak wykrył tracker.
    """
    if len(beats) < 8:
        return beats
    idx = np.round((beats - beats[0]) / period)
    offset = float(np.median(beats - idx * period))
    ideal = offset + idx * period
    if float(np.median(np.abs(beats - ideal))) > max_jitter:
        return beats  # ten sam obiekt: znak, że siatki nie wyrównano
    n = int(idx[-1]) + 1
    grid = offset + np.arange(n) * period
    return grid[grid >= 0]


def _downbeat_phase(beats: np.ndarray, low: np.ndarray) -> int:
    """Która z 4 faz ma najmocniejszy dół (stopa/bas zwykle akcentuje 1. miarę taktu)."""
    m = mono(low)
    win = int(0.07 * SR)
    energy = np.zeros(len(beats))
    for i, t in enumerate(beats):
        s = int(t * SR)
        seg = m[s:s + win]
        energy[i] = float(np.sqrt(np.mean(seg ** 2))) if seg.size else 0.0
    scores = [energy[k::4].mean() if energy[k::4].size else 0.0 for k in range(4)]
    if max(scores) <= 1e-6:
        return 0
    return int(np.argmax(scores))


def detect_key(harmonic: np.ndarray) -> str:
    """Tonacja z chromagramu części harmonicznej (bez bębnów). Zwraca np. 'Am' albo 'F#'."""
    y = _resample(harmonic)
    if np.max(np.abs(y)) < 1e-4:
        return ""
    chroma = librosa.feature.chroma_cqt(y=y, sr=AN_SR, hop_length=HOP * 4)
    profile = chroma.mean(axis=1)
    best, name = -2.0, ""
    for i in range(12):
        for tmpl, suffix in ((MAJOR, ""), (MINOR, "m")):
            r = float(np.corrcoef(profile, np.roll(tmpl, i))[0, 1])
            if r > best:
                best, name = r, NOTES[i] + suffix
    return name


@dataclass(frozen=True)
class Activity:
    active: bool
    share: float      # jaka część utworu ta ścieżka gra wyraźnie
    rel_db: float     # głośność względem całego miksu


def stem_activity(stem: np.ndarray, mix: np.ndarray,
                  within_db: float = 20.0, min_share: float = 0.08,
                  min_rel_db: float = -26.0) -> Activity:
    """Czy ścieżka naprawdę gra, czy to tylko przeciek z innych instrumentów.

    Okno 100 ms liczy się jako „grające”, gdy ścieżka jest nie więcej niż `within_db`
    pod miksem w tym samym miejscu i ponad -55 dBFS. Ścieżka jest aktywna, gdy takich
    okien jest co najmniej `min_share` i jej całkowita energia jest nie niższa niż
    `min_rel_db` względem miksu.
    """
    s, m = frame_rms(stem), frame_rms(mix)
    n = min(len(s), len(m))
    s, m = s[:n], m[:n]
    loud_mix = db(m) > -50
    if not loud_mix.any():
        return Activity(False, 0.0, -120.0)
    playing = (db(s) > db(m) - within_db) & (db(s) > -55) & loud_mix
    share = float(playing.sum() / loud_mix.sum())
    rel = float(db(np.sqrt(np.mean(s ** 2))) - db(np.sqrt(np.mean(m ** 2))))
    return Activity(share >= min_share and rel >= min_rel_db, round(share, 3), round(rel, 1))
