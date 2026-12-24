"""Wideo z grania: klatki narysowane w przeglądarce i nagrany dźwięk -> mp4."""
from __future__ import annotations

import re
import subprocess
from pathlib import Path

# JPEG ma pełny zakres i macierz BT.601, wideo ograniczony i BT.709. Bez tej zamiany kolory bledną.
COLORS = ("scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709"
          ":flags=accurate_rnd+full_chroma_int+full_chroma_inp,"
          "format=yuv420p,setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709")


LOUDNESS = -14  # LUFS, poziom TikToka i Instagrama


def gain(sound: Path) -> float:
    """Ile dB brakuje nagraniu do poziomu z serwisów. Pady same z siebie grają cicho."""
    done = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(sound), "-af", "ebur128", "-f", "null", "-"],
                          capture_output=True, text=True, timeout=120)
    found = re.findall(r"I:\s+(-?[\d.]+) LUFS", done.stderr)
    level = float(found[-1]) if found else -70
    return 0 if level < -60 else max(-6, min(24, LOUDNESS - level))


def piece(frames: Path, out: Path, fps: int) -> Path:
    """Kilka sekund wideo bez dźwięku. `frames` to kolejne pliki JPEG sklejone w jeden."""
    with frames.open("rb") as f:
        if f.read(2) != b"\xff\xd8" or not 1 <= fps <= 60:
            raise ValueError("Nie rozumiem klatek wideo.")
    # Bez klatek B porcje sklejają się co do klatki.
    return _run(["-f", "mjpeg", "-framerate", str(fps), "-i", str(frames), "-vf", COLORS,
                 "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-profile:v", "high", "-bf", "0", "-threads", "3",
                 "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
                 "-video_track_timescale", str(fps * 512), str(out)], out)


def join(pieces: list[Path], sound: Path, out: Path) -> Path:
    """Porcje wideo po kolei i nagrany dźwięk (WAV) -> mp4 w głośności serwisów."""
    plan = out.with_suffix(".txt")
    plan.write_text("".join(f"file '{path.name}'\n" for path in pieces))
    return _run(["-f", "concat", "-i", str(plan), "-i", str(sound), "-map", "0:v", "-map", "1:a", "-c:v", "copy",
                 "-af", f"volume={gain(sound):.2f}dB,alimiter=limit=0.89:level=false",
                 "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-movflags", "+faststart", str(out)], out)


def _run(args: list[str], out: Path) -> Path:
    done = subprocess.run(["ffmpeg", "-y", "-v", "error", *args], capture_output=True, text=True, timeout=600)
    if done.returncode != 0:
        raise RuntimeError(done.stderr.strip()[-300:] or "ffmpeg nie złożył wideo")
    return out
