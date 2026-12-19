"""Co wycinamy z której ścieżki. Jedno miejsce na decyzje o zawartości paczki."""
from __future__ import annotations

import numpy as np

from . import tnij
from .analiza import Activity, Grid, stem_activity
from .tnij import Sample

# Nazwy folderów jak w paczkach z rynku, żeby w DAW wyglądały znajomo.
DRUM_PARTS = {
    # ścieżka: (folder, nazwa w pliku, limit, max długość s, typowy środek widma Hz)
    "kick": ("Drums/Kicks", "Kick", 8, 0.8, (0, 1200)),
    "snare": ("Drums/Snares", "Snare", 8, 0.8, (1200, 12000)),
    "toms": ("Drums/Toms", "Tom", 6, 1.0, (0, 3500)),
    "hh": ("Drums/Hi-Hats", "HiHat", 8, 0.5, (5000, 22050)),
    "ride": ("Drums/Cymbals", "Ride", 4, 1.6, (3000, 22050)),
    "crash": ("Drums/Cymbals", "Crash", 4, 2.5, (3000, 22050)),
}

MELODIC = {
    # ścieżka: (folder, nazwa, zakres nut do rozpoznania wysokości)
    "bass": ("Bass", "Bass", (30.0, 400.0)),
    "guitar": ("Guitar", "Guitar", (70.0, 1200.0)),
    "piano": ("Keys", "Keys", (50.0, 2000.0)),
    "other": ("Synths & Other", "Synth", (50.0, 2000.0)),
}


def drum_part_active(part: np.ndarray, drums: np.ndarray) -> Activity:
    """Element zestawu liczy się, gdy wyraźnie słychać go w ścieżce bębnów."""
    return stem_activity(part, drums, within_db=18.0, min_share=0.03, min_rel_db=-30.0)


def drums(stems: dict[str, np.ndarray], grid: Grid) -> list[Sample]:
    out: list[Sample] = []
    kit = stems["drums"]
    for name, (folder, label, limit, max_len, bright) in DRUM_PARTS.items():
        part = stems.get(name)
        if part is None or not drum_part_active(part, kit).active:
            continue
        out += tnij.shots(part, folder, label, limit, max_len=max_len, bright=bright)
    for bars, limit in ((1, 8), (2, 6), (4, 4)):
        out += tnij.loops(kit, grid, "Drums/Loops", "Drum", bars, limit, max_sim=0.93)
    return out


def melodic(name: str, stem: np.ndarray, grid: Grid) -> list[Sample]:
    folder, label, (fmin, fmax) = MELODIC[name]
    out: list[Sample] = []
    for bars, limit in ((2, 6), (4, 4)):
        out += tnij.loops(stem, grid, f"{folder}/Loops", label, bars, limit,
                          max_sim=0.9, min_fill=0.6)
    one = tnij.shots(stem, f"{folder}/One-Shots", label, limit=10, max_len=2.0,
                     min_len=0.2, max_sim=0.95, isolation_db=6.0)
    out += tnij.label_pitch(one, fmin, fmax)
    return out


def vocals(stem: np.ndarray, grid: Grid) -> list[Sample]:
    out = tnij.phrases(stem, "Vocals/Phrases", limit=12)
    out += tnij.chops(stem, "Vocals/Chops", limit=16)
    out += tnij.loops(stem, grid, "Vocals/Loops", "Vocal", 4, 4, max_sim=0.88, min_fill=0.5)
    return out
