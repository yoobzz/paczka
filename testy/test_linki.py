"""Linki: przyjazne błędy, adres samej PACZKI i samonaprawa pobierania."""
import subprocess
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

import serwer
from paczka import pobierz


def paste(url):
    return serwer.add_link(serwer.LinkIn(url=url))


@pytest.fixture
def pack():
    job = serwer.Job(id="abcd1234", source="", label="Test", state="gotowe", result={"title": "Test"})
    serwer.JOBS[job.id] = job
    yield job
    del serwer.JOBS[job.id]


@pytest.mark.parametrize("path", ["/skos/abcd1234", "/graj/abcd1234"])
def test_own_pack_address_opens_it(pack, path):
    before = len(serwer.JOBS)
    assert paste(f" http://127.0.0.1:{serwer.PORT}{path}?other=x ") == {"open": path}
    assert len(serwer.JOBS) == before  # nic nie trafia do kolejki


@pytest.mark.parametrize("path", ["/skos/deadbeef", "/", ""])
def test_own_address_without_pack_explains(path):
    with pytest.raises(HTTPException) as exc:
        paste(f"http://localhost:{serwer.PORT}{path}")
    assert exc.value.status_code == 400
    assert "adres samej PACZKI" in exc.value.detail


@pytest.mark.parametrize("stderr, words", [
    ("ERROR: Unsupported URL: https://example.com/", "konkretnego utworu"),
    ("ERROR: [youtube] x: Private video. Sign in if you've been granted access", "prywatny"),
    ("ERROR: [youtube] x: Video unavailable", "niedostępny"),
    ("ERROR: [youtube] x: This video is not available", "niedostępny"),
    ("ERROR: [youtube] aaaaaaaaaaa: This video is unavailable", "niedostępny"),
    ("ERROR: [youtube] x: Sign in to confirm your age. This video may be inappropriate", "wieku"),
    ("ERROR: [youtube] x: Sign in to confirm you’re not a bot", "blokuje"),
    ("ERROR: unable to download video data: HTTP Error 429: Too Many Requests", "blokuje"),
    ("ERROR: [youtube] x: The uploader has not made this video available in your country", "kraju"),
    ("ERROR: Unable to download webpage: <urlopen error [Errno 8] nodename nor servname provided>", "internet"),
    ("ERROR: [generic] x: Unable to download webpage: HTTP Error 404: Not Found (caused by <HTTPError 404: Not Found>)",
     "nic nie ma"),
])
def test_known_errors_are_plain(stderr, words):
    text = pobierz.explain(stderr)
    assert words in text
    assert "ERROR" not in text and "youtube]" not in text


def test_unknown_error_keeps_the_reason():
    assert pobierz.explain("WARNING: x\nERROR: [foo] coś dziwnego") == "Nie udało się pobrać: coś dziwnego"
    assert pobierz.explain("ERROR: [youtube] aaaaaaaaaaa: Coś nowego") == "Nie udało się pobrać: Coś nowego"
    assert pobierz.explain("") == "Nie udało się pobrać. Spróbuj jeszcze raz albo wrzuć plik."


def _fake_run(results, calls):
    def run(cmd, **kwargs):
        calls.append(cmd)
        return results.pop(0)
    return run


def _result(code=0, out="", err=""):
    return SimpleNamespace(returncode=code, stdout=out, stderr=err)


@pytest.fixture
def quiet(monkeypatch, tmp_path):
    monkeypatch.setattr(pobierz, "STAMP", tmp_path / "yt-dlp.txt")
    monkeypatch.setattr(pobierz, "to_wav", lambda src, dst: dst)
    monkeypatch.setattr(pobierz.shutil, "which", lambda name: f"/bin/{name}")


def test_outdated_downloader_updates_itself_once(monkeypatch, tmp_path, quiet):
    calls, said = [], []
    monkeypatch.setattr(pobierz.subprocess, "run", _fake_run([
        _result(1, err="ERROR: unable to download video data: HTTP Error 403: Forbidden"),
        _result(0),
        _result(0, out="Tytuł\n/tmp/zrodlo.webm\n"),
    ], calls))
    wav, title = pobierz.from_url("https://youtu.be/x", tmp_path, said.append)
    assert title == "Tytuł"
    assert calls[1][:3] == ["/bin/uv", "pip", "install"]
    assert calls[2] == calls[0]
    assert said and "Aktualizuję" in said[0]


