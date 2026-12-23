"""Gotowa paczka nie zdradza nikomu ścieżki z dysku (jest w niej nazwa konta na Macu)."""
import json
import zipfile
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest

from paczka import potok

LINK = "https://www.youtube.com/watch?v=aaaaaaaaaaa"
FILE = "/Users/jan.kowalski/Muzyka/demo.wav"


@pytest.fixture
def save(tmp_path, monkeypatch):
    monkeypatch.setattr(potok, "OUT_ROOT", tmp_path)
    silence = np.zeros((potok.SR, 2), dtype=np.float32)
    grid = SimpleNamespace(bpm=100.0, steady=True, downbeats=[0.0])
    return lambda src: potok._save("Demo", src, silence, {"vocals": silence}, ["vocals"], {}, grid, "E", [])


def in_zip(result, name):
    with zipfile.ZipFile(result["zip"]) as z:
        return z.read(f"Demo - Sample Pack/{name}").decode()


def test_plik_z_dysku_nie_trafia_do_info_ani_do_zipa(save):
    result = save(FILE)
    info = (Path(result["folder"]) / "INFO.txt").read_text()
    assert "jan.kowalski" not in info and "własny plik / own file" in info
    assert "jan.kowalski" not in in_zip(result, "INFO.txt")
    assert json.loads(in_zip(result, "pack.json"))["source"] == ""


def test_paczka_na_dysku_dalej_zna_swoje_zrodlo(save):
    result = save(FILE)
    assert json.loads((Path(result["folder"]) / "pack.json").read_text())["source"] == FILE


def test_link_zostaje_w_info_i_w_zipie(save):
    result = save(LINK)
    assert LINK in in_zip(result, "INFO.txt")
    assert json.loads(in_zip(result, "pack.json"))["source"] == LINK
