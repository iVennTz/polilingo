// Las formas de los muebles de la casa real, con las mismas reglas de shapes.ts: caben en su tamaño, centradas en x y
// z, apoyadas en y = 0 y mirando hacia +z. Los muebles que van contra un muro de delante, que se dibuja cortado, se
// ven por atrás: llevan el frente también a la espalda (`twin`) para que se reconozcan.
import { BoxGeometry, BufferGeometry, Quaternion, TorusGeometry, Vector3 } from 'three';
import { ball, box, disc, legs, paint, PALETTE, radius, shape, tube, type Shape, type Size } from './primitives';

/** Los colores de las cosas de la casa que no están en la "Dirección de arte 3D". */
export const HOME = {
  mahogany: '#6b3a2a',
  door: '#a0612f',
  terrace: '#bcb3a4',
  darkWood: '#3f2a22',
  darkPanel: '#5a3c2e',
  honey: '#b07a45',
  cream: '#ece4c9',
  creamShade: '#d3c8a8',
  counter: '#474b50',
  marbleGreen: '#557a6c',
  marbleVein: '#8fae9f',
  marbleGrey: '#8f998f',
  straw: '#c9a25c',
  porcelain: '#e9edea',
  white: '#f8f8f5',
  chrome: '#aab3b7',
  black: '#23262a',
  glass: '#a9c4cf',
  screen: '#1b222b',
  screenOn: '#5d8fc4',
  fabric: '#a7a49d',
  sofa: '#d9d7cf',
  sofaSeat: '#e8e6df',
  burgundy: '#7d2c34',
  teal: '#8ecfc9',
  orange: '#bd6a35',
  cloth: '#f4f1ea',
  runner: '#a8343c',
  red: '#b8322d',
  leafBright: '#5f9b37',
  pine: '#2f5a39',
  wicker: '#b2894f',
  umbrellaBlue: '#2f7f90',
  umbrellaDark: '#33353e',
  floral: '#dcdaea',
  floralDot: '#7f7bb0',
  plush: '#84ab4b',
  bag: '#505866',
  jacket: '#ded9c8',
  curtain: '#71889b',
  curtainDot: '#465a6e',
  pinkStone: '#d6ac9d',
};

type Point = [number, number, number];

/** Una barra de sección `t` de un punto a otro: patas en tijera y brazos de lámpara. */
const bar = (color: string, from: Point, to: Point, t: number) => {
  const start = new Vector3(...from);
  const along = new Vector3(...to).sub(start);
  const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), along.clone().normalize());
  const middle = start.addScaledVector(along, 0.5);
  return paint(
    new BoxGeometry(t, along.length(), t).applyQuaternion(turn).translate(middle.x, middle.y, middle.z),
    color,
  );
};

/** El frente y, girado media vuelta, el mismo frente a la espalda. */
const twin = (front: BufferGeometry[]) => [...front, ...front.map((part) => part.clone().rotateY(Math.PI))];

/** Silla de barrotes: las de la cocina, color crema, y las del comedor, oscuras. */
const spindleChair = (wood: string, seat: string, { w, d, h }: Size) => [
  ...legs(wood, { w, d, h }, h * 0.45),
  ...[-1, 1].map((side) => box(wood, w * 0.06, h * 0.03, d * 0.8, side * w * 0.44, h * 0.14)),
  box(seat, w, h * 0.06, d, 0, h * 0.45),
  ...[-1, 1].map((side) => box(wood, w * 0.09, h * 0.49, d * 0.09, side * w * 0.43, h * 0.51, -d * 0.45)),
  box(wood, w * 0.86, h * 0.09, d * 0.07, 0, h * 0.88, -d * 0.45),
  box(wood, w * 0.78, h * 0.04, d * 0.05, 0, h * 0.62, -d * 0.45),
  ...[-0.22, 0, 0.22].map((x) => box(wood, w * 0.06, h * 0.22, d * 0.04, x * w, h * 0.66, -d * 0.45)),
];

/** Un radiador blanco de columnas. */
const radiator = ({ w, d, h }: Size) => [
  ...Array.from({ length: 7 }, (_, i) => box(HOME.white, w * 0.1, h * 0.92, d * 0.8, w * (-0.45 + i * 0.15), h * 0.06)),
  box(HOME.white, w, h * 0.07, d, 0, h * 0.1),
  box(HOME.white, w, h * 0.07, d, 0, h * 0.86),
  ...[-1, 1].map((side) => box(HOME.chrome, w * 0.05, h * 0.07, d * 0.3, side * w * 0.3)),
];

/** El televisor desde la altura `base` (en fracciones de su alto). */
const television = (screen: string, { w, d, h }: Size, base: number) => [
  box(HOME.black, w, h * (1 - base), d * 0.6, 0, h * base),
  box(screen, w * 0.92, h * (0.9 - base), d * 0.1, 0, h * (base + 0.05), d * 0.34),
];

