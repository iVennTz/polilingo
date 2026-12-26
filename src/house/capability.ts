// Qué puede mostrar este teléfono. No importa Three.js: la pantalla lo pregunta antes de cargar la escena.
import type { HouseMode } from '../storage/state';

export type Capability = 'full' | 'none';

/** Sin WebGL 2, 'none'. El contexto de la sonda se devuelve: el navegador admite pocos a la vez. */
export function detectCapability(): Capability {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return 'none';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return 'full';
  } catch {
    return 'none';
  }
}

/** Cuánto tiempo dibujado hace falta para un veredicto. */
const WINDOW_MS = 3000;
/** Un hueco más largo entre dos cuadros es otra app encima, no un teléfono lento. */
const GAP_MS = 1000;
const MIN_FPS = 20;

export interface FpsWatch {
  /** `slow` si en 3 segundos dibujados el promedio baja de 20 cuadros por segundo; `steady` si no; antes, `ok`. */
  frame(at: number, animating: boolean): 'ok' | 'slow' | 'steady';
}

/** Mide solo mientras algo se anima: con la casa quieta no hay cuadros que contar. */
export function createFpsWatch(): FpsWatch {
  let last: number | null = null;
  let elapsed = 0;
  let frames = 0;
  return {
    frame(at, animating) {
      const gap = last === null ? null : at - last;
      last = animating ? at : null;
      if (!animating || gap === null || gap > GAP_MS) return 'ok';
      elapsed += gap;
      frames++;
      if (elapsed < WINDOW_MS) return 'ok';
      const fps = (frames * 1000) / elapsed;
      elapsed = 0;
      frames = 0;
      return fps < MIN_FPS ? 'slow' : 'steady';
    },
  };
}

/** Al primer tropiezo queda para reintentar cuando se abra la app de nuevo; al segundo, en modo simple. */
export function nextHouseMode(mode: HouseMode, verdict: 'slow' | 'steady'): HouseMode {
  if (mode === 'list') return 'list';
  if (verdict === 'steady') return 'auto';
  return mode === 'retry' ? 'list' : 'retry';
}
