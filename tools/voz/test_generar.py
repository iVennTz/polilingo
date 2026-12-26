import os
import subprocess
import sys
from pathlib import Path

import pytest

from conftest import FakeEngine, edit, snapshot, write
from generar import check, generate, main, over_budget
from motores import load_engine


def test_genera_un_archivo_por_clave_y_correr_dos_veces_no_genera_nada(repo, engine):
    assert generate(repo, engine).made == 7
    index = repo.read_index()
    assert index["voice"] == "falsa"
    assert repo.files() == {entry["file"] for entry in index["clips"].values()}
    assert index["clips"]["buongiorno"]["file"].startswith("audio/ui/")
    assert 900 <= index["clips"]["anno"]["ms"] <= 1200
    before = snapshot(repo)
    report = generate(repo, engine)
    assert (report.made, report.removed) == (0, 0)
    assert len(engine.said) == 7
    assert {p: data for p, (_, data) in snapshot(repo).items()} == {p: data for p, (_, data) in before.items()}
    assert check(repo) == []


def test_cambiar_un_texto_cambia_su_archivo_y_borra_el_anterior(repo, engine):
    generate(repo, engine)
    old = repo.read_index()["clips"]["ho due figli"]["file"]
    edit(repo.root / "content/units/u02.json", lambda u: u["dialogue"]["lines"][0].update(it="Ho tre figli."))
    assert any("ho tre figli" in problem for problem in check(repo))
    report = generate(repo, engine)
    assert (report.made, report.removed) == (1, 1)
    assert old not in repo.files()
    assert "ho due figli" not in repo.read_index()["clips"]


def test_una_pronunciacion_forzada_rehace_solo_ese_audio(repo, engine):
    generate(repo, engine)
    edit(repo.root / "tools/voz/pronunciacion.json", lambda table: table.update(anno="ànno."))
    assert generate(repo, engine).made == 1
    assert engine.said[-1] == "ànno."
    assert "anno" in repo.read_index()["clips"]


def test_check_reclama_lo_que_falta_y_lo_que_sobra(repo, engine):
    generate(repo, engine)
    clips = repo.read_index()["clips"]
    (repo.public / clips["buongiorno"]["file"]).unlink()  # un texto de la interfaz
    (repo.public / "audio/s1/otro.opus").write_bytes(b"x")
    assert check(repo) == ["Falta el audio de «buongiorno».", "Sobra el archivo audio/s1/otro.opus."]


def test_check_pide_vaciar_la_lista_de_espera_y_no_acepta_la_voz_de_prueba(repo, engine):
    generate(repo, engine)
    edit(repo.root / "content/audio-pending.json", lambda units: units.append("u01"))
    assert check(repo) == ["Todos los audios existen: content/audio-pending.json tiene que quedar en []."]
    engine.voice = "prueba"
    generate(repo, engine)
    assert check(repo)[0] == "La voz es la de prueba: falta generar con la voz elegida."


def test_check_sin_voces_grabadas_pasa_y_solo_reclama_lo_que_sobra(repo, capsys):
    write(repo.index, {"voice": None, "clips": {}})
    edit(repo.root / "content/audio-pending.json", lambda units: units.extend(["u01", "u02"]))
    assert main(["--check"], repo) == 0
    assert "voz del teléfono" in capsys.readouterr().out
    (repo.public / "audio/s1").mkdir(parents=True)
    (repo.public / "audio/s1/tono.opus").write_bytes(b"x")
    assert check(repo) == ["Sobra el archivo audio/s1/tono.opus."]


def test_presupuesto():
    assert over_budget({"s1": [4000] * 100, "ui": [5000]}) == []
    assert over_budget({"s1": [13_000]}) == ["El promedio pasa de 12 KB por audio."]
    assert over_budget({"s1": [10_000] * 501}) == ["s1 pesa más de 5 MB."]


def test_sin_voz_en_el_indice_hay_que_decirla(repo, capsys):
    with pytest.raises(SystemExit):
        main([], repo)
    assert "--voz" in capsys.readouterr().err


def test_generar_apaga_las_descargas():
    env = {name: value for name, value in os.environ.items() if name != "HF_HUB_OFFLINE"}
    code = "import os, generar; print(os.environ.get('HF_HUB_OFFLINE'))"
    here = Path(__file__).parent
    run = subprocess.run([sys.executable, "-c", code], cwd=here, env=env, check=True, capture_output=True, text=True)
    assert run.stdout.strip() == "1"


def test_sin_los_modelos_no_genera_ni_baja_nada(tmp_path):
    for voice in ("it_IT-paola-medium", "if_sara"):
        with pytest.raises(SystemExit, match="necesita el sí de Pablo"):
            load_engine(voice, tmp_path)


class BrokenEngine(FakeEngine):
    def synth(self, text: str, wav: Path) -> None:
        raise RuntimeError("el motor se cayó")


class NoiseEngine(FakeEngine):
    def synth(self, text: str, wav: Path) -> None:
        wav.write_bytes(b"esto no es un wav")


def test_si_falla_el_motor_el_error_dice_en_que_texto(repo):
    with pytest.raises(RuntimeError, match="el motor se cayó") as error:
        generate(repo, BrokenEngine())
    assert error.value.__notes__ == ["Falló el audio de «buongiorno»."]


def test_si_falla_ffmpeg_el_error_dice_en_que_texto_y_lo_que_dijo(repo):
    with pytest.raises(subprocess.CalledProcessError) as error:
        generate(repo, NoiseEngine())
    where, said = error.value.__notes__
    assert where == "Falló el audio de «buongiorno»."
    assert "Invalid data" in said


def test_si_ffmpeg_no_puede_medir_un_audio_tambien_dice_cual(repo, engine):
    generate(repo, engine)
    (repo.public / repo.read_index()["clips"]["buongiorno"]["file"]).write_bytes(b"roto")
    repo.index.unlink()  # sin índice hay que volver a medir
    with pytest.raises(subprocess.CalledProcessError) as error:
        generate(repo, engine)
    assert error.value.__notes__[0] == "Falló el audio de «buongiorno»."
