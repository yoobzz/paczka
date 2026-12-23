"""Źródło dźwięku: link (YouTube i wszystko, co obsługuje yt-dlp) albo własny plik."""
from __future__ import annotations

import re
import shutil
import subprocess
import sys
import time
from pathlib import Path
from typing import Callable

from .audio import to_wav

YTDLP = Path(sys.executable).parent / "yt-dlp"
STAMP = Path(__file__).resolve().parent.parent / "robocze" / "yt-dlp-aktualizacja.txt"
UPDATE_EVERY = 6 * 3600  # samonaprawę próbujemy najwyżej raz na 6 godzin

# Typowe błędy yt-dlp po ludzku. Kolejność ma znaczenie: pierwszy pasujący wygrywa.
REASONS = [
    (r"Unsupported URL",
     "Pod tym adresem nie ma piosenki, którą umiem pobrać. Wklej link do konkretnego utworu albo wrzuć plik."),
    (r"Private video", "Ten film jest prywatny. Jeśli masz plik z tą piosenką, wrzuć go."),
    (r"confirm your age", "Ten film wymaga potwierdzenia wieku, więc nie mogę go pobrać. Wrzuć plik."),
    (r"not a bot|HTTP Error 429|Too Many Requests",
     "YouTube chwilowo blokuje pobieranie z tego łącza. Spróbuj za kilkanaście minut albo wrzuć plik."),
    (r"in your country|geo.?restrict", "Ten film jest zablokowany w Twoim kraju. Wrzuć plik, jeśli go masz."),
    (r"video (?:is )?unavailable|video is (?:not|no longer) available|has been removed|account.*terminated",
     "Ten film jest niedostępny albo został usunięty."),
    (r"nodename nor servname|Failed to resolve|getaddrinfo|No route to host|Network is (?:down|unreachable)",
     "Nie mogę się połączyć. Sprawdź internet i spróbuj jeszcze raz."),
    (r"Unable to download webpage: HTTP Error (?:404|410)",
     "Pod tym adresem nic nie ma. Sprawdź, czy link jest cały, albo wrzuć plik."),
]
# Tak wygląda yt-dlp starszy niż ostatnia zmiana na YouTubie.
OUTDATED = re.compile(r"HTTP Error 403|Requested format is not available|Unable to extract|nsig|"
                      r"Signature extraction|Failed to extract any player response", re.I)

Say = Callable[[str], None]


def is_url(text: str) -> bool:
    return bool(re.match(r"^https?://", text.strip(), re.I))


def explain(stderr: str) -> str:
    """Błąd yt-dlp jako jedno zdanie, które mówi, co zrobić."""
    lines = [ln.strip() for ln in stderr.strip().splitlines() if ln.strip()]
    text = "\n".join(lines)
    for pattern, message in REASONS:
        if re.search(pattern, text, re.I | re.M):
            return message
    if OUTDATED.search(text):
        return ("YouTube coś zmienił i pobieranie na razie nie działa. "
                "Uruchom aktualizację PACZKI albo wrzuć plik.")
    if not lines:
        return "Nie udało się pobrać. Spróbuj jeszcze raz albo wrzuć plik."
    reason = re.sub(r"^(?:ERROR|WARNING):\s*", "", lines[-1])
    return "Nie udało się pobrać: " + re.sub(r"^\[[^\]]+\]\s*(?:[\w-]{11}: )?", "", reason)[:300]


def _update_due() -> bool:
    try:
        return time.time() - STAMP.stat().st_mtime > UPDATE_EVERY
    except OSError:
        return True


def _update(say: Say) -> bool:
    """YouTube często się zmienia. Zamiast błędu bierzemy najnowszy yt-dlp i próbujemy drugi raz."""
    uv = shutil.which("uv")
    if not uv or not _update_due():
        return False
    say("Aktualizuję pobieranie")
    STAMP.parent.mkdir(parents=True, exist_ok=True)
    STAMP.touch()
    try:
        # yt-dlp odrzuca yt-dlp-ejs w innej wersji, więc oba muszą iść razem.
        done = subprocess.run([uv, "pip", "install", "--python", sys.executable, "--quiet",
                               "--upgrade-package", "yt-dlp", "--upgrade-package", "yt-dlp-ejs", "yt-dlp[default]"],
                              capture_output=True, text=True, timeout=180)
    except (OSError, subprocess.SubprocessError):
        return False
    return done.returncode == 0


def _download(url: str, workdir: Path) -> tuple[list[str], str]:
    """Zwraca ([tytuł, ..., ścieżka pliku], błąd)."""
    cmd = [
        str(YTDLP), "--js-runtimes", "node", "--no-playlist", "-f", "bestaudio/best",
        "-o", str(workdir / "zrodlo.%(ext)s"),
        "--print", "after_move:filepath", "--print", "before_dl:title",
        "--no-simulate", "--quiet", "--no-warnings", "--", url.strip(),
    ]
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=900)
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError("Pobieranie trwa za długo. Sprawdź internet i spróbuj jeszcze raz.") from exc
    lines = [ln for ln in proc.stdout.splitlines() if ln.strip()]
    if proc.returncode == 0 and len(lines) >= 2:
        return lines, ""
    return [], proc.stderr or proc.stdout or " "


def from_url(url: str, workdir: Path, say: Say = lambda _: None) -> tuple[Path, str]:
    """Pobiera najlepsze audio. Zwraca (wav 44,1 kHz, tytuł)."""
    workdir.mkdir(parents=True, exist_ok=True)
    lines, error = _download(url, workdir)
    if error and OUTDATED.search(error) and _update(say):
        lines, error = _download(url, workdir)
    if error:
        print(error, file=sys.stderr)  # pełny powód zostaje w dzienniku serwera
        raise RuntimeError(explain(error))
    return to_wav(Path(lines[-1]), workdir / "mix.wav"), lines[0]


def from_file(path: Path, workdir: Path) -> tuple[Path, str]:
    return to_wav(path, workdir / "mix.wav"), path.stem
