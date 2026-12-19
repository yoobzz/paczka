"""Kontrola jakości gotowej paczki bez słuchania: liczby, które pokazują, czy cięcie ma sens.

Użycie: .venv/bin/python narzedzia/sprawdz_paczke.py "<folder paczki>" [<folder ścieżek z robocze>]
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from paczka.analiza import beat_grid  # noqa: E402


def centroid(path: Path) -> float:
    y, sr = sf.read(str(path), dtype="float32", always_2d=True)
    m = y.mean(axis=1)[: int(0.12 * sr)]
    return float(np.mean(librosa.feature.spectral_centroid(y=m, sr=sr)))


def seam_jump(path: Path) -> float:
    """Skok głośności na styku końca pętli z jej początkiem (dB). Duży = słychać szew."""
    y, sr = sf.read(str(path), dtype="float32", always_2d=True)
    m = y.mean(axis=1)
    w = int(0.01 * sr)
    end = np.sqrt(np.mean(m[-w:] ** 2)) + 1e-9
    start = np.sqrt(np.mean(m[:w] ** 2)) + 1e-9
    return float(20 * np.log10(start / end))


def main(pack: Path, stems_dir: Path | None) -> None:
    info = json.loads((pack / "pack.json").read_text())
    bpm = info["bpm"]
    print(f"{info['title']}: {bpm} BPM, {info['key']}, {info['samples']} próbek, wykryte: {info['found']}")

    print("\nBarwa uderzeń (średni środek widma, Hz; stopa nisko, hi-hat wysoko):")
    for sub in ("Kicks", "Snares", "Toms", "Hi-Hats", "Cymbals"):
        files = sorted((pack / "Drums" / sub).glob("*.wav"))
        if files:
            c = [centroid(f) for f in files]
            print(f"  {sub:8s} n={len(files):2d}  mediana {np.median(c):6.0f}  zakres {min(c):6.0f}-{max(c):6.0f}")

    print("\nPętle: długość i szew:")
    for f in sorted(pack.rglob("*Loop*.wav")):
        y, sr = sf.read(str(f), frames=0) if False else (None, None)
        n = sf.info(str(f)).frames
        bars = int(f.name.split("_Loop_")[1].split("bar")[0])
        expect = round(bars * 4 * 60 / bpm * 44100)
        jump = seam_jump(f)
        flag = "" if abs(n - expect) <= 1 and abs(jump) < 12 else "  <-- sprawdź"
        print(f"  {f.name:45s} {n - expect:+d} próbek, szew {jump:+5.1f} dB{flag}")

    if stems_dir:
        kick = sf.read(str(stems_dir / "kick.flac"), dtype="float32", always_2d=True)[0]
        drums = sf.read(str(stems_dir / "drums.flac"), dtype="float32", always_2d=True)[0]
        g = beat_grid(drums, kick)
        y = librosa.resample(kick.mean(axis=1), orig_sr=44100, target_sr=22050)
        on = librosa.onset.onset_detect(y=y, sr=22050, units="time")
        period = 60 / g.bpm
        # gdzie wypadają stopy względem siatki ósemek
        ph = ((on - g.beats[0]) / (period / 2)) % 1
        err = np.minimum(ph, 1 - ph) * period / 2 * 1000
        print(f"\nSiatka: {g.bpm} BPM; stopy od najbliższej ósemki: mediana {np.median(err):.1f} ms, "
              f"90% w {np.percentile(err, 90):.1f} ms")
        first = ((on - g.downbeats[0]) / (period * 4)) % 1
        on_one = np.mean(np.minimum(first, 1 - first) * period * 4 < 0.04)
        print(f"Stopy na „raz” taktu: {on_one * 100:.0f}% wszystkich stóp")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv) > 2 else None)
