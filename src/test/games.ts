// Contenido y estados para las pruebas de los juegos. Las palabras de `makeUnit` llevan cifras y no sirven para
// adivinar letra por letra: aquí van unas pocas en italiano de verdad.
import type { Content, Word } from '../content/schema';
import { emptyGames, type GamesState } from '../games/state';
import { initialState, type AppState } from '../storage/state';
import type { Wallet } from '../engine/rewards';
import type { ItemMemory } from '../engine/srs';
import { testContent } from './helpers';

const WORDS: [string, string][] = [
  ['buongiorno', 'buenos días'],
  ['grazie', 'gracias'],
  ['gatto', 'gato'],
  ['perché', 'por qué'],
  ['arrivederci', 'hasta luego'],
];
const words: Word[] = WORDS.map(([it, es], i) => ({ id: `u01-w0${i + 1}`, it, es, pos: 'noun' }));
const [first, ...rest] = testContent.units;

/** `testContent` con las primeras cinco palabras de u01 en italiano. */
export const gameContent: Content = {
  ...testContent,
  units: [{ ...first, words: [...words, ...first.words.slice(words.length)] }, ...rest],
};

const seen = (itemId: string): ItemMemory => ({
  itemId,
  due: '2099-01-01',
  last: '2026-12-20',
  stability: 2,
  stabilityFast: 2,
  difficulty: 5,
  reps: 1,
  lapses: 0,
  failed: false,
});

/** Los ítems como ya vistos en una lección. */
export const memoryOf = (ids: string[]): AppState['memory'] => Object.fromEntries(ids.map((id) => [id, seen(id)]));

/** Con la bienvenida hecha; `games` y `wallet` se pueden dar a medias. */
export function playerState({
  wallet = {},
  games = {},
  memory = [],
}: { wallet?: Partial<Wallet>; games?: Partial<GamesState>; memory?: string[] } = {}): AppState {
  const base = initialState();
  return {
    ...base,
    settings: { ...base.settings, onboarded: true },
    wallet: { ...base.wallet, ...wallet },
    games: { ...structuredClone(emptyGames), ...games },
    memory: memoryOf(memory),
  };
}
