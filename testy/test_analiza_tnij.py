"""Testy na syntetycznym dźwięku: znane tempo, znana tonacja, znana cisza."""
import numpy as np
import pytest

from paczka import potok, tnij
from paczka.analiza import beat_grid, detect_key, fold_bpm, stem_activity
from paczka.audio import SR, fade, nearest_zero_crossing, peak_normalize, trim_tail

RNG = np.random.default_rng(0)


def stereo(m):
    return np.stack([m, m], axis=1).astype(np.float32)


def clicks(bpm, seconds, accent_every=4):
    """Klik na każdą ćwierćnutę, mocniejszy dół na pierwszą miarę."""
    n = int(seconds * SR)
    m = np.zeros(n, dtype=np.float32)
    step = 60.0 / bpm
    t = np.arange(int(0.08 * SR)) / SR
    for i, s in enumerate(np.arange(0.5, seconds - 0.2, step)):
        amp = 1.0 if i % accent_every == 0 else 0.45
        freq = 60 if i % accent_every == 0 else 2000
        burst = amp * np.sin(2 * np.pi * freq * t) * np.exp(-t * 40)
        a = int(s * SR)
        m[a:a + len(burst)] += burst[: n - a]
    return stereo(m)


def tone(freqs, seconds, amp=0.2):
    t = np.arange(int(seconds * SR)) / SR
    return stereo(sum(amp * np.sin(2 * np.pi * f * t) for f in freqs))


def test_fold_bpm_brings_tempo_into_producer_range():
    assert fold_bpm(60) == 120
    assert fold_bpm(240) == 120
    assert fold_bpm(128) == 128
    assert fold_bpm(0) == 120


def test_beat_grid_finds_tempo_and_bar_start():
    mix = clicks(120, 20)
    g = beat_grid(mix)
    assert abs(g.bpm - 120) <= 1
    # pierwszy takt zaczyna się na mocnym kliku (0.5 s + wielokrotność 2 s)
    first = g.downbeats[0]
    assert min(abs((first - 0.5) % 2.0), 2.0 - abs((first - 0.5) % 2.0)) < 0.05


def test_snap_bpm_rounds_when_whole_tempo_fits():
    from paczka.analiza import _snap_bpm
    beats = 0.3 + np.arange(200) * 60 / 144
    assert _snap_bpm(beats, 143.6) == 144
    real = 0.3 + np.arange(400) * 60 / 143.0 + 0.0
    assert _snap_bpm(real, 143.0) == 143


def test_free_time_playing_is_not_steady():
    rng = np.random.default_rng(1)
    t, beats = 0.5, []
    while t < 40:
        beats.append(t)
        t += 60 / 100 * rng.uniform(0.85, 1.15)   # rubato: każde uderzenie inne
    n = int(41 * SR)
    m = np.zeros(n, np.float32)
    for b in beats:
        a = int(b * SR)
        m[a:a + 2000] += np.hanning(2000).astype(np.float32)
    assert not beat_grid(stereo(m)).steady
    assert beat_grid(clicks(120, 20)).steady


def test_detect_key_a_minor_triad():
    a_minor = tone([220.0, 261.63, 329.63], 8)
    assert detect_key(a_minor) == "Am"


def test_detect_key_silence_is_empty():
    assert detect_key(np.zeros((SR * 3, 2), dtype=np.float32)) == ""


def test_stem_activity_silent_stem_is_inactive():
    mix = tone([220], 10)
    silent = np.zeros_like(mix)
    assert not stem_activity(silent, mix).active


def test_stem_activity_bleed_is_inactive_and_real_part_is_active():
    mix = tone([220], 10)
    bleed = mix * 10 ** (-35 / 20)          # przeciek 35 dB pod miksem
    assert not stem_activity(bleed, mix).active
    assert stem_activity(mix * 0.5, mix).active


