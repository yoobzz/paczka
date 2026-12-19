"""Źródło dźwięku: link (YouTube i wszystko, co obsługuje yt-dlp) albo własny plik."""
from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

from .audio import to_wav

YTDLP = Path(sys.executable).parent / "yt-dlp"


def is_url(text: str) -> bool:
    return bool(re.match(r"^https?://", text.strip(), re.I))


def from_url(url: str, workdir: Path) -> tuple[Path, str]:
    """Pobiera najlepsze audio. Zwraca (wav 44,1 kHz, tytuł)."""
    workdir.mkdir(parents=True, exist_ok=True)
    cmd = [
        str(YTDLP), "--js-runtimes", "node", "--no-playlist", "-f", "bestaudio/best",
        "-o", str(workdir / "zrodlo.%(ext)s"),
        "--print", "after_move:filepath", "--print", "before_dl:title",
        "--no-simulate", "--quiet", "--no-warnings", "--", url.strip(),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=900)
    lines = [ln for ln in proc.stdout.splitlines() if ln.strip()]
    if proc.returncode != 0 or len(lines) < 2:
        err = (proc.stderr or proc.stdout).strip().splitlines()
        raise RuntimeError("Nie udało się pobrać: " + (err[-1] if err else "brak odpowiedzi"))
    title, path = lines[0], Path(lines[-1])
    return to_wav(path, workdir / "mix.wav"), title


def from_file(path: Path, workdir: Path) -> tuple[Path, str]:
    return to_wav(path, workdir / "mix.wav"), path.stem
