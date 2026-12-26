"""Las comprobaciones de un audio: cuánto debe durar y si lo que se le oye es el texto."""

import re
import unicodedata
from collections.abc import Callable
from pathlib import Path

from sonido import decode

MODEL_FILES = ("model.bin", "config.json", "tokenizer.json", "vocabulary.txt")

# La comparación sigue las reglas de `normalize`, `stripAccents` y `numbersToWords` de src/engine.
HOMOPHONES = {frozenset(pair) for pair in (("anno", "hanno"), ("o", "ho"), ("a", "ha"), ("ai", "hai"))}
UP_TO_TWENTY = (
    "zero uno due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici "
    "diciassette diciotto diciannove venti"
).split()
TENS = "trenta quaranta cinquanta sessanta settanta ottanta novanta cento".split()
NUMBERS = {str(n): word for n, word in enumerate(UP_TO_TWENTY)} | {str(30 + 10 * i): w for i, w in enumerate(TENS)}


def strip_accents(text: str) -> str:
    return unicodedata.normalize("NFC", re.sub(r"(?<=[aeiou])[\u0300-\u036f]+", "", unicodedata.normalize("NFD", text)))


def comparable(text: str) -> str:
    text = re.sub("[‘’‛ʼ′´`]", "'", unicodedata.normalize("NFC", text).lower())
    text = re.sub(r"(?:[^\w']|_)+", " ", text)
    text = re.sub(r"(\w)' (?=\w)", lambda m: m[0] if strip_accents(m[1]) in "aeiou" else f"{m[1]}'", text).strip()
    return re.sub(r"\d+", lambda m: NUMBERS.get(m[0], m[0]), strip_accents(text))


def matches(text: str, heard: str) -> bool:
    want, got = comparable(text), comparable(heard)
    if want == got:
        return True
    if " " in want:
        return False
    # Una palabra sola: el reconocedor la puede partir, o escribir su homófona.
    return got.replace(" ", "") == want or frozenset((want, got)) in HOMOPHONES


def duration_range(text: str) -> tuple[int, int]:
    """Los milisegundos entre los que se espera que dure, según el largo del texto."""
    return max(300, 40 * len(text)), max(1500, 250 * len(text))


def load_transcriber(folder: Path) -> Callable[[Path], str] | None:
    """El reconocedor, si el modelo está completo en el computador; aquí no se baja nada."""
    if not all((folder / name).is_file() for name in MODEL_FILES):
        return None
    from faster_whisper import WhisperModel

    model = WhisperModel(str(folder), device="cpu", compute_type="int8", local_files_only=True)

    def transcribe(path: Path) -> str:
        segments, _ = model.transcribe(
            decode(path), language="it", beam_size=5, temperature=0, condition_on_previous_text=False
        )
        return " ".join(segment.text.strip() for segment in segments)

    return transcribe
