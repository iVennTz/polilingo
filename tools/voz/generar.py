"""Genera los audios del curso en public/audio y su índice en content/audio.json.

Solo se genera lo que falta, y se borra lo que el índice ya no nombra.
`--check` revisa que estén al día; `--verificar`, que se oigan bien; `--muestra` compara las voces;
`--oir` arma la página con lo que falta oír. Ninguno de los cuatro toca los audios ni el índice.
"""

import argparse
import html
import json
import os
import random
import subprocess
import sys
import tempfile
import time
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

os.environ["HF_HUB_OFFLINE"] = "1"  # antes de cargar nada: aquí no se baja ningún modelo

from motores import PAOLA, SARA, TEST_VOICE, VOICES, Engine, load_engine
from sonido import Measure, encode, measure
from textos import Clip, audio_key, collect, file_name, spoken_text
from verificar import duration_range, load_transcriber, matches

ROOT = Path(__file__).resolve().parents[2]
KB = 1000
MB = 1000 * KB
MAX_MEAN_BYTES = 12 * KB
MAX_STAGE_BYTES = 5 * MB
MAX_TOTAL_BYTES = 40 * MB
HEARD_AT_RANDOM = 20


@dataclass(frozen=True)
class Repo:
    root: Path

    @property
    def public(self) -> Path:
        return self.root / "public"

    @property
    def index(self) -> Path:
        return self.root / "content/audio.json"

    def table(self, name: str) -> dict[str, str]:
        return json.loads((self.root / "tools/voz" / name).read_text("utf-8"))

    def clips(self) -> dict[str, Clip]:
        return collect(self.root / "content", self.table("pronunciacion.json"))

    def read_index(self) -> dict:
        if not self.index.is_file():
            return {"voice": None, "clips": {}}
        return json.loads(self.index.read_text("utf-8"))

    def files(self) -> set[str]:
        audio = self.public / "audio"
        return {path.relative_to(self.public).as_posix() for path in audio.rglob("*") if path.is_file()}


@dataclass(frozen=True)
class Report:
    made: int
    removed: int


@contextmanager
def naming(key: str) -> Iterator[None]:
    """Si algo falla, el error dice en qué texto fue y lo que haya informado FFmpeg."""
    try:
        yield
    except Exception as error:
        error.add_note(f"Falló el audio de «{key}».")
        if isinstance(error, subprocess.CalledProcessError):
            error.add_note(error.stderr.decode("utf-8", "replace").strip())
        raise


def generate(repo: Repo, engine: Engine) -> Report:
    previous = repo.read_index()["clips"]
    entries = {}
    made = 0
    with tempfile.TemporaryDirectory() as scratch:
        for key, clip in repo.clips().items():
            name = file_name(clip, engine.voice)
            target = repo.public / name
            new = not target.is_file()
            if new:
                # Un wav por audio: si el motor no escribe, no se convierte el del anterior.
                wav = Path(scratch) / f"{target.stem}.wav"
                with naming(key):
                    engine.synth(clip.text, wav)
                    target.parent.mkdir(parents=True, exist_ok=True)
                    encode(wav, target)
                made += 1
            known = previous.get(key)
            if not new and known and known["file"] == name:
                ms = known["ms"]
            else:
                with naming(key):
                    ms = measure(target).ms
            entries[key] = {"file": name, "stage": clip.stage, "ms": ms}

    orphans = repo.files() - {entry["file"] for entry in entries.values()}
    for name in orphans:
        (repo.public / name).unlink()
    text = json.dumps({"voice": engine.voice, "clips": entries}, ensure_ascii=False, indent=2)
    repo.index.write_text(f"{text}\n", "utf-8", newline="\n")
    return Report(made, len(orphans))


def check(repo: Repo) -> list[str]:
    index = repo.read_index()
    voice, entries = index["voice"], index["clips"]
    clips = repo.clips()
    files = repo.files()

    if voice is None:  # todavía sin voces grabadas: todo suena con la voz del teléfono
        return [f"Sobra en el índice «{key}»." for key in entries] + [f"Sobra el archivo {n}." for n in sorted(files)]

    problems = []
    if voice == TEST_VOICE:
        problems.append("La voz es la de prueba: falta generar con la voz elegida.")
    for key, clip in clips.items():
        name = file_name(clip, voice or "")
        if entries.get(key, {}).get("file") != name or name not in files:
            problems.append(f"Falta el audio de «{key}».")
    problems += [f"Sobra en el índice «{key}»." for key in entries if key not in clips]
    named = {entry["file"] for entry in entries.values()}
    problems += [f"Sobra el archivo {name}." for name in sorted(files - named)]

    pending = json.loads((repo.root / "content/audio-pending.json").read_text("utf-8"))
    if not problems and pending:
        problems.append("Todos los audios existen: content/audio-pending.json tiene que quedar en [].")
    return problems + over_budget(weights(repo))


