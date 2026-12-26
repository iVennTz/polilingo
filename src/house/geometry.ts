// Del plano a las cajas de los muros y los pisos. No sabe nada de Three.js.
import {
  between,
  contains,
  cross,
  distance,
  dot,
  edges,
  EPS,
  footprint,
  minus,
  onSegment,
  rectanglesOverlap,
  signedArea,
  unit,
} from './polygon';
import type { Furniture, HousePlan, Opening, Vec2, Wall } from './schema';
import type { FurnitureState } from './unlocks';

export interface Box {
  wallId: string;
  /** El muro de piso a techo, lo que queda sobre un vano o lo que queda bajo una ventana. */
  part: 'wall' | 'lintel' | 'sill';
  center: { x: number; y: number; z: number };
  /** `w` a lo largo del muro y `d` su espesor. */
  size: { w: number; h: number; d: number };
  /** En grados, como en el plano: gira el eje x de la caja hasta la dirección del muro. */
  rotY: number;
}
export interface Floor {
  roomId: string;
  polygon: Vec2[];
  area: number;
}

export function houseGeometry(p: HousePlan): { walls: Box[]; floors: Floor[]; bounds: { min: Vec2; max: Vec2 } } {
  const walls = p.walls.flatMap((wall) =>
    wallBoxes(
      wall,
      p.openings.filter((opening) => opening.wallId === wall.id),
      p.walls,
    ),
  );
  const floors = p.rooms.map(({ id, polygon }) => ({ roomId: id, polygon, area: Math.abs(signedArea(polygon)) }));
  const outlines = [...p.rooms, ...(p.terraces ?? [])].flatMap((area) => area.polygon);
  const points = [...p.walls.flatMap((wall) => [wall.a, wall.b]), ...outlines];
  const [xs, zs] = [points.map((point) => point.x), points.map((point) => point.z)];
  const bounds = { min: { x: Math.min(...xs), z: Math.min(...zs) }, max: { x: Math.max(...xs), z: Math.max(...zs) } };
  return { walls, floors, bounds };
}

/** Si dos direcciones desde un mismo punto van hacia lados opuestos y casi forman una recta (hasta unos 3°). */
const inLine = (cos: number, sin: number) => cos < 0 && sin < 0.05;

/**
 * Cuánto se alarga un muro (o se acorta, si es negativo) en una de sus puntas para que la esquina no quede con un
 * hueco. Los muros van por su eje: donde dos terminan y ninguno sigue de largo, falta el cuadrado de afuera.
 */
function cornerShift(walls: Wall[], wall: Wall, end: Vec2, far: Vec2): number {
  const out = unit(minus(far, end));
  const partners: { other: Wall; away: Vec2; cos: number; sin: number }[] = [];
  for (const other of walls) {
    if (other === wall || distance(other.a, other.b) < EPS || !onSegment(end, other.a, other.b)) continue;
    const startsHere = distance(other.a, end) < EPS;
    // Pasa por aquí sin terminar: ya cubre la punta.
    if (!startsHere && distance(other.b, end) >= EPS) return 0;
    const away = unit(minus(startsHere ? other.b : other.a, end));
    const [cos, sin] = [dot(out, away), Math.abs(cross(out, away))];
    // Otro que sigue casi en la misma recta hacia el otro lado también la cubre: igualar sus caras pediría metros.
    if (inLine(cos, sin)) return 0;
    if (sin >= EPS) partners.push({ other, away, cos, sin });
  }
  // Dos de los otros que forman una línea recta también: este es el palo de una T.
  const straight = partners.some((one) =>
    partners.some((two) => inLine(dot(one.away, two.away), Math.abs(cross(one.away, two.away)))),
  );
  if (partners.length === 0 || straight) return 0;
  // En ángulo recto el rincón es de uno solo, el más alto (a igual altura, el primero del plano) para que no quede un
  // hueco sobre un muro bajo: el otro llega hasta su cara y no se montan.
  const owner = walls
    .filter((candidate) => candidate === wall || partners.some(({ other }) => other === candidate))
    .reduce((best, next) => (next.height > best.height ? next : best));
  const square = partners.find(({ other, cos }) => other === owner && Math.abs(cos) < EPS);
  if (square) return -square.other.thickness / 2;
  // Hasta que su cara de afuera encuentre la del otro: sin acortarse y, en un ángulo muy cerrado, no más de dos
  // espesores del mayor.
  return Math.max(
    ...partners.map(({ other, cos, sin }) => {
      const reach = (other.thickness + wall.thickness * cos) / 2 / sin;
      return Math.min(Math.max(reach, 0), 2 * Math.max(wall.thickness, other.thickness));
    }),
  );
}

