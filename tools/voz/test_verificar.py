import json

import pytest

from conftest import FakeEngine, edit, snapshot
from generar import Mark, generate, main, to_hear, verify
from sonido import Measure, measure
from verificar import duration_range, load_transcriber, matches

GOOD = Measure(1000, -3.0, False)


def test_verificar_marca_lo_que_no_calza_y_lo_aprobado_deja_de_salir(repo, engine):
    generate(repo, engine)
    clips = repo.read_index()["clips"]
    names = {entry["file"]: key for key, entry in clips.items()}

    def hear(path):
        key = names[path.relative_to(repo.public).as_posix()]
        return "Buonasera" if key == "buongiorno" else key

    mark = Mark("buongiorno", clips["buongiorno"]["file"], "se oye «Buonasera»")
    assert verify(repo, hear, lambda _: GOOD) == [mark]
    edit(repo.root / "tools/voz/aprobados.json", lambda table: table.update(buongiorno=mark.file))
    assert verify(repo, hear, lambda _: GOOD) == []
    edit(repo.root / "tools/voz/pronunciacion.json", lambda table: table.update(buongiorno="buon giorno."))
    generate(repo, engine)  # otro archivo: la aprobación ya no vale
    names |= {entry["file"]: key for key, entry in repo.read_index()["clips"].items()}
    assert [m.key for m in verify(repo, hear, lambda _: GOOD)] == ["buongiorno"]


@pytest.mark.parametrize(
    ("found", "reason"),
    [
        (Measure(250, -3.0, False), "dura 250 ms y se esperaba entre 300 y 1500"),
        (Measure(1000, 0.0, False), "satura"),
        (Measure(1000, -3.0, True), "trae un silencio de más de 1 segundo"),
    ],
)
def test_capa_1(repo, engine, found, reason):
    generate(repo, engine)
    assert reason in {mark.reason for mark in verify(repo, None, lambda _: found) if mark.key == "anno"}


def test_verificar_sin_reconocedor_lo_dice_y_no_toca_ningun_archivo(repo, engine, tmp_path, capsys):
    generate(repo, engine)
    before = snapshot(repo)
    assert main(["--verificar", "--material", str(tmp_path)], repo) == 0
    assert capsys.readouterr().out.splitlines() == [
        "Capa 2 omitida: falta el modelo del reconocedor.",
        "0 audios marcados.",
    ]
    assert snapshot(repo) == before


def test_limites_de_duracion():
    assert duration_range("anno") == (300, 1500)
    assert duration_range("a" * 20) == (800, 5000)


@pytest.mark.parametrize(
    ("text", "heard", "same"),
    [
        ("buongiorno", "Buon giorno.", True),
        ("anno", "Hanno.", True),
        ("due", "2", True),
        ("ho due figli", "Ho 2 figli.", True),
        ("sì", "Si", True),
        ("dov'è la fermata dell'autobus?", "Dov’è la fermata dell’ autobus?", True),
        ("anno", "Nonno", False),
        ("come stai?", "Come sta?", False),
        ("mia nipote", "Mio nipote.", False),
    ],
)
def test_comparar_lo_oido(text, heard, same):
    assert matches(text, heard) is same


def test_la_muestra_deja_una_pagina_y_dice_cuanto_demora_y_que_marca(repo, tmp_path, capsys):
    (repo.root / "tools/voz/muestra.json").write_text('["Va bene.", "Va bene?"]', "utf-8")
    assert main(["--muestra", "--voz", "prueba", "--material", str(tmp_path)], repo) == 0
    out = tmp_path / "voz/muestra"
    assert 300 <= measure(out / "prueba/01.opus").ms <= 700
    page = (out / "index.html").read_text("utf-8")
    assert 'src="prueba/02.opus"' in page and "Va bene?" in page
    assert capsys.readouterr().out.endswith("s de trabajo por segundo de audio, 0 marcas.\n")


@pytest.fixture
def models(monkeypatch):
    """Los modelos, de mentira: qué motores se cargaron, y un reconocedor que siempre oye «altro» o que falta."""
    loaded = []

    def load(voice, _folder):
        loaded.append(voice)
        return FakeEngine(voice)

    monkeypatch.setattr("generar.load_engine", load)
    monkeypatch.setattr("generar.load_transcriber", lambda _folder: lambda _path: "altro")
    return loaded


def test_la_muestra_sin_voz_usa_paola_y_sara_y_las_dos_pasan_por_el_reconocedor(repo, tmp_path, capsys, models):
    (repo.root / "tools/voz/muestra.json").write_text('["Va bene."]', "utf-8")
    assert main(["--muestra", "--material", str(tmp_path)], repo) == 0
    assert models == ["it_IT-paola-medium", "if_sara"]
    page = (tmp_path / "voz/muestra/index.html").read_text("utf-8")
    assert 'src="it_IT-paola-medium/01.opus"' in page and 'src="if_sara/01.opus"' in page
    out = capsys.readouterr().out
    assert out.count("se oye «altro»") == 2
    assert "Capa 2 omitida" not in out


def test_la_muestra_con_una_voz_usa_solo_esa_y_sin_reconocedor_lo_dice(repo, tmp_path, capsys, models, monkeypatch):
    monkeypatch.setattr("generar.load_transcriber", lambda _folder: None)
    (repo.root / "tools/voz/muestra.json").write_text('["Va bene."]', "utf-8")
    assert main(["--muestra", "--voz", "if_sara", "--material", str(tmp_path)], repo) == 0
    assert models == ["if_sara"]
    assert capsys.readouterr().out.startswith("Capa 2 omitida: falta el modelo del reconocedor.\n")


def test_oir_deja_una_pagina_con_lo_marcado_lo_forzado_y_otros_al_azar(repo, engine, tmp_path, capsys, monkeypatch):
    edit(repo.root / "tools/voz/pronunciacion.json", lambda table: table.update(anno="ànno."))
    generate(repo, engine)
    clips = repo.read_index()["clips"]
    before = snapshot(repo)
    mark = Mark("buongiorno", clips["buongiorno"]["file"], "se oye «Buonasera»")
    monkeypatch.setattr("generar.verify", lambda *_: [mark])
    assert main(["--oir", "--material", str(tmp_path)], repo) == 0
    page = (tmp_path / "voz/oir/index.html").read_text("utf-8")
    assert "se oye «Buonasera»" in page and "pronunciación forzada: «ànno.»" in page
    for entry in clips.values():  # son 7: entran todos, cada uno una vez
        assert page.count((repo.public / entry["file"]).as_uri()) == 1
    assert page.count("al azar") == 5
    assert "7 audios para oír en " in capsys.readouterr().out
    assert snapshot(repo) == before
    edit(repo.root / "tools/voz/aprobados.json", lambda table: table.update(anno=clips["anno"]["file"]))
    assert "pronunciación forzada" not in "".join(m.reason for m in to_hear(repo, []))


def test_los_que_se_oyen_al_azar_son_20_y_siempre_los_mismos(repo, engine):
    clips = {f"parola {n}": {"file": f"audio/s1/{n}.opus", "stage": 1, "ms": 900} for n in range(50)}
    repo.index.write_text(json.dumps({"voice": "falsa", "clips": clips}), "utf-8")
    first = to_hear(repo, [])
    assert len({mark.key for mark in first}) == 20
    assert to_hear(repo, []) == first


def test_un_reconocedor_a_medias_no_se_usa(tmp_path):
    (tmp_path / "model.bin").write_bytes(b"x")
    assert load_transcriber(tmp_path) is None
