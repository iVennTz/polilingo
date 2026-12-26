// La marca de «3D en pantalla». Si el 3D tumba la pestaña no hay error que atrapar: queda la marca, y al abrir de nuevo
// se sabe. Va en `localStorage`, y no en el estado, porque tiene que quedar escrita antes de dibujar y es de este
// teléfono: no viaja en el respaldo.
const KEY = 'polilingo-3d';

/** La última vez que la Casa se vio en 3D, la app se cayó. */
export function crashedIn3d(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

function mark(on: boolean): void {
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    // Sin dónde anotarlo, la Casa sigue como si nada.
  }
}

/** Quita la marca. */
export const forgetCrash = () => mark(false);

const sync = () => mark(!document.hidden);

/**
 * Deja la marca mientras el 3D esté a la vista, y devuelve cómo cerrarla. Con la app tapada se quita: ahí Android la
 * cierra cuando quiere, y ella también, sin que el 3D tenga la culpa.
 */
export function begin3d(): () => void {
  sync();
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pageshow', sync);
  window.addEventListener('pagehide', forgetCrash);
  return () => {
    document.removeEventListener('visibilitychange', sync);
    window.removeEventListener('pageshow', sync);
    window.removeEventListener('pagehide', forgetCrash);
    forgetCrash();
  };
}