/** Un muro partido por sus vanos, sin cajas de ancho o alto cero. */
function wallBoxes(wall: Wall, openings: Opening[], walls: Wall[]): Box[] {
  const length = distance(wall.a, wall.b);
  const rotY = (Math.atan2(wall.a.z - wall.b.z, wall.b.x - wall.a.x) * 180) / Math.PI;
  const boxes: Box[] = [];
  // De dónde a dónde llega el muro a lo largo de su eje, con las esquinas cerradas.
  const start = -cornerShift(walls, wall, wall.a, wall.b);
  const end = length + cornerShift(walls, wall, wall.b, wall.a);
  const add = (part: Box['part'], begin: number, finish: number, bottom: number, top: number) => {
    const [from, to] = [Math.max(begin, start), Math.min(finish, end)];
    if (to - from < EPS || top - bottom < EPS) return;
    const at = between(wall.a, wall.b, (from + to) / 2 / length);
    boxes.push({
      wallId: wall.id,
      part,
      center: { x: at.x, y: (bottom + top) / 2, z: at.z },
      size: { w: to - from, h: top - bottom, d: wall.thickness },
      rotY,
    });
  };
  let cursor = start;
  for (const { offset, width, height, sill } of openings.toSorted((a, b) => a.offset - b.offset)) {
    add('wall', cursor, offset, 0, wall.height);
    add('sill', offset, offset + width, 0, sill);
    add('lintel', offset, offset + width, sill + height, wall.height);
    cursor = offset + width;
  }
  add('wall', cursor, end, 0, wall.height);
  return boxes;
}

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** A qué altura queda cortado un muro de delante: el que da de frente a la cámara, más abajo que el de costado. */
const CUT = { front: 0.95, side: 1.2 };

/** Desde dónde mira la casa de muñecas, en grados: el giro alrededor de la casa y la altura sobre el piso. */
export interface View {
  azimuth: number;
  elevation: number;
}

/**
 * Hasta dónde se dibuja un muro de alto `height` que pasa por `at`: entero si no tapa ningún piso, y cortado si, visto
 * desde la cámara, esconde alguno. Tapa todo lo que queda detrás hasta donde alcanza su altura.
 */
export function cutHeight(
  at: Vec2,
  rotY: number,
  thickness: number,
  height: number,
  floors: Pick<Floor, 'polygon'>[],
  { azimuth, elevation }: View,
): number {
  const normal = { x: Math.sin(radians(rotY)), z: Math.cos(radians(rotY)) };
  const view = { x: Math.sin(radians(azimuth)), z: Math.cos(radians(azimuth)) };
  const facing = Math.abs(dot(normal, view));
  // Desde donde se sale del muro, alejándose de la cámara, hasta el largo de su sombra.
  const start = (thickness / 2 + 0.01) / Math.max(facing, 0.1);
  const reach = start + height / Math.tan(radians(elevation));
  for (let d = start; d < reach; d += 0.1) {
    const behind = { x: at.x - view.x * d, z: at.z - view.z * d };
    if (floors.some((floor) => contains(floor.polygon, behind))) return facing > 0.7 ? CUT.front : CUT.side;
  }
  return Infinity;
}

/** Las cajas de los muros con los de delante cortados: la casa de muñecas se mira por encima de ellos. */
export function cutaway(walls: Box[], floors: Floor[], view: View): Box[] {
  // La altura entera de cada muro: la caja bajo una ventana llega hasta donde llegue el resto.
  const heights = new Map<string, number>();
  for (const { wallId, center, size } of walls) {
    heights.set(wallId, Math.max(heights.get(wallId) ?? 0, center.y + size.h / 2));
  }
  return walls.flatMap((box) => {
    const bottom = box.center.y - box.size.h / 2;
    const cut = cutHeight(box.center, box.rotY, box.size.d, heights.get(box.wallId)!, floors, view);
    const top = Math.min(box.center.y + box.size.h / 2, cut);
    if (top - bottom < EPS) return [];
    return [{ ...box, center: { ...box.center, y: (bottom + top) / 2 }, size: { ...box.size, h: top - bottom } }];
  });
}

/**
 * A qué altura se apoya la caja de mudanza de cada mueble. La de uno colgado o puesto sobre otro va encima de lo que
 * hoy haya debajo: el mueble, su caja (de alto `boxHeight` o menos) o el piso.
 */
export function boxBases(
  furniture: Furniture[],
  states: Record<string, FurnitureState>,
  boxHeight: number,
): Record<string, number> {
  const bases: Record<string, number> = {};
  const lowestFirst = furniture.toSorted((a, b) => (a.y ?? 0) - (b.y ?? 0));
  for (const piece of lowestFirst) {
    const corners = footprint(piece);
    const tops = lowestFirst.map((other) => {
      const state = states[other.id] ?? 'hidden';
      const under = (other.y ?? 0) + other.size.h <= (piece.y ?? 0) + 0.05;
      if (other === piece || state === 'hidden' || !under || !rectanglesOverlap(corners, footprint(other))) return 0;
      return state === 'placed' ? (other.y ?? 0) + other.size.h : bases[other.id] + Math.min(other.size.h, boxHeight);
    });
    bases[piece.id] = piece.y ? Math.max(0, ...tops) : 0;
  }
  return bases;
}

/**
 * Un punto siempre dentro: el centro de la franja más grande. Entre dos alturas seguidas de sus puntos, el polígono
 * se corta en tramos, y el medio de un tramo no toca el borde. En un rectángulo es su centro.
 */
export function insidePoint(polygon: Vec2[]): Vec2 {
  const levels = [...new Set(polygon.map((point) => point.z))].toSorted((a, b) => a - b);
  let best = polygon[0];
  let bestSize = 0;
  levels.slice(1).forEach((top, i) => {
    const z = (levels[i] + top) / 2;
    const xs = edges(polygon)
      .filter(([a, b]) => a.z > z !== b.z > z)
      .map(([a, b]) => a.x + ((z - a.z) / (b.z - a.z)) * (b.x - a.x))
      .toSorted((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const size = (xs[k + 1] - xs[k]) * (top - levels[i]);
      if (size > bestSize) {
        bestSize = size;
        best = { x: (xs[k] + xs[k + 1]) / 2, z };
      }
    }
  });
  return best;
}
