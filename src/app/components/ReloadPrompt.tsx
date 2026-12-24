// Los avisos del service worker: la app quedó lista para usarse sin internet, o hay una versión nueva. Es el único
// lugar que lo registra.
import { useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useApp } from '../store';
import { Button } from './Button';
import { Notice } from './Notice';

export function ReloadPrompt({ reload = () => location.reload() }: { reload?: () => void }) {
  const { unsavedProgress } = useApp();
  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady],
    updateServiceWorker,
  } = useRegisterSW({
    // El plugin recargaría solo cuando la versión nueva toma el control, aunque la haya pedido otra ventana y aquí
    // haya avance sin guardar. La recarga la hace `update`, en la ventana donde ella tocó el botón.
    onNeedReload: () => {},
  });

  useEffect(() => {
    // Una app que queda abierta días no se entera sola de una versión nueva.
    const lookForUpdate = () => {
      if (document.visibilityState !== 'visible' || !('serviceWorker' in navigator)) return;
      void navigator.serviceWorker
        .getRegistration()
        .then((registration) => registration?.update())
        // Sin conexión falla: se vuelve a buscar la próxima vez.
        .catch(() => {});
    };
    document.addEventListener('visibilitychange', lookForUpdate);
    return () => document.removeEventListener('visibilitychange', lookForUpdate);
  }, []);

  async function update() {
    const registration = await navigator.serviceWorker.getRegistration();
    // Sin una versión en espera, ya la activó otra ventana: basta recargar.
    if (!registration?.waiting) {
      reload();
      return;
    }
    // El plugin no avisa del cambio de control si en la primera visita la página todavía no tenía service worker.
    navigator.serviceWorker.addEventListener('controllerchange', () => reload(), { once: true });
    await updateServiceWorker(true);
  }

  return (
    <>
      {offlineReady && <Notice>Lista para usarse sin internet</Notice>}
      {needRefresh && (
        <Notice>
          <span>Hay una versión nueva</span>{' '}
          {!unsavedProgress && <Button onClick={() => void update()}>Actualizar</Button>}
        </Notice>
      )}
    </>
  );
}
