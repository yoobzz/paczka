"""Wideo z grania: porcje klatek JPEG + WAV -> mp4, który przyjmą telefon, TikTok i Instagram."""
import asyncio
import json
import shutil
import subprocess
import time
from pathlib import Path

import numpy as np
import pytest
import soundfile as sf
from fastapi import HTTPException, UploadFile

import serwer
from paczka import rolka

pytestmark = pytest.mark.skipif(not shutil.which("ffmpeg"), reason="potrzebny FFmpeg")
JOB = "0123456789abcdef" * 2


def draw(path, seconds, color="0xFF9A76", size="540x960"):
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", f"color={color}:s={size}:r=30:d={seconds}",
                    "-pix_fmt", "yuvj420p", "-q:v", "2", "-f", "mjpeg", str(path)], check=True)
    return path


def tone(path, seconds):
    t = np.arange(round(seconds * 44100)) / 44100
    sf.write(path, np.stack([np.sin(2 * np.pi * 440 * t) * .3] * 2, 1), 44100)
    return path


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-count_packets", "-show_streams", "-show_format", "-of", "json", str(path)],
                         capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def pixels(path, matrix, at=0.0):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(at), "-i", str(path), "-frames:v", "1", "-vf",
                          f"scale=in_color_matrix={matrix}:flags=accurate_rnd+full_chroma_int,format=rgb24", "-f", "rawvideo", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, 3).mean(0)


@pytest.fixture
def film(tmp_path):
    """Trzy porcje w różnych kolorach: 1 s, 1 s i 0,5 s. Prawdziwe wymiary i dźwięk."""
    colors = ["0xFF9A76", "0x2F6DF6", "0x4F9E00"]
    pieces = [rolka.piece(draw(tmp_path / f"{n}.mjpeg", d, c, "1080x1920"), tmp_path / f"{n:04d}.mp4", 30)
              for n, (d, c) in enumerate(zip([1, 1, .5], colors))]
    return rolka.join(pieces, tone(tmp_path / "dzwiek.wav", 2.5), tmp_path / "wideo.mp4")


def test_mp4_plays_everywhere(film):
    info = probe(film)
    video, audio = info["streams"]
    assert (video["codec_name"], video["pix_fmt"]) == ("h264", "yuv420p")
    assert (video["width"], video["height"], video["r_frame_rate"]) == (1080, 1920, "30/1")
    assert video["color_space"] == "bt709" and video["color_range"] == "tv"
    assert audio["codec_name"] == "aac" and audio["channels"] == 2
    assert int(video["nb_read_packets"]) == 75  # żadna klatka nie zginęła na łączeniach
    assert float(video["duration"]) == pytest.approx(2.5, abs=.01)
    assert float(audio["duration"]) == pytest.approx(2.5, abs=.05)
    head = film.read_bytes()[:200_000]
    assert head.index(b"moov") < head.index(b"mdat")  # wideo startuje bez ściągania całości


def test_pieces_change_on_the_exact_frame(film):
    for at, color in ((.96, [255, 154, 118]), (1.02, [47, 109, 246]), (1.96, [47, 109, 246]), (2.02, [79, 158, 0])):
        assert np.allclose(pixels(film, "bt709", at), color, atol=7), at


def test_colors_survive(tmp_path):
    frames = draw(tmp_path / "a.mjpeg", .2)
    drawn = pixels(frames, "bt601")
    assert np.allclose(drawn, [255, 154, 118], atol=6)  # pastelowy pomarańcz bębnów
    assert np.allclose(pixels(rolka.piece(frames, tmp_path / "a.mp4", 30), "bt709"), drawn, atol=2)


def test_quiet_play_gets_social_media_loudness(tmp_path):
    rng = np.random.default_rng(1)
    t = np.arange(8 * 44100) / 44100
    beat = rng.normal(0, 1, len(t)) * np.exp(-12 * (t % .5)) * .05 + np.sin(2 * np.pi * 110 * t) * .02
    wav = tmp_path / "dzwiek.wav"
    sf.write(wav, np.stack([beat, beat], 1), 44100)
    assert rolka.gain(wav) > 10
    out = rolka.join([rolka.piece(draw(tmp_path / "0.mjpeg", 8), tmp_path / "0000.mp4", 30)], wav, tmp_path / "wideo.mp4")
    loud = tmp_path / "loud.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-i", str(out), str(loud)], check=True)
    assert rolka.gain(loud) == pytest.approx(0, abs=1.5)
    assert abs(sf.read(loud)[0]).max() < 1


def test_garbage_is_refused(tmp_path):
    bad = tmp_path / "x"
    bad.write_bytes(b"to nie obraz")
    with pytest.raises(ValueError, match="klatek"):
        rolka.piece(bad, tmp_path / "y.mp4", 30)
    with pytest.raises(ValueError, match="klatek"):
        rolka.piece(draw(tmp_path / "a.mjpeg", .1), tmp_path / "y.mp4", 500)


# --- serwer ---------------------------------------------------------------------------------

class Body:
    """Żądanie, którego treść przychodzi w kawałkach."""

    def __init__(self, data):
        self.data = data

    async def stream(self):
        for i in range(0, len(self.data), 100_000):
            yield self.data[i:i + 100_000]


@pytest.fixture(autouse=True)
def reels(tmp_path, monkeypatch):
    monkeypatch.setattr(serwer, "REELS", tmp_path / "wideo")
    return tmp_path / "wideo"


def send(n, data, job=JOB):
    return asyncio.run(serwer.reel_piece(job, n, Body(data), 30))


def test_endpoint_joins_pieces_and_cleans_up(tmp_path, reels):
    frames = draw(tmp_path / "a.mjpeg", .5).read_bytes()
    for n in (1, 0):  # wątki kończą w różnej kolejności
        assert send(n, frames) == {"porcja": n}
    assert sorted(p.name for p in (reels / JOB).iterdir()) == ["0000.mp4", "0001.mp4"]
    with tone(tmp_path / "a.wav", 1).open("rb") as sound:
        answer = serwer.reel(JOB, UploadFile(sound), 2)
    path = Path(answer.path)
    assert answer.media_type == "video/mp4" and int(probe(path)["streams"][0]["nb_read_packets"]) == 30
    answer.background.func(*answer.background.args, **answer.background.kwargs)
    assert not (reels / JOB).exists()


def test_endpoint_explains_failure_and_leaves_nothing(tmp_path, reels):
    with pytest.raises(HTTPException) as exc:
        send(0, b"nic")
    assert exc.value.status_code == 422 and not (reels / JOB).exists()
    with tone(tmp_path / "a.wav", 1).open("rb") as sound, pytest.raises(HTTPException) as exc:
        serwer.reel(JOB, UploadFile(sound), 2)
    assert exc.value.status_code == 422


@pytest.mark.parametrize("job", ["..", "x" * 32, "../" * 10 + "ab", JOB.upper(), JOB + "\n"])
def test_strange_names_never_reach_the_disk(job, reels):
    with pytest.raises(HTTPException) as exc:
        send(0, b"\xff\xd8", job)
    assert exc.value.status_code == 404 and not reels.exists()


def test_abandoned_video_disappears(tmp_path, reels):
    import os
    old, fresh = reels / ("a" * 32), reels / ("b" * 32)
    for folder in (old, fresh):
        folder.mkdir(parents=True)
    os.utime(old, (time.time() - 7200,) * 2)
    send(0, draw(tmp_path / "a.mjpeg", .1).read_bytes())
    assert not old.exists() and fresh.exists()
