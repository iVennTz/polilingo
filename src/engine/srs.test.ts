import { expect, test } from 'vitest';
import { makeUnit } from '../test/fixtures';
import { addDays, dayKey, diffDays, weekKey } from './calendar';
import { itemIdsOf } from './exercises';
import { makeRng } from './rng';
import {
  applyResult,
  buildReview,
  dueItems,
  MAX_INTERVAL_DAYS,
  recallProbability,
  REVIEW_FAILED_SLOTS,
  REVIEW_SIZE,
  type ItemMemory,
} from './srs';

const D0 = '2026-12-21';
const good = (m: ItemMemory | undefined, day: string) => applyResult(m, 'a', true, day);
const mk = (itemId: string, stability: number, due: string): ItemMemory => ({
  itemId,
  due,
  last: '2026-12-01',
  stability,
  stabilityFast: stability,
  difficulty: 5,
  reps: 1,
  lapses: 0,
  failed: false,
});

test('ítem nuevo que acierta queda para un día futuro', () => {
  const m = applyResult(undefined, 'u01-w01', true, D0);
  expect(m).toMatchObject({ itemId: 'u01-w01', last: D0, reps: 1, lapses: 0 });
  expect(diffDays(D0, m.due)).toBeGreaterThanOrEqual(1);
  expect(m.stability).toBeGreaterThan(0);
  expect(m.stabilityFast).toBeGreaterThan(0);
});
test('ítem nuevo que falla vence mañana', () => {
  expect(applyResult(undefined, 'u01-w01', false, D0)).toMatchObject({
    due: '2026-12-22',
    last: D0,
    reps: 1,
    lapses: 1,
  });
});
test('con aciertos a tiempo, cada intervalo es más largo que el anterior', () => {
  let m = good(undefined, D0);
  let prev = diffDays(D0, m.due);
  for (let i = 0; i < 8; i++) {
    const day = m.due;
    m = good(m, day);
    const gap = diffDays(day, m.due);
    expect(gap).toBeLessThanOrEqual(MAX_INTERVAL_DAYS);
    if (gap < MAX_INTERVAL_DAYS) expect(gap).toBeGreaterThan(prev);
    prev = gap;
  }
});
test('el segundo intervalo ya pasa de tres semanas', () => {
  const m = good(undefined, D0);
  expect(diffDays(m.due, good(m, m.due).due)).toBeGreaterThan(21); // medido: 27
});
test('ningún intervalo pasa de un año', () => {
  const m = good(mk('a', 5000, D0), D0);
  expect(diffDays(D0, m.due)).toBe(MAX_INTERVAL_DAYS);
});
test('fallar un ítem conocido: vence mañana, suma un olvido y pierde firmeza', () => {
  let m = good(undefined, D0);
  for (let i = 0; i < 3; i++) m = good(m, m.due);
  const day = m.due;
  const after = applyResult(m, 'a', false, day);
  expect(after.due).toBe(addDays(day, 1));
  expect(after.lapses).toBe(m.lapses + 1);
  expect(after.stability).toBeLessThan(m.stability);
});
test('un segundo acierto el mismo día no cambia nada', () => {
  const m = good(undefined, D0);
  expect(good(m, D0)).toBe(m);
});
test('un error el mismo día sí se aplica', () => {
  const m = good(undefined, D0);
  expect(applyResult(m, 'a', false, D0)).toMatchObject({ due: '2026-12-22', reps: 2, lapses: 1 });
});
test('si el reloj retrocede se trata como el mismo día', () => {
  const m = good(undefined, D0);
  expect(good(m, '2026-12-20')).toBe(m);
  expect(applyResult(m, 'a', false, '2026-12-20')).toMatchObject({ due: '2026-12-22', last: D0, reps: 2, lapses: 1 });
});
const run = () => {
  let m = good(undefined, D0);
  m = applyResult(m, 'a', false, m.due);
  return good(m, m.due);
};
test('el mismo historial da el mismo resultado', () => {
  expect(run()).toEqual(run());
});
test('entrega primero lo que venció antes y respeta el límite', () => {
  const memory = {
    a: mk('a', 30, '2026-12-20'),
    b: mk('b', 2, '2026-12-21'),
    c: mk('c', 2, '2026-12-19'),
    d: mk('d', 1, '2026-12-25'),
  };
  expect(dueItems(memory, '2026-12-21', 2)).toEqual(['c', 'a']);
  // mismo vencimiento: primero la menor estabilidad y, si empatan, por itemId
  const tied = { x: mk('x', 9, D0), y: mk('y', 3, D0), w: mk('w', 3, D0) };
  expect(dueItems(tied, D0, 3)).toEqual(['w', 'y', 'x']);
});
test('un error marca el ítem como fallado y un acierto lo desmarca', () => {
  const ok = good(undefined, D0);
  expect(ok.failed).toBe(false); // un ítem nuevo parte según su primer resultado
  expect(applyResult(undefined, 'a', false, D0).failed).toBe(true);
  const missed = applyResult(ok, 'a', false, ok.due); // falla el día en que vence
  expect(missed.failed).toBe(true);
  expect(good(missed, missed.due).failed).toBe(false); // acierta al día siguiente
});
test('de lo vencido van primero hasta cuatro fallados, el más reciente primero, y después lo que venció antes', () => {
  // un error vence al día siguiente: quien falló el 12-20 vence el 12-21
  const failedOn = (itemId: string, last: string): ItemMemory => ({
    ...mk(itemId, 1, addDays(last, 1)),
    last,
    failed: true,
  });
  const memory = {
    f1: failedOn('f1', '2026-12-20'),
    f2: failedOn('f2', '2026-12-19'),
    f3: failedOn('f3', '2026-12-18'),
    f4: failedOn('f4', '2026-12-17'),
    f5: failedOn('f5', '2026-12-16'),
    f6: failedOn('f6', '2026-12-15'),
    n1: mk('n1', 5, '2026-12-10'),
    n2: mk('n2', 5, '2026-12-18'),
    n3: mk('n3', 5, '2026-12-21'),
  };
  const order = dueItems(memory, D0, REVIEW_SIZE); // los nueve están vencidos el 12-21
  expect(order.slice(0, REVIEW_FAILED_SLOTS)).toEqual(['f1', 'f2', 'f3', 'f4']); // los cuatro fallos más recientes
  expect(order.slice(REVIEW_FAILED_SLOTS)).toEqual(['n1', 'f6', 'f5', 'n2', 'n3']); // el resto, por vencimiento: 12-10, 12-16, 12-17, 12-18 y 12-21
});
test('la semana va de lunes a domingo', () => {
  expect(weekKey('2026-12-20')).toBe('2026-W51'); // domingo
  expect(weekKey('2026-12-21')).toBe('2026-W52'); // lunes
});
test('sumar días cruza el año', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(diffDays('2026-12-30', '2027-01-02')).toBe(3);
});
test('el día es el del teléfono, no el de UTC', () => {
  const before = process.env.TZ;
  try {
    for (const zone of ['Europe/Rome', 'America/Santiago']) {
      // una adelantada y otra atrasada respecto de UTC
      process.env.TZ = zone;
      expect(dayKey(new Date(2026, 11, 21, 0, 30))).toBe('2026-12-21');
      expect(dayKey(new Date(2026, 11, 21, 23, 30))).toBe('2026-12-21');
    }
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
});
test('el repaso arma un ejercicio por ítem', () => {
  const unit = makeUnit();
  const ids = ['u01-w01', 'u01-w02', 'u01-p01', 'u01-p02'];
  const xs = buildReview([...ids, 'u01-w99'], [unit], makeRng(1), { listen: true, speak: true }); // 'u01-w99' no existe: se salta
  expect(xs.flatMap(itemIdsOf).toSorted()).toEqual([...ids].toSorted());
});
test('recién acertado, un ítem nuevo se recuerda casi seguro ese mismo día', () => {
  const m = good(undefined, D0);
  expect(recallProbability(m, D0)).toBeGreaterThanOrEqual(0.99);
});
test('el día en que vence, la probabilidad de recordarlo está entre 0,85 y 0,95', () => {
  const m = good(undefined, D0);
  const p = recallProbability(m, m.due);
  expect(p).toBeGreaterThanOrEqual(0.85); // medido: 0,90
  expect(p).toBeLessThanOrEqual(0.95);
});

// Propias: reglas de la tarea que las pruebas de arriba no miran.
const ALL = { listen: true, speak: true };

test('el repaso numera sus ejercicios desde 1 sin saltos y en el orden pedido, con la nota de cada ítem', () => {
  const units = [makeUnit(), makeUnit('u02', 1, 2)];
  const ids = ['u02-p01', 'u09-w01', 'u01-w03', 'u02-w04', 'u01-p01', 'u01-w03']; // uno no existe y otro se repite
  const xs = buildReview(ids, units, makeRng(7), ALL);
  expect(xs.map((x) => x.id)).toEqual(['review#1', 'review#2', 'review#3', 'review#4', 'review#5']);
  expect(xs.flatMap(itemIdsOf)).toEqual(['u02-p01', 'u01-w03', 'u02-w04', 'u01-p01', 'u01-w03']);
  expect(xs[0].noteId).toBe('u02-n1');
  expect(xs[3].noteId).toBe('u01-n1');
});
test('una palabra sale como choose es-it o fill, y una frase según haya voz y micrófono', () => {
  const units = [makeUnit()];
  const kindsOf = (itemId: string, opts: { listen: boolean; speak: boolean }) => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 200; seed += 1) {
      const [x] = buildReview([itemId], units, makeRng(seed), opts);
      kinds.add(x.kind === 'choose' || x.kind === 'write' ? `${x.kind} ${x.direction}` : x.kind);
    }
    return [...kinds].toSorted();
  };
  expect(kindsOf('u01-w01', ALL)).toEqual(['choose es-it', 'fill']);
  expect(kindsOf('u01-p01', ALL)).toEqual(['listenWrite', 'order', 'speak', 'write es-it']);
  expect(kindsOf('u01-p01', { listen: false, speak: true })).toEqual(['order', 'speak', 'write es-it']);
  expect(kindsOf('u01-p01', { listen: true, speak: false })).toEqual(['listenWrite', 'order', 'write es-it']);
  expect(kindsOf('u01-p01', { listen: false, speak: false })).toEqual(['order', 'write es-it']);
});
test('lo que no se puede armar sale como choose si es palabra y como write si es frase', () => {
  const unit = makeUnit();
  unit.phrases[0] = { ...unit.phrases[0], it: 'ciao nonna' }; // dos palabras: no da para order
  const kinds = new Set<string>();
  for (let seed = 1; seed <= 200; seed += 1) {
    // 'u01-w07' no sale en ninguna frase de su lección: no da para fill.
    const [word, phrase] = buildReview(['u01-w07', 'u01-p01'], [unit], makeRng(seed), { listen: false, speak: false });
    expect(word).toMatchObject({ kind: 'choose', direction: 'es-it', itemId: 'u01-w07' });
    kinds.add(phrase.kind);
  }
  expect([...kinds]).toEqual(['write']);
});
test('con muchos fallados y poco cupo, entran los más recientes y a igualdad por itemId', () => {
  const failed = (itemId: string): ItemMemory => ({ ...mk(itemId, 1, D0), last: '2026-12-20', failed: true });
  const memory = { c: failed('c'), a: failed('a'), b: failed('b') };
  expect(dueItems(memory, D0, 2)).toEqual(['a', 'b']);
});
test('con el reloj atrasado, la probabilidad es la del día del último resultado', () => {
  const m = good(undefined, D0);
  expect(recallProbability(m, '2026-12-19')).toBe(recallProbability(m, D0)); // 2 días: más que eso es fecha mal puesta
});
const acrossDst = () => {
  let m = good(undefined, '2027-03-26');
  m = applyResult(m, 'a', false, '2027-03-27'); // cruza el cambio de hora de Italia
  m = good(m, '2027-03-29');
  return {
    m,
    p: recallProbability(m, '2027-04-05'),
    next: addDays('2027-03-27', 2),
    gap: diffDays('2027-03-27', '2027-04-05'),
  };
};
test('la zona horaria del teléfono no cambia ni las cuentas de días ni el repaso', () => {
  const before = process.env.TZ;
  try {
    const results = ['Europe/Rome', 'Europe/London', 'America/Santiago', 'Pacific/Kiritimati', 'Pacific/Pago_Pago'].map(
      (zone) => {
        process.env.TZ = zone;
        return acrossDst();
      },
    );
    expect(results[0]).toMatchObject({ next: '2027-03-29', gap: 9 });
    for (const result of results) expect(result).toEqual(results[0]);
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
});

// Una fecha mal puesta: la memoria quedó con `last` más de 2 días después de hoy.
const AHEAD = '2027-12-26'; // responde con el teléfono un año adelante
const FIXED = '2026-12-27'; // y lo corrige
const answeredAhead = () => good(good(undefined, D0), AHEAD);

test('con la fecha adelantada y corregida, el ítem vuelve a salir en el repaso', () => {
  expect(dueItems({ a: answeredAhead() }, FIXED, REVIEW_SIZE)).toEqual(['a']);
});
test('tras corregir la fecha, un acierto deja el ítem con las fechas de hoy', () => {
  const m = good(answeredAhead(), FIXED);
  expect(m).toMatchObject({ last: FIXED, reps: 3, failed: false });
  expect(diffDays(FIXED, m.due)).toBeGreaterThanOrEqual(1);
  expect(diffDays(FIXED, m.due)).toBeLessThanOrEqual(MAX_INTERVAL_DAYS);
  expect(dueItems({ a: m }, FIXED, REVIEW_SIZE)).toEqual([]);
});
test('tras corregir la fecha, un error vence al día siguiente', () => {
  const m = applyResult(answeredAhead(), 'a', false, FIXED);
  expect(m).toMatchObject({ last: FIXED, due: '2026-12-28', reps: 3, lapses: 1, failed: true });
});
test('tras corregir la fecha, la probabilidad de recordarlo ya no es casi 1', () => {
  const m = good(undefined, AHEAD);
  const p = recallProbability(m, FIXED);
  expect(p).toBeLessThan(0.95);
  expect(p).toBe(recallProbability(m, m.due)); // se mira como si venciera hoy
});
test('con 2 días de desfase sigue siendo el mismo día, y con 3 la memoria se desplaza', () => {
  const m = good(undefined, D0);
  const two = addDays(D0, -2);
  expect(good(m, two)).toBe(m);
  expect(dueItems({ a: m }, two, 1)).toEqual([]);
  expect(recallProbability(m, two)).toBe(recallProbability(m, D0));
  const three = addDays(D0, -3);
  expect(good(m, three)).toMatchObject({ last: three, reps: 2 });
  expect(dueItems({ a: m }, three, 1)).toEqual(['a']);
  expect(recallProbability(m, three)).toBe(recallProbability(m, m.due));
});

// Doce vencidos de antes de corregir la fecha: por vencimiento van por delante de cualquier cosa de hoy.
const BACKLOG = Object.fromEntries(
  Array.from({ length: REVIEW_SIZE }, (_, i) => [`v${i}`, mk(`v${i}`, 1, '2026-12-10')]),
);

test('con atraso acumulado, lo fechado en el futuro entra igual, y al responderlo vuelve a la cola normal', () => {
  const memory = { ...BACKLOG, a: answeredAhead() };
  expect(dueItems(memory, FIXED, REVIEW_SIZE)[0]).toBe('a');
  const a = good(memory.a, FIXED);
  // ya con fechas buenas, cuando vuelve a vencer espera detrás de lo más antiguo
  expect(dueItems({ ...BACKLOG, a }, a.due, REVIEW_SIZE)).not.toContain('a');
  expect(dueItems({ ...BACKLOG, a }, a.due, REVIEW_SIZE + 1).at(-1)).toBe('a');
});
test('lo fechado en el futuro va después del cupo de fallados y, entre sí, en el orden de siempre', () => {
  const wrong = (itemId: string, stability: number): ItemMemory => ({
    ...mk(itemId, stability, '2027-12-31'),
    last: AHEAD,
  });
  const memory = {
    old: mk('old', 1, '2026-12-10'),
    x: wrong('x', 9),
    y: wrong('y', 3),
    w: wrong('w', 3),
    f: { ...mk('f', 1, D0), failed: true },
  };
  expect(dueItems(memory, FIXED, 5)).toEqual(['f', 'w', 'y', 'x', 'old']);
});
