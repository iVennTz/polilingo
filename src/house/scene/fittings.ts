// La carpintería de la casa: marcos, hojas, vidrios, persianas y cortinas de cada vano. En un muro cortado todo llega
// solo hasta el corte.
import type { BufferGeometry } from 'three';
import { cutHeight, type Floor, type View } from '../geometry';
import { contains, distance, unit, minus } from '../polygon';
import type { HousePlan, Opening, Vec2, Wall } from '../schema';
import { HOME } from './home';
import { box, PALETTE } from './primitives';

/** El ancho de un marco. */
const FRAME = 0.07;

/** Las piezas de un vano. Se arman a lo largo del muro (x, desde `a`; z, su normal) y después se giran a su lugar. */
function fitting(opening: Opening, wall: Wall, floors: Floor[], view: View): BufferGeometry[] {
  const { offset, width, height, sill, kind } = opening;
  const along = unit(minus(wall.b, wall.a));
  const angle = Math.atan2(-along.z, along.x);
  const normal = { x: Math.sin(angle), z: Math.cos(angle) };
  const at = (distanceAlong: number, side = 0) => ({
    x: wall.a.x + along.x * distanceAlong + normal.x * side,
    z: wall.a.z + along.z * distanceAlong + normal.z * side,
  });
  const middle = offset + width / 2;
  const cut = cutHeight(at(middle), (angle * 180) / Math.PI, wall.thickness, wall.height, floors, view);
  const top = sill + height;
  const out = wall.thickness / 2 + 0.01;
  /** Hacia qué lado del muro queda un lugar; sin lugar dado, el primero que haya. */
  const sideOf = (roomId?: string) => {
    const has = (point: { x: number; z: number }) =>
      floors.some((floor) => (!roomId || floor.roomId === roomId) && contains(floor.polygon, point));
    return has(at(middle, out)) ? 1 : -1;
  };

  const parts: BufferGeometry[] = [];
  /** Una caja entre las alturas `from` y `to`, sin lo que pasa del corte. */
  const piece = (color: string, x: number, w: number, from: number, to: number, d: number, z = 0) => {
    const end = Math.min(to, cut);
    if (end - from > 0.005 && w > 0.005) parts.push(box(color, w, end - from, d, x, from, z));
  };

  const glazed = kind === 'window' || opening.closed === 'glass';
  const frame = glazed ? HOME.cream : HOME.mahogany;
  const deep = wall.thickness + 0.05;
  for (const x of [offset + FRAME / 2, offset + width - FRAME / 2]) piece(frame, x, FRAME, sill, top, deep);
  piece(frame, middle, width, top - FRAME, top, deep);
  if (kind === 'window') piece(frame, middle, width, sill, sill + 0.05, deep + 0.04);

  const inner = width - FRAME * 2;
  if (glazed && kind === 'door') {
    // La puerta de la terraza: una mitad cerrada y la otra abierta hacia afuera.
    const [rail, half] = [0.28, inner / 2];
    const fixed = offset + FRAME + half / 2;
    piece(HOME.glass, fixed, half, rail, top - FRAME, 0.02);
    piece(frame, fixed, half, 0, rail, 0.05);
    piece(frame, middle, 0.07, 0, top - FRAME, 0.05);
    const outside = -sideOf();
    const hinge = offset + width - FRAME / 2;
    const reach = (from: number) => outside * (wall.thickness / 2 + from);
    piece(HOME.glass, hinge, 0.02, rail, top - FRAME - 0.07, half - 0.1, reach(half / 2));
    for (const from of [0.03, half - 0.03]) piece(frame, hinge, 0.05, 0, top - FRAME, 0.06, reach(from));
    piece(frame, hinge, 0.05, 0, rail, half, reach(half / 2));
    piece(frame, hinge, 0.05, top - FRAME - 0.07, top - FRAME, half, reach(half / 2));
  } else if (glazed) {
    piece(HOME.glass, middle, inner, sill + 0.05, top - FRAME, 0.02);
    piece(frame, middle, 0.07, sill, top - FRAME, 0.05);
    if (opening.blind) {
      piece(opening.blind, middle, inner * 0.92, sill + height * 0.08, top - FRAME, 0.02, sideOf() * 0.035);
    }
  } else if (opening.closed === 'wood') {
    piece(HOME.door, middle, inner, 0, top - FRAME, 0.06);
    // Las cerraduras y la manilla, por los dos lados.
    const latch = offset + width - FRAME - 0.09;
    piece(PALETTE.iron, latch, 0.1, 0.72, 0.9, 0.11);
    piece(PALETTE.brass, latch, 0.05, 0.6, 0.66, 0.14);
    piece(PALETTE.brass, middle, 0.05, 0.84, 0.88, 0.09);
  }

  if (opening.curtain) {
    const { color, drawn } = opening.curtain;
    const side = sideOf();
    const hang = side * (wall.thickness / 2 + 0.07);
    const folds = drawn ? 5 : 3;
    const panel = drawn ? width / 2 + 0.05 : 0.24;
    for (const start of [offset - 0.05, offset + width + 0.05 - panel]) {
      for (let i = 0; i < folds; i++) {
        const w = panel / folds;
        piece(color, start + w * (i + 0.5), w * 1.02, 0.03, top + 0.03, i % 2 ? 0.05 : 0.025, hang);
      }
      if (!drawn) piece(HOME.creamShade, start + panel / 2, panel + 0.02, 0.8, 0.85, 0.07, hang);
    }
    // El riel y, si el muro da el alto, el cajón de la persiana.
    piece(PALETTE.brass, middle, width + 0.14, top + 0.03, top + 0.05, 0.03, hang);
    if (top + 0.3 <= cut) piece(HOME.white, middle, width + 0.16, top + 0.07, top + 0.3, 0.1, side * (out + 0.04));
  }

  if (opening.swing) {
    const { into, hinge, glass } = opening.swing;
    const side = sideOf(into);
    const length = width - FRAME;
    const x = hinge === 'start' ? offset + 0.03 : offset + width - 0.03;
    const reach = (from: number) => side * (wall.thickness / 2 + from);
    piece(HOME.mahogany, x, 0.045, 0.01, top - FRAME, length, reach(length / 2));
    if (glass) piece(HOME.glass, x, 0.055, 0.35, top - 0.28, length * 0.55, reach(length / 2));
    piece(PALETTE.brass, x, 0.11, 0.92, 0.96, 0.05, reach(length * 0.88));
  }

  return parts.map((part) => part.rotateY(angle).translate(wall.a.x, 0, wall.a.z));
}

