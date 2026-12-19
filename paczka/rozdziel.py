"""Rozdzielanie na ścieżki w trzech przebiegach, z zapamiętywaniem wyników.

1. BS-Roformer: wokal / reszta (najczystszy wokal dostępny lokalnie).
2. Demucs 6s na reszcie: bębny, bas, gitara, pianino, inne.
3. MDX23C DrumSep na bębnach: stopa, werbel, tomy, hi-hat, ride, crash.
"""
from __future__ import annotations

import gc
import json
import logging
import time
import warnings
from pathlib import Path
from typing import Callable

import numpy as np
import soundfile as sf

from .audio import SR

ROOT = Path(__file__).resolve().parent.parent
MODELS_DIR = ROOT / "modele"
SPEED_FILE = MODELS_DIR / "predkosc.json"

VOCAL_MODEL = "model_bs_roformer_ep_317_sdr_12.9755.ckpt"
INSTR_MODEL = "htdemucs_6s.yaml"
DRUM_MODEL = "MDX23C-DrumSep-aufr33-jarredou.ckpt"

# Sekundy obliczeń na sekundę muzyki, zanim zmierzymy na tym Macu.
DEFAULT_SPEED = {VOCAL_MODEL: 1.2, INSTR_MODEL: 0.6, DRUM_MODEL: 0.8}

# progress(opis_etapu, przewidywany_czas_etapu_w_sekundach); 0 = etap skończony.
Progress = Callable[[str, float], None]


def _speeds() -> dict:
    try:
        return {**DEFAULT_SPEED, **json.loads(SPEED_FILE.read_text())}
    except (OSError, ValueError):
        return dict(DEFAULT_SPEED)


def _save_speed(model: str, secs_per_sec: float) -> None:
    data = _speeds()
    old = data.get(model, secs_per_sec)
    data[model] = round(0.5 * old + 0.5 * secs_per_sec, 3)
    SPEED_FILE.parent.mkdir(parents=True, exist_ok=True)
    SPEED_FILE.write_text(json.dumps(data, indent=1))


def estimate_seconds(duration_s: float, with_drums: bool = True) -> float:
    sp = _speeds()
    total = sp[VOCAL_MODEL] + sp[INSTR_MODEL] + (sp[DRUM_MODEL] if with_drums else 0)
    return duration_s * total + 20


def _run(model: str, audio: np.ndarray, label: str, progress: Progress) -> dict[str, np.ndarray]:
    """Jeden model na tablicy audio. Zwraca {nazwa_ścieżki_małymi: (klatki, 2)}."""
    from audio_separator.separator import Separator  # ciężki import dopiero tutaj
    import torch

    warnings.filterwarnings("ignore")
    dur = len(audio) / SR
    eta = dur * _speeds().get(model, 1.0)
    progress(label, eta)
    sep = Separator(
        model_file_dir=str(MODELS_DIR), log_level=logging.WARNING,
        use_native_fp16=True,
    )
    sep.load_model(model_filename=model)
    t0 = time.time()
    out = sep.separate_numpy(audio, sample_rate=SR)
    _save_speed(model, (time.time() - t0) / max(dur, 1.0))
    result = {k.lower(): np.asarray(v, dtype=np.float32) for k, v in out.items()}
    del sep, out
    gc.collect()
    if torch.backends.mps.is_available():
        torch.mps.empty_cache()
    n = len(audio)
    return {k: _fit(v, n) for k, v in result.items()}


def _fit(x: np.ndarray, n: int) -> np.ndarray:
    if len(x) >= n:
        return x[:n]
    return np.pad(x, ((0, n - len(x)), (0, 0)))


def _cache_load(folder: Path, names: list[str]) -> dict[str, np.ndarray] | None:
    paths = {n: folder / f"{n}.flac" for n in names}
    if not all(p.exists() for p in paths.values()):
        return None
    return {n: sf.read(str(p), dtype="float32", always_2d=True)[0] for n, p in paths.items()}


def _cache_save(folder: Path, stems: dict[str, np.ndarray]) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    for n, x in stems.items():
        sf.write(str(folder / f"{n}.flac"), np.clip(x, -1, 1), SR, subtype="PCM_24")


INSTR_NAMES = ["drums", "bass", "guitar", "piano", "other"]
DRUM_NAMES = ["kick", "snare", "toms", "hh", "ride", "crash"]


def separate(mix: np.ndarray, cache: Path, progress: Progress,
             need_drums: Callable[[np.ndarray, np.ndarray], bool]) -> dict[str, np.ndarray]:
    """Pełne rozdzielenie. `need_drums(drums, mix)` decyduje, czy rozbijać bębny."""
    first = _cache_load(cache, ["vocals", "instrumental"])
    if first is None:
        raw = _run(VOCAL_MODEL, mix, "Oddzielam wokal", progress)
        first = {"vocals": raw["vocals"], "instrumental": raw["instrumental"]}
        _cache_save(cache, first)
    progress("Wokal gotowy", 0.0)

    second = _cache_load(cache, INSTR_NAMES)
    if second is None:
        raw = _run(INSTR_MODEL, first["instrumental"], "Rozdzielam instrumenty", progress)
        second = {n: raw.get(n, np.zeros_like(mix)) for n in INSTR_NAMES}
        # Demucs oddaje też resztki wokalu z instrumentalu: wyrzucamy je, żeby nie
        # straszyły duchami głosu w pętlach instrumentów.
        _cache_save(cache, second)
    progress("Instrumenty gotowe", 0.0)

    stems = {"vocals": first["vocals"], **second}
    if need_drums(second["drums"], mix):
        third = _cache_load(cache, DRUM_NAMES)
        if third is None:
            raw = _run(DRUM_MODEL, second["drums"], "Rozbijam perkusję", progress)
            third = {n: raw.get(n, np.zeros_like(mix)) for n in DRUM_NAMES}
            _cache_save(cache, third)
        stems.update(third)
        progress("Perkusja gotowa", 0.0)
    return stems
