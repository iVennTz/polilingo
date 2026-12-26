// Los muebles y la decoración, hechos en código con cajas, cilindros y esferas de pocas caras, con color por vértice.
// Cada forma cabe en el tamaño que recibe: centrada en x y z, apoyada en y = 0 y mirando hacia +z.
import type { DecorKind } from '../schema';
import { HOME_SHAPES } from './home';
import { ball, box, disc, join, legs, paint, PALETTE, radius, shape, tube, type Shape, type Size } from './primitives';

export { join, paint, PALETTE, type Shape, type Size };

/** La decoración no trae medidas en el plano: una por tipo. Un color no tiene forma, pinta muros. */
export const DECOR_SIZE: Record<Exclude<DecorKind, 'color'>, Size> = {
  plant: { w: 0.25, d: 0.25, h: 0.45 },
  lamp: { w: 0.25, d: 0.25, h: 0.45 },
  picture: { w: 0.5, d: 0.04, h: 0.4 },
  cushion: { w: 0.4, d: 0.14, h: 0.36 },
};

/** Una mesa: la cubierta arriba y cuatro patas. */
const table = (top: string, leg: string, size: Size) => [
  box(top, size.w, size.h * 0.1, size.d, 0, size.h * 0.9),
  ...legs(leg, size, size.h * 0.9),
];

/** Silla, piso o sitial con respaldo atrás. */
const chair = (seat: string, size: Size) => {
  const { w, d, h } = size;
  return [
    box(seat, w, h * 0.1, d, 0, h * 0.44),
    box(seat, w, h * 0.42, d * 0.12, 0, h * 0.58, -d * 0.44),
    box(PALETTE.walnut, w * 0.08, h * 0.04, d * 0.1, -w * 0.4, h * 0.54, -d * 0.44),
    box(PALETTE.walnut, w * 0.08, h * 0.04, d * 0.1, w * 0.4, h * 0.54, -d * 0.44),
    ...legs(PALETTE.walnut, size, h * 0.44),
  ];
};

/** Sofá o sillón: base, respaldo atrás, brazos y `seats` cojines de asiento. */
const couch = (color: string, seats: number, { w, d, h }: Size) => [
  box(color, w, h * 0.3, d, 0, h * 0.08),
  box(color, w, h * 0.62, d * 0.22, 0, h * 0.38, -d * 0.39),
  ...[-1, 1].map((side) => box(color, w * 0.1, h * 0.3, d * 0.78, side * w * 0.45, h * 0.38, d * 0.11)),
  ...Array.from({ length: seats }, (_, i) => {
    const width = (w * 0.8) / seats;
    return box(PALETTE.linen, width * 0.96, h * 0.14, d * 0.74, -w * 0.4 + width * (i + 0.5), h * 0.38, d * 0.11);
  }),
  ...legs(PALETTE.walnut, { w, d, h }, h * 0.08),
];

/** Un mueble cerrado con `drawers` cajones (o puertas, lado a lado) y sus tiradores. */
const chest = (color: string, { w, d, h }: Size, drawers: number, doors = false) => [
  box(color, w, h * 0.94, d * 0.94, 0, h * 0.06, -d * 0.03),
  box(PALETTE.walnut, w * 0.9, h * 0.06, d * 0.8),
  ...Array.from({ length: drawers }, (_, i) => {
    if (doors) {
      const width = w / drawers;
      const x = -w / 2 + width * (i + 0.5);
      return [
        box(color, width * 0.92, h * 0.84, d * 0.03, x, h * 0.11, d * 0.455),
        box(PALETTE.brass, w * 0.03, h * 0.08, d * 0.03, x + width * 0.3, h * 0.55, d * 0.485),
      ];
    }
    const height = (h * 0.88) / drawers;
    const y = h * 0.09 + height * i;
    return [
      box(color, w * 0.92, height * 0.9, d * 0.03, 0, y, d * 0.455),
      box(PALETTE.brass, w * 0.2, height * 0.12, d * 0.03, 0, y + height * 0.5, d * 0.485),
    ];
  }).flat(),
];

/** Lavadora o secadora: cuerpo blanco, panel arriba y la puerta redonda al frente. */
const machine = (window: string, { w, d, h }: Size) => [
  box(PALETTE.lime, w, h, d * 0.92, 0, 0, -d * 0.04),
  box(PALETTE.slate, w * 0.9, h * 0.12, d * 0.02, 0, h * 0.82, d * 0.43),
  disc(PALETTE.iron, Math.min(w, h) * 0.3, d * 0.03, 0, h * 0.42, d * 0.435),
  disc(window, Math.min(w, h) * 0.22, d * 0.03, 0, h * 0.42, d * 0.465),
  disc(PALETTE.brass, Math.min(w, h) * 0.04, d * 0.04, w * 0.3, h * 0.88, d * 0.46),
];

