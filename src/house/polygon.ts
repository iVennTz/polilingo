// Cuentas de plano (x, z) que comparten el validador, la geometría y los caminos.
import type { Furniture, Vec2 } from './schema';

/** Lo que dos cuentas con decimales pueden diferir y seguir siendo la misma, en metros. */
export const EPS = 1e-6;

export const minus = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, z: a.z - b.z });
export const cross = (a: Vec2, b: Vec2): number => a.x * b.z - a.z * b.x;
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.z * b.z;
/** De qué lado de la recta p→q queda r. */
const side = (p: Vec2, q: Vec2, r: Vec2): number => cross(minus(q, p), minus(r, p));
export const unit = (v: Vec2): Vec2 => ({ x: v.x / Math.hypot(v.x, v.z), z: v.z / Math.hypot(v.x, v.z) });
export const distance = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);
export const between = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
export const edges = (polygon: Vec2[]): [Vec2, Vec2][] => polygon.map((a, i) => [a, polygon[(i + 1) % polygon.length]]);

/** Positiva o negativa según el sentido en que se recorren los puntos. */
export function signedArea(polygon: Vec2[]): number {
  return edges(polygon).reduce((sum, [a, b]) => sum + cross(a, b), 0) / 2;
}

export function onSegment(p: Vec2, a: Vec2, b: Vec2): boolean {
  const length = distance(a, b);
  if (length < EPS) return distance(p, a) < EPS;
  const along = dot(minus(p, a), minus(b, a)) / length;
  return Math.abs(cross(minus(b, a), minus(p, a))) / length < EPS && along > -EPS && along < length + EPS;
}

/** Dentro del polígono o sobre su borde. */
export function contains(polygon: Vec2[], p: Vec2): boolean {
  if (edges(polygon).some(([a, b]) => onSegment(p, a, b))) return true;
  const crossings = edges(polygon).filter(
    ([a, b]) => a.z > p.z !== b.z > p.z && p.x < a.x + ((p.z - a.z) / (b.z - a.z)) * (b.x - a.x),
  );
  return crossings.length % 2 === 1;
}

/** Si el segmento entero va dentro o por el borde: se mira el medio de cada tramo entre dos toques con el borde. */
export function segmentInside(polygon: Vec2[], a: Vec2, b: Vec2): boolean {
  const ab = minus(b, a);
  const cuts = [0, 1];
  for (const [c, d] of edges(polygon)) {
    const cd = minus(d, c);
    const turn = cross(ab, cd);
    if (Math.abs(turn) > EPS) {
      const t = cross(minus(c, a), cd) / turn;
      const u = cross(minus(c, a), ab) / turn;
      if (t > 0 && t < 1 && u > -EPS && u < 1 + EPS) cuts.push(t);
    } else {
      // Paralelos: si van sobre la misma recta, cortan las puntas del borde.
      for (const p of [c, d]) if (onSegment(p, a, b)) cuts.push(dot(minus(p, a), ab) / dot(ab, ab));
    }
  }
  cuts.sort((x, y) => x - y);
  return contains(polygon, a) && cuts.slice(1).every((t, i) => contains(polygon, between(a, b, (cuts[i] + t) / 2)));
}

function segmentsTouch(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  if (side(c, d, a) * side(c, d, b) < 0 && side(a, b, c) * side(a, b, d) < 0) return true;
  return onSegment(a, c, d) || onSegment(b, c, d) || onSegment(c, a, b) || onSegment(d, a, b);
}

/** Qué tiene de malo un polígono, o null si es simple y encierra algo. No repite su primer punto. */
export function polygonProblem(polygon: Vec2[]): string | null {
  const n = polygon.length;
  if (n < 3) return 'El polígono tiene menos de tres puntos';
  if (edges(polygon).some(([a, b]) => distance(a, b) < EPS)) return 'El polígono repite un punto';
  if (Math.abs(signedArea(polygon)) < EPS) return 'El polígono no encierra ningún área';
  const sides = edges(polygon);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const [a, b] = sides[i];
      const [c, d] = sides[j];
      // Dos lados seguidos comparten un punto: solo está mal si uno se devuelve sobre el otro.
      const bad =
        j === i + 1
          ? onSegment(d, a, b) || onSegment(a, c, d)
          : i === 0 && j === n - 1
            ? onSegment(c, a, b) || onSegment(b, c, d)
            : segmentsTouch(a, b, c, d);
      if (bad) return 'El polígono se cruza';
    }
  }
  return null;
}

/** Las cuatro esquinas de un mueble en el piso. `rotY` en grados, con el sentido de Three: 90 lleva +z a +x. */
export function footprint({ pos, rotY, size }: Pick<Furniture, 'pos' | 'rotY' | 'size'>): Vec2[] {
  const angle = (rotY * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx, sz]) => {
    const [x, z] = [(sx * size.w) / 2, (sz * size.d) / 2];
    return { x: pos.x + x * cos + z * sin, z: pos.z - x * sin + z * cos };
  });
}

/** Si dos rectángulos girados comparten área: no hay eje propio que los separe. Tocarse no es pisarse. */
export function rectanglesOverlap(a: Vec2[], b: Vec2[]): boolean {
  return [...edges(a), ...edges(b)].every(([p, q]) => {
    const axis = { x: p.z - q.z, z: q.x - p.x };
    const [sa, sb] = [a.map((v) => dot(v, axis)), b.map((v) => dot(v, axis))];
    return Math.max(...sa) > Math.min(...sb) + EPS && Math.max(...sb) > Math.min(...sa) + EPS;
  });
}

/**
 * Por dónde rodear los rincones que entran en el lugar (el codo de una L): un punto un poco hacia dentro de cada uno.
 */
export function innerCorners(polygon: Vec2[], margin: number): Vec2[] {
  const turn = Math.sign(signedArea(polygon));
  return polygon.flatMap((v, i) => {
    const prev = polygon[(i + polygon.length - 1) % polygon.length];
    const next = polygon[(i + 1) % polygon.length];
    if (Math.sign(side(prev, v, next)) !== -turn) return [];
    // En un rincón que entra, la suma de las direcciones que llegan desde sus vecinos apunta hacia dentro.
    const [u, w] = [unit(minus(v, prev)), unit(minus(v, next))];
    const inward = unit({ x: u.x + w.x, z: u.z + w.z });
    for (const step of [margin, margin / 2, margin / 4]) {
      const at = { x: v.x + inward.x * step, z: v.z + inward.z * step };
      if (contains(polygon, at)) return [at];
    }
    return [v];
  });
}
