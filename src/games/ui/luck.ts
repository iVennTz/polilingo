// La semilla de cada juego sale de lo guardado. Así salir y volver a entrar, o recuperar un respaldo, da la misma
// suerte; cambia recién cuando algo se gastó o se ganó. Los motores no sortean nada por su cuenta.
import type { AppState } from '../../storage/state';

/** FNV-1a sobre las partes, como entero de 32 bits. */
function hash(parts: (string | number)[]): number {
  let h = 2166136261;
  for (const char of parts.join('|')) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  return h >>> 0;
}

export const matchSeed = ({ games, wallet }: AppState) =>
  hash(['match', games.match.level, wallet.points, wallet.moves]);

export const hiddenSeed = ({ games, wallet }: AppState) => {
  const { active, solved } = games.hidden;
  return hash(['hidden', wallet.points, wallet.moves, solved, active?.itemId ?? '', active?.guessed.join('') ?? '']);
};

// Los giros se ganan con la meta del día, que sube los puntos: el par no se repite.
export const wheelSeed = ({ wallet }: AppState) => hash(['wheel', wallet.points, wallet.spins]);
