"""Rolka: klatki JPEG + WAV -> mp4, który przyjmą telefon, TikTok i Instagram."""
import json
import shutil
import subprocess
from pathlib import Path

import numpy as np
import pytest
import soundfile as sf
from fastapi import HTTPException, UploadFile

import serwer
from paczka import rolka

pytestmark = pytest.mark.skipif(not shutil.which("ffmpeg"), reason="potrzebny FFmpeg")


@pytest.fixture
def parts(tmp_path):
    frames, wav = tmp_path / "klatki.mjpeg", tmp_path / "dzwiek.wav"
    # Jednolity pastelowy kolor: sprawdzamy też, czy nie wyblakł po drodze.
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=0xFF9A76:s=1080x1920:r=30:d=2",
                    "-pix_fmt", "yuvj420p", "-q:v", "2", "-f", "mjpeg", str(frames)], check=True)
    t = np.arange(2 * 48000) / 48000
    sf.write(wav, np.stack([np.sin(2 * np.pi * 440 * t) * .3] * 2, 1), 48000)
    return frames, wav


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)],
                         capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def test_mp4_plays_everywhere(parts, tmp_path):
    out = rolka.render(*parts, tmp_path / "rolka.mp4", 30)
    info = probe(out)
    video, audio = info["streams"]
    assert (video["codec_name"], video["pix_fmt"]) == ("h264", "yuv420p")
    assert (video["width"], video["height"], video["r_frame_rate"]) == (1080, 1920, "30/1")
    assert video["color_space"] == "bt709" and video["color_range"] == "tv"
    assert audio["codec_name"] == "aac" and audio["channels"] == 2
    assert float(info["format"]["duration"]) == pytest.approx(2, abs=.05)
    head = out.read_bytes()[:200_000]
    assert head.index(b"moov") < head.index(b"mdat")  # wideo startuje bez ściągania całości


def mean_color(path, matrix):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-frames:v", "1", "-vf",
                          f"scale=in_color_matrix={matrix}:flags=accurate_rnd+full_chroma_int,format=rgb24", "-f", "rawvideo", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, 3).mean(0)


def test_colors_survive(parts, tmp_path):
    out = rolka.render(*parts, tmp_path / "rolka.mp4", 30)
    drawn = mean_color(parts[0], "bt601")
    assert np.allclose(drawn, [255, 154, 118], atol=6)  # pastelowy pomarańcz bębnów
    assert np.allclose(mean_color(out, "bt709"), drawn, atol=2)


def test_quiet_play_gets_social_media_loudness(parts, tmp_path):
    frames, wav = parts
    rng = np.random.default_rng(1)
    t = np.arange(8 * 48000) / 48000
    beat = rng.normal(0, 1, len(t)) * np.exp(-12 * (t % .5)) * .05 + np.sin(2 * np.pi * 110 * t) * .02
    sf.write(wav, np.stack([beat, beat], 1), 48000)
    assert rolka.gain(wav) > 10
    out = rolka.render(frames, wav, tmp_path / "rolka.mp4", 30)
    loud = tmp_path / "loud.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-i", str(out), str(loud)], check=True)
    assert rolka.gain(loud) == pytest.approx(0, abs=1.5)
    assert abs(sf.read(loud)[0]).max() < 1


def test_garbage_is_refused(tmp_path):
    bad = tmp_path / "x"
    bad.write_bytes(b"to nie obraz")
    with pytest.raises(ValueError, match="klatek"):
        rolka.render(bad, bad, tmp_path / "y.mp4", 30)
    with pytest.raises(ValueError, match="klatek"):
        rolka.render(bad, bad, tmp_path / "y.mp4", 500)


def test_endpoint_returns_video_and_cleans_up(parts, tmp_path):
    with parts[0].open("rb") as frames, parts[1].open("rb") as sound:
        answer = serwer.reel(UploadFile(frames), UploadFile(sound), 30)
    path = Path(answer.path)
    assert answer.media_type == "video/mp4" and path.stat().st_size > 1000
    answer.background.func(*answer.background.args, **answer.background.kwargs)
    assert not path.parent.exists()


def test_endpoint_explains_failure(tmp_path):
    (tmp_path / "x").write_bytes(b"nic")
    with (tmp_path / "x").open("rb") as a, (tmp_path / "x").open("rb") as b:
        with pytest.raises(HTTPException) as exc:
            serwer.reel(UploadFile(a), UploadFile(b), 30)
    assert exc.value.status_code == 422
