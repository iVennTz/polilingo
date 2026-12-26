"""Las voces: la de prueba y las dos candidatas.

Las librerías de las voces reales se importan dentro de cada motor, para que la voz de prueba no las cargue.
Ningún motor baja nada: los archivos del modelo tienen que estar ya en el computador.
"""

import hashlib
import wave
from pathlib import Path
from typing import Protocol

import numpy as np

from sonido import ffmpeg

TEST_VOICE = "prueba"
PAOLA = "it_IT-paola-medium"
SARA = "if_sara"
VOICES = (TEST_VOICE, PAOLA, SARA)


class Engine(Protocol):
    voice: str

    def synth(self, text: str, wav: Path) -> None: ...


class ToneEngine:
    """Un tono por texto, que cambia de altura y de largo con él. No necesita modelos."""

    voice = TEST_VOICE

    def synth(self, text: str, wav: Path) -> None:
        pitch = 220 + hashlib.sha256(text.encode("utf-8")).digest()[0]
        seconds = max(400, 60 * len(text)) / 1000
        ffmpeg("-y", "-f", "lavfi", "-i", f"sine=f={pitch}:d={seconds}:r=48000", str(wav))


class PiperEngine:
    voice = PAOLA

    def __init__(self, models: Path) -> None:
        from piper_tts import PiperVoice, SynthesisConfig

        self._voice = PiperVoice.load(require(models / f"{PAOLA}.onnx", models / f"{PAOLA}.onnx.json"))
        self._config = SynthesisConfig(sentence_silence=0.25)

    def synth(self, text: str, wav: Path) -> None:
        with wave.open(str(wav), "wb") as out:
            self._voice.synthesize_wav(text, out, syn_config=self._config)


# Kokoro aprendió estas cuatro parejas como una sola letra.
LIGATURES = {"dʒ": "ʤ", "tʃ": "ʧ", "dz": "ʣ", "ts": "ʦ"}


def kokoro_phonemes(text: str) -> str:
    """Con el fonetizador de Piper: el de `kokoro-onnx` no encuentra el italiano si la ruta lleva tildes."""
    from piper_tts.phonemize_espeak import EspeakPhonemizer

    phonemes = " ".join("".join(sentence) for sentence in EspeakPhonemizer().phonemize("it", text))
    for pair, letter in LIGATURES.items():
        phonemes = phonemes.replace(pair, letter)
    return phonemes


class KokoroEngine:
    voice = SARA

    def __init__(self, models: Path) -> None:
        from kokoro_onnx import Kokoro

        model = require(models / "kokoro-v1.0.onnx", models / f"{SARA}.bin")
        style = np.fromfile(models / f"{SARA}.bin", np.float32).reshape(-1, 1, 256)
        voices = models / f"{SARA}.npz"
        np.savez(voices, **{SARA: style})
        self._kokoro = Kokoro(str(model), str(voices))

    def synth(self, text: str, wav: Path) -> None:
        samples, rate = self._kokoro.create(kokoro_phonemes(text), SARA, is_phonemes=True)
        with wave.open(str(wav), "wb") as out:
            out.setnchannels(1)
            out.setsampwidth(2)
            out.setframerate(rate)
            out.writeframes((np.clip(samples, -1, 1) * 32767).astype("<i2").tobytes())


def require(*files: Path) -> Path:
    missing = [file.name for file in files if not file.is_file()]
    if missing:
        raise SystemExit(f"Faltan archivos del modelo: {', '.join(missing)}. Bajarlos necesita el sí de Pablo.")
    return files[0]


def load_engine(voice: str, models: Path) -> Engine:
    if voice == TEST_VOICE:
        return ToneEngine()
    return {PAOLA: PiperEngine, SARA: KokoroEngine}[voice](models)
