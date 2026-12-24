// Días y semanas. Un día es la cadena 'YYYY-MM-DD'.
// Para contar, la cadena se lee como medianoche UTC (`Date.parse`), donde no hay cambios de hora: así ninguno corre un día.

const MS_PER_DAY = 86_400_000;

const two = (n: number) => String(n).padStart(2, '0');

/** La fecha del teléfono, no la de UTC. */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(day) + n * MS_PER_DAY).toISOString().slice(0, 10);
}

export function diffDays(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / MS_PER_DAY;
}

/** Algo anotado hasta 2 días después de hoy puede ser un viaje; más adelante, salió de una fecha mal puesta. */
export function isFromWrongClock(day: string, today: string): boolean {
  // Comparar las cadenas primero evita leer fechas en el caso normal; la simulación de repaso lo nota.
  return day > today && diffDays(today, day) > 2;
}

/** La semana ISO, de lunes a domingo, que es del año en que cae su jueves. */
export function weekKey(day: string): string {
  const fromMonday = (new Date(Date.parse(day)).getUTCDay() + 6) % 7;
  const thursday = addDays(day, 3 - fromMonday);
  const year = thursday.slice(0, 4);
  return `${year}-W${two(Math.floor(diffDays(`${year}-01-01`, thursday) / 7) + 1)}`;
}
