import json
import wave
from pathlib import Path

import numpy as np
import pytest

from generar import Repo


def write(path: Path, value) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False), "utf-8")


def edit(path, change):
    value = json.loads(path.read_text("utf-8"))
    change(value)
    path.write_text(json.dumps(value, ensure_ascii=False), "utf-8")


def snapshot(repo):
    return {p: (p.stat().st_mtime_ns, p.read_bytes()) for p in repo.root.rglob("*") if p.is_file()}


class FakeEngine:
    """Un pitido de 1 segundo por texto, y la lista de lo que se le pidió."""

    def __init__(self, voice: str = "falsa") -> None:
        self.voice = voice
        self.said: list[str] = []

    def synth(self, text: str, wav: Path) -> None:
        self.said.append(text)
        samples = 0.3 * np.sin(np.arange(24000) * 0.08)
        with wave.open(str(wav), "wb") as out:
            out.setnchannels(1)
            out.setsampwidth(2)
            out.setframerate(24000)
            out.writeframes((samples * 32767).astype("<i2").tobytes())


@pytest.fixture
def engine() -> FakeEngine:
    return FakeEngine()


@pytest.fixture
def repo(tmp_path: Path) -> Repo:
    """Dos unidades de dos etapas del curso y un texto de la interfaz, bajo una ruta con tilde y espacio."""
    root = tmp_path / "raíz con tilde"
    write(root / "content/ui-audio.json", {"uno": "Buongiorno", "varios": ["Come sta?"]})
    write(root / "content/audio-pending.json", [])
    write(root / "content/course.json", {"stages": [{"id": 1, "unitIds": ["u01"]}, {"id": 2, "unitIds": ["u02"]}]})
    write(root / "content/units/u01.json", unit(["buongiorno", "va bene"], ["Va bene.", "Va bene?"], ["Ciao, Anna!"]))
    write(root / "content/units/u02.json", unit(["anno"], ["Va bene."], ["Ho due figli."]))
    write(root / "tools/voz/pronunciacion.json", {})
    write(root / "tools/voz/aprobados.json", {})
    return Repo(root)


def unit(words: list[str], phrases: list[str], lines: list[str]) -> dict:
    items = lambda texts: [{"it": text} for text in texts]  # noqa: E731
    return {"words": items(words), "phrases": items(phrases), "dialogue": {"lines": items(lines)}}
