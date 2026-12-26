// La frase escondida: adivinar letra por letra una palabra o frase del repaso. El azar llega de afuera.
import type { Unit } from '../../content/schema';
import { BALANCE } from '../../engine/balance';
import { MATERIALS, type Cost } from '../../engine/materials';
import { stripAccents } from '../../engine/normalize';
import type { Rng } from '../../engine/rng';

export const HIDDEN_MAX_MISSES = 6;
/** Más largo no cabe bien en una pantalla de 360 px. */
const MIN_LETTERS = 3;
const MAX_LETTERS = 24;

export interface HiddenState {
  itemId: string;
  answer: string;
  hintEs: string;
  guessed: string[];
  misses: number;
  status: 'playing' | 'won' | 'lost';
}

const isLetter = (char: string) => /\p{L}/u.test(char);
/** La tecla que descubre una letra: sin mayúscula ni tilde. */
const key = (char: string) => stripAccents(char.toLowerCase());
const characters = (text: string) => Array.from(text.normalize('NFC'));
const keysOf = (text: string) => characters(text).filter(isLetter).map(key);
const isKey = (letter: string) => /^[a-z]$/.test(letter);

/** Se puede jugar: sin cifras, de 3 a 24 letras y todas en el teclado de 26. */
function playable(text: string): boolean {
  const keys = keysOf(text);
  return !/\p{N}/u.test(text) && keys.length >= MIN_LETTERS && keys.length <= MAX_LETTERS && keys.every(isKey);
}

/** Las letras de un texto, sin mayúsculas, tildes, espacios ni signos: dos con las mismas se adivinan igual. */
const letters = (text: string) => keysOf(text).join('');

/**
 * Una palabra o frase al azar entre las que están en el repaso y siguen en el contenido, o `null` si no hay. No entra
 * la que la pista deja a la vista (se traduce igual), ni `previous`, la respuesta anterior, mientras haya otra.
 */
export function pickPuzzle(seenItemIds: string[], units: Unit[], rng: Rng, previous?: string): HiddenState | null {
  const seen = new Set(seenItemIds);
  const apt = units
    .flatMap((unit) => [...unit.words, ...unit.phrases])
    .filter((item) => seen.has(item.id) && playable(item.it) && letters(item.it) !== letters(item.es));
  if (apt.length === 0) return null;
  const others = previous === undefined ? apt : apt.filter((item) => letters(item.it) !== letters(previous));
  const candidates = others.length > 0 ? others : apt;
  const item = candidates[rng.int(candidates.length)];
  return { itemId: item.id, answer: item.it, hintEs: item.es, guessed: [], misses: 0, status: 'playing' };
}

/** Prueba una letra. Si la partida terminó, ya se probó o no es una de las 26, devuelve el mismo objeto. */
export function guess(s: HiddenState, letter: string): HiddenState {
  const tried = letter.toLowerCase();
  if (s.status !== 'playing' || !isKey(tried) || s.guessed.includes(tried)) return s;
  const keys = keysOf(s.answer);
  const guessed = [...s.guessed, tried];
  const misses = s.misses + (keys.includes(tried) ? 0 : 1);
  const solved = keys.every((k) => guessed.includes(k));
  return { ...s, guessed, misses, status: misses >= HIDDEN_MAX_MISSES ? 'lost' : solved ? 'won' : 'playing' };
}

/** Lo que paga una frase ganada; `solved` son las ganadas antes, para que los materiales se turnen. */
export function hiddenReward(solved: number): Cost {
  return { [MATERIALS[solved % MATERIALS.length]]: BALANCE.hiddenReward };
}

/** La respuesta con las letras sin descubrir como `_`. Espacios, apóstrofos y puntuación se ven siempre. */
export function masked(s: HiddenState): string {
  return characters(s.answer)
    .map((char) => (isLetter(char) && !s.guessed.includes(key(char)) ? '_' : char))
    .join('');
}
