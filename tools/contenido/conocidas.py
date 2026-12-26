"""Lee formas por la entrada estándar, una por línea, y escribe solo las que
simplemma conoce en italiano."""

import sys

import simplemma


def main() -> None:
    sys.stdin.reconfigure(encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")
    for linea in sys.stdin:
        forma = linea.strip()
        if forma and simplemma.is_known(forma, lang="it"):
            print(forma)


if __name__ == "__main__":
    main()