def weights(repo: Repo) -> dict[str, list[int]]:
    """Los bytes de cada archivo, por carpeta."""
    sizes: dict[str, list[int]] = {}
    for name in sorted(repo.files()):
        sizes.setdefault(Path(name).parent.name, []).append((repo.public / name).stat().st_size)
    return sizes


def over_budget(sizes: dict[str, list[int]]) -> list[str]:
    # El tope por carpeta es el de las etapas del curso (s1, s2…); la interfaz solo cuenta en el promedio y el total.
    problems = [
        f"{folder} pesa más de 5 MB."
        for folder, files in sizes.items()
        if folder.startswith("s") and sum(files) > MAX_STAGE_BYTES
    ]
    every = [size for files in sizes.values() for size in files]
    if every and sum(every) / len(every) > MAX_MEAN_BYTES:
        problems.append("El promedio pasa de 12 KB por audio.")
    if sum(every) > MAX_TOTAL_BYTES:
        problems.append("En total pesan más de 40 MB.")
    return problems


@dataclass(frozen=True)
class Mark:
    key: str
    file: str
    reason: str


def faults(
    key: str, path: Path, transcribe: Callable[[Path], str] | None, measured: Callable[[Path], Measure]
) -> list[str]:
    """Por qué este audio no convence: por lo que informa FFmpeg y, con reconocedor, por lo que se le oye."""
    found = measured(path)
    low, high = duration_range(key)
    reasons = []
    if not low <= found.ms <= high:
        reasons.append(f"dura {found.ms} ms y se esperaba entre {low} y {high}")
    if found.long_silence:
        reasons.append("trae un silencio de más de 1 segundo")
    if found.peak_db >= -0.1:
        reasons.append("satura")
    if transcribe:
        heard = transcribe(path)
        if not matches(key, heard):
            reasons.append(f"se oye «{heard}»")
    return reasons


def verify(
    repo: Repo, transcribe: Callable[[Path], str] | None, measured: Callable[[Path], Measure] = measure
) -> list[Mark]:
    """Las marcas de los audios del índice. Lo aprobado no se mira mientras el índice nombre ese mismo archivo."""
    approved = repo.table("aprobados.json")
    marks = []
    for key, entry in repo.read_index()["clips"].items():
        file = entry["file"]
        if approved.get(key) != file:
            with naming(key):
                reasons = faults(key, repo.public / file, transcribe, measured)
            marks += [Mark(key, file, reason) for reason in reasons]
    return marks


def recognizer(models: Path, voices: list[str]) -> Callable[[Path], str] | None:
    """El reconocedor de la capa 2; si no se puede usar, dice por qué y devuelve None."""
    if TEST_VOICE in voices:
        print("Capa 2 omitida: la voz es la de prueba.")
        return None
    transcribe = load_transcriber(models / "faster-whisper-small")
    if transcribe is None:
        print("Capa 2 omitida: falta el modelo del reconocedor.")
    return transcribe


def player(source: str) -> str:
    return f'<audio controls preload="none" src="{source}"></audio>'


def write_page(path: Path, title: str, headers: list[str], rows: list[list[str]]) -> None:
    """Una tabla en una página suelta, para abrirla con doble clic. Las celdas ya vienen escapadas."""
    head = "".join(f"<th>{cell}</th>" for cell in headers)
    body = "\n".join("<tr>" + "".join(f"<td>{cell}</td>" for cell in row) + "</tr>" for row in rows)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        f"""<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<style>
body {{ font-family: system-ui, sans-serif; margin: 1.5rem; }}
table {{ border-collapse: collapse; }}
th, td {{ border: 1px solid #ccc; padding: 0.4rem 0.6rem; text-align: left; }}
</style>
</head>
<body>
<h1>{title}</h1>
<table>
<tr>{head}</tr>
{body}
</table>
</body>
</html>
""",
        "utf-8",
    )


def sample(repo: Repo, engines: list[Engine], out: Path, transcribe: Callable[[Path], str] | None = None) -> None:
    """Las frases de muestra.json dichas por cada voz, con una página para compararlas."""
    texts = json.loads((repo.root / "tools/voz/muestra.json").read_text("utf-8"))
    forced = repo.table("pronunciacion.json")
    for engine in engines:
        folder = out / engine.voice
        folder.mkdir(parents=True, exist_ok=True)
        busy = seconds = 0.0
        marks = 0
        with tempfile.TemporaryDirectory() as scratch:
            for number, text in enumerate(texts, 1):
                key = audio_key(text)
                wav = Path(scratch) / f"{number:02}.wav"
                target = folder / f"{number:02}.opus"
                with naming(key):
                    start = time.perf_counter()
                    engine.synth(forced.get(key, spoken_text(text)), wav)
                    busy += time.perf_counter() - start  # solo lo que demora la voz
                    encode(wav, target)
                    found = measure(target)
                    reasons = faults(key, target, transcribe, {target: found}.__getitem__)
                seconds += found.ms / 1000
                marks += len(reasons)
                for reason in reasons:
                    print(f"{engine.voice}/{target.name} | {text} | {reason}")
        print(f"{engine.voice}: {busy / seconds:.2f} s de trabajo por segundo de audio, {marks} marcas.")

    rows = [
        [str(number), html.escape(text), *(player(f"{engine.voice}/{number:02}.opus") for engine in engines)]
        for number, text in enumerate(texts, 1)
    ]
    write_page(out / "index.html", "Muestra de voces", ["N.º", "Frase", *(engine.voice for engine in engines)], rows)


