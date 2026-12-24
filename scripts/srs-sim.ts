// `npm run srs:sim`: la curva de la carga de repaso en el escenario base y el recuerdo medio con 1, 2 y 3 repasos.
import { simulate, type SimOptions } from '../src/engine/srs-sim';

// Una lección diaria de 13 ítems nuevos durante 200 días y un repaso al día.
const BASE: SimOptions = { days: 200, newPerDay: 13, firstAccuracy: 0.8, reviewsPerDay: 1, seed: 1 };

const cell = (n: number) => String(n).padStart(5);

const base = simulate(BASE);
for (const { day, due, backlog } of base.days) {
  console.log(`día ${cell(day)}   vencidos ${cell(due)}   atraso ${cell(backlog)}`);
}

console.log();
for (const reviewsPerDay of [1, 2, 3]) {
  const { meanRecall } = reviewsPerDay === 1 ? base : simulate({ ...BASE, reviewsPerDay });
  console.log(`meanRecall con ${reviewsPerDay} repaso(s) al día: ${meanRecall.toFixed(3)}`);
}
