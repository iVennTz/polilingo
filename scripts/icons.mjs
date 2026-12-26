// Íconos de la app: el retrato de Poli en un círculo sobre azul mar. `node scripts/icons.mjs` los deja en public/.
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const tokens = await readFile(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');
const token = (name) => tokens.match(new RegExp(`--${name}:\\s*([^;]+);`))[1];
const SIZE = 512;

/** El mismo dibujo de la app, con sus variables ya resueltas. */
async function portrait(diameter) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const vite = await createServer({ root, configFile: false, server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { Poli } = await vite.ssrLoadModule('/src/app/components/Poli.tsx');
    const svg = renderToStaticMarkup(createElement(Poli, { mood: 'alegre', size: diameter, title: '' }));
    return svg.replaceAll('var(--radius)', '0').replace(/var\(--([\w-]+)\)/g, (_, name) => token(name));
  } finally {
    await vite.close();
  }
}

// El enmascarable guarda el retrato dentro del círculo central del 80 % del ancho, lo que Android deja a salvo al
// recortarlo. En los demás el círculo es más grande: se ve mejor a tamaño chico.
const icon = async (radius) => `
  <svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
    <rect width="${SIZE}" height="${SIZE}" fill="${token('color-mar')}" />
    <clipPath id="circle"><circle cx="256" cy="256" r="${radius}" /></clipPath>
    <g clip-path="url(#circle)">
      <rect width="${SIZE}" height="${SIZE}" fill="${token('color-recess')}" />
      <g transform="translate(${SIZE / 2 - radius} ${SIZE / 2 - radius})">${await portrait(radius * 2)}</g>
    </g>
  </svg>`;

const ICONS = { 'icon-192.png': [192, 236], 'icon-512.png': [512, 236], 'icon-maskable-512.png': [512, 202] };

await mkdir(new URL('../public/', import.meta.url), { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  for (const [name, [size, radius]] of Object.entries(ICONS)) {
    await page.setViewportSize({ width: size, height: size });
    const uri = `data:image/svg+xml;base64,${Buffer.from(await icon(radius)).toString('base64')}`;
    await page.setContent(
      `<style>body { margin: 0 } img { display: block }</style><img src="${uri}" width="${size}" height="${size}" />`,
    );
    await page.locator('img').screenshot({ path: fileURLToPath(new URL(`../public/${name}`, import.meta.url)) });
  }
} finally {
  await browser.close();
}
