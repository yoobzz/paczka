"""Regresje odczytu starych i nowych paczek oraz miksów z dwóch utworów."""
import json
import shutil

import numpy as np
import pytest
import soundfile as sf

from paczka.audio import SR
from paczka.skos import _notes, _windows, bars_for, build, transpose


def pack(root, bpm=120, key="C"):
    folder = root / "Stems"
    folder.mkdir(parents=True)
    t = np.arange(14 * SR) / SR
    for part, freq in [("Drums", 110), ("Bass", 220)]:
        audio = np.sin(2 * np.pi * freq * t) * 0.1
        sf.write(folder / f"AB_{part}_Stem_{bpm}bpm.wav", np.stack((audio, -audio), 1), SR)
    sf.write(folder / "AB_Guitar_Stem_120bpm.wav", np.zeros_like(t), SR)
    return dict(folder=str(root), bpm=bpm, key=key, steady=True,
                files=[{"kind": "loop", "at": t} for t in (0, 2, 4, 6, 8, 10)])


def test_old_pack_stereo_and_silence(tmp_path):
    p = pack(tmp_path)
    del p["steady"]
    meta, data = build(p)
    assert len(meta["columns"]) == 5
    assert meta["frames"] == SR * 4
    assert all(c["parts"] == ["Drums", "Bass"] for c in meta["columns"])
    audio = np.frombuffer(data, dtype="<i2").reshape(5, 2, SR * 4, 2)
    assert 0 < np.abs(audio).max() < 32767
    assert np.allclose(audio[..., 0], -audio[..., 1], atol=8)
    assert not audio[:, :, [0, -1]].any()


def test_variable_grid():
    p = dict(bpm=120, steady=False, downbeats=[.1, 2.2, 4.3, 6.4])
    times = _windows(p, 8, 5)
    assert times[0] == pytest.approx((.1, 4.2))
    assert times[1] == pytest.approx((2.2, 4.2))
    assert len(times) == 2


def test_key_distance():
    assert transpose("B", "C") == 1
    assert transpose("C", "B") == -1
    assert transpose("Am", "C") == 0
    assert transpose("D#m", "E") == -2
    assert transpose(None, "D") == 0


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="potrzebny FFmpeg")
def test_cross_pack_tempo_and_pitch(tmp_path):
    meta, data = build(pack(tmp_path / "a"), pack(tmp_path / "b", 100, "D"))
    assert [c["source"] for c in meta["columns"]] == [0, 0, 0, 1, 1]
    audio = np.frombuffer(data, dtype="<i2").reshape(5, 2, SR * 4, 2)
    for part, hz in enumerate((110, 220 * 2**(-2/12))):
        x = audio[-1, part, :, 0]
        assert abs(np.fft.rfft(x)).argmax() / 4 == pytest.approx(hz, abs=1.5)


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="potrzebny FFmpeg")
def test_guest_alone_in_tempo_and_key_of_base(tmp_path):
    guest, base = pack(tmp_path / "b", 100, "D"), pack(tmp_path / "a")
    meta, data = build(guest, base=base, count=3)
    assert len(meta["columns"]) == 3
    assert meta["frames"] == SR * 4
    assert meta["shift"] == -2
    assert all(c["source"] == 0 for c in meta["columns"])
    audio = np.frombuffer(data, dtype="<i2").reshape(3, 2, SR * 4, 2)
    for part, hz in enumerate((110, 220 * 2**(-2/12))):
        assert abs(np.fft.rfft(audio[0, part, :, 0])).argmax() / 4 == pytest.approx(hz, abs=1.5)


def test_slow_and_fast_songs_meet_in_half_time():
    def bars(guest, base):
        return bars_for(dict(bpm=guest), dict(bpm=base))
    assert bars(120, 120) == bars(100, 120) == bars(130, 100) == 2
    assert bars(149, 86) == bars(180, 90) == 4
    assert bars(86, 149) == bars(70, 140) == 1
    windows = _windows(dict(bpm=120, steady=True, files=[], downbeats=[0, 2, 4, 6, 8]), 12, 5, bars=4)
    assert windows[0] == pytest.approx((0, 8))
    assert all(start + length <= 12.01 for start, length in windows)


def test_description_of_every_clip(tmp_path):
    meta, _ = build(pack(tmp_path))
    clips = sum(len(c["parts"]) for c in meta["columns"])
    assert len(meta["levels"]) == len(meta["notes"]) == clips
    assert all(0 < level <= 1 for level in meta["levels"])
    drums, bass = meta["notes"][:2]
    assert drums == ""  # bębny nie mają tonacji
    assert len(bass) == 48 and bass[9] == "9"  # 220 Hz to A
    assert set(map(len, json.loads(json.dumps(meta["notes"])))) == {0, 48}


def test_notes_follow_the_chords():
    t = np.arange(SR) / SR
    half = [np.sin(2 * np.pi * f * t) for f in (261.63, 329.63, 392.0, 440.0)]  # C E G A
    sound = np.concatenate(half)
    digits = _notes(np.stack((sound, -sound), 1))
    assert [digits[12 * i:12 * i + 12].index("9") for i in range(4)] == [0, 4, 7, 9]
    assert _notes(np.zeros((SR, 2))) == "0" * 48


def test_missing_or_short_stems(tmp_path):
    p = pack(tmp_path)
    with pytest.raises(ValueError, match="dwóch"):
        _windows(p, 1, 5)
    with pytest.raises(ValueError, match="Stems"):
        build(dict(p, folder=str(tmp_path / "missing")))
    with pytest.raises(ValueError, match="tempa"):
        build(dict(p, bpm=0))
