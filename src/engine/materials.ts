// Los cinco materiales de la casa. Se ganan en los juegos (Etapa 5) y se guardan en `wallet.materials`.
export const MATERIALS = ['paint', 'wood', 'fabric', 'plant', 'tile'] as const;
export type Material = (typeof MATERIALS)[number];
export type Cost = Partial<Record<Material, number>>;