def to_hear(repo: Repo, marks: list[Mark]) -> list[Mark]:
    """Lo que oye Pablo, un renglón por audio: lo marcado, lo forzado sin aprobar y otros 20 al azar."""
    clips = repo.read_index()["clips"]
    approved = repo.table("aprobados.json")
    reasons: dict[str, list[str]] = {}
    for mark in marks:
        reasons.setdefault(mark.key, []).append(mark.reason)
    for key, text in repo.table("pronunciacion.json").items():
        if key in clips and approved.get(key) != clips[key]["file"]:
            reasons.setdefault(key, []).append(f"pronunciación forzada: «{text}»")
    # Siempre la misma semilla: volver a armar la página no cambia lo que ya se oyó.
    others = [key for key in random.Random(0).sample(sorted(clips), len(clips)) if key not in reasons]
    reasons |= {key: ["al azar"] for key in others[:HEARD_AT_RANDOM]}
    return [Mark(key, clips[key]["file"], "; ".join(why)) for key, why in reasons.items()]


def hearing_page(repo: Repo, marks: list[Mark], out: Path) -> None:
    """La página de lo que hay que oír. Apunta a los archivos de public/audio, sin copiarlos."""
    rows = [
        [str(n), html.escape(mark.key), html.escape(mark.reason), player((repo.public / mark.file).as_uri())]
        for n, mark in enumerate(marks, 1)
    ]
    write_page(out / "index.html", "Audios para oír", ["N.º", "Texto", "Motivo", "Audio"], rows)


def main(argv: list[str] | None = None, repo: Repo | None = None) -> int:
    repo = repo or Repo(ROOT)
    parser = argparse.ArgumentParser(description="Genera los audios del curso.")
    task = parser.add_mutually_exclusive_group()  # sin ninguna, genera
    task.add_argument("--check", action="store_true", help="solo revisa que estén al día; no escribe nada")
    task.add_argument("--verificar", action="store_true", help="marca los audios que no convencen; no escribe nada")
    task.add_argument("--muestra", action="store_true", help="genera las frases de muestra en material/voz/muestra")
    task.add_argument("--oir", action="store_true", help="arma la página con los audios que hay que oír")
    parser.add_argument("--voz", choices=VOICES, help="la voz; sin esto, la del índice (en la muestra, Paola y Sara)")
    parser.add_argument("--material", type=Path, help="la carpeta de material (por defecto, material en la raíz)")
    args = parser.parse_args(argv)

    if args.check:
        for folder, sizes in weights(repo).items():
            total = sum(sizes)
            print(f"{folder}: {len(sizes)} audios, {total / MB:.2f} MB, {total / len(sizes) / KB:.1f} KB cada uno")
        problems = check(repo)
        fine = "Sin voces grabadas: todo suena con la voz del teléfono." if repo.read_index()["voice"] is None else ""
        print("\n".join(problems) or fine or "Audios al día.")
        return 1 if problems else 0

    material = args.material or repo.root / "material"
    models = material / "voz/modelos"
    if args.muestra:
        voices = [args.voz] if args.voz else [PAOLA, SARA]
        engines = [load_engine(voice, models) for voice in voices]
        sample(repo, engines, material / "voz/muestra", recognizer(models, voices))
        return 0

    if args.verificar or args.oir:
        marks = verify(repo, recognizer(models, [repo.read_index()["voice"]]))
        if args.oir:
            marks = to_hear(repo, marks)
            page = material / "voz/oir"
            hearing_page(repo, marks, page)
            print(f"{len({mark.key for mark in marks})} audios para oír en {page / 'index.html'}")
            return 0
        for mark in marks:
            print(f"{mark.key} | {mark.file} | {mark.reason}")
        print(f"{len({mark.key for mark in marks})} audios marcados.")
        return 1 if marks else 0

    voice = args.voz or repo.read_index()["voice"]
    if voice is None:
        parser.error("la primera vez hay que decir la voz con --voz")
    report = generate(repo, load_engine(voice, models))
    print(f"{report.made} audios nuevos y {report.removed} borrados, con la voz {voice}.")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
