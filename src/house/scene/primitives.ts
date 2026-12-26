// Las piezas con que se arman las formas: cajas, cilindros y esferas de pocas caras, con color por vértice.
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, SphereGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Los colores de la "Dirección de arte 3D" de DESIGN.md. */
export const PALETTE = {
  lime: '#f5f7f6',
  limeShade: '#dde3e2',
  tile: '#c3cdcb',
  slate: '#5f6d72',
  chestnut: '#b89268',
  walnut: '#7c5c43',
  linen: '#e6e1d8',
  blue: '#3b6c92',
  green: '#3f7a5e',
  pink: '#e7b6ae',
  iron: '#3a4448',
  brass: '#b28a3e',
  leaf: '#4f7a45',
  darkLeaf: '#35573a',
  lemon: '#e0c043',
  pot: '#b35d42',
  ochre: '#d6a04a',
  terracotta: '#b4573f',
  sunlight: '#fff1dc',
  skyFill: '#dbe7ee',
  floorBounce: '#b9ada0',
};

export interface Size {
  w: number;
  d: number;
  h: number;
}
export type Shape = (size: Size) => BufferGeometry;

/** Deja la pieza de un solo color, sin las coordenadas de textura que nadie usa. */
export function paint(geometry: BufferGeometry, color: string): BufferGeometry {
  geometry.deleteAttribute('uv');
  const { r, g, b } = new Color(color);
  const colors = new Float32Array(geometry.getAttribute('position').count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
  return geometry.setAttribute('color', new BufferAttribute(colors, 3));
}

/** Une piezas en una sola geometría y suelta las originales. */
export function join(parts: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}

/** Una caja de `w × h × d`, centrada en (x, z) y apoyada a la altura `y`. */
export const box = (color: string, w: number, h: number, d: number, x = 0, y = 0, z = 0) =>
  paint(new BoxGeometry(w, h, d).translate(x, y + h / 2, z), color);
/** Un cilindro (o cono cortado) parado, apoyado a la altura `y`. */
export const tube = (color: string, top: number, bottom: number, h: number, x = 0, y = 0, z = 0, sides = 8) =>
  paint(new CylinderGeometry(top, bottom, h, sides).translate(x, y + h / 2, z), color);
/** Un disco que mira hacia +z, centrado en (x, y, z). */
export const disc = (color: string, radius: number, depth: number, x: number, y: number, z: number) =>
  paint(new CylinderGeometry(radius, radius, depth, 8).rotateX(Math.PI / 2).translate(x, y, z), color);
/** Un elipsoide de radios (rx, ry, rz), centrado en (x, y, z). */
export const ball = (color: string, rx: number, ry: number, rz: number, x: number, y: number, z: number) =>
  paint(new SphereGeometry(1, 8, 6).scale(rx, ry, rz).translate(x, y, z), color);

export const shape =
  (parts: (size: Size) => BufferGeometry[]): Shape =>
  (size) =>
    join(parts(size));

/** Cuatro patas de alto `height` en las esquinas. */
export const legs = (color: string, { w, d }: Size, height: number) => {
  const t = Math.min(w, d) * 0.1;
  return [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) => box(color, t, height, t, (sx * (w - t)) / 2, 0, (sz * (d - t)) / 2)),
  );
};

/** El radio que cabe en la planta de un mueble. */
export const radius = ({ w, d }: Size) => Math.min(w, d) / 2;