def test_stem_activity_rare_part_needs_minimum_share():
    mix = tone([220], 20)
    part = np.zeros_like(mix)
    part[: SR // 2] = mix[: SR // 2]         # gra tylko 0,5 s z 20 s
    assert not stem_activity(part, mix).active


def test_loops_have_exact_bar_length_and_are_distinct():
    mix = clicks(120, 30)
    g = beat_grid(mix)
    out = tnij.loops(mix, g, "Drums/Loops", "Drum", bars=1, limit=8)
    assert out, "powinna powstać choć jedna pętla"
    expected = int(round(g.bar_s * SR))
    assert all(len(s.audio) == expected for s in out)
    # identyczne takty -> po usunięciu duplikatów zostaje jedna pętla
    assert len(out) == 1


def test_pick_distinct_keeps_different_sounds():
    a = tnij.Sample("x", "x", "shot", tone([110], 0.5), 0, score=2)
    b = tnij.Sample("x", "x", "shot", tone([110], 0.5), 1, score=1)
    c = tnij.Sample("x", "x", "shot", stereo(RNG.normal(0, 0.2, SR // 2)), 2, score=0.5)
    kept = tnij.pick_distinct([a, b, c], limit=5, max_sim=0.95)
    assert [s.start_s for s in kept] == [0, 2]


def test_shots_cut_each_hit():
    mix = clicks(100, 12, accent_every=1)
    out = tnij.shots(mix, "Drums/Kicks", "Kick", limit=4, max_len=0.5)
    assert 1 <= len(out) <= 4
    assert all(len(s.audio) <= int(0.5 * SR) + 1 for s in out)
    assert all(abs(np.max(np.abs(s.audio)) - 10 ** (-1 / 20)) < 1e-3 for s in out)


def test_audio_helpers_do_not_mutate_input():
    x = tone([440], 1)
    before = x.copy()
    fade(x, 0.01, 0.01)
    peak_normalize(x)
    assert np.array_equal(x, before)


def test_trim_tail_removes_silence():
    x = np.concatenate([tone([440], 0.5), np.zeros((SR, 2), np.float32)])
    assert len(trim_tail(x)) < int(0.6 * SR)


def test_zero_crossing_is_close():
    m = np.sin(2 * np.pi * 100 * np.arange(SR) / SR)
    i = nearest_zero_crossing(m, 1000)
    assert abs(i - 1000) <= 220 and abs(m[i]) < 0.02


@pytest.mark.parametrize("title,expected", [
    ("Kevin MacLeod: Funkorama", "KMF"),
    ("x", "X"),
])
def test_prefix(title, expected):
    p = potok.prefix(title)
    assert p.startswith(expected[:1]) and len(p) >= 1


def test_safe_name_strips_path_characters():
    assert "/" not in potok.safe_name("a/b:c*d")
    assert potok.safe_name("   ") == "Utwor"


def test_file_names():
    loop = tnij.Sample("Bass/Loops", "Bass", "loop", np.zeros((10, 2)), 0, 1, bars=2)
    assert potok.file_name(loop, 3, "KMF", 124.0, "Am") == "KMF_Bass_Loop_2bar_03_124bpm_Am.wav"
    drum = tnij.Sample("Drums/Loops", "Drum", "loop", np.zeros((10, 2)), 0, 1, bars=1)
    assert potok.file_name(drum, 1, "KMF", 124.0, "Am") == "KMF_Drum_Loop_1bar_01_124bpm.wav"
    kick = tnij.Sample("Drums/Kicks", "Kick", "shot", np.zeros((10, 2)), 0, 1)
    assert potok.file_name(kick, 2, "KMF", 124.0, "Am") == "KMF_Kick_02.wav"
    note = tnij.Sample("Bass/One-Shots", "Bass", "shot", np.zeros((10, 2)), 0, 1, note="A1")
    assert potok.file_name(note, 5, "KMF", 124.0, "Am") == "KMF_Bass_Shot_05_A1.wav"


def test_cechy_dzwieku(tmp_path):
    import soundfile as sf
    from paczka import cechy
    t = np.arange(int(0.5 * SR)) / SR
    low = 0.8 * np.sin(2 * np.pi * 60 * t) * np.exp(-t * 6)
    high = 0.3 * RNG.standard_normal(t.size) * np.exp(-t * 40)
    sf.write(tmp_path / "low.wav", low, SR)
    sf.write(tmp_path / "high.wav", high, SR)
    a, b = cechy.features(tmp_path / "low.wav"), cechy.features(tmp_path / "high.wav")
    assert a["bright"] < 300 < b["bright"], "niski sinus ciemniejszy niż szum"
    assert a["rms"] > b["rms"]
    assert len(a["wave"]) == cechy.WAVE_BINS and max(a["wave"]) == 100
    assert a["wave"][0] > a["wave"][-1], "dźwięk wygasa"
    (tmp_path / "pack.json").write_text("{}")
    files = [{"path": "low.wav"}, {"path": "high.wav"}, {"path": "Stems/x.wav"}, {"path": "../evil.wav"}]
    feat = cechy.pack_features(tmp_path, files, tmp_path / "c")
    assert set(feat) == {"low.wav", "high.wav"}
    assert cechy.pack_features(tmp_path, files, tmp_path / "c") == feat, "z pamięci podręcznej"
