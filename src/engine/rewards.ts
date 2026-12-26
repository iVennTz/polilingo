// La billetera y lo que paga cada cosa. Cada premio devuelve una billetera nueva.
import { BALANCE } from './balance';
import { MATERIALS, type Cost } from './materials';

export interface Wallet {
  points: number;
  moves: number;
  spins: number;
  materials: Record<string, number>;
}

export const emptyWallet: Wallet = { points: 0, moves: 0, spins: 0, materials: {} };

export function rewardLesson(w: Wallet, perfect: boolean): Wallet {
  const moves = BALANCE.lessonMoves + (perfect ? BALANCE.perfectBonusMoves : 0);
  return { ...w, points: w.points + BALANCE.lessonPoints, moves: w.moves + moves };
}

/** El repaso del día, y también una lección que ya estaba hecha. */
export function rewardReview(w: Wallet): Wallet {
  return { ...w, points: w.points + BALANCE.reviewPoints, moves: w.moves + BALANCE.reviewMoves };
}

/** Materiales ganados en los juegos. */
export function rewardMaterials(w: Wallet, cost: Cost): Wallet {
  const materials = { ...w.materials };
  for (const material of MATERIALS) {
    const amount = cost[material];
    if (amount) materials[material] = (materials[material] ?? 0) + amount;
  }
  return { ...w, materials };
}

/** La meta diaria cumplida. */
export function rewardGoal(w: Wallet): Wallet {
  return { ...w, spins: w.spins + BALANCE.spinsPerGoal };
}

/** Una etapa saltada con su prueba: movimientos, sin puntos. */
export function rewardSkip(w: Wallet): Wallet {
  return { ...w, moves: w.moves + BALANCE.skipStageMoves };
}
