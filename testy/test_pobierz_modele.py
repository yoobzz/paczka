"""Pobieranie modeli: zawieszone połączenie zostaje zerwane i plik dociąga się od miejsca przerwania."""
import importlib.util
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("pobierz_modele", ROOT / "narzedzia" / "pobierz_modele.py")
pm = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pm)

PAYLOAD = bytes(range(256)) * 4096  # 1 MiB


class Handler(BaseHTTPRequestHandler):
    calls = []

    def log_message(self, *args):
        pass

    def do_GET(self):
        rng = self.headers.get("Range")
        Handler.calls.append(rng)
        start = int(rng.split("=")[1].rstrip("-")) if rng else 0
        body = PAYLOAD[start:]
        self.send_response(206 if rng else 200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if len(Handler.calls) == 1:  # pierwsze połączenie: połowa i cisza
            self.wfile.write(body[: len(body) // 2])
            self.wfile.flush()
            threading.Event().wait(6)
            return
        self.wfile.write(body)


class FakeSeparator:
    def verify_model_file_checksum(self, path, filename=None):
        return Path(path).read_bytes() == PAYLOAD


def test_stall_is_resumed(tmp_path, monkeypatch):
    monkeypatch.setattr(pm, "STALL_SECONDS", 1)
    monkeypatch.setattr(pm, "_pause", lambda s: None)
    Handler.calls = []
    srv = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        out = tmp_path / "model.ckpt"
        url = f"http://127.0.0.1:{srv.server_port}/model.ckpt"
        t0 = time.monotonic()
        pm._download(FakeSeparator(), url, str(out), verify_checksum=True)
    finally:
        srv.shutdown()
    took = time.monotonic() - t0
    assert out.read_bytes() == PAYLOAD
    assert took < 4, f"strażnik powinien zerwać ciszę po ok. 1 s, trwało {took:.1f} s"
    assert Handler.calls[0] is None and Handler.calls[1].startswith("bytes=")
    assert not (tmp_path / "model.ckpt.partial").exists()


def test_existing_file_is_kept(tmp_path):
    out = tmp_path / "model.ckpt"
    out.write_bytes(PAYLOAD)
    pm._download(FakeSeparator(), "http://127.0.0.1:9/nie-ma", str(out), verify_checksum=True)
    assert out.read_bytes() == PAYLOAD


def test_own_partial_survives_cleanup(tmp_path):
    ours = tmp_path / "model_bs_roformer_ep_317_sdr_12.9755.ckpt.partial"
    lib = tmp_path / "model_bs_roformer_ep_317_sdr_12.9755.ckpt.8193.partial"
    ours.write_bytes(b"x")
    lib.write_bytes(b"x")
    pm.clean_library_leftovers(tmp_path)
    assert ours.exists() and not lib.exists()
