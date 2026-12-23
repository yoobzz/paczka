"""Instalator i aktualizacja: język komunikatów, zajęty serwer i nowe pliki strony."""
import json
import os
import re
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import pytest
from fastapi import HTTPException

import serwer

ROOT = Path(__file__).resolve().parent.parent


def block(script: str, name: str) -> str:
    """Kawałek skryptu między „# >>> nazwa” i „# <<< nazwa”."""
    text = (ROOT / script).read_text(encoding="utf-8")
    return re.search(rf"^# >>> {name}\n(.*?)^# <<< {name}$", text, re.S | re.M)[1]


def bash(code: str, **env) -> subprocess.CompletedProcess:
    base = {"PATH": os.environ["PATH"], "HOME": os.environ["HOME"]}
    return subprocess.run(["/bin/bash", "-c", "set -euo pipefail\n" + code], text=True,
                          capture_output=True, env={**base, **env}, timeout=20)


@pytest.mark.parametrize("languages, env, expected", [
    ('"pl-PL"', {}, "pl"),
    ("pl", {}, "pl"),
    ('"en-US",\n    "pl-PL"', {}, "pl"),
    ('"en-US",\n    "pl-PL"' + ',\n    "de-DE"' * 40, {}, "pl"),
    ('"en-PL"', {}, "en"),  # angielski Mac w Polsce
    ('"en-US"', {}, "en"),
    (None, {"LANG": "pl_PL.UTF-8"}, "pl"),
    (None, {}, "en"),
    ('"pl-PL"', {"PACZKA_JEZYK": "en"}, "en"),
])
def test_jezyk_instalatora(tmp_path, languages, env, expected):
    fake = tmp_path / "defaults"
    fake.write_text("#!/bin/bash\nexit 1\n" if languages is None
                    else f"#!/bin/bash\ncat <<'X'\n(\n    {languages}\n)\nX\n")
    fake.chmod(0o755)
    done = bash(block("zainstaluj.sh", "jezyk") + '\necho "$PACZKA_JEZYK"',
                **{"PATH": f"{tmp_path}:{os.environ['PATH']}", **env})
    assert (done.returncode, done.stdout.strip()) == (0, expected), done.stderr


def test_program_spoza_homebrew_nie_wystarczy(tmp_path):
    """Skrót Paczka nie zna PATH z Terminala: node z nvm albo uv z ~/.local/bin by nie znalazł."""
    tool = tmp_path / "uv-tylko-w-terminalu"
    tool.write_text("#!/bin/bash\n")
    tool.chmod(0o755)
    code = block("zainstaluj.sh", "programy") + (
        "\ncommand -v uv-tylko-w-terminalu >/dev/null && echo terminal widzi"
        "\nif app_sees uv-tylko-w-terminalu; then echo jest; else echo brak; fi"
        "\nif app_sees ls; then echo jest; else echo brak; fi")
    done = bash(code, PATH=f"{tmp_path}:{os.environ['PATH']}")
    assert done.stdout.split("\n")[:3] == ["terminal widzi", "brak", "jest"], done.stderr


@pytest.fixture
def fake_server():
    """Udaje PACZKĘ z podanymi zadaniami. Długa lista: grep -q na potoku gubiłby odpowiedź."""
    running = []

    def start(*states):
        body = json.dumps([{"state": s, "label": "x" * 300} for s in states for _ in range(400)],
                          ensure_ascii=False, separators=(",", ":")).encode()

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200)
                self.end_headers()
                try:
                    self.wfile.write(body)
                except OSError:
                    pass

            def log_message(self, *args):
                pass

        server = HTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        running.append(server)
        return str(server.server_port)

    yield start
    for server in running:
        server.shutdown()


@pytest.mark.parametrize("script", ["zainstaluj.sh", "aktualizuj.sh"])
@pytest.mark.parametrize("states, expected", [
    (["pracuje", "gotowe"], "zajęta"),
    (["w kolejce"], "zajęta"),
    (["gotowe", "błąd"], "wolna"),
])
def test_zajeta_paczka_jest_rozpoznana(fake_server, script, states, expected):
    code = block(script, "zajeta") + "\nif busy; then echo zajęta; else echo wolna; fi"
    done = bash(code, PACZKA_PORT=fake_server(*states))
    assert done.stdout.strip() == expected, done.stderr


@pytest.mark.parametrize("script", ["zainstaluj.sh", "aktualizuj.sh"])
def test_wylaczona_paczka_nie_jest_zajeta(script):
    done = bash(block(script, "zajeta") + "\nif busy; then echo zajęta; else echo wolna; fi", PACZKA_PORT="1")
    assert done.stdout.strip() == "wolna", done.stderr


def test_kazdy_plik_strony_jest_podawany():
    """Serwer uruchomiony przed aktualizacją też musi oddać pliki, które doszły później."""
    names = sorted(p.name for p in (ROOT / "web").glob("*.js"))
    assert "jezyk.js" in names
    for name in names:
        assert Path(serwer.web_js(name).path).name == name


def test_nowy_plik_strony_dziala_bez_restartu(tmp_path, monkeypatch):
    (tmp_path / "web").mkdir()
    (tmp_path / "web" / "nowy-plik.js").write_text("1")
    monkeypatch.setattr(serwer, "ROOT", tmp_path)
    assert Path(serwer.web_js("nowy-plik.js").path).name == "nowy-plik.js"


@pytest.mark.parametrize("name", ["index.html", "../serwer.py", "..%2fserwer.py", "nie-ma.js", ".js", "a/b.js"])
def test_nic_poza_skryptami_strony(name):
    with pytest.raises(HTTPException) as exc:
        serwer.web_js(name)
    assert exc.value.status_code == 404
