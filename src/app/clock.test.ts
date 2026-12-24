import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { dayKey } from '../engine/calendar';

const NOW = Date.parse('2026-12-24T12:00:00Z'); // la hora del teléfono en estas pruebas
const HOUR = 3_600_000;
const today = dayKey(new Date(NOW));
const twoDaysLater = dayKey(new Date(NOW + 48 * HOUR));

// El desfase vive en el módulo: cada prueba lo carga de nuevo.
let clock: typeof import('./clock');
beforeEach(async () => {
  vi.useFakeTimers({ now: NOW });
  vi.stubGlobal('navigator', { onLine: true }); // Node no lo trae
  vi.resetModules();
  clock = await import('./clock');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const reply = (headers: Record<string, string>) => new Response(null, { headers });
const dated = (ms: number, more: Record<string, string> = {}) =>
  vi.fn<typeof fetch>(async () => reply({ Date: new Date(ms).toUTCString(), ...more }));

test('con más de 24 horas de diferencia manda la hora del servidor', async () => {
  const fetcher = dated(NOW + 48 * HOUR);
  await clock.syncClock(fetcher);
  expect(clock.now()).toBe(NOW + 48 * HOUR);
  expect(clock.today()).toBe(twoDaysLater);
  expect(fetcher).toHaveBeenCalledExactlyOnceWith(import.meta.env.BASE_URL, { method: 'HEAD', cache: 'no-store' });

  await clock.syncClock(dated(NOW - 48 * HOUR));
  expect(clock.now()).toBe(NOW - 48 * HOUR);
});

test('con 24 horas o menos manda la hora del teléfono, también si antes había desfase', async () => {
  await clock.syncClock(dated(NOW + 24 * HOUR));
  expect(clock.now()).toBe(NOW);
  await clock.syncClock(dated(NOW + 48 * HOUR));
  await clock.syncClock(dated(NOW - 23 * HOUR));
  expect(clock.now()).toBe(NOW);
});

test('la edad de la respuesta se suma a la fecha del servidor', async () => {
  await clock.syncClock(dated(NOW + 23 * HOUR, { Age: '7200' }));
  expect(clock.now()).toBe(NOW + 25 * HOUR);
});

test('un fallo, una respuesta sin fecha o estar sin conexión no cambian la hora', async () => {
  await clock.syncClock(dated(NOW + 48 * HOUR));
  const failures = [
    async () => Promise.reject(new Error('sin red')),
    async () => reply({}),
    async () => new Response(null, { status: 503, headers: { Date: new Date(NOW).toUTCString() } }),
  ];
  for (const fetcher of failures) {
    await clock.syncClock(fetcher);
    expect(clock.now()).toBe(NOW + 48 * HOUR);
  }

  vi.stubGlobal('navigator', { onLine: false });
  const offline = dated(NOW);
  await clock.syncClock(offline);
  expect(offline).not.toHaveBeenCalled();
  expect(clock.now()).toBe(NOW + 48 * HOUR);
});

test('la app se abre cuando llega la hora del servidor, una sola vez', async () => {
  const opened: string[] = [];
  await clock.afterSync(clock.syncClock(dated(NOW + 48 * HOUR)), () => opened.push(clock.today()));
  expect(opened).toEqual([twoDaysLater]);
});

/** Un servidor que contesta recién cuando la prueba lo dice. */
function pending() {
  let answer!: (response: Response) => void;
  const fetcher = () =>
    new Promise<Response>((resolve) => {
      answer = resolve;
    });
  return { fetcher, answer: (ms: number) => answer(reply({ Date: new Date(ms).toUTCString() })) };
}

test('a los 3 segundos se abre sin la hora, y otra vez si al llegar cambia el desfase', async () => {
  const server = pending();
  const opened: string[] = [];
  const done = clock.afterSync(clock.syncClock(server.fetcher), () => opened.push(clock.today()));
  await vi.advanceTimersByTimeAsync(2999);
  expect(opened).toEqual([]);
  await vi.advanceTimersByTimeAsync(1);
  expect(opened).toEqual([today]);
  server.answer(NOW + 48 * HOUR);
  await done;
  expect(opened).toEqual([today, twoDaysLater]);
});

test('una respuesta tardía que no cambia el desfase no vuelve a abrir', async () => {
  const server = pending();
  const open = vi.fn();
  const done = clock.afterSync(clock.syncClock(server.fetcher), open);
  await vi.advanceTimersByTimeAsync(3000);
  server.answer(NOW + 3000);
  await done;
  expect(open).toHaveBeenCalledOnce();
});
