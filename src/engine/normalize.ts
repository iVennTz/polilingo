// Limpieza de texto para comparar lo escrito con lo esperado.

// Cada teclado escribe el apóstrofo a su manera.
const APOSTROPHES = /[‘’‛ʼ′´`]/g;

// Palabras completas que terminan en apóstrofo (truncamientos): el espacio que les sigue separa dos palabras.
// Cualquier otra palabra con apóstrofo final es una elisión y va pegada a la siguiente.
const TRUNCATIONS = new Set(["po'", "mo'", "be'", "va'", "fa'", "da'", "di'", "sta'"]);

export function normalize(text: string): string {
  return (
    text
      // Una misma letra con tilde puede llegar compuesta o en dos piezas.
      .normalize('NFC')
      .toLowerCase()
      .replace(APOSTROPHES, "'")
      // Puntuación y espacios se vuelven un solo espacio.
      .replace(/[^\p{L}\p{M}\p{N}']+/gu, ' ')
      .replace(/(\p{L}+') (?=[\p{L}\p{N}])/gu, (spaced, word: string) => (TRUNCATIONS.has(word) ? spaced : word))
      .trim()
  );
}

export function stripAccents(text: string): string {
  // Cada letra se descompone y se borran las marcas que siguen a una vocal. La de la ñ sigue a una n y se queda.
  return text
    .normalize('NFD')
    .replace(/(?<=[aeiou])\p{M}+/giu, '')
    .normalize('NFC');
}

export function tokens(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}