export function fittings(plan: HousePlan, floors: Floor[], view: View): BufferGeometry[] {
  const walls = new Map(plan.walls.map((wall) => [wall.id, wall]));
  return plan.openings.flatMap((opening) => {
    const wall = walls.get(opening.wallId);
    return wall && distance(wall.a, wall.b) > 0 ? fitting(opening, wall, floors, view) : [];
  });
}

/** La altura de la baranda de una terraza. */
const RAIL = 0.9;

/** Las terrazas: el piso, la baranda por los lados que no dan a un muro y su mesa. */
export function terraces(plan: HousePlan): BufferGeometry[] {
  const onWall = (point: Vec2) =>
    plan.walls.some(({ a, b }) => Math.abs(distance(a, point) + distance(point, b) - distance(a, b)) < 0.02);
  return (plan.terraces ?? []).flatMap(({ polygon, table: { x: tx, z: tz } }) => {
    const [xs, zs] = [polygon.map((point) => point.x), polygon.map((point) => point.z)];
    const [w, d] = [Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)];
    const [x, z] = [Math.min(...xs) + w / 2, Math.min(...zs) + d / 2];
    const rails = polygon.flatMap((a, i) => {
      const b = polygon[(i + 1) % polygon.length];
      // El lado pegado a la casa queda a un espesor de muro de su eje.
      const middle = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      const inward = { x: middle.x + Math.sign(x - middle.x) * 0.05, z: middle.z + Math.sign(z - middle.z) * 0.05 };
      const outward = { x: 2 * middle.x - inward.x, z: 2 * middle.z - inward.z };
      if (onWall(middle) || onWall(outward)) return [];
      const length = distance(a, b);
      const along = unit(minus(b, a));
      const posts = Math.max(2, Math.round(length / 0.3));
      return [
        ...Array.from({ length: posts + 1 }, (_, n) =>
          box(
            PALETTE.iron,
            0.03,
            RAIL,
            0.03,
            a.x + along.x * ((n * length) / posts),
            0,
            a.z + along.z * ((n * length) / posts),
          ),
        ),
        box(PALETTE.iron, length + 0.04, 0.05, 0.05)
          .rotateY(Math.atan2(-along.z, along.x))
          .translate(middle.x, RAIL, middle.z),
      ];
    });
    return [
      box(HOME.terrace, w, 0.08, d, x, -0.08, z),
      box(HOME.honey, 0.6, 0.05, 0.6, tx, 0.68, tz),
      box(PALETTE.iron, 0.07, 0.68, 0.07, tx, 0, tz),
      box(PALETTE.iron, 0.36, 0.03, 0.36, tx, 0, tz),
      ...rails,
    ];
  });
}
