// El plano de la casa (content/casa.json) y qué la va abriendo (content/casa-map.json). Metros; `rotY` en grados.
import { z } from 'zod';
import {
  between,
  contains,
  distance,
  EPS,
  footprint,
  polygonProblem,
  rectanglesOverlap,
  segmentInside,
} from './polygon';

export interface Vec2 {
  x: number;
  z: number;
}
export interface Wall {
  id: string;
  a: Vec2;
  b: Vec2;
  height: number;
  thickness: number;
}
export interface Opening {
  id: string;
  wallId: string;
  kind: 'door' | 'window';
  /** Distancia desde `a` hasta el borde del vano. */
  offset: number;
  width: number;
  height: number;
  sill: number;
  connects?: [string, string];
  /** La puerta lleva su propia hoja: la de la calle (madera, cerrada) o la del balcón (vidrio, media abierta afuera). */
  closed?: 'wood' | 'glass';
  /** La puerta tiene la hoja abierta hacia uno de los lugares que conecta, girando en el borde cercano a `a` o a `b`. */
  swing?: { into: string; hinge: 'start' | 'end'; glass?: boolean };
  /** Cortina por el lado de dentro: cerrada lo cubre entero; abierta deja un paño a cada lado. */
  curtain?: { color: string; drawn: boolean };
  /** Persiana de tela de una ventana, bajada. */
  blind?: string;
}
export interface Room {
  id: string;
  nameEs: string;
  nameIt: string;
  /** No repite su primer punto. */
  polygon: Vec2[];
  /** Color del piso y de los muros de partida; sin ellos, baldosa clara y cal. */
  floor?: string;
  wall?: string;
}
export interface Furniture {
  id: string;
  roomId: string;
  nameEs: string;
  nameIt: string;
  /** El nombre de una forma hecha en código. */
  model: string;
  pos: Vec2;
  /** Con 0 mira hacia +z; con 90, hacia +x. */
  rotY: number;
  size: { w: number; d: number; h: number };
  /** A qué altura va colgado o apoyado; sin esto, en el piso. */
  y?: number;
}
/** Un balcón fuera de la casa, con su mesa: se ve siempre y no es un lugar de la casa. */
export interface Terrace {
  id: string;
  polygon: Vec2[];
  table: Vec2;
}
export type DecorKind = 'plant' | 'lamp' | 'picture' | 'cushion' | 'color';
export interface DecorSlot {
  id: string;
  roomId: string;
  kind: DecorKind;
  pos: Vec2;
  y: number;
  rotY: number;
}
export interface HousePlan {
  version: 1;
  provisional: boolean;
  walls: Wall[];
  openings: Opening[];
  rooms: Room[];
  furniture: Furniture[];
  slots: DecorSlot[];
  terraces?: Terrace[];
}
export interface HouseMap {
  startRoom: string;
  /** Lugar → etapa del curso que lo abre. */
  rooms: Record<string, number>;
  /** Mueble → unidad que lo trae. */
  furniture: Record<string, string>;
  /** Mueble → etapa del curso que lo trae. */
  stageFurniture: Record<string, number>;
}
export interface HouseIssue {
  id: string;
  message: string;
}

/** El curso completo: 8 etapas de 5 unidades. La etapa de una unidad sale de su número. */
const STAGES = 8;
const UNITS_PER_STAGE = 5;

