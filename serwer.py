"""PACZKA: link albo plik -> gotowy sample pack. Serwer na http://127.0.0.1:8960"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
import traceback
import uuid
from dataclasses import asdict, dataclass, field
from pathlib import Path
from queue import Queue
from urllib.parse import urlencode, urlsplit

from fastapi import FastAPI, File, Form, HTTPException, Request, Query, UploadFile
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, Response
from pydantic import BaseModel
from starlette.background import BackgroundTask
from starlette.concurrency import run_in_threadpool

from paczka import cechy, potok, rolka, skos

ROOT = Path(__file__).resolve().parent
UPLOADS = potok.WORK / "wgrane"
ADDRESSES = potok.WORK / "adresy.json"  # numer zadania -> folder paczki, dla stron otwartych przed restartem
PORT = int(os.environ.get("PACZKA_PORT", "8960"))
AUDIO_EXT = {".wav", ".mp3", ".m4a", ".aac", ".flac", ".ogg", ".opus", ".aif", ".aiff",
             ".mp4", ".mov", ".webm", ".mkv", ".qta", ".wma"}


@dataclass
class Job:
    id: str
    source: str
    label: str
    state: str = "w kolejce"     # w kolejce / pracuje / gotowe / błąd
    message: str = "Czeka na swoją kolej"
    fraction: float = 0.0
    stage_eta: float = 0.0
    span: float = 0.0
    stage_started: float = field(default_factory=time.time)
    created: float = field(default_factory=time.time)
    result: dict | None = None
    error: str = ""


JOBS: dict[str, Job] = {}
QUEUE: Queue[str] = Queue()
app = FastAPI()
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])
OWN_ORIGINS = {f"http://127.0.0.1:{PORT}", f"http://localhost:{PORT}"}


@app.middleware("http")
async def only_own_page(request: Request, call_next):
    """Inne strony otwarte w przeglądarce nie mogą zlecać pracy ani otwierać Findera."""
    origin = request.headers.get("origin")
    if request.method != "GET" and origin is not None and origin not in OWN_ORIGINS:
        return JSONResponse({"detail": "Obca strona"}, status_code=403)
    return await call_next(request)


def worker() -> None:
    while True:
        jid = QUEUE.get()
        job = JOBS.get(jid)
        if job is None:
            continue
        job.state = "pracuje"

        def report(ev: potok.Event, job: Job = job) -> None:
            job.message, job.fraction, job.stage_eta, job.span = ev.message, ev.fraction, ev.stage_eta, ev.span
            job.stage_started = time.time()
            if ev.title:
                job.label = ev.title

        try:
            job.result = potok.build(job.source, report, title_override=job.label if job.label != job.source else "")
            job.state, job.message, job.fraction = "gotowe", "Gotowe", 1.0
            job.label = job.result["title"]
            remember(jid, job.result["folder"])
        except Exception as exc:  # błąd pokazujemy w oknie, szczegóły w terminalu
            traceback.print_exc()
            job.state, job.error = "błąd", str(exc) or exc.__class__.__name__
            job.message = "Nie udało się"


def folder_id(folder: str) -> str:
    """Pod tym numerem paczka wraca na listę po ponownym uruchomieniu serwera."""
    return hashlib.sha1(folder.encode()).hexdigest()[:8]


def _addresses() -> dict[str, str]:
    try:
        return json.loads(ADDRESSES.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def remember(jid: str, folder: str) -> None:
    try:
        ADDRESSES.parent.mkdir(parents=True, exist_ok=True)
        ADDRESSES.write_text(json.dumps({**_addresses(), jid: folder}, ensure_ascii=False), encoding="utf-8")
    except OSError:  # paczka jest gotowa, przepadnie najwyżej stary adres
        traceback.print_exc()


def _find(jid: str) -> Job | None:
    folder = "" if jid in JOBS else _addresses().get(jid, "")
    return JOBS.get(folder_id(folder) if folder else jid)


def _public(job: Job) -> dict:
    d = asdict(job)
    if job.result:
        d["result"] = {k: v for k, v in job.result.items() if k != "source"}
    d["now"] = time.time()
    return d


class LinkIn(BaseModel):
    url: str


def _html(name: str) -> HTMLResponse:
    # Bez pamięci podręcznej: strona sprzed aktualizacji nie pasowałaby do nowego kodu.
    return HTMLResponse((ROOT / "web" / f"{name}.html").read_text(encoding="utf-8"),
                        headers={"Cache-Control": "no-store"})


@app.get("/", response_class=HTMLResponse)
def index() -> HTMLResponse:
    return _html("index")


@app.post("/api/link")
def add_link(body: LinkIn) -> dict:
    url = body.url.strip()
    if not url.lower().startswith(("http://", "https://")):
        raise HTTPException(400, "To nie wygląda na link. Wklej adres zaczynający się od https://")
    own = _own_page(url)
    return {"open": own} if own else _enqueue(url, url)


def _own_page(url: str) -> str | None:
    """Ktoś wkleił adres samej PACZKI: gotową paczkę otwieramy, resztę tłumaczymy."""
    try:
        parts = urlsplit(url)
    except ValueError as exc:  # np. http://[abc
        raise HTTPException(400, "To nie wygląda na link. Wklej adres zaczynający się od https://") from exc
    if f"{parts.scheme}://{parts.netloc}".lower() not in OWN_ORIGINS:
        return None
    m = re.fullmatch(r"/(?:skos|graj)/([0-9a-z]+)", parts.path)
    job = _find(m[1]) if m else None
    if job and job.result:
        return parts.path
    raise HTTPException(400, "To adres samej PACZKI. Wklej link do piosenki, np. z YouTube'a, albo wrzuć plik.")


@app.post("/api/plik")
async def add_file(plik: UploadFile = File(...), nazwa: str = Form("")) -> dict:
    name = Path(plik.filename or "nagranie").name
    if Path(name).suffix.lower() not in AUDIO_EXT:
        raise HTTPException(400, f"Nie znam formatu {Path(name).suffix or '(brak)'}. Wrzuć plik audio albo wideo.")
    UPLOADS.mkdir(parents=True, exist_ok=True)
    tmp = UPLOADS / f".{uuid.uuid4().hex}"
    h = hashlib.sha1()
    try:
        with tmp.open("wb") as f:
            while chunk := await plik.read(1 << 20):
                h.update(chunk)
                f.write(chunk)
    except Exception:
        tmp.unlink(missing_ok=True)
        raise
    dst = UPLOADS / f"{h.hexdigest()[:12]}{Path(name).suffix.lower()}"
    shutil.move(str(tmp), dst)
    return _enqueue(str(dst), nazwa.strip() or Path(name).stem)


def _enqueue(source: str, label: str) -> dict:
    job = Job(id=uuid.uuid4().hex[:8], source=source, label=label)
    JOBS[job.id] = job
    QUEUE.put(job.id)
    return _public(job)


@app.get("/api/zadania")
def jobs() -> list[dict]:
    return [_public(j) for j in sorted(JOBS.values(), key=lambda j: -j.created)]


def _done(jid: str) -> Job:
    job = _find(jid)
    if not job or not job.result:
        raise HTTPException(404, "Nie ma takiej paczki")
    return job


def _page(screen: str, jid: str, query: dict[str, str]) -> Response:
    """Ekran paczki. Stary numer prowadzi pod nowy, a nieznany na listę zamiast do surowego błędu."""
    job = _find(jid)
    if not job or not job.result:
        return RedirectResponse("/")
    # Druga piosenka i ta, która nadaje tempo, też mogą mieć w adresie stare numery.
    songs = {name: found.id for name in ("other", "tempo") if (found := _find(query.get(name, "")))}
    now = query | songs
    if job.id != jid or now != query:
        return RedirectResponse(f"/{screen}/{job.id}" + ("?" + urlencode(now) if now else ""))
    return _html(screen)


@app.get("/api/probka/{jid}/{rel:path}")
def sample(jid: str, rel: str) -> FileResponse:
    root = Path(_done(jid).result["folder"]).resolve()
    path = (root / rel).resolve()
    if root not in path.parents or not path.is_file():
        raise HTTPException(404, "Nie ma takiej próbki")
    return FileResponse(path, media_type="audio/wav")


@app.get("/api/zip/{jid}")
def zip_file(jid: str) -> FileResponse:
    z = Path(_done(jid).result["zip"])
    return FileResponse(z, filename=z.name, media_type="application/zip")


@app.post("/api/finder/{jid}")
def reveal(jid: str) -> dict:
    subprocess.run(["open", _done(jid).result["folder"]], check=False)
    return {"ok": True}


@app.get("/api/cechy/{jid}")
def sound_features(jid: str) -> dict:
    """Głośność, jasność, atak i kształt fali każdego dźwięku (do doboru i podpisów)."""
    res = _done(jid).result
    return cechy.pack_features(Path(res["folder"]), res.get("files", []), ROOT / "robocze" / "cechy")


@app.get("/graj/{jid}")
def play_page(jid: str, request: Request) -> Response:
    return _page("graj", jid, dict(request.query_params))


@app.get("/skos/{jid}")
def skos_page(jid: str, request: Request) -> Response:
    return _page("skos", jid, dict(request.query_params))


@app.get("/api/skos/{jid}")
def skos_audio(jid: str, other: str | None = None, baza: str | None = None,
               ile: int = Query(5, ge=1, le=5)) -> Response:
    """Pady piosenki `jid`. Z `baza` najwyżej `ile` miejsc w tempie i tonacji tamtej piosenki."""
    first, second, base = (_done(x).result if x and x != skip else None
                           for x, skip in ((jid, None), (other, jid), (baza, jid)))
    try:
        info, audio = skos.build(first, second, base, ile)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    except (OSError, RuntimeError, subprocess.SubprocessError) as exc:
        raise HTTPException(422, "Nie udało się odczytać ścieżek. Sprawdź folder Stems i FFmpeg.") from exc
    return Response(audio, media_type="application/octet-stream",
                    headers={"X-Skos": json.dumps(info), "Cache-Control": "no-store"})


REELS = Path(tempfile.gettempdir()) / "paczka-wideo"
REEL_AGE = 3600  # po tylu sekundach porzucone wideo znika z dysku
REEL_ERROR = "Nie udało się złożyć wideo. Spróbuj jeszcze raz."


def _reel_folder(job: str) -> Path:
    if not re.fullmatch(r"[0-9a-f]{32}", job):
        raise HTTPException(404, "Nie ma takiego wideo.")
    return REELS / job


def _reel_failed(folder: Path, exc: Exception) -> HTTPException:
    shutil.rmtree(folder, ignore_errors=True)
    traceback.print_exception(exc)
    return HTTPException(422, REEL_ERROR)


@app.post("/api/rolka/{job}/{n}")
async def reel_piece(job: str, n: int, request: Request, fps: int = 30) -> dict:
    """Porcja klatek JPEG narysowanych w przeglądarce. Od razu zamienia się w kawałek mp4."""
    folder = _reel_folder(job)
    if not 0 <= n < 1000:
        raise HTTPException(422, REEL_ERROR)
    if not folder.exists():
        for old in REELS.glob("*"):
            if time.time() - old.stat().st_mtime > REEL_AGE:
                shutil.rmtree(old, ignore_errors=True)
        folder.mkdir(parents=True, exist_ok=True)
    frames = folder / f"{n:04d}.mjpeg"
    try:
        with frames.open("wb") as f:
            async for block in request.stream():
                f.write(block)
        await run_in_threadpool(rolka.piece, frames, frames.with_suffix(".mp4"), fps)
    except (ValueError, RuntimeError, OSError, subprocess.SubprocessError) as exc:
        raise _reel_failed(folder, exc) from exc
    finally:
        frames.unlink(missing_ok=True)
    return {"porcja": n}


@app.post("/api/rolka/{job}")
def reel(job: str, dzwiek: UploadFile = File(...), porcje: int = Form(...)) -> FileResponse:
    """Wszystkie porcje i nagrany dźwięk -> mp4. Nic nie zostaje na dysku."""
    folder = _reel_folder(job)
    pieces = [folder / f"{n:04d}.mp4" for n in range(porcje)]
    if not pieces or not all(path.is_file() for path in pieces):
        raise HTTPException(422, REEL_ERROR)
    try:
        with (folder / "dzwiek.wav").open("wb") as f:
            shutil.copyfileobj(dzwiek.file, f, 1 << 20)
        out = rolka.join(pieces, folder / "dzwiek.wav", folder / "wideo.mp4")
    except (ValueError, RuntimeError, OSError, subprocess.SubprocessError) as exc:
        raise _reel_failed(folder, exc) from exc
    return FileResponse(out, media_type="video/mp4", background=BackgroundTask(shutil.rmtree, folder, ignore_errors=True))


@app.get("/web/{name}")
def web_js(name: str) -> FileResponse:
    # Bez spisu plików: serwer włączony przed aktualizacją odda też te, które doszły później.
    path = ROOT / "web" / name
    if not re.fullmatch(r"[a-z0-9-]+\.js", name) or not path.is_file():
        raise HTTPException(404, "Nie ma takiego pliku")
    return FileResponse(path, media_type="text/javascript",
                        headers={"Cache-Control": "no-store"})


def load_history() -> None:
    """Paczki zrobione wcześniej (też przed restartem serwera) wracają na listę."""
    if not potok.OUT_ROOT.exists():
        return
    for meta in potok.OUT_ROOT.glob("*/pack.json"):
        try:
            info = json.loads(meta.read_text())
        except (OSError, ValueError):
            continue
        folder = meta.parent
        info.update(folder=str(folder), zip=str(folder.with_name(folder.name + ".zip")))
        info.setdefault("seconds", 0)
        info.setdefault("duration", max((f["at"] + f["seconds"] for f in info["files"]), default=1))
        jid = folder_id(str(folder))
        JOBS[jid] = Job(id=jid, source=info.get("source", ""), label=info["title"], state="gotowe",
                        message="Gotowe", fraction=1.0, created=meta.stat().st_mtime, result=info)


load_history()
threading.Thread(target=worker, daemon=True).start()

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=PORT, log_level="warning")