export const HOME_SHAPES: Record<string, Shape> = {
  // Recibidor
  'slat-panel': shape(({ w, d, h }) => [
    box(HOME.fabric, w * 0.88, h * 0.94, d * 0.3, 0, h * 0.03),
    ...[-1, 1].map((side) => box(HOME.honey, w * 0.1, h, d * 0.9, side * w * 0.45)),
    box(HOME.honey, w * 0.8, h * 0.04, d * 0.9, 0, h * 0.96),
    ...twin([
      ...Array.from({ length: 10 }, (_, i) =>
        box(HOME.honey, w * 0.82, h * 0.03, d * 0.2, 0, h * (0.05 + i * 0.092), d * 0.25),
      ),
      // Los adornos rojos de Navidad colgados de los listones.
      ...[
        [-0.2, 0.82],
        [0.18, 0.68],
        [-0.1, 0.5],
        [0.22, 0.34],
      ].map(([x, y]) => box(HOME.red, w * 0.09, h * 0.035, d * 0.1, x * w, h * y, d * 0.4)),
    ]),
  ]),
  'floor-mirror': shape(({ w, d, h }) => [
    box(HOME.honey, w, h, d * 0.5),
    ...twin([
      box(HOME.glass, w * 0.76, h * 0.9, d * 0.1, 0, h * 0.05, d * 0.28),
      box(PALETTE.lime, w * 0.07, h * 0.5, d * 0.05, -w * 0.2, h * 0.3, d * 0.35),
    ]),
  ]),
  'umbrella-basket': shape((size) => {
    const [r, { w, d, h }] = [radius(size), size];
    const umbrellas: [number, string][] = [
      [-0.3, HOME.umbrellaDark],
      [-0.1, HOME.umbrellaBlue],
      [0.12, HOME.umbrellaDark],
      [0.3, HOME.umbrellaBlue],
    ];
    return [
      box(HOME.wicker, w, h * 0.04, d),
      ...[-1, 1].map((side) => box(HOME.wicker, w, h * 0.36, d * 0.08, 0, h * 0.03, side * d * 0.46)),
      ...[-1, 1].map((side) => box(HOME.wicker, w * 0.06, h * 0.36, d * 0.84, side * w * 0.47, h * 0.03)),
      ...umbrellas.flatMap(([x, color], i) => {
        const z = (i % 2 ? 1 : -1) * d * 0.12;
        return [
          tube(color, r * 0.28, r * 0.12, h * 0.42, x * w, h * 0.04, z),
          tube(PALETTE.iron, r * 0.07, r * 0.07, h * 0.46, x * w, h * 0.46, z),
          box(HOME.darkWood, r * 0.16, h * 0.08, r * 0.16, x * w, h * 0.9, z),
          box(HOME.darkWood, r * 0.16, h * 0.03, r * 0.5, x * w, h * 0.97, z + r * 0.17),
        ];
      }),
    ];
  }),
  'hung-mirror': shape(({ w, d, h }) => [
    box(PALETTE.brass, w, h, d * 0.5, 0, 0, -d * 0.25),
    box(HOME.glass, w * 0.82, h * 0.9, d * 0.1, 0, h * 0.05, d * 0.04),
    box(PALETTE.lime, w * 0.06, h * 0.5, d * 0.04, -w * 0.2, h * 0.3, d * 0.1),
    // El adorno blanco que cuelga de una esquina.
    ball(HOME.porcelain, w * 0.16, h * 0.08, d * 0.3, w * 0.3, h * 0.87, d * 0.2),
    ball(HOME.porcelain, w * 0.11, h * 0.055, d * 0.25, w * 0.3, h * 0.76, d * 0.2),
  ]),
  radiator: shape(radiator),
  'radiator-decorated': shape((size) => {
    const { w, d, h } = size;
    const r = Math.min(w * 0.14, d * 0.45);
    return [
      ...radiator({ w, d, h: h * 0.68 }),
      box(HOME.honey, w, h * 0.04, d, 0, h * 0.68),
      ...[-0.28, 0.2].flatMap((x) => [
        tube(PALETTE.pot, r * 0.55, r * 0.45, h * 0.06, x * w, h * 0.72),
        tube(HOME.pine, 0, r, h * 0.22, x * w, h * 0.78),
      ]),
      ball(HOME.red, w * 0.06, h * 0.05, d * 0.3, -w * 0.04, h * 0.77, 0),
    ];
  }),
  pedestal: shape((size) => {
    const [r, { h }] = [radius(size), size];
    return [
      box(HOME.pinkStone, r * 1.8, h * 0.06, r * 1.8),
      tube(HOME.pinkStone, r * 0.45, r * 0.6, h * 0.7, 0, h * 0.06),
      box(HOME.pinkStone, r * 1.5, h * 0.05, r * 1.5, 0, h * 0.76),
      tube(PALETTE.terracotta, r, r * 0.5, h * 0.11, 0, h * 0.81),
      tube(HOME.creamShade, r * 0.82, r * 0.82, h * 0.02, 0, h * 0.92),
      ball(HOME.darkPanel, r * 0.5, h * 0.03, r * 0.5, 0, h * 0.97, 0),
    ];
  }),
  intercom: shape(({ w, d, h }) => [
    box(HOME.creamShade, w, h, d * 0.4, 0, 0, -d * 0.3),
    box(HOME.cream, w * 0.45, h * 0.78, d * 0.35, -w * 0.15, h * 0.14, d * 0.075),
    box(PALETTE.iron, w * 0.08, h * 0.3, d * 0.08, -w * 0.15, 0, d * 0.1),
    ...[0.35, 0.55, 0.75].map((y) => box(PALETTE.slate, w * 0.2, h * 0.07, d * 0.12, w * 0.22, h * y, -d * 0.05)),
  ]),
  pothos: shape((size) => {
    const [r, { h }] = [radius(size), size];
    const leaves: [number, number, number, number][] = [
      [0.55, 0.22, 0.2, 0.42],
      [-0.52, 0.28, 0.2, 0.46],
      [0.52, 0.34, -0.1, 0.46],
      [0.1, 0.38, 0.55, 0.46],
      [0, 0.44, -0.55, 0.42],
      [-0.48, 0.46, -0.35, 0.44],
      [0.48, 0.52, 0.35, 0.44],
      [-0.1, 0.56, 0.52, 0.42],
      [-0.56, 0.62, 0.1, 0.42],
      [0.52, 0.66, -0.25, 0.42],
      [0.05, 0.71, -0.5, 0.42],
      [-0.35, 0.77, 0.35, 0.42],
      [0.35, 0.81, 0.15, 0.4],
      [-0.2, 0.87, -0.2, 0.38],
      [0.1, 0.94, 0.1, 0.36],
    ];
    return [
      tube(HOME.porcelain, r * 0.62, r * 0.48, h * 0.2),
      tube(PALETTE.walnut, r * 0.1, r * 0.1, h * 0.74, 0, h * 0.18),
      ...leaves.map(([x, y, z, s], i) =>
        ball(i % 3 === 0 ? PALETTE.leaf : HOME.leafBright, s * r, h * 0.045, s * r * 0.75, x * r, y * h, z * r),
      ),
    ];
  }),

  // Cocina
  cooker: shape(({ w, d, h }) => [
    box(HOME.cream, w, h * 0.9, d * 0.92, 0, 0, -d * 0.04),
    box(HOME.counter, w, h * 0.05, d, 0, h * 0.9),
    box(HOME.black, w * 0.86, h * 0.015, d * 0.78, 0, h * 0.95),
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) => {
        const burner = Math.min(w, d) * 0.13;
        return tube(PALETTE.slate, burner, burner, h * 0.01, sx * w * 0.2, h * 0.965, sz * d * 0.19);
      }),
    ),
    box(HOME.black, w * 0.86, h * 0.56, d * 0.02, 0, h * 0.14, d * 0.43),
    box(HOME.chrome, w * 0.74, h * 0.025, d * 0.04, 0, h * 0.74, d * 0.45),
    box(PALETTE.pink, w * 0.44, h * 0.3, d * 0.02, 0, h * 0.46, d * 0.475),
    ...[-0.3, -0.1, 0.1, 0.3].map((x) => disc(HOME.chrome, Math.min(w, h) * 0.03, d * 0.03, x * w, h * 0.83, d * 0.44)),
  ]),
  'kitchen-run': shape(({ w, d, h }) => {
    const top = h * 0.667;
    const free = h - top;
    const jar = Math.min(w * 0.035, d * 0.12);
    return [
      box(HOME.darkWood, w * 0.98, h * 0.05, d * 0.8, 0, 0, -d * 0.1),
      box(HOME.cream, w, h * 0.59, d * 0.9, 0, h * 0.05, -d * 0.05),
      box(HOME.counter, w, h * 0.027, d, 0, h * 0.64),
      // La cajonera y las puertas.
      ...[0, 1, 2, 3].flatMap((i) => [
        box(HOME.creamShade, w * 0.18, h * 0.11, d * 0.02, -w * 0.39, h * (0.09 + i * 0.135), d * 0.41),
        box(PALETTE.brass, w * 0.03, h * 0.012, d * 0.02, -w * 0.39, h * (0.14 + i * 0.135), d * 0.43),
      ]),
      ...[-0.18, 0.04, 0.27, 0.42].map((x) =>
        box(HOME.creamShade, w * 0.14, h * 0.46, d * 0.02, x * w, h * 0.11, d * 0.41),
      ),
      box(HOME.red, w * 0.045, h * 0.09, d * 0.02, -w * 0.07, h * 0.36, d * 0.44),
      // Sobre el mesón, de izquierda a derecha: especiero, juguera, hervidor, freidora, microondas y plátanos.
      box(HOME.honey, w * 0.16, free * 0.55, d * 0.14, -w * 0.33, top, -d * 0.36),
      ...[-0.38, -0.35, -0.32, -0.29].map((x) =>
        box(PALETTE.terracotta, w * 0.018, free * 0.14, d * 0.08, x * w, top + free * 0.55, -d * 0.36),
      ),
      box(HOME.white, w * 0.06, free * 0.2, d * 0.18, -w * 0.2, top),
      tube(HOME.glass, jar, jar * 0.8, free * 0.45, -w * 0.2, top + free * 0.2),
      tube(HOME.white, jar * 0.8, jar, free * 0.48, -w * 0.11, top),
      box(HOME.black, w * 0.13, free * 0.62, d * 0.45, w * 0.02, top),
      box(PALETTE.slate, w * 0.07, free * 0.1, d * 0.02, w * 0.02, top + free * 0.36, d * 0.235),
      box(HOME.white, w * 0.24, free * 0.34, d * 0.6, w * 0.24, top),
      box(HOME.black, w * 0.2, free * 0.2, d * 0.02, w * 0.24, top + free * 0.07, d * 0.3),
      box(HOME.porcelain, w * 0.22, free * 0.5, d * 0.55, w * 0.24, top + free * 0.34),
      box(HOME.black, w * 0.14, free * 0.34, d * 0.02, w * 0.215, top + free * 0.42, d * 0.285),
      ball(PALETTE.lemon, w * 0.045, free * 0.16, d * 0.1, w * 0.41, top + free * 0.45, 0),
      box(HOME.pine, w * 0.07, free * 0.3, d * 0.2, w * 0.41, top),
    ];
  }),
  'wall-cabinets': shape(({ w, d, h }) => {
    const k = h * 0.8;
    const bottle = Math.min(w * 0.022, d * 0.2);
    const arch = Math.min(w * 0.07, k * 0.1);
    const pot = Math.min(w * 0.035, d * 0.3);
    return [
      // La campana sobre el horno: más corta que las puertas.
      box(HOME.cream, w * 0.23, k * 0.62, d * 0.9, -w * 0.385, k * 0.38, -d * 0.05),
      box(HOME.creamShade, w * 0.23, k * 0.18, d, -w * 0.385, k * 0.2),
      box(HOME.cream, w * 0.66, k, d * 0.9, w * 0.06, 0, -d * 0.05),
      box(HOME.creamShade, w * 0.18, k * 0.84, d * 0.03, -w * 0.16, k * 0.08, d * 0.415),
      // La puerta de vidrio con arco.
      box(PALETTE.iron, w * 0.15, k * 0.68, d * 0.03, w * 0.06, k * 0.12, d * 0.415),
      disc(PALETTE.iron, arch, d * 0.03, w * 0.06, k * 0.8, d * 0.415),
      box(HOME.cream, w * 0.01, k * 0.72, d * 0.02, w * 0.06, k * 0.12, d * 0.44),
      ...[0.34, 0.56].map((y) => box(HOME.cream, w * 0.15, k * 0.02, d * 0.02, w * 0.06, k * y, d * 0.44)),
      box(HOME.creamShade, w * 0.18, k * 0.84, d * 0.03, w * 0.28, k * 0.08, d * 0.415),
      ...[-0.08, 0.2].map((x) => box(PALETTE.brass, w * 0.012, k * 0.1, d * 0.02, x * w, k * 0.3, d * 0.44)),
      // La repisa abierta con botellas.
      ...[0, 0.32, 0.64, 0.97].map((y) =>
        box(HOME.creamShade, w * 0.11, k * 0.03, d * 0.9, w * 0.445, k * y, -d * 0.05),
      ),
      box(HOME.cream, w * 0.016, k, d * 0.9, w * 0.492, 0, -d * 0.05),
      ...[0.03, 0.35, 0.67].map((y, i) =>
        tube(i === 1 ? HOME.burgundy : HOME.pine, bottle * 0.5, bottle, k * 0.25, w * 0.44, k * y, 0),
      ),
      // Las plantas de arriba.
      ...[-0.3, -0.06, 0.18].flatMap((x, i) => [
        tube(PALETTE.pot, pot, pot * 0.8, h * 0.07, x * w, k),
        ball(i === 1 ? PALETTE.darkLeaf : PALETTE.leaf, pot * 1.5, h * 0.065, d * 0.35, x * w, h * 0.93, 0),
      ]),
    ];
  }),
  'wall-tv': shape((size) => television(HOME.screen, size, 0)),
  'wall-tv-on': shape((size) => {
    const { w, d, h } = size;
    return [
      box(HOME.black, w * 0.32, h * 0.03, d),
      box(HOME.black, w * 0.07, h * 0.1, d * 0.3, 0, h * 0.02),
      box(HOME.black, w, h * 0.9, d * 0.6, 0, h * 0.1),
      ...twin([
        box(HOME.screenOn, w * 0.92, h * 0.8, d * 0.08, 0, h * 0.15, d * 0.33),
        box(PALETTE.linen, w * 0.16, h * 0.42, d * 0.06, -w * 0.2, h * 0.2, d * 0.39),
        box(PALETTE.terracotta, w * 0.24, h * 0.52, d * 0.06, w * 0.22, h * 0.3, d * 0.39),
      ]),
    ];
  }),
  'fridge-calendar': shape(({ w, d, h }) => [
    box(HOME.porcelain, w, h, d * 0.86),
    ...twin([
      box(HOME.white, w * 0.96, h * 0.62, d * 0.05, 0, h * 0.02, d * 0.45),
      box(HOME.white, w * 0.96, h * 0.32, d * 0.05, 0, h * 0.66, d * 0.45),
      box(PALETTE.iron, w * 0.05, h * 0.2, d * 0.02, -w * 0.38, h * 0.38, d * 0.485),
      box(PALETTE.iron, w * 0.05, h * 0.12, d * 0.02, -w * 0.38, h * 0.7, d * 0.485),
      // El calendario colgado en la puerta.
      box(PALETTE.lime, w * 0.36, h * 0.2, d * 0.01, w * 0.14, h * 0.68, d * 0.48),
      box(HOME.runner, w * 0.36, h * 0.04, d * 0.015, w * 0.14, h * 0.86, d * 0.482),
      box(HOME.leafBright, w * 0.1, h * 0.05, d * 0.02, w * 0.12, h * 0.9, d * 0.485),
    ]),
  ]),
  'washer-counter': shape(({ w, d, h }) => [
    box(HOME.white, w * 0.94, h * 0.93, d * 0.86),
    box(HOME.marbleGrey, w, h * 0.07, d, 0, h * 0.93),
    ...twin([
      box(PALETTE.slate, w * 0.8, h * 0.1, d * 0.02, 0, h * 0.76, d * 0.44),
      disc(HOME.chrome, Math.min(w, h) * 0.28, d * 0.03, 0, h * 0.42, d * 0.44),
      disc(HOME.screen, Math.min(w, h) * 0.2, d * 0.02, 0, h * 0.42, d * 0.46),
    ]),
  ]),
  'sink-counter': shape(({ w, d, h }) => [
    box(HOME.cream, w * 0.96, h * 0.735, d * 0.88),
    box(HOME.marbleGrey, w, h * 0.048, d, 0, h * 0.735),
    box(HOME.chrome, w * 0.5, h * 0.012, d * 0.6, -w * 0.12, h * 0.783),
    box(PALETTE.slate, w * 0.4, h * 0.004, d * 0.46, -w * 0.12, h * 0.795),
    box(HOME.chrome, w * 0.045, h * 0.17, d * 0.06, -w * 0.12, h * 0.783, -d * 0.36),
    box(HOME.chrome, w * 0.045, h * 0.025, d * 0.26, -w * 0.12, h * 0.953, -d * 0.25),
    ...twin([
      ...[-1, 1].map((side) => box(HOME.creamShade, w * 0.4, h * 0.55, d * 0.02, side * w * 0.23, h * 0.08, d * 0.45)),
      box(HOME.orange, w * 0.18, h * 0.24, d * 0.02, w * 0.22, h * 0.48, d * 0.47),
    ]),
  ]),
  'marble-table': shape(({ w, d, h }) => {
    const top = h * 0.844;
    return [
      ...legs(HOME.cream, { w: w * 0.96, d: d * 0.92, h }, top - h * 0.07),
      box(HOME.cream, w * 0.92, h * 0.09, d * 0.86, 0, top - h * 0.16),
      box(HOME.marbleGreen, w, h * 0.07, d, 0, top - h * 0.07),
      box(HOME.marbleVein, w * 0.5, h * 0.004, d * 0.03, -w * 0.14, top, -d * 0.2),
      box(HOME.marbleVein, w * 0.02, h * 0.004, d * 0.6, -w * 0.02, top, d * 0.05),
      box(HOME.marbleVein, w * 0.3, h * 0.004, d * 0.03, -w * 0.25, top, d * 0.24),
      // Lo que se va quedando en la punta.
      box(PALETTE.lemon, w * 0.13, h * 0.035, d * 0.22, w * 0.25, top, -d * 0.18),
      box(HOME.pine, w * 0.09, h * 0.14, d * 0.2, w * 0.4, top, d * 0.15),
      box(HOME.burgundy, w * 0.08, h * 0.09, d * 0.18, w * 0.37, top, -d * 0.24),
    ];
  }),
  'kitchen-chair': shape((size) => spindleChair(HOME.cream, HOME.straw, size)),

  // Living
  'white-sofa': shape(({ w, d, h }) => {
    const stitches: [number, number, string][] = [
      [-0.3, 0.66, PALETTE.terracotta],
      [-0.25, 0.74, PALETTE.blue],
      [-0.19, 0.66, PALETTE.ochre],
      [-0.2, 0.78, PALETTE.green],
    ];
    return [
      ...legs(HOME.darkWood, { w: w * 0.96, d: d * 0.92, h }, h * 0.06),
      box(HOME.sofa, w, h * 0.4, d, 0, h * 0.06),
      box(HOME.sofa, w * 0.9, h * 0.5, d * 0.24, 0, h * 0.46, -d * 0.38),
      ...[-1, 1].map((side) => box(HOME.sofa, w * 0.11, h * 0.26, d * 0.96, side * w * 0.445, h * 0.46, d * 0.02)),
      ...[-1, 1].map((side) => box(HOME.sofaSeat, w * 0.38, h * 0.14, d * 0.7, side * w * 0.195, h * 0.46, d * 0.1)),
      ...[-1, 1].map((side) => box(HOME.sofaSeat, w * 0.37, h * 0.28, d * 0.14, side * w * 0.195, h * 0.6, -d * 0.2)),
      // El cojín estampado.
      box(HOME.cream, w * 0.24, h * 0.28, d * 0.12, -w * 0.245, h * 0.6, -d * 0.09),
      ...stitches.map(([x, y, color]) => box(color, w * 0.05, h * 0.07, d * 0.012, x * w, h * y, -d * 0.025)),
    ];
  }),
  torchiere: shape((size) => {
    const [r, { h }] = [radius(size), size];
    return [
      tube(PALETTE.iron, r * 0.7, r * 0.8, h * 0.03),
      tube(PALETTE.iron, r * 0.08, r * 0.08, h * 0.9, 0, h * 0.03),
      tube(PALETTE.brass, r, r * 0.3, h * 0.06, 0, h * 0.93),
      tube(PALETTE.sunlight, r * 0.75, r * 0.75, h * 0.01, 0, h * 0.99),
    ];
  }),
  'wall-unit': shape(({ w, d, h }) => {
    const jar = Math.min(w * 0.025, d * 0.1);
    const columns = [-0.36, -0.12, 0.12, 0.36];
    const spines = [PALETTE.blue, PALETTE.terracotta, PALETTE.linen, PALETTE.green];
    const front = [
      ...columns.flatMap((x) => [
        box(HOME.darkPanel, w * 0.21, h * 0.22, d * 0.03, x * w, h * 0.04, d * 0.45),
        box(HOME.darkPanel, w * 0.21, h * 0.09, d * 0.03, x * w, h * 0.29, d * 0.45),
        box(PALETTE.brass, w * 0.05, h * 0.012, d * 0.02, x * w, h * 0.33, d * 0.475),
      ]),
      tube(HOME.pine, jar * 0.6, jar, h * 0.12, -w * 0.3, h * 0.44, d * 0.3),
      tube(HOME.porcelain, jar * 1.4, jar * 1.1, h * 0.06, w * 0.05, h * 0.44, d * 0.3),
      tube(HOME.runner, jar * 0.7, jar * 0.9, h * 0.1, w * 0.3, h * 0.44, d * 0.3),
      // Arriba: dos puertas lisas a los lados y dos con rejilla al medio.
      ...[-0.36, 0.36].map((x) => box(HOME.darkPanel, w * 0.21, h * 0.2, d * 0.03, x * w, h * 0.62, d * 0.3)),
      ...[-0.12, 0.12].flatMap((x) => [
        box(HOME.screen, w * 0.2, h * 0.2, d * 0.02, x * w, h * 0.62, d * 0.295),
        ...[-0.05, 0, 0.05].map((o) =>
          box(PALETTE.brass, w * 0.007, h * 0.2, d * 0.012, (x + o) * w, h * 0.62, d * 0.31),
        ),
        box(PALETTE.brass, w * 0.2, h * 0.008, d * 0.012, x * w, h * 0.72, d * 0.311),
      ]),
      // Los libros.
      ...Array.from({ length: 7 }, (_, i) =>
        box(
          spines[i % 4],
          w * 0.025,
          h * (0.08 + (i % 3) * 0.01),
          d * 0.12,
          w * (0.16 + i * 0.035),
          h * 0.855,
          d * 0.2,
        ),
      ),
      ball(PALETTE.brass, w * 0.025, h * 0.035, d * 0.1, -w * 0.3, h * 0.89, d * 0.2),
      ball(HOME.porcelain, w * 0.035, h * 0.03, d * 0.1, -w * 0.12, h * 0.885, d * 0.2),
    ];
    return [
      box(HOME.darkWood, w * 0.98, h * 0.415, d * 0.9),
      box(HOME.darkPanel, w, h * 0.025, d, 0, h * 0.415),
      box(HOME.darkWood, w * 0.96, h * 0.18, d * 0.12, 0, h * 0.44),
      box(HOME.darkWood, w * 0.96, h * 0.22, d * 0.6, 0, h * 0.61),
      box(HOME.darkPanel, w * 0.98, h * 0.025, d * 0.74, 0, h * 0.83),
      box(HOME.darkWood, w * 0.96, h * 0.115, d * 0.12, 0, h * 0.855),
      box(HOME.darkPanel, w, h * 0.03, d * 0.62, 0, h * 0.97),
      ...[-1, 1].map((side) => box(HOME.darkWood, w * 0.025, h * 0.97, d * 0.72, side * w * 0.4875)),
      ...twin(front),
    ];
  }),
  'round-table': shape((size) => {
    const [r, { h }] = [radius(size), size];
    return [
      tube(HOME.darkWood, r * 0.5, r * 0.62, h * 0.05),
      tube(HOME.darkWood, r * 0.14, r * 0.14, h * 0.62, 0, h * 0.05),
      tube(HOME.cloth, r * 0.97, r, h * 0.22, 0, h * 0.61, 0, 16),
      tube(HOME.cloth, r * 0.97, r * 0.97, h * 0.035, 0, h * 0.83, 0, 16),
      box(HOME.runner, r * 0.7, h * 0.006, r * 1.8, 0, h * 0.865),
      box(HOME.runner, r * 1.6, h * 0.007, r * 0.55, 0, h * 0.865),
      // Los platos con fruta, un vaso y un mantelito.
      tube(HOME.porcelain, r * 0.26, r * 0.22, h * 0.015, r * 0.38, h * 0.872, r * 0.1),
      ball(PALETTE.lemon, r * 0.08, h * 0.03, r * 0.08, r * 0.33, h * 0.91, r * 0.07),
      ball(HOME.red, r * 0.08, h * 0.03, r * 0.08, r * 0.46, h * 0.91, r * 0.15),
      tube(HOME.porcelain, r * 0.2, r * 0.16, h * 0.015, -r * 0.35, h * 0.872, -r * 0.3),
      tube(HOME.glass, r * 0.07, r * 0.05, h * 0.1, -r * 0.02, h * 0.872, -r * 0.45),
      box(PALETTE.ochre, r * 0.36, h * 0.012, r * 0.3, -r * 0.3, h * 0.872, r * 0.4),
    ];
  }),
  'dark-chair': shape((size) => spindleChair(HOME.darkPanel, HOME.darkWood, size)),
  'dark-chair-cover': shape((size) => [
    ...spindleChair(HOME.darkPanel, HOME.darkWood, size),
    box(HOME.orange, size.w * 0.96, size.h * 0.34, size.d * 0.13, 0, size.h * 0.65, -size.d * 0.43),
  ]),
  'leafy-plant': shape((size) => {
    const [r, { h }] = [radius(size), size];
    const leaves: [number, number, number, number][] = [
      [0, 0.86, 0, 0.55],
      [0.42, 0.68, 0.1, 0.52],
      [-0.45, 0.74, -0.12, 0.5],
      [0.1, 0.55, -0.45, 0.5],
      [-0.15, 0.48, 0.45, 0.5],
      [0.3, 0.9, -0.2, 0.38],
      [-0.4, 0.58, 0.2, 0.45],
    ];
    return [
      tube(HOME.porcelain, r * 0.6, r * 0.45, h * 0.22),
      tube(PALETTE.walnut, r * 0.08, r * 0.1, h * 0.55, 0, h * 0.2),
      ...leaves.map(([x, y, z, s], i) =>
        ball(i % 2 ? PALETTE.darkLeaf : PALETTE.leaf, s * r, h * 0.065, s * r, x * r, y * h, z * r),
      ),
    ];
  }),
  'christmas-tree': shape((size) => {
    const [r, { h }] = [radius(size), size];
    const colors = [PALETTE.lemon, HOME.red, HOME.screenOn];
    const lights: Point[] = [
      [0.27, 0.3, 0.73],
      [0.5, 0.3, -0.6],
      [-0.78, 0.3, -0.14],
      [0.6, 0.52, 0.11],
      [-0.21, 0.52, -0.57],
      [-0.4, 0.52, 0.47],
      [0, 0.74, 0.38],
      [0.33, 0.74, -0.2],
    ];
    return [
      tube(HOME.runner, r * 0.42, r * 0.32, h * 0.14),
      tube(PALETTE.walnut, r * 0.12, r * 0.12, h * 0.08, 0, h * 0.14),
      tube(HOME.pine, r * 0.35, r, h * 0.3, 0, h * 0.2),
      tube(HOME.pine, r * 0.24, r * 0.78, h * 0.27, 0, h * 0.43),
      tube(HOME.pine, 0, r * 0.56, h * 0.27, 0, h * 0.65),
      ...lights.map(([x, y, z], i) => ball(colors[i % 3], r * 0.1, h * 0.028, r * 0.1, x * r, y * h, z * r)),
      ball(PALETTE.lemon, r * 0.18, h * 0.045, r * 0.18, 0, h * 0.95, 0),
    ];
  }),
  chandelier: shape((size) => {
    const [r, { h }] = [radius(size), size];
    const arms: [number, number][] = [
      [0, 0.66],
      [-0.57, -0.33],
      [0.57, -0.33],
    ];
    return [
      tube(PALETTE.brass, r * 0.04, r * 0.04, h * 0.5, 0, h * 0.48),
      tube(PALETTE.brass, r * 0.2, r * 0.2, h * 0.03, 0, h * 0.97),
      ball(PALETTE.brass, r * 0.16, h * 0.09, r * 0.16, 0, h * 0.45, 0),
      ...arms.flatMap(([x, z]) => [
        bar(PALETTE.brass, [0, h * 0.45, 0], [x * r, h * 0.3, z * r], r * 0.06),
        tube(PALETTE.brass, r * 0.05, r * 0.05, h * 0.14, x * r, h * 0.2, z * r),
        tube(HOME.creamShade, r * 0.16, r * 0.32, h * 0.16, x * r, h * 0.2, z * r),
        tube(PALETTE.sunlight, r * 0.11, r * 0.11, h * 0.2, x * r, 0, z * r),
      ]),
    ];
  }),
  barometer: shape(({ w, d, h }) => {
    const big = Math.min(w * 0.45, h * 0.18);
    const small = Math.min(w * 0.3, h * 0.08);
    return [
      disc(HOME.darkPanel, big, d, 0, big, 0),
      disc(HOME.cream, big * 0.7, d * 0.2, 0, big, d * 0.4),
      box(HOME.darkPanel, w * 0.3, h * 0.6, d, 0, h * 0.28),
      box(HOME.chrome, w * 0.07, h * 0.32, d * 0.1, 0, h * 0.44, d * 0.45),
      disc(HOME.darkPanel, small, d, 0, h * 0.86, 0),
      disc(HOME.cream, small * 0.7, d * 0.2, 0, h * 0.86, d * 0.4),
      box(HOME.darkPanel, w * 0.46, h * 0.05, d, 0, h * 0.95),
    ];
  }),

  // Baño
  'high-tank-toilet': shape((size) => {
    const [r, { w, d, h }] = [radius(size), size];
    return [
      tube(HOME.porcelain, r * 0.5, r * 0.62, h * 0.1, 0, 0, d * 0.1),
      ball(HOME.porcelain, w * 0.42, h * 0.07, d * 0.32, 0, h * 0.15, d * 0.14),
      box(HOME.white, w * 0.8, h * 0.012, d * 0.6, 0, h * 0.215, d * 0.14),
      // El tubo y la cadena del estanque colgado arriba.
      box(HOME.porcelain, w * 0.14, h * 0.6, d * 0.1, 0, h * 0.17, -d * 0.38),
      box(HOME.porcelain, w * 0.14, h * 0.05, d * 0.3, 0, h * 0.16, -d * 0.24),
      box(HOME.porcelain, w * 0.92, h * 0.18, d * 0.3, 0, h * 0.76, -d * 0.35),
      box(HOME.white, w, h * 0.015, d * 0.32, 0, h * 0.94, -d * 0.34),
      box(PALETTE.brass, w * 0.025, h * 0.34, d * 0.02, w * 0.36, h * 0.43, -d * 0.2),
      tube(PALETTE.brass, r * 0.08, r * 0.08, h * 0.05, w * 0.36, h * 0.38, -d * 0.2),
      tube(HOME.glass, r * 0.1, r * 0.1, h * 0.045, -w * 0.2, h * 0.955, -d * 0.35),
      tube(HOME.darkWood, r * 0.14, r * 0.14, h * 0.03, w * 0.15, h * 0.955, -d * 0.35),
    ];
  }),
  bidet: shape((size) => {
    const [r, { w, d, h }] = [radius(size), size];
    return [
      tube(HOME.porcelain, r * 0.6, r * 0.72, h * 0.5),
      ball(HOME.porcelain, w * 0.5, h * 0.22, d * 0.46, 0, h * 0.62, d * 0.02),
      ball(PALETTE.limeShade, w * 0.34, h * 0.03, d * 0.3, 0, h * 0.83, d * 0.05),
      box(HOME.chrome, w * 0.09, h * 0.14, d * 0.07, 0, h * 0.82, -d * 0.36),
      box(HOME.chrome, w * 0.3, h * 0.035, d * 0.06, 0, h * 0.95, -d * 0.36),
    ];
  }),
  'mirror-cabinet': shape(({ w, d, h }) => [
    box(HOME.white, w, h, d * 0.7, 0, 0, -d * 0.15),
    box(HOME.glass, w * 0.74, h * 0.78, d * 0.1, 0, h * 0.11, d * 0.25),
    box(PALETTE.lime, w * 0.05, h * 0.5, d * 0.04, -w * 0.2, h * 0.25, d * 0.31),
    box(HOME.chrome, w * 0.04, h * 0.08, d * 0.12, w * 0.43, h * 0.46, d * 0.26),
  ]),
  'sink-mirror': shape((size) => {
    const [r, { w, d, h }] = [radius(size), size];
    return [
      tube(HOME.porcelain, r * 0.34, r * 0.45, h * 0.52),
      box(HOME.porcelain, w, h * 0.1, d * 0.96, 0, h * 0.52, d * 0.02),
      box(PALETTE.limeShade, w * 0.7, h * 0.008, d * 0.62, 0, h * 0.62, d * 0.1),
      box(HOME.chrome, w * 0.05, h * 0.06, d * 0.07, 0, h * 0.62, -d * 0.32),
      box(HOME.chrome, w * 0.045, h * 0.012, d * 0.2, 0, h * 0.68, -d * 0.24),
      // La repisa de vidrio y el espejo.
      box(HOME.glass, w * 0.9, h * 0.01, d * 0.22, 0, h * 0.72, -d * 0.38),
      tube(HOME.teal, r * 0.12, r * 0.12, h * 0.06, -w * 0.25, h * 0.73, -d * 0.38),
      tube(PALETTE.pink, r * 0.1, r * 0.1, h * 0.05, -w * 0.08, h * 0.73, -d * 0.38),
      box(HOME.cream, w * 0.8, h * 0.21, d * 0.07, 0, h * 0.79, -d * 0.465),
      box(HOME.glass, w * 0.68, h * 0.17, d * 0.02, 0, h * 0.81, -d * 0.425),
    ];
  }),
  'curtain-shower': shape((size) => {
    const [r, { w, d, h }] = [radius(size), size];
    return [
      box(HOME.porcelain, w, h * 0.24, d * 0.96, 0, 0, -d * 0.02),
      box(PALETTE.limeShade, w * 0.9, h * 0.006, d * 0.76, 0, h * 0.24, -d * 0.02),
      box(HOME.chrome, w, h * 0.012, d * 0.03, 0, h * 0.955, d * 0.44),
      ...[-1, 1].map((side) => box(HOME.chrome, w * 0.012, h * 0.72, d * 0.03, side * w * 0.494, h * 0.24, d * 0.44)),
      // La cortina recogida en un extremo.
      ...Array.from({ length: 7 }, (_, i) =>
        box(
          i % 2 ? HOME.curtainDot : HOME.curtain,
          w * 0.042,
          h * 0.86,
          d * (0.06 + (i % 2) * 0.04),
          w * (-0.46 + i * 0.042),
          h * 0.09,
          d * 0.44,
        ),
      ),
      box(HOME.chrome, w * 0.015, h * 0.56, d * 0.03, w * 0.3, h * 0.38, -d * 0.46),
      box(HOME.chrome, w * 0.015, h * 0.012, d * 0.2, w * 0.3, h * 0.94, -d * 0.37),
      tube(HOME.chrome, r * 0.12, r * 0.2, h * 0.02, w * 0.3, h * 0.92, -d * 0.28),
    ];
  }),
  'folding-table': shape(({ w, d, h }) => {
    const t = Math.min(w, d, h) * 0.06;
    const bin = Math.min(w * 0.14, d / 2);
    const jar = Math.min(w, d) * 0.07;
    return [
      ...[-1, 1].flatMap((side) => [
        bar(HOME.honey, [-w * 0.1, t, side * d * 0.4], [w * 0.42, h * 0.6, side * d * 0.4], t),
        bar(HOME.honey, [w * 0.42, t, side * d * 0.4], [-w * 0.1, h * 0.6, side * d * 0.4], t),
      ]),
      box(HOME.honey, w * 0.66, h * 0.045, d, w * 0.17, h * 0.6),
      box(PALETTE.walnut, w * 0.46, h * 0.07, d * 0.6, w * 0.18, h * 0.645, -d * 0.1),
      box(PALETTE.walnut, w * 0.42, h * 0.27, d * 0.07, w * 0.18, h * 0.715, -d * 0.38),
      tube(HOME.porcelain, jar, jar, h * 0.1, w * 0.02, h * 0.715, -d * 0.1),
      tube(HOME.porcelain, jar * 0.8, jar * 0.8, h * 0.13, w * 0.33, h * 0.715, -d * 0.1),
      box(HOME.white, w * 0.18, h * 0.06, d * 0.3, w * 0.18, h * 0.645, d * 0.32),
      tube(HOME.chrome, bin * 0.9, bin * 0.8, h * 0.36, -w * 0.36),
      tube(PALETTE.iron, bin * 0.7, bin * 0.9, h * 0.04, -w * 0.36, h * 0.36),
    ];
  }),

  // Dormitorio
  'drawer-bed': shape(({ w, d, h }) => {
    const flowers: [number, number, string][] = [
      [-0.28, -0.18, HOME.floralDot],
      [0.2, -0.1, PALETTE.blue],
      [-0.08, 0.02, PALETTE.pink],
      [0.3, 0.12, HOME.floralDot],
      [-0.3, 0.17, PALETTE.blue],
      [0.05, 0.24, HOME.floralDot],
      [-0.15, 0.35, PALETTE.pink],
      [0.25, 0.38, PALETTE.blue],
    ];
    return [
      box(HOME.darkWood, w * 0.96, h * 0.44, d * 0.95, 0, h * 0.02, d * 0.02),
      // Los cajones de la base, a los dos lados.
      ...[-1, 1].flatMap((side) =>
        [-0.29, 0.02, 0.33].flatMap((z) => [
          box(HOME.darkPanel, w * 0.016, h * 0.3, d * 0.27, side * w * 0.487, h * 0.09, z * d),
          box(PALETTE.brass, w * 0.012, h * 0.04, d * 0.06, side * w * 0.494, h * 0.22, z * d),
        ]),
      ),
      box(HOME.floral, w * 0.98, h * 0.23, d * 0.93, 0, h * 0.46, d * 0.035),
      ...flowers.map(([x, z, color]) => box(color, w * 0.13, h * 0.008, d * 0.06, x * w, h * 0.69, z * d)),
      // Cama de dos plazas: dos almohadas y el peluche verde sobre una.
      ...[-0.23, 0.23].map((x) => box(HOME.white, w * 0.4, h * 0.1, d * 0.17, x * w, h * 0.69, -d * 0.34)),
      ball(HOME.plush, w * 0.1, h * 0.09, d * 0.075, w * 0.23, h * 0.84, -d * 0.29),
      ball(HOME.plush, w * 0.065, h * 0.07, d * 0.045, w * 0.23, h * 0.93, -d * 0.27),
      box(HOME.darkWood, w, h, d * 0.035, 0, 0, -d * 0.4825),
    ];
  }),
  pouf: shape((size) => {
    const [r, { h }] = [radius(size), size];
    return [
      tube(HOME.fabric, r, r * 0.9, h * 0.8, 0, 0, 0, 12),
      tube(HOME.sofa, r * 0.82, r, h * 0.2, 0, h * 0.8, 0, 12),
    ];
  }),
  'dark-wardrobe': shape(({ w, d, h }) => [
    // El mueble angosto con un aparato encima, y a su lado el ropero.
    box(HOME.darkWood, w * 0.23, h * 0.56, d * 0.76, -w * 0.385, 0, -d * 0.12),
    box(HOME.screen, w * 0.17, h * 0.17, d * 0.02, -w * 0.385, h * 0.33, d * 0.27),
    disc(HOME.screen, Math.min(w * 0.06, h * 0.05), d * 0.02, -w * 0.385, h * 0.15, d * 0.27),
    box(HOME.creamShade, w * 0.17, h * 0.1, d * 0.4, -w * 0.385, h * 0.56, -d * 0.05),
    box(HOME.glass, w * 0.12, h * 0.07, d * 0.02, -w * 0.385, h * 0.575, d * 0.155),
    box(HOME.darkWood, w * 0.74, h * 0.97, d * 0.92, w * 0.13, 0, -d * 0.04),
    box(HOME.darkPanel, w * 0.76, h * 0.03, d, w * 0.12, h * 0.97),
    ...[-0.05, 0.31].flatMap((x) => [
      box(HOME.darkPanel, w * 0.32, h * 0.86, d * 0.03, x * w, h * 0.06, d * 0.43),
      box(HOME.darkWood, w * 0.22, h * 0.34, d * 0.012, x * w, h * 0.12, d * 0.45),
      box(HOME.darkWood, w * 0.22, h * 0.34, d * 0.012, x * w, h * 0.52, d * 0.45),
    ]),
    ...[0.085, 0.175].map((x) => box(PALETTE.brass, w * 0.018, h * 0.05, d * 0.03, x * w, h * 0.48, d * 0.465)),
  ]),
  'tv-cabinet': shape(({ w, d, h }) => [
    box(HOME.darkWood, w * 0.96, h * 0.94, d * 0.9, 0, 0, -d * 0.05),
    box(HOME.darkPanel, w, h * 0.06, d, 0, h * 0.94),
    ...[-0.24, 0.24].flatMap((x) => [
      box(HOME.darkPanel, w * 0.42, h * 0.7, d * 0.03, x * w, h * 0.1, d * 0.415),
      box(PALETTE.brass, w * 0.025, h * 0.1, d * 0.02, x * w * 0.35, h * 0.42, d * 0.44),
    ]),
    // La bota roja de Navidad.
    box(HOME.red, w * 0.1, h * 0.4, d * 0.03, w * 0.32, h * 0.36, d * 0.455),
    box(HOME.red, w * 0.15, h * 0.14, d * 0.03, w * 0.35, h * 0.36, d * 0.458),
    box(HOME.white, w * 0.12, h * 0.09, d * 0.04, w * 0.32, h * 0.74, d * 0.46),
  ]),
  'ship-wheel': shape(({ w, d, h }) => {
    const spokes = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);
    return [
      paint(new TorusGeometry(0.33, 0.05, 5, 16), HOME.darkPanel)
        .scale(w, h, d * 9)
        .translate(0, h / 2, 0),
      ...spokes.flatMap((angle) => [
        paint(new BoxGeometry(0.44, 0.045, 1).translate(0.22, 0, 0).rotateZ(angle), HOME.darkPanel)
          .scale(w, h, d * 0.6)
          .translate(0, h / 2, 0),
        ball(
          HOME.honey,
          w * 0.05,
          h * 0.05,
          d * 0.4,
          Math.cos(angle) * w * 0.45,
          h / 2 + Math.sin(angle) * h * 0.45,
          0,
        ),
      ]),
      disc(PALETTE.brass, Math.min(w, h) * 0.08, d, 0, h / 2, 0),
    ];
  }),
  'hanging-lamp': shape((size) => {
    const [r, { h }] = [radius(size), size];
    const candles: [number, number][] = [
      [0, 0.62],
      [-0.55, -0.3],
      [0.55, -0.3],
    ];
    return [
      tube(PALETTE.brass, r * 0.05, r * 0.05, h * 0.42, 0, h * 0.55),
      tube(PALETTE.brass, r * 0.18, r * 0.18, h * 0.025, 0, h * 0.975),
      tube(PALETTE.brass, r * 0.22, r * 0.95, h * 0.14, 0, h * 0.42),
      ball(PALETTE.brass, r * 0.26, h * 0.1, r * 0.26, 0, h * 0.3, 0),
      ...candles.flatMap(([x, z]) => [
        bar(PALETTE.brass, [0, h * 0.27, 0], [x * r, h * 0.18, z * r], r * 0.06),
        tube(PALETTE.brass, r * 0.15, r * 0.09, h * 0.04, x * r, h * 0.15, z * r),
        ball(PALETTE.sunlight, r * 0.12, h * 0.085, r * 0.12, x * r, h * 0.085, z * r),
      ]),
    ];
  }),
  'round-chair': shape((size) => {
    const [r, { w, d, h }] = [radius(size), size];
    return [
      ...legs(HOME.darkWood, { w: w * 0.7, d: d * 0.7, h }, h * 0.44),
      tube(HOME.cream, r * 0.96, r * 0.96, h * 0.04, 0, h * 0.44, 0, 12),
      tube(HOME.darkWood, r * 0.8, r * 0.8, h * 0.02, 0, h * 0.48, 0, 12),
      ...[-1, 1].map((side) => box(HOME.darkWood, w * 0.06, h * 0.46, d * 0.06, side * w * 0.24, h * 0.48, -d * 0.36)),
      box(HOME.darkWood, w * 0.56, h * 0.08, d * 0.06, 0, h * 0.86, -d * 0.36),
      // Una chaqueta clara en el respaldo y una mochila en el asiento.
      box(HOME.jacket, w * 0.52, h * 0.3, d * 0.16, 0, h * 0.69, -d * 0.35),
      box(HOME.bag, w * 0.46, h * 0.24, d * 0.3, 0, h * 0.5, d * 0.07),
      ball(HOME.bag, w * 0.23, h * 0.07, d * 0.15, 0, h * 0.74, d * 0.07),
      box(PALETTE.iron, w * 0.05, h * 0.22, d * 0.02, -w * 0.11, h * 0.52, d * 0.225),
      box(PALETTE.iron, w * 0.05, h * 0.22, d * 0.02, w * 0.11, h * 0.52, d * 0.225),
    ];
  }),
};
