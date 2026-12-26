// Cómo se dicen en la casa los tipos de objeto y los materiales.
import { MATERIALS, type Cost, type Material } from '../engine/materials';
import type { DecorKind, DecorSlot } from './schema';

export const KIND_NAMES: Record<DecorKind, string> = {
  plant: 'Planta',
  lamp: 'Lámpara',
  picture: 'Cuadro',
  cushion: 'Cojín',
  color: 'Color',
};

const MATERIAL_NAMES: Record<Material, string> = {
  paint: 'pintura',
  wood: 'madera',
  fabric: 'tela',
  plant: 'plantas',
  tile: 'baldosas',
};

/** «6 de madera y 4 de tela». */
export function costText(cost: Cost): string {
  const parts = MATERIALS.flatMap((material) =>
    cost[material] ? [`${cost[material]} de ${MATERIAL_NAMES[material]}`] : [],
  );
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}` : (parts[0] ?? '');
}

/** Cómo se llama un punto en su lugar: dos del mismo tipo se distinguen por su número. */
export function slotName(slots: DecorSlot[], slot: DecorSlot): string {
  const same = slots.filter(({ roomId, kind }) => roomId === slot.roomId && kind === slot.kind);
  const name = KIND_NAMES[slot.kind];
  return same.length > 1 ? `${name} ${same.findIndex(({ id }) => id === slot.id) + 1}` : name;
}
