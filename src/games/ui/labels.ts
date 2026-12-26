// Los nombres visibles de los juegos y de los materiales, y cómo se dicen las cantidades.
import { MATERIALS, type Cost, type Material } from '../../engine/materials';

export const GAME_NAMES = { match: 'La despensa', hidden: 'Tras la persiana', wheel: 'Rosa de los vientos' } as const;

export const MATERIAL_NAMES: Record<Material, string> = {
  paint: 'Pintura',
  wood: 'Madera',
  fabric: 'Tela',
  plant: 'Plantas',
  tile: 'Baldosas',
};

export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const movesText = (n: number) => count(n, 'movimiento', 'movimientos');
export const spinsText = (n: number) => count(n, 'giro', 'giros');

/** «6 de madera y 4 de tela». */
export function costText(cost: Cost): string {
  const parts = MATERIALS.flatMap((material) => {
    const amount = cost[material];
    return amount ? [`${amount} de ${MATERIAL_NAMES[material].toLowerCase()}`] : [];
  });
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}` : (parts[0] ?? '');
}
