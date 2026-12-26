// Por dónde se camina: un punto por lugar, un paso por cada puerta.
import { insidePoint } from './geometry';
import { between, distance, innerCorners, segmentInside } from './polygon';
import type { HousePlan, Vec2 } from './schema';

/** Cuánto se separa el camino del codo de un lugar, en metros. */
const CLEARANCE = 0.3;

export function navGraph(p: HousePlan): {
  nodes: { roomId: string; at: Vec2 }[];
  edges: { rooms: [string, string]; door: Vec2 }[];
} {
  const walls = new Map(p.walls.map((wall) => [wall.id, wall]));
  const nodes = p.rooms.map((room) => ({ roomId: room.id, at: insidePoint(room.polygon) }));
  const doors = p.openings.flatMap(({ kind, connects, wallId, offset, width }) => {
    const wall = walls.get(wallId);
    if (kind !== 'door' || !connects || !wall) return [];
    const door = between(wall.a, wall.b, (offset + width / 2) / distance(wall.a, wall.b));
    return [{ rooms: connects, door }];
  });
  return { nodes, edges: doors };
}

/**
 * El camino por lugares abiertos, pasando por el centro de cada puerta: el de menos puertas. Null si alguno de los dos
 * lugares está cerrado o no los une ningún camino abierto.
 */
export function pathBetween(p: HousePlan, from: string, to: string, open: Record<string, boolean>): Vec2[] | null {
  const shapes = new Map(p.rooms.map((room) => [room.id, room.polygon]));
  const isOpen = (id: string) => shapes.has(id) && open[id];
  if (!isOpen(from) || !isOpen(to)) return null;

  const graph = navGraph(p);
  // Por cada lugar alcanzado, las puertas cruzadas hasta él. Se recorre en anchura: la lista crece al avanzar.
  const routes = new Map<string, { room: string; door: Vec2 }[]>([[from, []]]);
  const queue = [from];
  for (const room of queue) {
    for (const { rooms, door } of graph.edges) {
      const side = rooms.indexOf(room);
      const next = rooms[1 - side];
      if (side < 0 || !isOpen(next) || routes.has(next)) continue;
      routes.set(next, [...routes.get(room)!, { room: next, door }]);
      queue.push(next);
    }
  }
  const route = routes.get(to);
  if (!route) return null;

  const centers = new Map(graph.nodes.map((node) => [node.roomId, node.at]));
  let room = from;
  let here = centers.get(from)!;
  const path = [here];
  for (const step of route) {
    path.push(...walk(shapes.get(room)!, here, step.door));
    room = step.room;
    here = step.door;
  }
  if (route.length > 0) path.push(...walk(shapes.get(room)!, here, centers.get(to)!));
  return path;
}

/** Los puntos para ir de `a` a `b` sin salir del lugar, sin repetir `a`: recto si se puede, o rodeando sus codos. */
function walk(polygon: Vec2[], a: Vec2, b: Vec2): Vec2[] {
  if (segmentInside(polygon, a, b)) return [b];
  // El más corto entre `a`, los codos y `b`, uniendo los que se ven (Dijkstra).
  const stops = [a, ...innerCorners(polygon, CLEARANCE), b];
  const cost = stops.map((_, i) => (i === 0 ? 0 : Infinity));
  const via = stops.map(() => 0);
  const pending = new Set(stops.keys());
  while (pending.size > 0) {
    const i = [...pending].reduce((best, k) => (cost[k] < cost[best] ? k : best));
    pending.delete(i);
    for (const k of pending) {
      const total = cost[i] + distance(stops[i], stops[k]);
      if (total < cost[k] && segmentInside(polygon, stops[i], stops[k])) {
        cost[k] = total;
        via[k] = i;
      }
    }
  }
  // Si no se ven de ninguna forma (una puerta dibujada fuera del lugar), se va recto.
  if (cost.at(-1) === Infinity) return [b];
  const path: Vec2[] = [];
  for (let i = stops.length - 1; i > 0; i = via[i]) path.unshift(stops[i]);
  return path;
}
