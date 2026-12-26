// El doble toque: el segundo llega con el dedo y casi al instante. Con el mouse o el teclado no se ignora nada.
export const DOUBLE_TAP_MS = 500;
const DOUBLE_TAP_PX = 40;

/** Dónde y cuándo se tocó, para reconocer el segundo toque. */
export interface Tap {
  x: number;
  y: number;
  at: number;
}

export const tapOf = ({ clientX, clientY, timeStamp }: React.MouseEvent): Tap => ({
  x: clientX,
  y: clientY,
  at: timeStamp,
});

/** Con el dedo y antes de `DOUBLE_TAP_MS` desde `since`, en la escala de `event.timeStamp`. */
export function isHastyTouch(event: React.MouseEvent, since: number): boolean {
  const { nativeEvent } = event;
  return 'pointerType' in nativeEvent && nativeEvent.pointerType === 'touch' && event.timeStamp - since < DOUBLE_TAP_MS;
}

/** El segundo toque de un doble toque sobre `first`: rápido, con el dedo y en el mismo lugar. */
export function isSecondTap(event: React.MouseEvent, first: Tap | undefined): boolean {
  return (
    first !== undefined &&
    isHastyTouch(event, first.at) &&
    Math.hypot(event.clientX - first.x, event.clientY - first.y) < DOUBLE_TAP_PX
  );
}

/** Al cerrarse lo que se tocó, el segundo toque de un doble toque cae en lo que había debajo: ese no hace nada. */
export function ignoreSecondTap(first: Tap): void {
  const swallow = (event: MouseEvent) => {
    if (!(event instanceof PointerEvent) || event.pointerType !== 'touch') return;
    if (event.timeStamp - first.at >= DOUBLE_TAP_MS) return;
    if (Math.hypot(event.clientX - first.x, event.clientY - first.y) >= DOUBLE_TAP_PX) return;
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener('click', swallow, true);
  setTimeout(() => window.removeEventListener('click', swallow, true), DOUBLE_TAP_MS);
}
