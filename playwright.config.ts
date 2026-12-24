// Pruebas de punta a punta, contra lo compilado (`npm run build`) y servido por `npm run preview`.
import { defineConfig } from '@playwright/test';

const ORIGIN = 'http://localhost:4173';

export default defineConfig({
  testDir: 'e2e',
  // En GitHub, un `test.only` olvidado hace fallar la corrida en vez de saltarse el resto.
  forbidOnly: !!process.env.CI,
  // El Chrome instalado en el computador (tarea 1.1), con el tamaño de un teléfono.
  use: {
    baseURL: ORIGIN,
    channel: 'chrome',
    viewport: { width: 412, height: 915 },
    isMobile: true,
    hasTouch: true,
  },
  // Con el puerto ocupado falla en vez de correr contra lo que haya ahí.
  webServer: { command: 'npm run preview -- --strictPort', url: `${ORIGIN}/polilingo/` },
});