const isStage = (stage: number) => Number.isInteger(stage) && stage >= 1 && stage <= STAGES;
const text = z.string().regex(/\S/);
export const decorKindSchema = z.enum(['plant', 'lamp', 'picture', 'cushion', 'color']);
const positive = z.number().positive();
const atLeastZero = z.number().nonnegative();
const vec2 = z.strictObject({ x: z.number(), z: z.number() });
const hex = z.string().regex(/^#[0-9a-f]{6}$/i);

const planSchema: z.ZodType<HousePlan> = z.strictObject({
  version: z.literal(1),
  provisional: z.boolean(),
  walls: z.array(z.strictObject({ id: text, a: vec2, b: vec2, height: positive, thickness: positive })),
  openings: z.array(
    z.strictObject({
      id: text,
      wallId: text,
      kind: z.enum(['door', 'window']),
      offset: atLeastZero,
      width: positive,
      height: positive,
      sill: atLeastZero,
      connects: z.tuple([text, text]).optional(),
      closed: z.enum(['wood', 'glass']).optional(),
      swing: z.strictObject({ into: text, hinge: z.enum(['start', 'end']), glass: z.boolean().optional() }).optional(),
      curtain: z.strictObject({ color: hex, drawn: z.boolean() }).optional(),
      blind: hex.optional(),
    }),
  ),
  terraces: z.array(z.strictObject({ id: text, polygon: z.array(vec2).min(3), table: vec2 })).optional(),
  rooms: z.array(
    z.strictObject({
      id: text,
      nameEs: text,
      nameIt: text,
      polygon: z.array(vec2),
      floor: hex.optional(),
      wall: hex.optional(),
    }),
  ),
  furniture: z.array(
    z.strictObject({
      id: text,
      roomId: text,
      nameEs: text,
      nameIt: text,
      model: text,
      pos: vec2,
      rotY: z.number(),
      size: z.strictObject({ w: positive, d: positive, h: positive }),
      y: atLeastZero.optional(),
    }),
  ),
  slots: z.array(
    z.strictObject({ id: text, roomId: text, kind: decorKindSchema, pos: vec2, y: atLeastZero, rotY: z.number() }),
  ),
});

const mapSchema: z.ZodType<HouseMap> = z.strictObject({
  startRoom: text,
  rooms: z.record(text, z.int()),
  furniture: z.record(text, text),
  stageFurniture: z.record(text, z.int()),
});

export function parseHousePlan(raw: unknown): HousePlan {
  return planSchema.parse(raw);
}

export function parseHouseMap(raw: unknown): HouseMap {
  return mapSchema.parse(raw);
}

/**
 * Si el vano tiene un lugar a cada lado: se mira a 1 cm de cada cara del muro, en el centro y junto a las dos jambas.
 * Vale con los lugares dibujados por el eje del muro o por su cara interior.
 */
function liesBetween({ offset, width }: Opening, wall: Wall, one: Vec2[], two: Vec2[]): boolean {
  const length = distance(wall.a, wall.b);
  if (length < EPS) return false;
  const out = wall.thickness / 2 + 0.01;
  const normal = { x: ((wall.a.z - wall.b.z) / length) * out, z: ((wall.b.x - wall.a.x) / length) * out };
  return [0.01, width / 2, width - 0.01].every((along) => {
    const at = between(wall.a, wall.b, (offset + along) / length);
    const left = { x: at.x + normal.x, z: at.z + normal.z };
    const right = { x: at.x - normal.x, z: at.z - normal.z };
    return (contains(one, left) && contains(two, right)) || (contains(two, left) && contains(one, right));
  });
}

const shareHeight = (one: Furniture, two: Furniture) =>
  (one.y ?? 0) < (two.y ?? 0) + two.size.h - EPS && (two.y ?? 0) < (one.y ?? 0) + one.size.h - EPS;

export function validateHousePlan(p: HousePlan): HouseIssue[] {
  const issues: HouseIssue[] = [];
  const report = (id: string, message: string) => issues.push({ id, message });

  const seen = new Set<string>();
  for (const { id } of [...p.walls, ...p.openings, ...p.rooms, ...p.furniture, ...p.slots, ...(p.terraces ?? [])]) {
    if (seen.has(id)) report(id, 'El identificador está repetido');
    seen.add(id);
  }

  const rooms = new Map(p.rooms.map((room) => [room.id, room]));
  // Los lugares con un polígono malo se avisan una vez: lo que va dentro de ellos no se revisa contra él.
  const shapes = new Map<string, Vec2[]>();
  for (const room of p.rooms) {
    const problem = polygonProblem(room.polygon);
    if (problem) report(room.id, problem);
    else shapes.set(room.id, room.polygon);
  }

  const walls = new Map(p.walls.map((wall) => [wall.id, wall]));
  for (const wall of p.walls) if (distance(wall.a, wall.b) < EPS) report(wall.id, 'El muro no tiene largo');

  p.openings.forEach((opening, i) => {
    const wall = walls.get(opening.wallId);
    if (!wall) {
      report(opening.id, `El muro ${opening.wallId} no existe`);
      return;
    }
    const end = opening.offset + opening.width;
    const fitsLength = end <= distance(wall.a, wall.b) + EPS;
    if (!fitsLength) report(opening.id, 'El vano se sale del largo de su muro');
    if (opening.sill + opening.height > wall.height + EPS) report(opening.id, 'El vano se sale del alto de su muro');
    if (opening.kind !== 'door' && (opening.closed || opening.swing)) report(opening.id, 'Solo una puerta tiene hoja');
    if (opening.swing && !opening.connects?.includes(opening.swing.into)) {
      report(opening.id, 'La hoja abre hacia un lugar que la puerta no conecta');
    }
    const over = p.openings
      .slice(0, i)
      .find((o) => o.wallId === opening.wallId && opening.offset < o.offset + o.width - EPS && o.offset < end - EPS);
    if (over) report(opening.id, `El vano se superpone con ${over.id}`);
    for (const id of opening.connects ?? []) {
      if (!rooms.has(id)) report(opening.id, `Conecta con el lugar ${id}, que no existe`);
    }
    const [one, two] = (opening.connects ?? []).map((id) => shapes.get(id));
    if (opening.connects && opening.connects[0] === opening.connects[1]) {
      report(opening.id, 'Conecta un lugar consigo mismo');
    } else if (opening.kind === 'door' && fitsLength && one && two && !liesBetween(opening, wall, one, two)) {
      report(opening.id, 'La puerta no está entre los dos lugares que dice conectar');
    }
  });

  p.furniture.forEach((piece, i) => {
    if (!rooms.has(piece.roomId)) report(piece.id, `El lugar ${piece.roomId} no existe`);
    const corners = footprint(piece);
    const shape = shapes.get(piece.roomId);
    if (shape) {
      // Un lugar no tiene hoyos: con los cuatro lados dentro, todo el mueble está dentro.
      const fits = corners.every((corner, k) => segmentInside(shape, corner, corners[(k + 1) % 4]));
      if (!fits) report(piece.id, 'El mueble no cabe dentro de su lugar');
    }
    // Dos muebles se pisan si comparten piso y además altura: uno colgado sobre otro no.
    const under = p.furniture
      .slice(0, i)
      .find((other) => shareHeight(piece, other) && rectanglesOverlap(corners, footprint(other)));
    if (under) report(piece.id, `El mueble se pisa con ${under.id}`);
  });

  for (const slot of p.slots) {
    if (!rooms.has(slot.roomId)) report(slot.id, `El lugar ${slot.roomId} no existe`);
    const shape = shapes.get(slot.roomId);
    if (shape && !contains(shape, slot.pos)) report(slot.id, 'El punto de decoración queda fuera de su lugar');
  }
  return issues;
}

export function validateHouseMap(p: HousePlan, m: HouseMap): HouseIssue[] {
  const issues: HouseIssue[] = [];
  const report = (id: string, message: string) => issues.push({ id, message });
  const roomIds = new Set(p.rooms.map((room) => room.id));
  const pieces = new Map(p.furniture.map((piece) => [piece.id, piece]));

  if (!roomIds.has(m.startRoom)) report(m.startRoom, 'El lugar de partida no está en el plano');
  if (Object.hasOwn(m.rooms, m.startRoom)) report(m.startRoom, 'El lugar de partida tiene además una etapa');
  for (const id of roomIds) {
    if (id !== m.startRoom && !Object.hasOwn(m.rooms, id)) report(id, 'Ninguna etapa abre este lugar');
  }
  for (const [id, stage] of Object.entries(m.rooms)) {
    if (!roomIds.has(id)) report(id, 'El lugar no está en el plano');
    if (!isStage(stage)) report(id, `La etapa ${stage} no existe`);
  }

  for (const id of pieces.keys()) {
    const times = Number(Object.hasOwn(m.furniture, id)) + Number(Object.hasOwn(m.stageFurniture, id));
    if (times === 0) report(id, 'Ninguna unidad ni etapa trae este mueble');
    if (times > 1) report(id, 'El mueble lo traen una unidad y una etapa');
  }

  /** La etapa que abre el lugar de un mueble: 0 el de partida, y nada si el mapa no lo dice. */
  const opensAt = (roomId: string) => (roomId === m.startRoom ? 0 : m.rooms[roomId]);

  const units = new Set<string>();
  for (const [id, unitId] of Object.entries(m.furniture)) {
    const piece = pieces.get(id);
    if (!piece) report(id, 'El mueble no está en el plano');
    const number = /^u\d{2}$/.test(unitId) ? Number(unitId.slice(1)) : 0;
    if (number < 1 || number > STAGES * UNITS_PER_STAGE) {
      report(id, `La unidad ${unitId} no existe`);
      continue;
    }
    if (units.has(unitId)) report(id, `La unidad ${unitId} ya trae otro mueble`);
    units.add(unitId);
    const stage = Math.ceil(number / UNITS_PER_STAGE);
    if (piece && opensAt(piece.roomId) >= stage) {
      report(id, `Su lugar no se abre antes de la etapa ${stage}: al terminar ${unitId} no se vería`);
    }
  }

  for (const [id, stage] of Object.entries(m.stageFurniture)) {
    const piece = pieces.get(id);
    if (!piece) report(id, 'El mueble no está en el plano');
    if (!isStage(stage)) report(id, `La etapa ${stage} no existe`);
    else if (piece && opensAt(piece.roomId) > stage) report(id, `Su lugar se abre después de la etapa ${stage}`);
  }
  return issues;
}
