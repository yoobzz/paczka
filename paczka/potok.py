"""Cały proces: źródło -> ścieżki -> analiza -> próbki -> folder i zip w Pobranych."""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import time
import unicodedata
import zipfile
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

import numpy as np

from . import pobierz, przepis, rozdziel
from .analiza import beat_grid, detect_key, stem_activity
from .audio import SR, load, peak_normalize, write
from .tnij import Sample

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / "robocze"
OUT_ROOT = Path.home() / "Downloads" / "Sample packi"

STEM_LABELS = {
    "vocals": "Vocals", "drums": "Drums", "bass": "Bass",
    "guitar": "Guitar", "piano": "Keys", "other": "Synths & Other",
}

# Udział etapów w pasku postępu.
WEIGHTS = {"source": 0.04, "separate": 0.78, "analyse": 0.03, "cut": 0.12, "save": 0.03}
# Podział rozdzielania na trzy modele: (komunikat startu, komunikat końca, udział).
SEP_STEPS = [("Oddzielam wokal", "Wokal gotowy", 0.40),
             ("Rozdzielam instrumenty", "Instrumenty gotowe", 0.24),
             ("Rozbijam perkusję", "Perkusja gotowa", 0.14)]


@dataclass
class Event:
    message: str
    fraction: float       # 0..1 całości, na początku etapu
    stage_eta: float = 0  # przewidywany czas bieżącego etapu (s)
    span: float = 0       # jaką część paska zajmuje bieżący etap
    title: str = ""       # tytuł utworu, gdy już znany


Report = Callable[[Event], None]


def safe_name(text: str, limit: int = 60) -> str:
    text = unicodedata.normalize("NFKC", text).replace(":", " -")
    text = re.sub(r"[\\/:*?\"<>|\x00-\x1f]+", " ", text)
    text = re.sub(r"\s+", " ", text).strip(" .")
    return (text[:limit].rstrip() or "Utwor")


def prefix(title: str) -> str:
    words = re.findall(r"[A-Za-z0-9]+", title)
    p = "".join(w[0] for w in words[:4]).upper()
    return p if len(p) >= 2 else (re.sub(r"[^A-Za-z0-9]", "", title).upper()[:4] or "SP")


def file_name(s: Sample, n: int, pre: str, bpm: float, key: str, steady: bool = True) -> str:
    bpm_s = f"{bpm:g}bpm" if steady else "freetime"
    tonal = s.stem not in {"Kick", "Snare", "Tom", "HiHat", "Ride", "Crash", "Drum"}
    if s.kind == "loop":
        parts = [pre, s.stem, "Loop", f"{s.bars}bar", f"{n:02d}", bpm_s] + ([key] if tonal and key else [])
    elif s.kind == "phrase":
        parts = [pre, "Vocal", "Phrase", f"{n:02d}", bpm_s] + ([key] if key else [])
    elif s.kind == "chop":
        parts = [pre, "Vocal", "Chop", f"{n:02d}"] + ([key] if key else [])
    elif s.stem in {"Kick", "Snare", "Tom", "HiHat", "Ride", "Crash"}:
        parts = [pre, s.stem, f"{n:02d}"]
    else:
        parts = [pre, s.stem, "Shot", f"{n:02d}"] + ([s.note] if s.note else [])
    return "_".join(p.replace(" ", "") for p in parts) + ".wav"


def _source(src: str, job: Path, say: Callable[[str], None]) -> tuple[np.ndarray, str]:
    if pobierz.is_url(src):
        wav, title = pobierz.from_url(src, job, say)
    else:
        p = Path(src).expanduser()
        if not p.exists():
            raise FileNotFoundError(f"Nie ma takiego pliku: {p}")
        wav, title = pobierz.from_file(p, job)
    mix = load(wav)
    if len(mix) < SR * 5:
        raise ValueError("Nagranie jest krótsze niż 5 sekund")
    return mix, title


def _job_dir(src: str) -> Path:
    h = hashlib.sha1(src.strip().encode()).hexdigest()[:12]
    return WORK / h


def build(src: str, report: Report, title_override: str = "") -> dict:
    t_start = time.time()
    job = _job_dir(src)
    done = 0.0
    report(Event("Pobieram dźwięk", 0.0, 30, WEIGHTS["source"]))
    mix, title = _source(src, job, lambda msg: report(Event(msg, 0.0, 30, WEIGHTS["source"])))
    title = safe_name(title_override or title)
    done += WEIGHTS["source"]
    report(Event("Rozdzielam utwór na ścieżki", done, 0, 0, title))

    dur = len(mix) / SR
    sep_done = [done]

    def sep_progress(msg: str, eta: float) -> None:
        for start, end, span in SEP_STEPS:
            if msg == start:
                report(Event(msg, sep_done[0], eta, span))
            elif msg == end:
                sep_done[0] += span

    def need_drums(drums: np.ndarray, m: np.ndarray) -> bool:
        return stem_activity(drums, m).active

    stems = rozdziel.separate(mix, job / "stems", sep_progress, need_drums)
    done += WEIGHTS["separate"]

    report(Event("Sprawdzam, co gra, tempo i tonację", done, 15, WEIGHTS["analyse"]))
    activity = {k: stem_activity(stems[k], mix) for k in STEM_LABELS}
    active = [k for k, a in activity.items() if a.active]
    rhythm = stems["drums"] if activity["drums"].active else mix
    kick_plays = "kick" in stems and przepis.drum_part_active(stems["kick"], stems["drums"]).active
    low = stems["kick"] if kick_plays else stems["bass"]
    grid = beat_grid(rhythm, low)
    harmonic = sum(stems[k] for k in ("bass", "guitar", "piano", "other", "vocals"))
    key = detect_key(harmonic)
    done += WEIGHTS["analyse"]

    samples: list[Sample] = []
    per = WEIGHTS["cut"] / max(1, len(active))
    for k in active:
        report(Event(f"Tnę: {STEM_LABELS[k]}", done, 25, per))
        if k == "drums":
            samples += przepis.drums(stems, grid)
        elif k == "vocals":
            samples += przepis.vocals(stems[k], grid)
        else:
            samples += przepis.melodic(k, stems[k], grid)
        done += per

    report(Event("Zapisuję paczkę", done, 10, WEIGHTS["save"]))
    result = _save(title, src, mix, stems, active, activity, grid, key, samples)
    result["seconds"] = round(time.time() - t_start)
    _prune(job)
    report(Event("Gotowe", 1.0, 0))
    return result


