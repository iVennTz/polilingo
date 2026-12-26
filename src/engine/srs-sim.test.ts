import { expect, test } from 'vitest';
import { diffDays } from './calendar';
import { REVIEW_MIN, type ItemMemory } from './srs';
import { simulate, type SimOptions } from './srs-sim';

const BASE: SimOptions = { days: 200, newPerDay: 13, firstAccuracy: 0.8, reviewsPerDay: 1, seed: 1 }; // el escenario base

test('la simulación entrega un punto por día y con la misma semilla da el mismo resultado', () => {
  const opts: SimOptions = { ...BASE, days: 30 };
  const sim = simulate(opts);
  expect(sim.days.map((p) => p.day)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  expect(sim.days[0]).toEqual({ day: 1, due: 0, backlog: 0 }); // el primer día no hay nada vencido
  for (const p of sim.days) expect(p.backlog).toBeLessThanOrEqual(p.due);
  expect(simulate(opts)).toEqual(sim);
});
test('escenario base: con un repaso al día, el recuerdo medio de lo visto es 0,70 o más', { timeout: 30_000 }, () => {
  const sim = simulate(BASE);
  expect(sim.days.at(-1)!.day).toBe(200);
  expect(sim.meanRecall).toBeGreaterThanOrEqual(0.7); // medido: 0,747 a 0,755
});
const byStability = (memory: Record<string, ItemMemory>, today: string, limit: number): string[] =>
  Object.values(memory)
    .filter((m) => m.due <= today)
    .toSorted((a, b) => a.stability - b.stability || a.itemId.localeCompare(b.itemId))
    .slice(0, limit)
    .map((m) => m.itemId);
// Cada una simula 200 días dos veces o sin tope: con la suite entera en paralelo pasan los 5 s por omisión.
const SLOW_MS = 30_000;
test(
  'el orden del repaso deja más recuerdo que repasar primero lo de menor estabilidad',
  () => {
    expect(simulate(BASE).meanRecall).toBeGreaterThan(simulate({ ...BASE, pick: byStability }).meanRecall); // medido: 0,747 a 0,755 contra 0,724 a 0,731
  },
  SLOW_MS,
);
test(
  'sin tope de repasos no queda atraso, y los vencidos del día 200 están entre 90 y 180',
  () => {
    const last = simulate({ ...BASE, reviewsPerDay: 1000 }).days.at(-1)!;
    expect(last.day).toBe(200);
    expect(last.backlog).toBeLessThan(REVIEW_MIN); // medido: 0
    expect(last.due).toBeGreaterThanOrEqual(90); // medido con el orden que se adopta: 115 a 144. La tabla de la primera medición (127 a 131) es del orden anterior
    expect(last.due).toBeLessThanOrEqual(180);
  },
  SLOW_MS,
);
test('con un repaso al día, al menos 45 de cada 100 fallos vuelven en tres días o menos', () => {
  expect(simulate(BASE).failedBack3).toBeGreaterThanOrEqual(0.45); // medido: 0,56 a 0,62
});
// el orden que el plan tenía: solo por vencimiento más antiguo
const byDue = (memory: Record<string, ItemMemory>, today: string, limit: number): string[] =>
  Object.values(memory)
    .filter((m) => m.due <= today)
    .toSorted((a, b) => a.due.localeCompare(b.due) || a.stability - b.stability || a.itemId.localeCompare(b.itemId))
    .slice(0, limit)
    .map((m) => m.itemId);
test('sin cupos para lo fallado, vuelven menos de 10 de cada 100', () => {
  expect(simulate({ ...BASE, pick: byDue }).failedBack3).toBeLessThan(0.1); // medido: 0,03 a 0,04
});

// Propias: reglas de la tarea que las pruebas de arriba no miran. Con `firstAccuracy: 0` todo ítem nuevo falla y
// vence al día siguiente, así que las cuentas salen exactas.
const ALL_FAIL: SimOptions = { days: 12, newPerDay: 4, firstAccuracy: 0, reviewsPerDay: 1, seed: 1 };

const secondDay = (newPerDay: number) => simulate({ ...ALL_FAIL, days: 2, newPerDay }).days[1];
test('no se hace un repaso con menos de REVIEW_MIN vencidos', () => {
  expect(secondDay(REVIEW_MIN - 1)).toEqual({ day: 2, due: REVIEW_MIN - 1, backlog: REVIEW_MIN - 1 });
  expect(secondDay(REVIEW_MIN)).toEqual({ day: 2, due: REVIEW_MIN, backlog: 0 });
});
// Repasa lo fallado justo `n` días después de fallarlo.
const after = (n: number) => (memory: Record<string, ItemMemory>, today: string) =>
  Object.values(memory)
    .filter((m) => m.failed && diffDays(m.last, today) >= n)
    .map((m) => m.itemId);
const back = (n: number) => simulate({ ...ALL_FAIL, pick: after(n) }).failedBack3;
test('un fallo cuenta como vuelto si su ítem se repasa en los 3 días siguientes', () => {
  expect(back(1)).toBe(1); // los fallos de los últimos 3 días no entran en la cuenta
  expect(back(3)).toBe(1);
  expect(back(4)).toBe(0);
});
test('sin fallos hasta el día days − 3, failedBack3 vale 0', () => {
  expect(simulate({ ...ALL_FAIL, days: 3 }).failedBack3).toBe(0);
});
