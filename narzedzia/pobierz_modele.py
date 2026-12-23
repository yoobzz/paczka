"""Pobiera trzy modele do rozdzielania (ok. 1,3 GB) do folderu modele/, jeśli ich brakuje.

Pobieranie z audio-separator nie wznawia zerwanych połączeń i potrafi stanąć na zawsze,
więc podmieniamy je na własne: wznawianie od miejsca przerwania (Range), strażnik,
który zrywa połączenie, gdy przez 45 s nic nie przychodzi, i do 10 prób.
"""
from __future__ import annotations

import logging
import os
import re
import socket
import sys
import threading
import time
import warnings
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from paczka.rozdziel import DRUM_MODEL, INSTR_MODEL, MODELS_DIR, VOCAL_MODEL  # noqa: E402

ENGLISH = os.environ.get("PACZKA_JEZYK") == "en"  # ustawia go instalator


def _t(pl: str, en: str) -> str:
    return en if ENGLISH else pl


MODELS = [
    (VOCAL_MODEL, _t("wokal", "vocals")),
    (INSTR_MODEL, _t("instrumenty", "instruments")),
    (DRUM_MODEL, _t("bębny", "drums")),
]
TRIES = 10
STALL_SECONDS = 45
CHUNK = 1 << 16


class Stalled(Exception):
    pass


def _pause(seconds: float) -> None:
    time.sleep(seconds)


def _cut(resp) -> None:
    """Zrywa połączenie tak, żeby czekający na dane wątek od razu dostał błąd.

    Samo resp.close() nie budzi zablokowanego odczytu na macOS, shutdown() tak."""
    try:
        conn = getattr(resp.raw, "_connection", None)
        sock = getattr(conn, "sock", None) or resp.raw._fp.fp.raw._sock
        sock.shutdown(socket.SHUT_RDWR)
    except Exception:
        pass
    resp.close()


def _fetch(url: str, partial: Path) -> None:
    """Jedna próba: dociąga plik do partial, od miejsca, w którym się urwał."""
    import requests
    from tqdm import tqdm

    have = partial.stat().st_size if partial.exists() else 0
    headers = {"Range": f"bytes={have}-"} if have else {}
    with requests.get(url, stream=True, timeout=(20, 30), headers=headers) as resp:
        if resp.status_code == 416:  # już całe
            return
        if resp.status_code == 200:
            have, mode = 0, "wb"
        elif resp.status_code == 206:
            mode = "ab"
        else:
            raise RuntimeError(f"serwer odpowiedział kodem {resp.status_code}")
        total = have + int(resp.headers.get("content-length", 0))
        last = [time.monotonic()]
        stop = threading.Event()

        def watchdog() -> None:
            while not stop.wait(min(5, STALL_SECONDS / 2)):
                if time.monotonic() - last[0] > STALL_SECONDS:
                    _cut(resp)  # wątek czytający dostanie błąd i spróbujemy jeszcze raz
                    return

        threading.Thread(target=watchdog, daemon=True).start()
        try:
            with open(partial, mode) as f, tqdm(
                total=total or None, initial=have, unit="B", unit_scale=True, leave=False,
            ) as bar:
                for chunk in resp.iter_content(CHUNK):
                    f.write(chunk)
                    bar.update(len(chunk))
                    last[0] = time.monotonic()
        except Exception as exc:
            raise Stalled(str(exc)) from exc
        finally:
            stop.set()
        if total and partial.stat().st_size < total:
            raise Stalled("połączenie urwało się przed końcem pliku")


def _download(self, url, output_path, verify_checksum=False):
    """Zastępuje Separator.download_file_if_not_exists."""
    import requests

    out = Path(output_path)
    if out.is_file():
        if not verify_checksum or self.verify_model_file_checksum(str(out)):
            return
        out.unlink()
    partial = out.with_name(out.name + ".partial")
    for attempt in range(1, TRIES + 1):
        try:
            _fetch(url, partial)
            break
        except (Stalled, requests.RequestException, OSError) as exc:
            if attempt == TRIES:
                raise RuntimeError(f"nie udało się pobrać po {TRIES} próbach: {exc}") from exc
            wait = min(30, 2 ** attempt)
            print(_t(f"  Połączenie przerwane, wznawiam za {wait} s (próba {attempt + 1}/{TRIES})...",
                     f"  Connection lost, resuming in {wait} s (attempt {attempt + 1}/{TRIES})..."), flush=True)
            _pause(wait)
    if verify_checksum and not self.verify_model_file_checksum(str(partial), filename=out.name):
        partial.unlink(missing_ok=True)
        raise RuntimeError(f"pobrany plik {out.name} jest uszkodzony (zła suma kontrolna)")
    os.replace(partial, out)


LIBRARY_PARTIAL = re.compile(r"\.\d+\.partial$")  # audio-separator: <plik>.<pid>.partial


def clean_library_leftovers(folder: Path) -> None:
    """Usuwa resztki przerwanych pobrań biblioteki. Nasze <plik>.partial zostają: z nich wznawiamy."""
    for junk in folder.glob("*.partial"):
        if LIBRARY_PARTIAL.search(junk.name):
            junk.unlink(missing_ok=True)


def main() -> int:
    warnings.filterwarnings("ignore")
    from audio_separator.separator import Separator

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    clean_library_leftovers(MODELS_DIR)
    Separator.download_file_if_not_exists = _download
    sep = Separator(model_file_dir=str(MODELS_DIR), log_level=logging.WARNING)
    for i, (name, label) in enumerate(MODELS, 1):
        print(f"  Model {i}/{len(MODELS)} ({label})...", flush=True)
        try:
            sep.download_model_and_data(name)
        except Exception as exc:  # sieć, brak miejsca na dysku
            print(_t(f"  Nie udało się pobrać modelu {name}: {exc}", f"  Couldn't download the model {name}: {exc}"),
                  file=sys.stderr)
            print(_t("  Sprawdź internet i uruchom instalację jeszcze raz: pobierze tylko to, czego brakuje.",
                     "  Check your connection and run the installer again: it only downloads what's missing."),
                  file=sys.stderr)
            return 1
    print(_t("  Modele gotowe.", "  Models are ready."))
    return 0


if __name__ == "__main__":
    sys.exit(main())
