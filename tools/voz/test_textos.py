import pytest

from textos import Clip, audio_key, collect, file_name, spoken_text


@pytest.mark.parametrize(
    ("text", "key"),
    [
        ("Va bene.", "va bene"),
        ("va bene", "va bene"),
        ("Va bene?", "va bene?"),
        ("Ciao!", "ciao!"),
        ("  Va   bene,  ", "va bene"),
        ("È un po' tardi.", "è un po' tardi"),
        ("Che bel nome! Come stai?", "che bel nome! come stai?"),
    ],
)
def test_clave(text, key):  # la misma tabla que src/speech/audio.test.ts
    assert audio_key(text) == key


def test_al_motor_le_llega_el_texto_con_su_signo_final():
    assert spoken_text("  Va  bene, ") == "Va bene."
    assert spoken_text("Va bene?") == "Va bene?"


def test_cada_texto_queda_en_la_primera_etapa_que_lo_usa_y_la_interfaz_va_primero(repo):
    clips = collect(repo.root / "content", {})
    assert {key: clip.stage for key, clip in clips.items()} == {
        "buongiorno": 0,
        "come sta?": 0,
        "va bene": 1,
        "va bene?": 1,
        "ciao, anna!": 1,
        "anno": 2,
        "ho due figli": 2,
    }


def test_una_pronunciacion_forzada_cambia_lo_que_se_dice_y_no_la_clave(repo):
    clip = collect(repo.root / "content", {"anno": "ànno."})["anno"]
    assert clip == Clip("anno", "ànno.", 2)
    assert file_name(clip, "v") != file_name(Clip("anno", "anno.", 2), "v")


def test_el_nombre_depende_de_la_voz_y_dice_la_carpeta():
    ui, stage = Clip("ciao", "Ciao.", 0), Clip("ciao", "Ciao.", 3)
    assert file_name(ui, "a").startswith("audio/ui/")
    assert file_name(stage, "a").startswith("audio/s3/")
    assert file_name(ui, "a") != file_name(ui, "b")
    assert file_name(ui, "a").endswith(".opus")
