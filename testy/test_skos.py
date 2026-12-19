"""Regresje odczytu starych i nowych paczek oraz miksów z dwóch utworów."""
import shutil

import numpy as np
import pytest
import soundfile as sf

from paczka.audio import SR
from paczka.skos import _windows, build, transpose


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


def test_missing_or_short_stems(tmp_path):
    p = pack(tmp_path)
    with pytest.raises(ValueError, match="dwóch"):
        _windows(p, 1, 5)
    with pytest.raises(ValueError, match="Stems"):
        build(dict(p, folder=str(tmp_path / "missing")))
    with pytest.raises(ValueError, match="tempa"):
        build(dict(p, bpm=0))