KEEP_JOBS = 5


def _prune(current: Path) -> None:
    """Dysk jest ciasny: pobrany oryginał znika od razu, ścieżki trzymamy z 5 ostatnich utworów."""
    for f in current.glob("zrodlo.*"):
        f.unlink(missing_ok=True)
    jobs = sorted((d for d in WORK.iterdir() if d.is_dir() and d.name != "wgrane" and d != current),
                  key=lambda d: d.stat().st_mtime, reverse=True)
    for old in jobs[KEEP_JOBS - 1:]:
        shutil.rmtree(old, ignore_errors=True)
    uploads = WORK / "wgrane"
    if uploads.exists():
        files = sorted((f for f in uploads.iterdir() if f.is_file() and not f.name.startswith(".")),
                       key=lambda f: f.stat().st_mtime, reverse=True)
        for old in files[KEEP_JOBS:]:
            old.unlink(missing_ok=True)


def _free_name(base: str, src: str) -> str:
    """Nazwa folderu, która nie nadpisze paczki z innego źródła o tym samym tytule."""
    for i in range(1, 100):
        name = base if i == 1 else f"{base} ({i})"
        meta = OUT_ROOT / name / "pack.json"
        if not (OUT_ROOT / name).exists():
            return name
        try:
            if json.loads(meta.read_text()).get("source") == src:
                return name
        except (OSError, ValueError):
            pass
    return f"{base} ({int(time.time())})"


def _shared_source(src: str) -> str:
    """Źródło, które może zobaczyć każdy: link zostaje, ścieżka z dysku (z nazwą konta) nie."""
    return src if pobierz.is_url(src) else ""


def _save(title, src, mix, stems, active, activity, grid, key, samples) -> dict:
    OUT_ROOT.mkdir(parents=True, exist_ok=True)
    name = _free_name(f"{title} - Sample Pack", src)
    root = OUT_ROOT / name
    if root.exists():  # ta sama piosenka robiona drugi raz: nadpisujemy tylko ją
        shutil.rmtree(root)
    pre = prefix(title)
    counters: dict[tuple[str, str], int] = {}
    files = []
    for s in sorted(samples, key=lambda x: (x.folder, x.stem, x.bars, x.start_s)):
        k = (s.folder, s.stem + str(s.bars))
        counters[k] = counters.get(k, 0) + 1
        path = write(root / s.folder / file_name(s, counters[k], pre, grid.bpm, key, grid.steady), s.audio)
        files.append({
            "path": str(path.relative_to(root)), "folder": s.folder, "kind": s.kind,
            "seconds": round(len(s.audio) / SR, 2), "at": round(s.start_s, 2),
        })
    for k in active:
        write(root / "Stems" / f"{pre}_{STEM_LABELS[k].replace(' & ', '_')}_Stem_{grid.bpm:g}bpm.wav",
              stems[k])
    instr = mix - stems["vocals"]
    write(root / "Stems" / f"{pre}_Instrumental_{grid.bpm:g}bpm.wav", instr)

    found = [STEM_LABELS[k] for k in active]
    info = {
        "title": title, "source": src, "bpm": grid.bpm, "key": key, "steady": grid.steady,
        "duration": round(len(mix) / SR, 2),
        "downbeats": [round(float(t), 5) for t in grid.downbeats],
        "found": found, "samples": len(files),
        "activity": {STEM_LABELS[k]: vars(a) for k, a in activity.items()},
        "files": files,
    }
    (root / "pack.json").write_text(json.dumps(info, indent=1, ensure_ascii=False))
    (root / "INFO.txt").write_text(
        f"{title}\nTempo: {grid.bpm:g} BPM"
        + ("" if grid.steady else " (zmienne: pętle nie zapętlą się równo / changing: loops won't line up exactly)")
        + f"\nTonacja / key: {key or '?'}\nWykryte / found: {', '.join(found) or '-'}\n"
        f"Próbek / samples: {len(files)}\nŹródło / source: {_shared_source(src) or 'własny plik / own file'}\n")
    zpath = OUT_ROOT / f"{name}.zip"
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED, compresslevel=5) as z:
        for f in sorted(root.rglob("*")):
            if f.is_file() and f.name != "pack.json":
                z.write(f, Path(name) / f.relative_to(root))
        z.writestr(f"{name}/pack.json",
                   json.dumps({**info, "source": _shared_source(src)}, indent=1, ensure_ascii=False))
    return {**info, "folder": str(root), "zip": str(zpath)}
