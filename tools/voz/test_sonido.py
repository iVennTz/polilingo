from pathlib import Path

import numpy as np
import pytest

import sonido
from sonido import decode, encode, ffmpeg


def low_tone(folder: Path) -> Path:
    """Un segundo de tono bajo (cerca de -37 dB) con un segundo de silencio a cada lado."""
    wav = folder / "bajo.wav"
    source = "aevalsrc='0.02*sin(2*PI*440*t)*between(t,1,2)':s=24000:d=3"
    ffmpeg("-f", "lavfi", "-i", source, str(wav))
    return wav


def test_un_tono_bajo_sale_recortado_parejo_y_siempre_igual(tmp_path):
    wav = low_tone(tmp_path)
    first, second = tmp_path / "a.opus", tmp_path / "b.opus"
    encode(wav, first)
    encode(wav, second)

    samples = decode(first)
    assert 1120 <= len(samples) * 1000 / sonido.DECODE_RATE <= 1220
    assert 20 * np.log10(np.sqrt(np.mean(np.square(samples)))) == pytest.approx(-22, abs=1)
    assert first.read_bytes() == second.read_bytes()


def test_un_corte_al_escribir_no_deja_un_part(tmp_path, monkeypatch):
    def cut_while_writing(*args):
        if args[-1].endswith(".part"):
            Path(args[-1]).write_bytes(b"a medias")
            raise KeyboardInterrupt
        return ffmpeg(*args)

    wav = low_tone(tmp_path)
    monkeypatch.setattr(sonido, "ffmpeg", cut_while_writing)
    with pytest.raises(KeyboardInterrupt):
        encode(wav, tmp_path / "a.opus")
    assert list(tmp_path.iterdir()) == [wav]
