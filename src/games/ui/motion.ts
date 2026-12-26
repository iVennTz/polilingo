/** Se lee al momento de jugar: ella puede cambiarlo sin cerrar la app. */
export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
