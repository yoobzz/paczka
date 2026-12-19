"""Podstawowe operacje na dźwięku: wczytanie, zapis, głośność, wyciszenia."""
from __future__ import annotations

import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

SR = 44100
PEAK_DBFS = -1.0


def to_wav(src: Path, dst: Path) -> Path:
    """Dowolny plik audio/wideo -> WAV 44,1 kHz stereo float (ffmpeg)."""
    dst.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg", "-v", "error", "-y", "-i", str(src),
        "-vn", "-ac", "2", "-ar", str(SR), "-c:a", "pcm_f32le", str(dst),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0 or not dst.exists():
        raise RuntimeError(f"Nie udało się odczytać pliku audio: {proc.stderr.strip()[-300:]}")
    return dst


def load(path: Path) -> np.ndarray:
    """Zwraca tablicę (klatki, 2) float32 w SR. Mono jest podwajane."""
    data, sr = sf.read(str(path), dtype="float32", always_2d=True)
    if sr != SR:
        raise ValueError(f"{path.name}: oczekiwano {SR} Hz, jest {sr} Hz")
    if data.shape[1] == 1:
        data = np.repeat(data, 2, axis=1)
    return data[:, :2]


def mono(x: np.ndarray) -> np.ndarray:
    return x.mean(axis=1) if x.ndim == 2 else x


def db(v: np.ndarray | float, floor: float = 1e-10) -> np.ndarray:
    return 20.0 * np.log10(np.maximum(np.abs(v), floor))


def frame_rms(x: np.ndarray, hop: int = 4410) -> np.ndarray:
    """RMS w oknach (domyślnie 100 ms), bez nakładania."""
    m = mono(x)
    n = len(m) // hop
    if n == 0:
        return np.array([float(np.sqrt(np.mean(m ** 2)))]) if len(m) else np.zeros(1)
    frames = m[: n * hop].reshape(n, hop)
    return np.sqrt(np.mean(frames ** 2, axis=1))


def peak_normalize(x: np.ndarray, target_dbfs: float = PEAK_DBFS) -> np.ndarray:
    peak = float(np.max(np.abs(x))) if x.size else 0.0
    if peak < 1e-6:
        return x.copy()
    return x * (10 ** (target_dbfs / 20.0) / peak)


def fade(x: np.ndarray, fade_in_s: float, fade_out_s: float) -> np.ndarray:
    """Liniowe wejście i wyjście (kopia, nie modyfikuje wejścia)."""
    y = x.copy()
    n = len(y)
    fi = min(int(fade_in_s * SR), n // 2)
    fo = min(int(fade_out_s * SR), n // 2)
    if fi > 0:
        y[:fi] *= np.linspace(0.0, 1.0, fi, dtype=np.float32)[:, None]
    if fo > 0:
        y[n - fo:] *= np.linspace(1.0, 0.0, fo, dtype=np.float32)[:, None]
    return y


def nearest_zero_crossing(m: np.ndarray, idx: int, radius: int = 220) -> int:
    """Najbliższe przejście przez zero w promieniu `radius` próbek (domyślnie 5 ms)."""
    lo, hi = max(idx - radius, 1), min(idx + radius, len(m) - 1)
    if hi <= lo:
        return idx
    seg = m[lo - 1:hi]
    crossings = np.where(np.signbit(seg[:-1]) != np.signbit(seg[1:]))[0] + lo
    if crossings.size == 0:
        return idx
    return int(crossings[np.argmin(np.abs(crossings - idx))])


def trim_tail(x: np.ndarray, rel_db: float = -50.0, hop: int = 441) -> np.ndarray:
    """Ucina ciszę na końcu: wszystko po ostatnim oknie głośniejszym niż szczyt + rel_db."""
    env = frame_rms(x, hop)
    if env.size == 0 or env.max() <= 0:
        return x
    loud = np.where(db(env) > db(env.max()) + rel_db)[0]
    if loud.size == 0:
        return x
    end = min(len(x), (int(loud[-1]) + 2) * hop)
    return x[:end]


def write(path: Path, x: np.ndarray) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(path), np.clip(x, -1.0, 1.0), SR, subtype="PCM_24")
    return path
