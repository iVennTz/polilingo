"""El informe de frecuencia, con una lista de frecuentes y un lematizador de mentira."""

from frecuencia import fuera_de_lista

FRECUENTES = {"buona", "sera", "cane", "parlare", "po", "dov'è"}
LEMAS = {"parlo": "parlare", "cani": "cane"}
FUNCION = {"di", "l'", "la"}


def informe(*palabras):
    words = [{"it": p} if isinstance(p, str) else p for p in palabras]
    syllabus = {"units": [{"id": "u01", "words": words}]}
    return fuera_de_lista(syllabus, FRECUENTES, FUNCION, lambda t: LEMAS.get(t, t))


def test_una_forma_cuyo_lema_es_frecuente_no_sale():
    assert informe("parlo", "Cani", "cane") == []


def test_una_rara_dice_si_trae_why():
    assert informe("farinata", {"it": "pansoti", "why": "es de Liguria"}) == [
        ("u01", "farinata", False),
        ("u01", "pansoti", True),
    ]


def test_una_expresion_con_un_token_raro_sale_una_vez():
    assert informe("buona sera", "farinata di pansoti") == [
        ("u01", "farinata di pansoti", False)
    ]


def test_las_palabras_de_funcion_se_ignoran():
    assert informe("l'cane", "la sera", "di") == []
    # Lo que la lista trae junto («dov'è») no se parte, y un truncamiento («po'») vale.
    assert informe("Dov'è?", "po'", "po’") == []