def test_update_is_not_repeated_within_hours(monkeypatch, tmp_path, quiet):
    calls = []
    fail = lambda: _result(1, err="ERROR: [youtube] x: Requested format is not available")
    monkeypatch.setattr(pobierz.subprocess, "run", _fake_run([fail(), _result(0), fail(), fail()], calls))
    for _ in range(2):
        with pytest.raises(RuntimeError, match="YouTube coś zmienił"):
            pobierz.from_url("https://youtu.be/x", tmp_path)
    assert sum("pip" in c for c in calls) == 1


def test_private_video_does_not_trigger_update(monkeypatch, tmp_path, quiet):
    calls = []
    monkeypatch.setattr(pobierz.subprocess, "run", _fake_run([_result(1, err="ERROR: Private video")], calls))
    with pytest.raises(RuntimeError, match="prywatny"):
        pobierz.from_url("https://youtu.be/x", tmp_path)
    assert len(calls) == 1


def test_timeout_is_explained(monkeypatch, tmp_path, quiet):
    def run(cmd, **kwargs):
        raise subprocess.TimeoutExpired(cmd, 900)
    monkeypatch.setattr(pobierz.subprocess, "run", run)
    with pytest.raises(RuntimeError, match="za długo"):
        pobierz.from_url("https://youtu.be/x", tmp_path)


def test_broken_address_is_not_a_server_error():
    with pytest.raises(HTTPException) as exc:
        paste("http://[abc")
    assert exc.value.status_code == 400


def test_update_takes_both_parts_of_ytdlp(tmp_path, monkeypatch):
    """yt-dlp odrzuca starszy yt-dlp-ejs, więc sam yt-dlp by nie wystarczył."""
    calls = []
    monkeypatch.setattr(pobierz, "STAMP", tmp_path / "znacznik.txt")
    monkeypatch.setattr(pobierz.shutil, "which", lambda name: "/bin/uv")
    monkeypatch.setattr(pobierz.subprocess, "run",
                        lambda cmd, **kw: calls.append(cmd) or SimpleNamespace(returncode=0))
    assert pobierz._update(lambda _: None)
    assert {"yt-dlp", "yt-dlp-ejs", "yt-dlp[default]"} <= set(calls[0])


# --- adres paczki po ponownym uruchomieniu --------------------------------------------

def _asked(**query):
    return SimpleNamespace(query_params=query)


def test_open_page_survives_a_restart(monkeypatch, tmp_path):
    """Zadanie dostaje losowy numer, a po restarcie paczka wraca pod numerem z folderu. Stary adres ma działać dalej."""
    monkeypatch.setattr(serwer, "ADDRESSES", tmp_path / "robocze" / "adresy.json")
    folder = str(tmp_path / "Piosenka - Sample Pack")
    serwer.remember("abcd1234", folder)
    now = serwer.folder_id(folder)
    monkeypatch.setattr(serwer, "JOBS", {now: SimpleNamespace(id=now, result={"folder": folder})})
    assert serwer._done("abcd1234").result["folder"] == folder
    assert serwer.skos_page("abcd1234", _asked()).headers["location"] == f"/skos/{now}"
    assert serwer.play_page("abcd1234", _asked()).headers["location"] == f"/graj/{now}"
    page = serwer.skos_page(now, _asked())
    assert page.status_code == 200
    assert page.headers["cache-control"] == "no-store", "strona sprzed aktualizacji nie pasuje do nowego kodu"
    # Druga piosenka i tempo z adresu zostają, także pod starymi numerami.
    pair = serwer.skos_page("abcd1234", _asked(other="cccc3333", tempo="abcd1234"))
    assert pair.headers["location"] == f"/skos/{now}?other=cccc3333&tempo={now}"
    assert serwer.skos_page(now, _asked(other="abcd1234")).headers["location"] == f"/skos/{now}?other={now}"
    assert serwer.skos_page(now, _asked(other=now)).status_code == 200
    with pytest.raises(HTTPException):
        serwer._done("ffffffff")


def test_unknown_pack_page_goes_back_to_the_list(monkeypatch, tmp_path):
    monkeypatch.setattr(serwer, "ADDRESSES", tmp_path / "adresy.json")
    monkeypatch.setattr(serwer, "JOBS", {})
    for page in (serwer.skos_page, serwer.play_page):
        answer = page("ffffffff", _asked())
        assert answer.status_code == 307 and answer.headers["location"] == "/"
