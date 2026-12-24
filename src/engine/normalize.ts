// Limpieza de texto para comparar lo escrito con lo esperado.

// Cada teclado escribe el apóstrofo a su manera.
const APOSTROPHES = /[‘’‛ʼ′´`]/g;

export function normalize(text: string): string {
  return (
    text
      // Una misma letra con tilde puede llegar compuesta o en dos piezas.
      .normalize('NFC')
      .toLowerCase()
      .replace(APOSTROPHES, "'")
      // El selector de variación que acompaña a un emoji no se ve y no es parte de ninguna palabra.
      .replace(/\p{Variation_Selector}/gu, '')
      // Puntuación y espacios se vuelven un solo espacio.
      .replace(/[^\p{L}\p{M}\p{N}']+/gu, ' ')
      // Tras una consonante, el apóstrofo es una elisión (`l'`, `dov'`) y va pegado a la palabra siguiente. Tras una
      // vocal cierra una palabra: un truncamiento (`po'`, `va'`) o un apóstrofo puesto en vez de la tilde (`e'`).
      .replace(/(\p{L})' (?=[\p{L}\p{N}])/gu, (spaced, letter: string) =>
        'aeiou'.includes(stripAccents(letter)) ? spaced : `${letter}'`,
      )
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
