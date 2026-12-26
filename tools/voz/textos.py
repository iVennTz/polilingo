"""Qué textos necesitan audio, con qué clave y en qué archivo."""

import hashlib
import json
import re
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path

RECIPE = "1"  # sube cuando cambia cómo se genera o se convierte: así todos cambian de nombre


@dataclass(frozen=True)
class Clip:
    key: str
    text: str  # lo que se le dice al motor
    stage: int  # etapa del curso; 0 es la interfaz


def audio_key(text: str) -> str:
    """La misma frase escrita con o sin punto es un solo audio; la pregunta y la exclamación, otro."""
    return re.sub(r"[\s.,]+$", "", " ".join(text.split()).lower())


def spoken_text(text: str) -> str:
    """Al motor le llega con su signo final, que es lo que le da la entonación."""
    clean = re.sub(r"[\s,]+$", "", " ".join(text.split()))
    return clean if clean.endswith((".", "?", "!", "…")) else f"{clean}."


def _read(path: Path):
    return json.loads(path.read_text("utf-8"))


def _texts(content: Path) -> Iterator[tuple[str, int]]:
    """Cada texto con su etapa, en el orden en que gana la clave: la interfaz y después el curso."""
    for value in _read(content / "ui-audio.json").values():
        for text in [value] if isinstance(value, str) else value:
            yield text, 0
    for stage in _read(content / "course.json")["stages"]:
        for unit_id in stage["unitIds"]:
            unit = _read(content / "units" / f"{unit_id}.json")
            for item in (*unit["words"], *unit["phrases"], *unit["dialogue"]["lines"]):
                yield item["it"], stage["id"]


def collect(content: Path, forced: dict[str, str]) -> dict[str, Clip]:
    """Los audios que hacen falta, por clave. `forced`: clave → texto para el motor."""
    clips: dict[str, Clip] = {}
    for text, stage in _texts(content):
        key = audio_key(text)
        if key not in clips:
            clips[key] = Clip(key, forced.get(key, spoken_text(text)), stage)
    return clips


def file_name(clip: Clip, voice: str) -> str:
    """El nombre sale de todo lo que decide cómo suena: si algo cambia, cambia el archivo."""
    digest = hashlib.sha256("\n".join((RECIPE, voice, clip.key, clip.text)).encode("utf-8")).hexdigest()
    folder = "ui" if clip.stage == 0 else f"s{clip.stage}"
    return f"audio/{folder}/{digest[:12]}.opus"