const SHELF_STEP = 0.92 / 3;

/** Tablas horizontales entre dos costados, con cosas encima: estantería y repisa. */
const shelves = (frame: string, things: string[], { w, d, h }: Size) => [
  ...[-1, 1].map((side) => box(frame, w * 0.05, h, d, side * w * 0.475)),
  box(frame, w * 0.9, h, d * 0.08, 0, 0, -d * 0.46),
  ...[0, 1, 2, 3].map((level) => box(frame, w * 0.9, h * 0.03, d * 0.92, 0, h * (0.05 + level * SHELF_STEP), d * 0.04)),
  ...[0, 1, 2].flatMap((level) =>
    things.map((color, i) => {
      const tall = h * (0.16 + ((i + level) % 3) * 0.03);
      const x = -w * 0.38 + (i + level * 0.4) * w * 0.14;
      return box(color, w * 0.09, tall, d * 0.6, x, h * (0.08 + level * SHELF_STEP), 0);
    }),
  ),
];

/** La maceta de una planta, con la tierra: ocupa la parte baja. */
const pot = (size: Size, height = 0.32) => {
  const r = radius(size) * 0.75;
  return [
    tube(PALETTE.pot, r, r * 0.72, size.h * height),
    tube(PALETTE.walnut, r * 0.85, r * 0.85, size.h * 0.02, 0, size.h * height),
  ];
};

/** Bolas de hojas o flores: (x, y, z, radio), en fracciones del radio de la planta y de su alto. */
const tufts = (color: string, size: Size, spots: [number, number, number, number][]) => {
  const r = radius(size);
  return spots.map(([x, y, z, s]) =>
    ball(color, s * r, Math.min(s * r * 0.8, (1 - y) * size.h), s * r, x * r, y * size.h, z * r),
  );
};

/** Ramas derechas que salen de la maceta: (x, z, alto). */
const spikes = (color: string, size: Size, thick: number, spots: [number, number, number][]) => {
  const r = radius(size);
  return spots.map(([x, z, top]) => tube(color, 0, r * thick, size.h * (top - 0.3), x * r, size.h * 0.3, z * r));
};

/** Pie, caña y pantalla de una lámpara; los radios van en fracciones del radio y las alturas, del alto. */
const lamp = (
  stand: string,
  shade: string,
  size: Size,
  { from, top, bottom, rod = 0.08 }: { from: number; top: number; bottom: number; rod?: number },
) => {
  const r = radius(size);
  return [
    tube(stand, r * 0.55, r * 0.65, size.h * 0.06),
    tube(stand, r * rod, r * rod, size.h * (from - 0.06), 0, size.h * 0.06),
    tube(shade, r * top, r * bottom, size.h * (1 - from), 0, size.h * from),
  ];
};

/** Algo plano sobre la cara de un cuadro o un cojín: color, centro (x, y) y tamaño, en fracciones de la cara. */
type Motif = [color: string, x: number, y: number, w: number, h: number, round?: boolean];

const motifs = (list: Motif[], { w, h, d }: Size, width: number, height: number, z: number, depth: number) =>
  list.map(([color, x, y, mw, mh, round]) => {
    const [cx, cy] = [x * width, h / 2 + y * height];
    if (round) return disc(color, Math.min(mw * width, mh * height) / 2, depth * d, cx, cy, z * d);
    return box(color, Math.min(mw * width, w), mh * height, depth * d, cx, cy - (mh * height) / 2, z * d);
  });

/** Un cuadro colgado: marco, lienzo y lo que tiene pintado. */
const picture = (frame: string, canvas: string, painted: Motif[]): Shape =>
  shape((size) => [
    box(frame, size.w, size.h, size.d * 0.6, 0, 0, -size.d * 0.2),
    box(canvas, size.w * 0.86, size.h * 0.82, size.d * 0.2, 0, size.h * 0.09, size.d * 0.2),
    ...motifs(painted, size, size.w * 0.86, size.h * 0.82, 0.4, 0.2),
  ]);

/** Un cojín parado, con su bordado al frente. */
const cushion = (color: string, stitched: Motif[]): Shape =>
  shape((size) => [
    box(color, size.w, size.h, size.d * 0.7, 0, 0, -size.d * 0.05),
    ...motifs(stitched, size, size.w, size.h, 0.4, 0.2),
  ]);

