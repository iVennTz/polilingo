// La escena de la casa: muros y pisos unidos en una malla, todo lo demás en un `BatchedMesh`, y un cuadro solo cuando
// algo cambia.
import {
  BatchedMesh,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Euler,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  Quaternion,
  Scene,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { HouseData } from '../../content/schema';
import { boxBases, cutaway, houseGeometry, type Box, type Floor } from '../geometry';
import { contains } from '../polygon';
import type { HouseState, HouseStatus } from '../unlocks';
import { fittings, terraces } from './fittings';
import { DECOR_SIZE, join, paint, PALETTE, shapeFor, type Size } from './shapes';

export interface HouseScene {
  update(status: HouseStatus, house: HouseState): void;
  resize(width: number, height: number, pixelRatio: number): void;
  /** Pide un cuadro. */
  invalidate(): void;
  /** Dibuja sin parar mientras esté en `true`; quieta, solo cuando algo cambia. */
  animate(on: boolean): void;
  /** Lo del último cuadro, los cuadros dibujados y lo que Three.js tiene en la memoria gráfica. */
  stats(): { triangles: number; calls: number; frames: number; geometries: number; textures: number };
  dispose(): void;
}

export interface SceneEvents {
  /** Después de cada cuadro, con la hora del navegador. */
  onFrame?(at: number, animating: boolean): void;
  /** No se pudo dibujar, y no porque falte el contexto gráfico: eso lo avisa el lienzo. */
  onError?(): void;
}

const MAX_PIXEL_RATIO = 2;
const FIELD_OF_VIEW = 30;
/** Cuánto aire queda entre la casa y el borde, de la mitad de la vista. */
const MARGIN = 0.06;
/** Desde dónde mira la casa de muñecas, en grados. */
const VIEW = { azimuth: 25, elevation: 55 };
/** El sol: alto sobre el horizonte y, visto desde la cámara, cuánto a la izquierda, en grados. */
const SUN = { elevation: 40, left: 55 };
/** El mueble en su caja no pasa de este tamaño. */
const MOVING_BOX: Size = { w: 0.6, d: 0.6, h: 0.5 };
/** Multiplica los colores de la caja que ya se puede abrir: la vuelve dorada y más clara. */
const READY_TINT = new Color(1.5, 1.3, 0.55);
const SEALED_TINT = new Color(1, 1, 1);

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const turned = (rotY: number) => new Quaternion().setFromEuler(new Euler(0, radians(rotY), 0));
/** La dirección desde el piso hacia un punto del cielo. */
const toward = (azimuth: number, elevation: number) =>
  new Vector3(
    Math.sin(radians(azimuth)) * Math.cos(radians(elevation)),
    Math.sin(radians(elevation)),
    Math.cos(radians(azimuth)) * Math.cos(radians(elevation)),
  );

/** Un tramo de vértices de la malla de la casa que se repinta junto. */
interface Span {
  roomId: string;
  start: number;
  count: number;
}

/** El lugar que tiene delante una cara larga de un muro, si hay uno. */
function facedRoom({ center, size, rotY }: Box, side: 1 | -1, floors: Floor[]): string | undefined {
  const out = side * (size.d / 2 + 0.01);
  const at = { x: center.x + Math.sin(radians(rotY)) * out, z: center.z + Math.cos(radians(rotY)) * out };
  return floors.find((floor) => contains(floor.polygon, at))?.roomId;
}

/** Muros, carpintería y pisos en una sola geometría, y dónde quedó cada cara que mira a un lugar y cada piso. */
function shell(data: HouseData) {
  const { walls, floors, bounds } = houseGeometry(data.plan);
  const parts: BufferGeometry[] = [];
  const faces: Span[] = [];
  const grounds: Span[] = [];
  let vertex = 0;
  const add = (part: BufferGeometry) => {
    parts.push(part);
    vertex += part.getAttribute('position').count;
  };

  for (const wall of cutaway(walls, floors, VIEW)) {
    const { center, size, rotY } = wall;
    // Las caras de una caja van en orden +x, -x, +y, -y, +z, -z, de cuatro vértices cada una.
    for (const [side, offset] of [
      [1, 16],
      [-1, 20],
    ] as const) {
      const roomId = facedRoom(wall, side, floors);
      if (roomId) faces.push({ roomId, start: vertex + offset, count: 4 });
    }
    const part = paint(new BoxGeometry(size.w, size.h, size.d), PALETTE.lime);
    const color = part.getAttribute('color');
    const top = new Color(PALETTE.limeShade);
    for (let i = 8; i < 12; i++) color.setXYZ(i, top.r, top.g, top.b);
    add(part.rotateY(radians(rotY)).translate(center.x, center.y, center.z));
  }

  for (const part of fittings(data.plan, floors, VIEW)) add(part);
  for (const part of terraces(data.plan)) add(part);

  for (const { roomId, polygon } of floors) {
    // `ShapeGeometry` se arma en (x, y): al acostarla, el `y` de la figura pasa a ser -z.
    const outline = new Shape(polygon.map(({ x, z }) => new Vector2(x, -z)));
    const part = paint(new ShapeGeometry(outline).rotateX(-Math.PI / 2), PALETTE.tile);
    grounds.push({ roomId, start: vertex, count: part.getAttribute('position').count });
    add(part);
  }
  return { geometry: join(parts), faces, grounds, bounds };
}

/** Los muebles, las cajas de mudanza y la decoración: una instancia por mueble, por su caja y por punto. */
function contents(data: HouseData, material: MeshLambertMaterial) {
  const { furniture, slots } = data.plan;
  const shapes = new Map<string, BufferGeometry>();
  const need = (model: string, size: Size) => {
    const key = `${model} ${size.w} ${size.d} ${size.h}`;
    if (!shapes.has(key)) shapes.set(key, shapeFor(model)(size));
    return key;
  };
  const movingBox = need('moving-box', { w: 1, d: 1, h: 1 });
  const pieces = furniture.map((piece) => ({ piece, key: need(piece.model, piece.size) }));
  const items = new Map(
    data.catalog.flatMap((item) =>
      item.kind === 'color' ? [] : [[item.id, { item, key: need(item.model, DECOR_SIZE[item.kind]) }] as const],
    ),
  );
  const points = slots.filter((slot) => slot.kind !== 'color');

  const total = (count: (geometry: BufferGeometry) => number) =>
    [...shapes.values()].reduce((sum, geometry) => sum + count(geometry), 0);
  const batch = new BatchedMesh(
    pieces.length * 2 + points.length,
    total((geometry) => geometry.getAttribute('position').count),
    total((geometry) => geometry.getIndex()!.count),
    material,
  );
  // Toda la casa está siempre a la vista: no vale la pena recortar el lote entero.
  batch.frustumCulled = false;
  const ids = new Map([...shapes].map(([key, geometry]) => [key, batch.addGeometry(geometry)]));
  // El lote ya tiene su copia.
  for (const geometry of shapes.values()) geometry.dispose();

  const instance = (key: string, x: number, y: number, z: number, rotY: number) => {
    const id = batch.addInstance(ids.get(key)!);
    batch.setMatrixAt(id, new Matrix4().compose(new Vector3(x, y, z), turned(rotY), new Vector3(1, 1, 1)));
    batch.setVisibleAt(id, false);
    return id;
  };

  const placed = pieces.map(({ piece: { id, pos, rotY, size, y = 0 }, key }) => {
    const packed = new Vector3(
      Math.min(size.w, MOVING_BOX.w),
      Math.min(size.h, MOVING_BOX.h),
      Math.min(size.d, MOVING_BOX.d),
    );
    const box = instance(movingBox, pos.x, 0, pos.z, rotY);
    batch.setColorAt(box, SEALED_TINT);
    /** La caja de algo colgado o puesto sobre otro mueble va más arriba o más abajo según lo que haya debajo. */
    const stack = (base: number) =>
      batch.setMatrixAt(box, new Matrix4().compose(new Vector3(pos.x, base, pos.z), turned(rotY), packed));
    stack(0);
    return { id, piece: instance(key, pos.x, y, pos.z, rotY), box, stack };
  });
  const decor = points.map((slot) => ({
    slot,
    instance: instance(movingBox, slot.pos.x, slot.y, slot.pos.z, slot.rotY),
  }));

  return {
    batch,
    show(status: HouseStatus, house: HouseState) {
      const bases = boxBases(furniture, status.furniture, MOVING_BOX.h);
      for (const { id, piece, box, stack } of placed) {
        const state = status.furniture[id] ?? 'hidden';
        stack(bases[id]);
        batch.setVisibleAt(piece, state === 'placed');
        batch.setVisibleAt(box, state === 'sealed' || state === 'ready');
        batch.setColorAt(box, state === 'ready' ? READY_TINT : SEALED_TINT);
      }
      for (const { slot, instance: id } of decor) {
        // Lo guardado puede nombrar algo que ya no existe o que quedó en un lugar cerrado: no se muestra.
        const found = status.rooms[slot.roomId] ? items.get(house.placed[slot.id]) : undefined;
        const fits = found?.item.kind === slot.kind;
        if (fits) batch.setGeometryIdAt(id, ids.get(found.key)!);
        batch.setVisibleAt(id, fits);
      }
    },
  };
}

/** Lanza un error si el navegador no da un contexto gráfico, o si lo da ya perdido. */
export function buildScene(canvas: HTMLCanvasElement, data: HouseData, events: SceneEvents = {}): HouseScene {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  const scene = new Scene();
  // El fondo va en la escena: el color de borrado del renderizador se pierde al recuperar el contexto.
  scene.background = new Color(PALETTE.limeShade);

  const sun = new DirectionalLight(PALETTE.sunlight, 2.2);
  sun.position.copy(toward(VIEW.azimuth - SUN.left, SUN.elevation));
  scene.add(sun, new HemisphereLight(PALETTE.skyFill, PALETTE.floorBounce, 1.9));

  // Dos materiales iguales: uno solo obligaría a Three.js a cambiar de programa entre la malla y el lote.
  const materials = [new MeshLambertMaterial({ vertexColors: true }), new MeshLambertMaterial({ vertexColors: true })];
  const { geometry, faces, grounds, bounds } = shell(data);
  const things = contents(data, materials[1]);
  scene.add(new Mesh(geometry, materials[0]), things.batch);

  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 200);
  const tallest = Math.max(0, ...data.plan.walls.map((wall) => wall.height));
  const center = new Vector3((bounds.min.x + bounds.max.x) / 2, tallest / 4, (bounds.min.z + bounds.max.z) / 2);
  /** Desde el centro hacia la cámara. */
  const away = toward(VIEW.azimuth, VIEW.elevation);

  /** Lo más cerca que la cámara ve la casa entera, terrazas incluidas, con un poco de aire alrededor. */
  function fitDistance(aspect: number) {
    const side = new Vector3(0, 1, 0).cross(away).normalize();
    const up = new Vector3().crossVectors(away, side);
    const half = Math.tan(radians(FIELD_OF_VIEW / 2)) * (1 - MARGIN);
    const corner = new Vector3();
    const corners = geometry.getAttribute('position');
    let distance = 0;
    for (let i = 0; i < corners.count; i++) {
      corner.fromBufferAttribute(corners, i).sub(center);
      const spread = Math.max(Math.abs(corner.dot(side)) / aspect, Math.abs(corner.dot(up))) / half;
      distance = Math.max(distance, corner.dot(away) + spread);
    }
    return distance;
  }

  /** Cambia el color de unos tramos de vértices de la casa. */
  function repaint(spans: Span[], colorOf: (roomId: string) => string) {
    const colors = geometry.getAttribute('color');
    for (const { roomId, start, count } of spans) {
      const { r, g, b } = new Color(colorOf(roomId));
      for (let i = start; i < start + count; i++) colors.setXYZ(i, r, g, b);
    }
    if (colors instanceof BufferAttribute) colors.needsUpdate = true;
  }

  let frames = 0;
  let request = 0;
  let sized = false;
  let lost = false;
  let disposed = false;
  let animating = false;

  function draw(at: number) {
    request = 0;
    if (lost) return;
    try {
      renderer.render(scene, camera);
    } catch {
      // Entre que el contexto se pierde y el aviso del lienzo, Three.js puede fallar: ahí manda el aviso.
      if (!renderer.getContext().isContextLost()) events.onError?.();
      return;
    }
    frames++;
    if (animating) invalidate();
    events.onFrame?.(at, animating);
  }
  function invalidate() {
    if (!request && sized && !disposed) request = requestAnimationFrame(draw);
  }

  // `WebGLRenderer` ya pide que el contexto vuelva y rehace su estado; aquí solo falta volver a dibujar.
  const onLost = () => {
    lost = true;
  };
  const onRestored = () => {
    lost = false;
    invalidate();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  return {
    update(status, house) {
      if (disposed) return;
      const colors = new Map(data.catalog.flatMap((item) => (item.kind === 'color' ? [[item.id, item.model]] : [])));
      const rooms = new Map(data.plan.rooms.map((room) => [room.id, room]));
      const walls = new Map<string, string>();
      for (const slot of data.plan.slots) {
        const color = slot.kind === 'color' ? colors.get(house.placed[slot.id]) : undefined;
        if (color && status.rooms[slot.roomId]) walls.set(slot.roomId, color);
      }
      // Un lugar cerrado va de cal y pizarra; abierto, con sus colores de la casa o el que se le haya pintado.
      const plaster = (roomId: string) => (status.rooms[roomId] && rooms.get(roomId)?.wall) || PALETTE.lime;
      repaint(faces, (roomId) => walls.get(roomId) ?? plaster(roomId));
      repaint(grounds, (roomId) => (status.rooms[roomId] ? (rooms.get(roomId)?.floor ?? PALETTE.tile) : PALETTE.slate));
      things.show(status, house);
      invalidate();
    },
    resize(width, height, pixelRatio) {
      if (disposed || width <= 0 || height <= 0) return;
      renderer.setPixelRatio(Math.min(pixelRatio, MAX_PIXEL_RATIO));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      // Lejos lo justo para que la casa quepa, también con la pantalla angosta.
      camera.position.copy(away).multiplyScalar(fitDistance(camera.aspect)).add(center);
      camera.lookAt(center);
      sized = true;
      invalidate();
    },
    invalidate,
    animate(on) {
      animating = on;
      if (on) invalidate();
    },
    stats() {
      const { render, memory } = renderer.info;
      return {
        triangles: render.triangles,
        calls: render.calls,
        frames,
        geometries: memory.geometries,
        textures: memory.textures,
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(request);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      geometry.dispose();
      things.batch.dispose();
      for (const material of materials) material.dispose();
      // Sin `forceContextLoss`: React puede volver a armar la escena sobre el mismo lienzo.
      renderer.dispose();
    },
  };
}
