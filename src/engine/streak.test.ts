import { expect, test } from 'vitest';
import { addDays } from './calendar';
import { initialStreak, reconcile, recordActivity, streakFromDays, streakMilestone, type StreakState } from './streak';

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

// La racha calculada desde los días estudiados, que es lo que queda en el registro de actividad.
test('desde los días y con el reloj bien puesto da lo mismo que ir anotando, con huecos y comodines', () => {
  // el 8 y el 11 los cubre un comodín, al 13 ya no le queda, y el 15 y el 16 gastan los dos de la semana siguiente
  const days = ['2026-12-07', '2026-12-09', '2026-12-10', '2026-12-12', '2026-12-14', '2026-12-17', '2026-12-18'];
  expect(streakFromDays(days, '2026-12-19')).toMatchObject({ current: 3, best: 4, jokersUsed: 2 });
  for (const today of ['2026-12-18', '2026-12-19', '2026-12-25']) {
    expect(streakFromDays(days, today)).toEqual(reconcile(run(days), today));
  }
});
test('estudiar con la fecha un año adelantada y corregir deja la racha de antes', () => {
  const before = ['2026-12-21', '2026-12-22', '2026-12-23'];
  const wrong = [...before, '2027-12-24']; // el 24, con el teléfono un año adelante
  expect(streakFromDays(wrong, '2026-12-24')).toEqual(streakFromDays(before, '2026-12-24'));
  expect(streakFromDays(wrong, '2026-12-24')).toMatchObject({ current: 3, best: 3 });
  expect(streakFromDays([...wrong, '2026-12-24'], '2026-12-24')).toMatchObject({ current: 4 });
});
test('estudiar con la fecha más de 2 días atrasada y corregir no hace perder la racha', () => {
  const days = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-14']; // el último, el 24 con el teléfono en el 14
  expect(streakFromDays(days, '2026-12-24')).toMatchObject({ current: 3 });
  expect(streakFromDays([...days, '2026-12-24'], '2026-12-24')).toMatchObject({ current: 4 });
});
test('un día 2 días adelante cuenta y uno 3 días adelante se ignora', () => {
  expect(streakFromDays(['2026-12-21', '2026-12-23'], '2026-12-21')).toMatchObject({
    current: 2,
    lastActiveDay: '2026-12-23',
  });
  expect(streakFromDays(['2026-12-21', '2026-12-24'], '2026-12-21')).toMatchObject({
    current: 1,
    lastActiveDay: '2026-12-21',
  });
});
test('desde los días, cruzar de año no rompe la racha ni renueva los comodines', () => {
  const daily = ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'];
  expect(streakFromDays(daily, '2027-01-02')).toMatchObject({ current: 4, jokersUsed: 0 });
  expect(streakFromDays(['2026-12-30', '2027-01-02'], '2027-01-02')).toMatchObject({
    current: 2,
    jokerWeek: '2026-W53',
    jokersUsed: 2,
  });
});
test('sin días estudiados la racha está en cero', () => {
  expect(streakFromDays([], '2026-12-21')).toEqual(initialStreak);
});
test('desde los días no importa el orden ni que se repitan', () => {
  const days = ['2026-12-21', '2026-12-22', '2026-12-24'];
  const want = streakFromDays(days, '2026-12-24');
  expect(want).toMatchObject({ current: 3, jokersUsed: 1 });
  const messy = ['2026-12-24', '2026-12-22', '2026-12-21', '2026-12-24', '2026-12-22'];
  expect(streakFromDays(messy, '2026-12-24')).toEqual(want);
  expect(streakFromDays(new Set(messy).values(), '2026-12-24')).toEqual(want);
});
test('un día anotado más adelante suma, pero no cobra como perdidos los días que todavía no pasan', () => {
  // del 11 de septiembre al 20 de diciembre sin faltar (101 días), faltan el 21 y el 22, y sigue del 23 al 25
  const daily = Array.from({ length: 101 }, (_, i) => addDays('2026-09-11', i));
  const days = [...daily, '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-28']; // el 28, anotado por error
  expect(streakFromDays(days, '2026-12-26')).toMatchObject({
    current: 105,
    best: 105,
    lastActiveDay: '2026-12-28',
    checkedThrough: '2026-12-25',
  });
  expect(streakFromDays([...days, '2026-12-26'], '2026-12-26')).toMatchObject({ current: 106, best: 106 });
});

// Los comodines de la ruleta: cada uno es el día en que se recibió. El 2026-12-21 es lunes.
const withJokers = (days: string[], jokerDays: string[], today = days.at(-1)!) =>
  streakFromDays(days, today, jokerDays);

test('sin comodines de ruleta, tres días perdidos en la semana rompen la racha como siempre', () => {
  expect(withJokers(['2026-12-21', '2026-12-25'], [])).toMatchObject({ current: 1, bonusUsed: 0 });
});
test('primero se gastan los dos de la semana', () => {
  expect(withJokers(['2026-12-21', '2026-12-24'], ['2026-12-21'])).toMatchObject({
    current: 2,
    jokersUsed: 2,
    bonusUsed: 0,
  });
  expect(withJokers(['2026-12-21', '2026-12-25'], ['2026-12-21'])).toMatchObject({
    current: 2,
    jokersUsed: 2,
    bonusUsed: 1,
  });
});
test('dos comodines recibidos el mismo día son dos', () => {
  expect(withJokers(['2026-12-21', '2026-12-26'], ['2026-12-21', '2026-12-21'])).toMatchObject({
    current: 2,
    bonusUsed: 2,
  });
});
test.each(['2026-12-24', '2026-12-25'])('uno recibido el %s no cubre el día 24, perdido', (jokerDay) => {
  expect(withJokers(['2026-12-21', '2026-12-25'], [jokerDay])).toMatchObject({ current: 1, bonusUsed: 0 });
});
test('cubre también el hueco que sigue abierto hasta hoy', () => {
  expect(withJokers(['2026-12-21'], ['2026-12-21'], '2026-12-25')).toMatchObject({ current: 1, bonusUsed: 1 });
});
test('recalcular da lo mismo, en cualquier orden, sin tocar la lista', () => {
  const days = ['2026-12-21', '2026-12-26'];
  const jokers = ['2026-12-22', '2026-12-21'];
  const first = withJokers(days, jokers);
  expect(withJokers(days, jokers)).toEqual(first);
  expect(withJokers(days, ['2026-12-21', '2026-12-22'])).toEqual(first);
  expect(jokers).toEqual(['2026-12-22', '2026-12-21']);
});
test('uno de un reloj adelantado se ignora y los demás siguen sirviendo', () => {
  const jokers = ['2027-03-01', '2026-12-21'];
  expect(withJokers(['2026-12-21', '2026-12-25'], jokers)).toMatchObject({ current: 2, bonusUsed: 1 });
  expect(jokers).toHaveLength(2);
});
test('un hueco que igual rompe la racha no se lleva los de la ruleta: sirven después', () => {
  // Del 22 al 27 no alcanza. La semana siguiente faltan el 29, el 30 y el 31: dos de la semana y el de la ruleta.
  const days = ['2026-12-21', '2026-12-28', '2027-01-01'];
  expect(withJokers(days.slice(0, 2), ['2026-12-21'])).toMatchObject({ current: 1, bonusUsed: 0 });
  expect(withJokers(days, ['2026-12-21'])).toMatchObject({ current: 2, bonusUsed: 1 });
});
