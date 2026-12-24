// El service worker: guarda la app para usarla sin internet. Nunca se actualiza solo.
import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare const self: ServiceWorkerGlobalScope;

// La lista la inyecta la compilación (vite.config.ts).
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Cualquier navegación recibe la app, salvo las de `pruebas/`, que son páginas sueltas, y la de los avisos de licencias:
// esas salen a la red. Las rutas de Workbox atienden solo GET: el HEAD con que `syncClock` lee la hora del servidor sale
// siempre a la red.
const denylist = [/^\/polilingo\/pruebas\//, /^\/polilingo\/LICENSES\.md$/];
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html'), { denylist }));

// La versión nueva toma el mando solo cuando la página se lo pide.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting();
});

// Desde la primera visita la página abierta queda atendida, sin tener que recargar.
clientsClaim();
