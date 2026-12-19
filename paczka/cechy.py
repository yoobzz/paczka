"""Cechy dźwięków paczki dla ekranu GRAJ: głośność, jasność, atak, kształt fali.

Liczone raz na paczkę i trzymane w robocze/cechy/, żeby przeglądarka nie musiała
pobierać i analizować wszystkich plików, zanim coś wybierze.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

import numpy as np
import soundfile as sf

WAVE_BINS = 48
MAX_SECONDS = 12.0  # dłuższe pętle: wystarczy początek
VERSION = 1


def features(path: Path) -> dict:
    """Cechy jednego pliku WAV (mono)."""
    info = sf.info(str(path))
    frames = min(info.frames, int(MAX_SECONDS * info.samplerate))
    data, sr = sf.read(str(path), frames=frames, dtype="float32", always_2d=True)
    x = data.mean(axis=1)
    if x.size == 0:
        return {"dur": 0.0, "rms": 0.0, "peak": 0.0, "bright": 0.0, "attack": 0.0, "wave": [0] * WAVE_BINS}
    peak = float(np.max(np.abs(x)))
    rms = float(np.sqrt(np.mean(x * x)))
    spec = np.abs(np.fft.rfft(x * np.hanning(x.size)))
    freqs = np.fft.rfftfreq(x.size, 1 / sr)
    bright = float((spec * freqs).sum() / spec.sum()) if spec.sum() > 0 else 0.0
    hop = max(1, int(sr * 0.005))
    env = np.abs(x[: x.size - x.size % hop]).reshape(-1, hop).max(axis=1) if x.size >= hop else np.abs(x)
    reach = np.argmax(env >= 0.9 * env.max()) if env.size else 0
    attack = float(reach * hop / sr)
    bins = np.array_split(np.abs(x), WAVE_BINS)
    wave = [int(round(100 * b.max() / peak)) if b.size and peak > 0 else 0 for b in bins]
    return {
        "dur": round(info.frames / info.samplerate, 3),
        "rms": round(rms, 4),
        "peak": round(peak, 4),
        "bright": round(bright, 1),
        "attack": round(attack, 4),
        "wave": wave,
    }


def pack_features(folder: Path, files: list[dict], cache_dir: Path) -> dict:
    """Cechy wszystkich dźwięków paczki; z pamięci podręcznej, gdy paczka się nie zmieniła."""
    meta = folder / "pack.json"
    stamp = f"{VERSION}:{meta.stat().st_mtime_ns if meta.exists() else 0}"
    key = hashlib.sha1(str(folder).encode()).hexdigest()[:12]
    cache = cache_dir / f"{key}.json"
    if cache.exists():
        try:
            saved = json.loads(cache.read_text())
            if saved.get("stamp") == stamp:
                return saved["feat"]
        except (json.JSONDecodeError, KeyError):
            pass  # zepsuty zapis: liczymy od nowa
    feat = {}
    root = folder.resolve()
    for f in files:
        rel = f.get("path", "")
        p = (folder / rel).resolve()
        if not rel.endswith(".wav") or rel.startswith("Stems/") or root not in p.parents or not p.is_file():
            continue
        try:
            feat[rel] = features(p)
        except (RuntimeError, ValueError) as e:  # uszkodzony plik nie blokuje reszty
            print(f"cechy: pomijam {rel}: {e}")
    cache_dir.mkdir(parents=True, exist_ok=True)
    cache.write_text(json.dumps({"stamp": stamp, "feat": feat}))
    return feat
