import babel from '@rolldown/plugin-babel';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
// La ruta se resuelve junto a este archivo, no desde la carpeta en que se ejecute el comando.
import pkg from './package.json' with { type: 'json' };

// Los colores del manifiesto salen de los mismos tokens que las pantallas.
const tokens = readFileSync(new URL('./src/styles/tokens.css', import.meta.url), 'utf8');
const token = (name: string) => tokens.match(new RegExp(`--${name}:\\s*([^;]+);`))![1];

export default defineConfig({
  base: '/polilingo/',
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    VitePWA({
      // El service worker se escribe a mano (src/sw.ts): la Etapa 6 le agrega recibir un respaldo compartido.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      // `globPatterns` ya toma los íconos: sin esto quedan dos veces en la lista.
      includeManifestIcons: false,
      injectManifest: {
        // Con `es`, el plugin usa una opción que Vite 8 da por obsoleta y la compilación avisa.
        rollupFormat: 'iife',
        // Todo lo estático queda guardado en la instalación, salvo lo que guardará la propia página: de los audios
        // entran los de la interfaz, y los de cada etapa del curso los baja la app.
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2,opus}'],
        // Three.js sí entra: la Casa se ve en 3D sin internet. La página de la prueba 3D y su script, no.
        globIgnores: ['audio/s*/**', 'models/**', 'pruebas/**', '**/prueba3d-*'],
      },
      manifest: {
        name: 'Polilingo',
        short_name: 'Polilingo',
        lang: 'es',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/polilingo/',
        scope: '/polilingo/',
        theme_color: token('color-bg'),
        background_color: token('color-bg'),
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  // La Casa pide Three.js recién al dibujarse: preparado desde el inicio, el servidor de desarrollo (y el de las pruebas)
  // no recarga la página al descubrirlo.
  optimizeDeps: { include: ['three'] },
  build: {
    // Three.js minificado pasa los 500 kB del aviso por defecto. Va en su propio trozo y solo lo pide quien lo usa.
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      // La app y, aparte, la página suelta de la prueba 3D. `index` conserva el nombre que ya tenía lo de la app.
      input: {
        index: resolve(import.meta.dirname, 'index.html'),
        prueba3d: resolve(import.meta.dirname, 'pruebas/3d.html'),
      },
      // Three.js en un trozo con nombre propio: lo pide la Casa al dibujarse, no la app al abrir.
      output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] } },
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(process.env.APP_VERSION || pkg.version),
  },
  test: {
    // Los dos heredan esta configuración (plugins, define y base).
    projects: [
      { test: { name: 'unit', environment: 'node', include: ['src/**/*.test.ts'] } },
      {
        test: {
          name: 'ui',
          include: ['src/**/*.test.tsx'],
          browser: {
            enabled: true,
            headless: true,
            // El Chrome instalado en el computador: no se descarga ningún navegador.
            // Sin tarjeta gráfica (el servidor de GitHub) dibuja en 3D por software solo si se le permite.
            provider: playwright({ launchOptions: { channel: 'chrome', args: ['--enable-unsafe-swiftshader'] } }),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
});
