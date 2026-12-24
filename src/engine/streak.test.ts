import { expect, test } from 'vitest';
import { addDays } from './calendar';
import { initialStreak, reconcile, recordActivity, streakMilestone, type StreakState } from './streak';

const run = (days: string[]) => days.reduce((s, d) => recordActivity(s, d), initialStreak);

test('días seguidos suman', () => {
  expect(run(['2026-12-21', '2026-12-22', '2026-12-23']).current).toBe(3);
});
test('dos actividades el mismo día cuentan una', () => {
  expect(run(['2026-12-21', '2026-12-21']).current).toBe(1);
});
test('un día perdido gasta un comodín y la racha sigue', () => {
  expect(run(['2026-12-21', '2026-12-23'])).toMatchObject({ current: 2, jokersUsed: 1 });
});
test('dos días perdidos en la misma semana: sigue', () => {
  expect(run(['2026-12-21', '2026-12-24'])).toMatchObject({ current: 2, jokersUsed: 2 });
});
test('tres días perdidos en la misma semana: se rompe y conserva la mejor', () => {
  expect(run(['2026-12-21', '2026-12-22', '2026-12-26'])).toMatchObject({ current: 1, best: 2 });
});
test('los comodines se renuevan al cambiar de semana', () => {
  // sábado activo; pierde domingo (W51) y lunes y martes (W52); vuelve el miércoles
  expect(run(['2026-12-19', '2026-12-23']).current).toBe(2);
});
test('si el reloj retrocede no cambia nada', () => {
  const s = run(['2026-12-21', '2026-12-22']);
  expect(recordActivity(s, '2026-12-21')).toEqual(s);
  expect(reconcile(s, '2026-12-20')).toEqual(s);
});
test('abrir la app tras muchos días rompe la racha sin perder la mejor', () => {
  expect(reconcile(run(['2026-12-21', '2026-12-22']), '2027-01-15')).toMatchObject({ current: 0, best: 2 });
});
test('revisar dos veces el mismo día da lo mismo que una', () => {
  const once = reconcile(run(['2026-12-21']), '2026-12-23');
  expect(once).toMatchObject({ current: 1, jokersUsed: 1, lastActiveDay: '2026-12-21', checkedThrough: '2026-12-22' });
  expect(reconcile(once, '2026-12-23')).toEqual(once);
});
test('abrir la app dos veces y después estudiar gasta un solo comodín', () => {
  let s = run(['2026-12-21']); // lunes
  s = reconcile(s, '2026-12-23'); // miércoles: el martes se perdió
  s = reconcile(s, '2026-12-23');
  s = recordActivity(s, '2026-12-23');
  expect(s).toMatchObject({ current: 2, best: 2, jokersUsed: 1, lastActiveDay: '2026-12-23' });
});
test('si hoy es anterior a lo ya revisado no cambia nada', () => {
  const s = reconcile(run(['2026-12-21']), '2026-12-24'); // revisado hasta el 23
  expect(s).toMatchObject({ checkedThrough: '2026-12-23', jokersUsed: 2 });
  expect(reconcile(s, '2026-12-22')).toEqual(s);
  expect(reconcile(s, '2026-12-23')).toEqual(s);
});
test('una fecha adelantada por error no congela la racha', () => {
  const ahead = run(['2026-12-21', '2027-03-01']); // la segunda, con la fecha del teléfono mal puesta
  expect(recordActivity(ahead, '2026-12-22')).toMatchObject({ current: 2, lastActiveDay: '2026-12-22' });
});
test('con la racha en cero, los días perdidos no gastan comodines', () => {
  // racha de 2 hasta el martes 2026-12-22; vuelve el jueves 2027-01-14, de la semana 2027-W02
  const back = recordActivity(run(['2026-12-21', '2026-12-22']), '2027-01-14');
  expect(back).toMatchObject({ current: 1, best: 2, jokerWeek: '2026-W52', jokersUsed: 2 }); // los únicos gastados son los de la semana en que se rompió
  // falta el viernes 15 y vuelve el sábado 16: su semana conserva los dos comodines y gasta uno
  expect(recordActivity(back, '2027-01-16')).toMatchObject({ current: 2, jokerWeek: '2027-W02', jokersUsed: 1 });
});
test('hitos de racha', () => {
  expect(streakMilestone(6, 7)).toBe(7);
  expect(streakMilestone(7, 8)).toBeNull();
  expect(streakMilestone(29, 30)).toBe(30);
  expect(streakMilestone(99, 100)).toBe(100);
});

test('un hito ya alcanzado no se repite', () => {
  expect(streakMilestone(7, 7)).toBeNull(); // segunda actividad del mismo día
});
test('el cambio de año no renueva los comodines si la semana es la misma', () => {
  // la semana 2026-W53 va del lunes 2026-12-28 al domingo 2027-01-03
  const s = run(['2026-12-30', '2027-01-02']); // faltan el 31 y el 1
  expect(s).toMatchObject({ current: 2, jokerWeek: '2026-W53', jokersUsed: 2 });
  expect(recordActivity(s, '2027-01-04')).toMatchObject({ current: 1, best: 2 }); // el 3 ya no tiene comodín
});
test('abrir la app cada día, varias veces, no cambia el resultado', () => {
  const activeDays = new Set(['2026-12-24', '2026-12-25', '2026-12-28', '2026-12-31', '2027-01-01', '2027-01-06']);
  let opened: StreakState = initialStreak;
  for (let day = '2026-12-24'; day <= '2027-01-06'; day = addDays(day, 1)) {
    opened = reconcile(reconcile(opened, day), day);
    if (activeDays.has(day)) opened = recordActivity(recordActivity(opened, day), day);
  }
  expect(opened).toEqual(run([...activeDays]));
});
