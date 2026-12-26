// El plano de la casa visto desde arriba: cada lugar se toca para ir a su lista. Lo abierto, lo cerrado y lo que hay
// por abrir se distinguen además por un signo, no solo por el color.
import type { HousePlan, Room, Vec2 } from './schema';
import type { HouseStatus } from './unlocks';

// El dibujo va en centímetros. La letra es de 47: 17 px en un teléfono de 360 px.
const PAD = 8;
const FONT = 47;

export function PlanSvg({
  plan,
  status,
  onRoom,
}: {
  plan: HousePlan;
  status: HouseStatus;
  onRoom: (roomId: string) => void;
}) {
  const view = upright(plan.rooms);
  const box = `${-PAD} ${-PAD} ${view.width + PAD * 2} ${view.depth + PAD * 2}`;

  return (
    <svg className="plan" viewBox={box} fontSize={FONT} role="group" aria-label="Plano de la casa">
      {plan.rooms.map((room) => {
        const open = status.rooms[room.id];
        const ready = plan.furniture.filter(
          (piece) => piece.roomId === room.id && status.furniture[piece.id] === 'ready',
        ).length;
        const points = room.polygon.map(view.at);
        const { x, y } = middle(points);
        const label = [`${room.nameEs}, lugar ${open ? 'abierto' : 'cerrado'}`];
        if (ready > 0) label.push(`${ready === 1 ? '1 caja' : `${ready} cajas`} por abrir`);
        const marked = !open || ready > 0;

        return (
          <g
            key={room.id}
            className={`plan-room${open ? '' : ' plan-room-closed'}${ready > 0 ? ' plan-room-ready' : ''}`}
            role="button"
            tabIndex={0}
            aria-label={label.join(', ')}
            onClick={() => onRoom(room.id)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault(); // el espacio desplazaría la página
              onRoom(room.id);
            }}
          >
            <polygon points={points.map((p) => `${p.x},${p.y}`).join(' ')} />
            <text x={x} y={marked ? y - 8 : y + 16} textAnchor="middle">
              {room.nameEs}
            </text>
            {!open && (
              <g className="plan-mark" data-mark="lock" transform={`translate(${x - 30} ${y + 8}) scale(2.5)`}>
                <path d="M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3" />
              </g>
            )}
            {ready > 0 && (
              <g className="plan-mark plan-mark-box" data-mark="box">
                <path
                  transform={`translate(${x - 52} ${y + 6}) scale(2.5)`}
                  d="M4 8 12 4.5 20 8v8.5L12 20l-8-3.5z M4 8l8 3.5L20 8M12 11.5V20"
                />
                <text x={x + 16} y={y + 53}>
                  {ready}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Las medidas del plano en centímetros, de pie: el teléfono es más alto que ancho, así que un plano apaisado se gira un
 * cuarto de vuelta (no se refleja).
 */
function upright(rooms: Room[]): { width: number; depth: number; at: (p: Vec2) => { x: number; y: number } } {
  const xs = rooms.flatMap((room) => room.polygon.map((p) => p.x * 100));
  const zs = rooms.flatMap((room) => room.polygon.map((p) => p.z * 100));
  const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const turned = maxX - minX > maxZ - minZ;
  return {
    width: turned ? maxZ - minZ : maxX - minX,
    depth: turned ? maxX - minX : maxZ - minZ,
    at: ({ x, z }) => (turned ? { x: maxZ - z * 100, y: x * 100 - minX } : { x: x * 100 - minX, y: z * 100 - minZ }),
  };
}

/** El centro del rectángulo que encierra los puntos: ahí va el nombre. */
function middle(points: { x: number; y: number }[]): { x: number; y: number } {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
}
