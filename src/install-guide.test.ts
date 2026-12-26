// La guía de instalación cita la app entre «comillas»: cada texto tiene que existir tal cual en las pantallas.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const files = import.meta.glob<string>(['./**/*.tsx', '!./**/*.test.tsx', '!./test/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
});
// Sin los comentarios, que también nombran botones.
const code = Object.values(files)
  .join('\n')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|\s)\/\/.*$/gm, '');
const guide = readFileSync('docs/instalar.md', 'utf8');
const quoted = [...new Set([...guide.matchAll(/«([^»]+)»/g)].map(([, text]) => text))].filter(
  (text) => text !== 'comillas',
);

test.each(quoted)('«%s» está en la app', (text) => {
  // Entero: entre etiquetas o entre comillas, no como parte de otro texto.
  const whole = text.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
  expect(code).toMatch(new RegExp(String.raw`[>'"]\s*${whole}\s*[<'"]`));
});
