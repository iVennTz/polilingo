// Un bloque de diez líneas cuesta leerlo en el teléfono: se muestra en párrafos cortos, sin cambiar el texto.

// Fin de frase: punto, interrogación o exclamación, con su comilla, y lo que sigue parte con mayúscula o signo.
const BETWEEN_SENTENCES = /(?<=[.?!]»?) (?=[«¿¡]?\p{Lu}|[«¿¡])/u;
const SHORT = 170;

/** El texto en párrafos de frases enteras, de hasta `max` letras salvo una frase más larga. */
export function paragraphs(text: string, max = SHORT): string[] {
  const out: string[] = [];
  for (const sentence of text.split(BETWEEN_SENTENCES)) {
    const last = out.at(-1);
    if (last !== undefined && last.length + 1 + sentence.length <= max) out[out.length - 1] = `${last} ${sentence}`;
    else out.push(sentence);
  }
  return out;
}
