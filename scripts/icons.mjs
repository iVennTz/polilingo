// Íconos provisionales, una P sobre color liso: `node scripts/icons.mjs` los deja en public/. La Etapa 2 los reemplaza.
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const tokens = await readFile(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');
const token = (name) => tokens.match(new RegExp(`--${name}:\\s*([^;]+);`))[1];

// Dibujada como trazo para no depender de las tipografías del computador. Queda dentro del círculo central de 80 % del
// ancho, que es lo que el recorte de Android (ícono maskable) deja a salvo.
const svg = (size) => `
  <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
    <rect width="100" height="100" fill="${token('color-primary')}" />
    <path fill="${token('color-on-primary')}" fill-rule="evenodd"
      d="M31.5 24H51.5a17 17 0 0 1 0 34H43V76H31.5ZM43 35V47H51.5a6 6 0 0 0 0-12Z" />
  </svg>`;

const ICONS = { 'icon-192.png': 192, 'icon-512.png': 512, 'icon-maskable-512.png': 512 };

await mkdir(new URL('../public/', import.meta.url), { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  for (const [name, size] of Object.entries(ICONS)) {
    await page.setContent(`<style>body { margin: 0 } svg { display: block }</style>${svg(size)}`);
    await page.locator('svg').screenshot({ path: fileURLToPath(new URL(`../public/${name}`, import.meta.url)) });
  }
} finally {
  await browser.close();
}