export const SHAPES: Record<string, Shape> = {
  ...HOME_SHAPES,
  'moving-box': shape(({ w, d, h }) => [
    box(PALETTE.chestnut, w, h * 0.96, d),
    box(PALETTE.linen, w * 0.18, h * 0.04, d, 0, h * 0.96),
  ]),

  'coat-rack': shape((size) => {
    const [r, { h }] = [radius(size), size];
    return [
      tube(PALETTE.walnut, r * 0.7, r * 0.8, h * 0.04),
      tube(PALETTE.walnut, r * 0.1, r * 0.1, h * 0.92, 0, h * 0.04),
      ball(PALETTE.brass, r * 0.2, h * 0.02, r * 0.2, 0, h * 0.98, 0),
      box(PALETTE.walnut, r * 1.4, h * 0.03, r * 0.15, 0, h * 0.86),
      box(PALETTE.walnut, r * 0.15, h * 0.03, r * 1.4, 0, h * 0.86),
      box(PALETTE.blue, r * 0.9, h * 0.38, r * 0.3, r * 0.2, h * 0.47, r * 0.55),
    ];
  }),
  'shoe-rack': shape((size) => {
    const { w, d, h } = size;
    return [
      ...[-1, 1].map((side) => box(PALETTE.walnut, w * 0.05, h, d, side * w * 0.475)),
      ...[0.15, 0.7].flatMap((level) => [
        box(PALETTE.chestnut, w * 0.9, h * 0.08, d, 0, h * level),
        box(PALETTE.blue, w * 0.14, h * 0.16, d * 0.7, -w * 0.25, h * (level + 0.08)),
        box(PALETTE.iron, w * 0.14, h * 0.16, d * 0.7, -w * 0.08, h * (level + 0.08)),
        box(PALETTE.terracotta, w * 0.14, h * 0.14, d * 0.7, w * 0.22, h * (level + 0.08)),
      ]),
    ];
  }),
  bench: shape((size) => [
    box(PALETTE.chestnut, size.w, size.h * 0.18, size.d, 0, size.h * 0.67),
    box(PALETTE.green, size.w * 0.92, size.h * 0.15, size.d * 0.86, 0, size.h * 0.85),
    ...legs(PALETTE.iron, size, size.h * 0.67),
  ]),
  console: shape((size) => {
    const { w, d, h } = size;
    return [
      ...table(PALETTE.walnut, PALETTE.walnut, { w, d, h: h * 0.9 }),
      box(PALETTE.chestnut, w * 0.9, h * 0.16, d * 0.85, 0, h * 0.65),
      tube(PALETTE.blue, Math.min(w, d) * 0.15, Math.min(w, d) * 0.2, h * 0.1, -w * 0.3, h * 0.9),
    ];
  }),
  mirror: shape(({ w, d, h }) => [
    box(PALETTE.chestnut, w, h, d * 0.5),
    box(PALETTE.tile, w * 0.84, h * 0.92, d * 0.1, 0, h * 0.04, d * 0.28),
    box(PALETTE.lime, w * 0.06, h * 0.6, d * 0.04, -w * 0.25, h * 0.25, d * 0.35),
  ]),
  fridge: shape(({ w, d, h }) => [
    box(PALETTE.limeShade, w, h, d * 0.9, 0, 0, -d * 0.05),
    box(PALETTE.lime, w * 0.96, h * 0.6, d * 0.04, 0, h * 0.03, d * 0.42),
    box(PALETTE.lime, w * 0.96, h * 0.33, d * 0.04, 0, h * 0.65, d * 0.42),
    box(PALETTE.iron, w * 0.05, h * 0.22, d * 0.04, -w * 0.36, h * 0.35, d * 0.46),
    box(PALETTE.iron, w * 0.05, h * 0.14, d * 0.04, -w * 0.36, h * 0.69, d * 0.46),
  ]),
  stove: shape(({ w, d, h }) => [
    box(PALETTE.limeShade, w, h * 0.92, d * 0.92, 0, 0, -d * 0.04),
    box(PALETTE.iron, w, h * 0.04, d * 0.92, 0, h * 0.92, -d * 0.04),
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) =>
        tube(
          PALETTE.slate,
          Math.min(w, d) * 0.14,
          Math.min(w, d) * 0.14,
          h * 0.04,
          sx * w * 0.24,
          h * 0.96,
          sz * d * 0.2,
        ),
      ),
    ),
    box(PALETTE.iron, w * 0.8, h * 0.45, d * 0.04, 0, h * 0.18, d * 0.44),
    box(PALETTE.brass, w * 0.6, h * 0.03, d * 0.04, 0, h * 0.68, d * 0.46),
  ]),
  'kitchen-sink': shape(({ w, d, h }) => [
    box(PALETTE.chestnut, w, h * 0.82, d * 0.94, 0, 0, -d * 0.03),
    box(PALETTE.walnut, w * 0.02, h * 0.7, d * 0.02, 0, h * 0.06, d * 0.45),
    box(PALETTE.tile, w, h * 0.06, d, 0, h * 0.82),
    box(PALETTE.slate, w * 0.45, h * 0.02, d * 0.6, -w * 0.18, h * 0.88),
    box(PALETTE.brass, w * 0.04, h * 0.1, d * 0.05, -w * 0.18, h * 0.9, -d * 0.4),
    box(PALETTE.brass, w * 0.04, h * 0.03, d * 0.3, -w * 0.18, h * 0.97, -d * 0.27),
  ]),
  table: shape((size) => table(PALETTE.chestnut, PALETTE.walnut, size)),
  chair: shape((size) => chair(PALETTE.chestnut, size)),
  sofa: shape((size) => couch(PALETTE.blue, 3, size)),
  armchair: shape((size) => couch(PALETTE.green, 1, size)),
  'coffee-table': shape((size) => [
    ...table(PALETTE.walnut, PALETTE.iron, size),
    box(PALETTE.chestnut, size.w * 0.85, size.h * 0.07, size.d * 0.8, 0, size.h * 0.3),
  ]),
  bookshelf: shape((size) =>
    shelves(PALETTE.chestnut, [PALETTE.blue, PALETTE.terracotta, PALETTE.linen, PALETTE.green, PALETTE.ochre], size),
  ),
  shelf: shape((size) => shelves(PALETTE.iron, [PALETTE.linen, PALETTE.blue, PALETTE.tile, PALETTE.pink], size)),
  'tv-stand': shape(({ w, d, h }) => [
    ...chest(PALETTE.walnut, { w, d, h: h * 0.45 }, 2, true),
    box(PALETTE.iron, w * 0.2, h * 0.08, d * 0.4, 0, h * 0.45),
    box(PALETTE.iron, w * 0.72, h * 0.47, d * 0.12, 0, h * 0.53),
  ]),
  piano: shape(({ w, d, h }) => [
    box(PALETTE.walnut, w, h, d * 0.55, 0, 0, -d * 0.225),
    box(PALETTE.walnut, w, h * 0.08, d * 0.45, 0, h * 0.52, d * 0.275),
    box(PALETTE.lime, w * 0.9, h * 0.03, d * 0.3, 0, h * 0.6, d * 0.33),
    ...[-4, -3, -1, 0, 1, 3, 4].map((i) =>
      box(PALETTE.iron, w * 0.03, h * 0.02, d * 0.18, i * w * 0.09, h * 0.63, d * 0.27),
    ),
    ...[-1, 1].map((side) => box(PALETTE.walnut, w * 0.06, h * 0.52, d * 0.1, side * w * 0.45, 0, d * 0.42)),
    box(PALETTE.linen, w * 0.3, h * 0.18, d * 0.03, 0, h * 0.72, d * 0.065),
  ]),
  shower: shape(({ w, d, h }) => [
    box(PALETTE.tile, w, h * 0.05, d),
    box(PALETTE.limeShade, w, h * 0.9, d * 0.04, 0, h * 0.05, -d * 0.48),
    box(PALETTE.tile, w * 0.04, h * 0.75, d * 0.94, -w * 0.48, h * 0.05, d * 0.02),
    box(PALETTE.iron, w * 0.03, h * 0.93, d * 0.03, w * 0.2, h * 0.05, -d * 0.43),
    box(PALETTE.iron, w * 0.03, h * 0.02, d * 0.25, w * 0.2, h * 0.96, -d * 0.31),
    tube(PALETTE.brass, Math.min(w, d) * 0.09, Math.min(w, d) * 0.12, h * 0.03, w * 0.2, h * 0.93, -d * 0.2),
  ]),
  toilet: shape(({ w, d, h }) => [
    tube(PALETTE.lime, Math.min(w, d) * 0.3, Math.min(w, d) * 0.2, h * 0.45, 0, 0, d * 0.08),
    ball(PALETTE.lime, w * 0.46, h * 0.09, d * 0.32, 0, h * 0.47, d * 0.18),
    box(PALETTE.limeShade, w * 0.7, h * 0.03, d * 0.42, 0, h * 0.54, d * 0.18),
    box(PALETTE.lime, w, h * 0.55, d * 0.24, 0, h * 0.4, -d * 0.38),
    box(PALETTE.brass, w * 0.2, h * 0.05, d * 0.08, 0, h * 0.95, -d * 0.38),
  ]),
  washbasin: shape(({ w, d, h }) => [
    tube(PALETTE.limeShade, Math.min(w, d) * 0.1, Math.min(w, d) * 0.14, h * 0.72),
    box(PALETTE.lime, w, h * 0.16, d, 0, h * 0.72),
    box(PALETTE.tile, w * 0.7, h * 0.02, d * 0.65, 0, h * 0.88, d * 0.08),
    box(PALETTE.brass, w * 0.05, h * 0.1, d * 0.08, 0, h * 0.88, -d * 0.38),
    box(PALETTE.brass, w * 0.05, h * 0.02, d * 0.25, 0, h * 0.97, -d * 0.28),
  ]),
  cabinet: shape((size) => chest(PALETTE.linen, size, 2, true)),
  wardrobe: shape((size) => chest(PALETTE.chestnut, size, 3, true)),
  dresser: shape((size) => chest(PALETTE.chestnut, size, 3)),
  nightstand: shape((size) => chest(PALETTE.walnut, size, 2)),
  'filing-cabinet': shape((size) => chest(PALETTE.slate, size, 3)),
  basket: shape((size) => {
    const [r, { h }] = [radius(size), size];
    return [
      tube(PALETTE.chestnut, r, r * 0.75, h * 0.82),
      tube(PALETTE.walnut, r, r, h * 0.06, 0, h * 0.82),
      ball(PALETTE.linen, r * 0.8, h * 0.11, r * 0.8, 0, h * 0.88, 0),
    ];
  }),
  bed: shape(({ w, d, h }) => [
    box(PALETTE.walnut, w, h * 0.32, d, 0, h * 0.08),
    ...legs(PALETTE.walnut, { w, d, h }, h * 0.08),
    box(PALETTE.lime, w * 0.95, h * 0.28, d * 0.9, 0, h * 0.4, d * 0.03),
    box(PALETTE.blue, w * 0.97, h * 0.06, d * 0.58, 0, h * 0.66, d * 0.19),
    ...[-1, 1].map((side) => box(PALETTE.pink, w * 0.36, h * 0.14, d * 0.18, side * w * 0.23, h * 0.68, -d * 0.3)),
    box(PALETTE.walnut, w, h * 0.6, d * 0.05, 0, h * 0.4, -d * 0.475),
  ]),
  desk: shape(({ w, d, h }) => [
    box(PALETTE.chestnut, w, h * 0.06, d, 0, h * 0.94),
    ...[-1, 1].map((sz) => box(PALETTE.iron, w * 0.04, h * 0.94, d * 0.06, -w * 0.46, 0, sz * d * 0.45)),
    box(PALETTE.walnut, w * 0.3, h * 0.94, d * 0.9, w * 0.33),
    ...[0.3, 0.62].map((y) => box(PALETTE.brass, w * 0.1, h * 0.03, d * 0.03, w * 0.33, h * y, d * 0.465)),
  ]),
  'office-chair': shape((size) => {
    const [r, { w, d, h }] = [radius(size), size];
    return [
      box(PALETTE.iron, w * 0.9, h * 0.04, d * 0.1),
      box(PALETTE.iron, w * 0.1, h * 0.04, d * 0.9),
      tube(PALETTE.slate, r * 0.12, r * 0.12, h * 0.4, 0, h * 0.04),
      box(PALETTE.green, w * 0.9, h * 0.1, d * 0.85, 0, h * 0.44),
      box(PALETTE.iron, w * 0.1, h * 0.14, d * 0.06, 0, h * 0.5, -d * 0.44),
      box(PALETTE.green, w * 0.8, h * 0.4, d * 0.12, 0, h * 0.6, -d * 0.4),
    ];
  }),
  stool: shape((size) => {
    const [r, { w, d, h }] = [radius(size), size];
    return [
      tube(PALETTE.chestnut, r, r, h * 0.14, 0, h * 0.86),
      ...legs(PALETTE.walnut, { w: w * 0.7, d: d * 0.7, h }, h * 0.86),
    ];
  }),
  washer: shape((size) => machine(PALETTE.tile, size)),
  dryer: shape((size) => machine(PALETTE.slate, size)),
  'drying-rack': shape(({ w, d, h }) => [
    ...[-1, 1].flatMap((side) => [
      box(PALETTE.slate, w * 0.04, h, d * 0.04, side * w * 0.48),
      box(PALETTE.slate, w * 0.04, h * 0.03, d, side * w * 0.48),
    ]),
    ...[-1, 0, 1].map((i) =>
      box(PALETTE.slate, w, h * 0.025, d * 0.04, 0, h * (0.975 - Math.abs(i) * 0.1), i * d * 0.3),
    ),
    box(PALETTE.blue, w * 0.3, h * 0.45, d * 0.06, -w * 0.22, h * 0.45, d * 0.3),
    box(PALETTE.linen, w * 0.25, h * 0.3, d * 0.06, w * 0.18, h * 0.6, d * 0.3),
    box(PALETTE.pink, w * 0.35, h * 0.35, d * 0.06, 0, h * 0.55, -d * 0.3),
  ]),
  'lemon-tree': shape((size) => {
    const [r, { h }] = [radius(size), size];
    return [
      ...pot(size, 0.25),
      tube(PALETTE.walnut, r * 0.09, r * 0.13, h * 0.4, 0, h * 0.27),
      ...tufts(PALETTE.leaf, size, [
        [0, 0.76, 0, 1],
        [0.3, 0.86, -0.2, 0.6],
        [-0.3, 0.7, 0.2, 0.65],
      ]),
      ...[
        [0.55, 0.72, 0.75],
        [-0.7, 0.8, 0.4],
        [0.2, 0.66, 0.85],
        [0.85, 0.82, -0.2],
      ].map(([x, y, z]) => ball(PALETTE.lemon, r * 0.14, r * 0.17, r * 0.14, x * r, y * h, z * r)),
    ];
  }),
  planter: shape(({ w, d, h }) => [
    box(PALETTE.pot, w, h * 0.55, d),
    box(PALETTE.walnut, w * 0.9, h * 0.04, d * 0.85, 0, h * 0.55),
    ...[-0.3, 0, 0.3].map((x, i) =>
      ball(i === 1 ? PALETTE.darkLeaf : PALETTE.leaf, w * 0.19, h * 0.2, d * 0.45, x * w, h * 0.78, 0),
    ),
  ]),

  basil: shape((size) => [
    ...pot(size),
    ...tufts(PALETTE.leaf, size, [
      [0, 0.66, 0, 0.75],
      [0.4, 0.5, 0.2, 0.5],
      [-0.35, 0.52, -0.25, 0.55],
      [0, 0.84, 0, 0.45],
    ]),
  ]),
  rosemary: shape((size) => [
    ...pot(size),
    ...spikes(PALETTE.darkLeaf, size, 0.2, [
      [0, 0, 1],
      [0.35, 0.2, 0.85],
      [-0.35, 0.15, 0.9],
      [0.1, -0.35, 0.8],
      [-0.2, -0.2, 0.7],
      [0.25, -0.1, 0.65],
    ]),
  ]),
  succulent: shape((size) => [
    ...pot(size),
    ...spikes(PALETTE.green, size, 0.25, [
      [0, 0, 0.62],
      [0.35, 0, 0.5],
      [-0.35, 0, 0.5],
      [0, 0.35, 0.5],
      [0, -0.35, 0.5],
    ]),
  ]),
  lavender: shape((size) => {
    const spots: [number, number, number][] = [
      [0, 0, 0.92],
      [0.35, 0.15, 0.8],
      [-0.3, 0.25, 0.75],
      [-0.1, -0.35, 0.84],
      [0.3, -0.25, 0.7],
    ];
    return [
      ...pot(size),
      ...spikes(PALETTE.leaf, size, 0.08, spots),
      ...tufts(
        PALETTE.blue,
        size,
        spots.map(([x, z, top]) => [x, top, z, 0.18]),
      ),
    ];
  }),
  geranium: shape((size) => [
    ...pot(size),
    ...tufts(PALETTE.leaf, size, [
      [0, 0.52, 0, 0.8],
      [0.35, 0.46, 0.2, 0.5],
      [-0.35, 0.46, -0.2, 0.5],
    ]),
    ...tufts(PALETTE.terracotta, size, [
      [0, 0.82, 0, 0.3],
      [0.5, 0.7, 0.2, 0.25],
      [-0.45, 0.72, 0.25, 0.25],
    ]),
  ]),
  cactus: shape((size) => {
    const [r, { h }] = [radius(size), size];
    return [
      ...pot(size),
      tube(PALETTE.green, r * 0.24, r * 0.27, h * 0.55, 0, h * 0.33),
      ball(PALETTE.green, r * 0.24, h * 0.07, r * 0.24, 0, h * 0.88, 0),
      box(PALETTE.green, r * 0.4, h * 0.06, r * 0.2, r * 0.3, h * 0.52),
      tube(PALETTE.green, r * 0.11, r * 0.11, h * 0.22, r * 0.52, h * 0.52),
    ];
  }),
  fern: shape((size) => [
    ...pot(size),
    ...tufts(PALETTE.leaf, size, [
      [0, 0.62, 0, 0.6],
      [0.55, 0.5, 0, 0.45],
      [-0.55, 0.5, 0, 0.45],
      [0, 0.5, 0.55, 0.45],
      [0, 0.5, -0.55, 0.45],
    ]),
    ...spikes(PALETTE.darkLeaf, size, 0.14, [
      [0.15, 0.15, 0.9],
      [-0.2, -0.1, 0.85],
    ]),
  ]),
  'olive-tree': shape((size) => {
    const [r, { h }] = [radius(size), size];
    return [
      ...pot(size),
      tube(PALETTE.walnut, r * 0.08, r * 0.11, h * 0.32, 0, h * 0.34),
      ...tufts(PALETTE.green, size, [
        [0, 0.78, 0, 0.8],
        [0.3, 0.68, 0.15, 0.55],
        [-0.3, 0.86, -0.15, 0.5],
      ]),
    ];
  }),

  'table-lamp': shape((size) => lamp(PALETTE.brass, PALETTE.linen, size, { from: 0.55, top: 0.55, bottom: 0.95 })),
  'reading-lamp': shape((size) => [
    ...lamp(PALETTE.iron, PALETTE.terracotta, size, { from: 0.7, top: 0.25, bottom: 0.65 }),
    box(PALETTE.iron, radius(size) * 0.7, size.h * 0.04, radius(size) * 0.2, radius(size) * 0.3, size.h * 0.68),
  ]),
  'floor-lamp': shape((size) =>
    lamp(PALETTE.iron, PALETTE.linen, size, { from: 0.76, top: 0.55, bottom: 0.55, rod: 0.05 }),
  ),
  lantern: shape((size) => {
    const [r, { h }] = [radius(size), size];
    return [
      box(PALETTE.iron, r * 1.3, h * 0.08, r * 1.3),
      box(PALETTE.sunlight, r * 0.9, h * 0.55, r * 0.9, 0, h * 0.08),
      ...legs(PALETTE.iron, { w: r * 1.2, d: r * 1.2, h }, h * 0.66),
      tube(PALETTE.iron, r * 0.2, r, h * 0.22, 0, h * 0.66),
      tube(PALETTE.brass, r * 0.18, r * 0.18, h * 0.12, 0, h * 0.88),
    ];
  }),
  'globe-lamp': shape((size) => {
    const [r, { h }] = [radius(size), size];
    return [
      tube(PALETTE.walnut, r * 0.45, r * 0.6, h * 0.3),
      ball(PALETTE.sunlight, r * 0.95, h * 0.35, r * 0.95, 0, h * 0.65, 0),
    ];
  }),
  'ceramic-lamp': shape((size) => {
    const [r, { h }] = [radius(size), size];
    return [
      ball(PALETTE.blue, r * 0.65, h * 0.22, r * 0.65, 0, h * 0.22, 0),
      tube(PALETTE.brass, r * 0.08, r * 0.08, h * 0.2, 0, h * 0.4),
      tube(PALETTE.linen, r * 0.6, r * 0.95, h * 0.4, 0, h * 0.6),
    ];
  }),
  'shade-lamp': shape((size) => lamp(PALETTE.walnut, PALETTE.green, size, { from: 0.5, top: 0.85, bottom: 1 })),
  'brass-lamp': shape((size) => lamp(PALETTE.brass, PALETTE.brass, size, { from: 0.68, top: 0.2, bottom: 0.9 })),

  'picture-lemons': picture(PALETTE.walnut, PALETTE.linen, [
    [PALETTE.lemon, -0.2, -0.05, 0.28, 0.35, true],
    [PALETTE.lemon, 0.18, 0.1, 0.28, 0.35, true],
    [PALETTE.lemon, 0.08, -0.25, 0.24, 0.3, true],
    [PALETTE.leaf, -0.05, 0.25, 0.2, 0.1],
  ]),
  'picture-herbs': picture(PALETTE.chestnut, PALETTE.lime, [
    [PALETTE.leaf, -0.25, 0, 0.06, 0.7],
    [PALETTE.darkLeaf, 0, 0.02, 0.06, 0.75],
    [PALETTE.green, 0.25, -0.03, 0.06, 0.65],
    [PALETTE.leaf, -0.25, 0.2, 0.18, 0.18, true],
    [PALETTE.green, 0.25, 0.15, 0.18, 0.18, true],
  ]),
  'picture-tiles': picture(PALETTE.iron, PALETTE.linen, [
    [PALETTE.blue, -0.2, 0.22, 0.36, 0.4],
    [PALETTE.ochre, 0.2, 0.22, 0.36, 0.4],
    [PALETTE.ochre, -0.2, -0.22, 0.36, 0.4],
    [PALETTE.blue, 0.2, -0.22, 0.36, 0.4],
  ]),
  'picture-shapes': picture(PALETTE.lime, PALETTE.linen, [
    [PALETTE.terracotta, -0.18, 0.08, 0.36, 0.45, true],
    [PALETTE.blue, 0.2, -0.12, 0.28, 0.5],
    [PALETTE.ochre, 0.05, 0.3, 0.45, 0.1],
  ]),
  'picture-map': picture(PALETTE.walnut, PALETTE.blue, [
    [PALETTE.chestnut, -0.15, 0.12, 0.3, 0.35],
    [PALETTE.chestnut, 0.02, -0.1, 0.16, 0.3],
    [PALETTE.chestnut, 0.14, -0.28, 0.14, 0.2],
    [PALETTE.ochre, 0.3, 0.2, 0.18, 0.22],
  ]),
  'picture-recipe': picture(PALETTE.chestnut, PALETTE.lime, [
    [PALETTE.terracotta, 0, 0.3, 0.5, 0.1],
    [PALETTE.slate, 0, 0.1, 0.7, 0.05],
    [PALETTE.slate, -0.05, -0.05, 0.6, 0.05],
    [PALETTE.slate, 0, -0.2, 0.7, 0.05],
    [PALETTE.slate, -0.15, -0.35, 0.4, 0.05],
  ]),
  'picture-flowers': picture(PALETTE.brass, PALETTE.linen, [
    [PALETTE.leaf, -0.18, -0.2, 0.05, 0.45],
    [PALETTE.leaf, 0.1, -0.15, 0.05, 0.55],
    [PALETTE.pink, -0.18, 0.08, 0.26, 0.32, true],
    [PALETTE.terracotta, 0.1, 0.2, 0.26, 0.32, true],
    [PALETTE.ochre, 0.3, -0.05, 0.18, 0.22, true],
  ]),
  'picture-engraving': picture(PALETTE.iron, PALETTE.limeShade, [
    [PALETTE.slate, 0, -0.25, 0.8, 0.2],
    [PALETTE.slate, -0.18, -0.02, 0.22, 0.28],
    [PALETTE.iron, 0.14, 0.04, 0.16, 0.4],
    [PALETTE.slate, 0.26, 0.28, 0.16, 0.2, true],
  ]),

  'cushion-linen': cushion(PALETTE.linen, [[PALETTE.chestnut, 0, 0, 0.12, 0.12, true]]),
  'cushion-blue': cushion(PALETTE.blue, [[PALETTE.linen, 0, 0, 0.12, 0.12, true]]),
  'cushion-green': cushion(PALETTE.green, [[PALETTE.linen, 0, 0, 0.12, 0.12, true]]),
  'cushion-pink': cushion(PALETTE.pink, [[PALETTE.terracotta, 0, 0, 0.12, 0.12, true]]),
  'cushion-striped': cushion(PALETTE.linen, [
    [PALETTE.blue, -0.28, 0, 0.12, 1],
    [PALETTE.blue, 0, 0, 0.12, 1],
    [PALETTE.blue, 0.28, 0, 0.12, 1],
  ]),
  'cushion-dotted': cushion(PALETTE.ochre, [
    [PALETTE.lime, -0.22, 0.22, 0.16, 0.16, true],
    [PALETTE.lime, 0.22, 0.22, 0.16, 0.16, true],
    [PALETTE.lime, 0, 0, 0.16, 0.16, true],
    [PALETTE.lime, -0.22, -0.22, 0.16, 0.16, true],
    [PALETTE.lime, 0.22, -0.22, 0.16, 0.16, true],
  ]),
  'cushion-round': shape(({ w, d, h }) => [
    ball(PALETTE.terracotta, w / 2, h / 2, d * 0.4, 0, h / 2, -d * 0.05),
    disc(PALETTE.linen, Math.min(w, h) * 0.08, d * 0.2, 0, h / 2, d * 0.37),
  ]),
  'cushion-embroidered': cushion(PALETTE.linen, [
    [PALETTE.terracotta, 0, 0.18, 0.2, 0.2, true],
    [PALETTE.leaf, 0, -0.12, 0.06, 0.35],
    [PALETTE.leaf, -0.14, -0.08, 0.2, 0.1],
    [PALETTE.leaf, 0.14, -0.18, 0.2, 0.1],
  ]),
};

const plainBox: Shape = ({ w, d, h }) => box(PALETTE.limeShade, w, h, d);

export function shapeFor(model: string): Shape {
  return Object.hasOwn(SHAPES, model) ? SHAPES[model] : plainBox;
}
