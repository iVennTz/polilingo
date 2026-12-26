// La casa en 3D. Es lo único que trae Three.js a la app: la Casa carga este módulo recién cuando lo va a mostrar.
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { HouseData } from '../content/schema';
import { createFpsWatch } from './capability';
import { buildScene, type HouseScene } from './scene/build';
import type { HouseState, HouseStatus } from './unlocks';

/** Cuánto se espera a que vuelva el contexto gráfico, con la app a la vista. */
const RESTORE_MS = 3000;
/** Tope de la medida: con la app tapada, o casi sin cuadros, puede no haber veredicto. */
const MEASURE_MAX_MS = 10_000;

declare global {
  interface Window {
    /** Con `?debug=1`. Sigue disponible al salir de la Casa, para comprobar que no quedó nada en la memoria gráfica. */
    __casa?: { stats: HouseScene['stats']; loseContext(): void; restoreContext(): void };
  }
}

export interface HouseViewProps {
  data: HouseData;
  status: HouseStatus;
  house: HouseState;
  /** Mide si el teléfono la dibuja con soltura, y avisa una vez con `onVerdict`. */
  measure: boolean;
  onVerdict: (verdict: 'slow' | 'steady') => void;
  /** No se pudo dibujar: no hubo contexto gráfico, o se perdió y no volvió. */
  onFail: () => void;
}

export function HouseView({ data, status, house, measure, onVerdict, onFail }: HouseViewProps) {
  const holder = useRef<HTMLDivElement>(null);
  const current = useRef<HouseScene>(null);
  const [debug] = useState(() => new URLSearchParams(location.search).get('debug') === '1');
  const [fps, setFps] = useState<number | null>(null);
  const fail = useEffectEvent(onFail);
  const verdictReached = useEffectEvent(onVerdict);
  const show = useEffectEvent(() => current.current?.update(status, house));
  const wantsMeasure = useEffectEvent(() => measure);

  useEffect(() => {
    // Un lienzo nuevo cada vez: así al salir se puede soltar su contexto, y el navegador admite pocos a la vez.
    const canvas = document.createElement('canvas');
    const frame = holder.current!;
    frame.append(canvas);
    const watch = createFpsWatch();
    let measuring: number | null = null; // desde cuándo
    let second = { from: 0, frames: 0 };

    function onFrame(at: number, animating: boolean) {
      const verdict = watch.frame(at, animating);
      if (!animating) {
        // El primer cuadro trae la carga y no se mide. La casa no se mueve sola, así que para medir se redibuja igual
        // durante unos segundos: no se nota y vale también con movimiento reducido.
        if (measuring === null && wantsMeasure()) {
          measuring = at;
          second = { from: at, frames: 0 };
          scene.animate(true);
        }
        return;
      }
      second.frames++;
      if (debug && at - second.from >= 1000) {
        setFps(Math.round((second.frames * 1000) / (at - second.from)));
        second = { from: at, frames: 0 };
      }
      if (verdict === 'ok' && at - measuring! < MEASURE_MAX_MS) return;
      scene.animate(false);
      if (verdict !== 'ok') verdictReached(verdict);
    }

    let scene: HouseScene;
    try {
      scene = buildScene(canvas, data, { onFrame, onError: () => fail() });
    } catch {
      canvas.remove();
      fail();
      return undefined;
    }
    current.current = scene;
    show();

    const sizes = new ResizeObserver(([{ contentRect }]) =>
      scene.resize(contentRect.width, contentRect.height, window.devicePixelRatio),
    );
    sizes.observe(frame);

    // Android puede quitar el contexto con otra app encima: la espera corre solo con esta a la vista.
    let lost = false;
    let timer = 0;
    const wait = () => {
      clearTimeout(timer);
      if (lost && !document.hidden) timer = window.setTimeout(() => fail(), RESTORE_MS);
    };
    const onLost = () => {
      lost = true;
      wait();
    };
    const onRestored = () => {
      lost = false;
      clearTimeout(timer);
    };
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);
    document.addEventListener('visibilitychange', wait);

    const context = canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context');
    if (debug)
      window.__casa = {
        stats: () => scene.stats(),
        loseContext: () => context?.loseContext(),
        restoreContext: () => context?.restoreContext(),
      };

    return () => {
      sizes.disconnect();
      clearTimeout(timer);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      document.removeEventListener('visibilitychange', wait);
      current.current = null;
      scene.dispose();
      context?.loseContext();
      canvas.remove();
    };
  }, [data, debug]);

  useEffect(() => {
    current.current?.update(status, house);
  }, [status, house]);

  return (
    <>
      <div ref={holder} className="house-3d" role="img" aria-label="La casa de Poli, vista desde arriba" />
      {debug && (
        <p className="quiet" data-testid="fps">
          {fps === null ? 'Midiendo cuadros…' : `${fps} cuadros por segundo`}
        </p>
      )}
    </>
  );
}
