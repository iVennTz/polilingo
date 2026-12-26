"""Qué palabras del reparto no están entre las 5.000 más usadas en italiano (wordfreq).

uv run --project tools/contenido python tools/contenido/frecuencia.py [--check]

Con --check sale con 1 si una de ellas no dice por qué se enseña (`why`).
"""

import argparse
import json
import re
import sys
from collections.abc import Callable
from pathlib import Path

import simplemma
from wordfreq import top_n_list

CORTE = 5000
RAIZ = Path(__file__).resolve().parents[2]
TROZO = re.compile(r"[^\W\d_]+(?:'[^\W\d_]*)*")  # «l'amica», «po'» y «può», enteros
PIEZA = re.compile(r"[^\W\d_]+'?")  # «l'amica» son «l'» y «amica»


def fuera_de_lista(
    syllabus: dict,
    frecuentes: set[str],
    funcion: set[str],
    lema: Callable[[str], str],
) -> list[tuple[str, str, bool]]:
    """(unidad, palabra, tiene `why`) de cada palabra poco frecuente.

    Una expresión vale si todos sus tokens, sin los de función, son frecuentes.
    """

    def vale(token: str) -> bool:
        sola = token.removesuffix("'")  # «po'» está en la lista como «po»
        return (
            token in funcion or sola in frecuentes or lema(sola).lower() in frecuentes
        )

    def trozo_vale(trozo: str) -> bool:
        # La lista trae enteras algunas elisiones («dov'è»): solo si no está, se parte.
        return vale(trozo) or all(vale(pieza) for pieza in PIEZA.findall(trozo))

    raras = []
    for unidad in syllabus["units"]:
        for palabra in unidad["words"]:
            texto = palabra["it"].lower().replace("’", "'")
            if not all(trozo_vale(trozo) for trozo in TROZO.findall(texto)):
                raras.append((unidad["id"], palabra["it"], "why" in palabra))
    return raras


def leer(ruta: str):
    return json.loads((RAIZ / ruta).read_text(encoding="utf-8"))


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Informe de frecuencia del reparto.")
    parser.add_argument(
        "--check", action="store_true", help="falla si a una rara le falta `why`"
    )
    args = parser.parse_args()

    raras = fuera_de_lista(
        leer("content/plan/syllabus.json"),
        set(top_n_list("it", CORTE)),
        set(leer("content/function-words.json")),
        lambda token: simplemma.lemmatize(token, lang="it"),
    )
    for unidad, palabra, tiene_why in raras:
        print(f"{unidad}\t{palabra}\t{'con why' if tiene_why else 'falta why'}")
    sin_why = sum(not tiene_why for _, _, tiene_why in raras)
    print(f"frecuencia: {len(raras)} palabras poco frecuentes, {sin_why} sin why")
    return 1 if args.check and sin_why else 0


if __name__ == "__main__":
    sys.exit(main())
