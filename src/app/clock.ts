// La hora de la app. La fecha del teléfono puede estar mal: con conexión se compara con la del servidor de la app.
// Todo `today` y `now` que se le pasa al reductor sale de aquí.
import { dayKey } from '../engine/calendar';

const TOLERATED_MS = 24 * 60 * 60 * 1000;
const WAIT_MS = 3000;

// Vive solo en memoria: cada vez que la app arranca vuelve a partir de la hora del teléfono.
let offset = 0;

export function now(): number {
  return Date.now() + offset;
}

/** La del teléfono, sin corregir. */
export function phoneNow(): number {
  return Date.now();
}

export function today(): string {
  return dayKey(new Date(now()));
}

/**
 * Pide la hora al servidor que entrega la app, sin enviar ningún dato. Si difiere del teléfono en más de 24 horas,
 * manda la del servidor. Sin conexión, con error o sin fecha en la respuesta, todo queda como estaba.
 */
export async function syncClock(fetcher: typeof fetch = fetch): Promise<void> {
  if (!navigator.onLine) return;
  try {
    const response = await fetcher(import.meta.env.BASE_URL, { method: 'HEAD', cache: 'no-store' });
    if (!response.ok) return;
    const date = Date.parse(response.headers.get('Date') ?? '');
    if (Number.isNaN(date)) return;
    // Una respuesta que sale de una caché intermedia trae la fecha vieja y, aparte, cuánto lleva guardada.
    const age = Number(response.headers.get('Age')) || 0;
    const drift = date + age * 1000 - Date.now();
    offset = Math.abs(drift) > TOLERATED_MS ? drift : 0;
  } catch {
    // Sin respuesta vale la hora del teléfono.
  }
}

/**
 * Abre la app cuando la hora está revisada, sin esperar más de 3 segundos. Si la respuesta llega después y cambia el
 * desfase, la abre otra vez.
 */
export async function afterSync(synced: Promise<void>, open: () => void): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = await Promise.race([
    synced.then(() => false),
    new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(true), WAIT_MS);
    }),
  ]);
  clearTimeout(timer);
  const used = offset;
  open();
  if (!late) return;
  await synced;
  if (offset !== used) open();
}
