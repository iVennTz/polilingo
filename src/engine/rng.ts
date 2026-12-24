// Azar con semilla (mulberry32): la misma semilla da siempre la misma secuencia.

export interface Rng {
  /** Un número en [0, 1). */
  next(): number;
  /** Un entero en [0, n). */
  int(n: number): number;
  /** Una copia desordenada. */
  shuffle<T>(xs: readonly T[]): T[];
  /** `k` elementos de `xs`, al azar y sin repetir posición. */
  pick<T>(xs: readonly T[], k: number): T[];
  /** El estado interno, un entero que se puede guardar: `makeRng(rng.state())` sigue la misma secuencia. */
  state(): number;
}

export function makeRng(seed: number): Rng {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  const int = (n: number) => Math.floor(next() * n);
  // Fisher-Yates.
  const shuffle = <T>(xs: readonly T[]): T[] => {
    const out = [...xs];
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = int(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  return { next, int, shuffle, pick: (xs, k) => shuffle(xs).slice(0, k), state: () => state };
}
