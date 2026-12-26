// Lo que el sistema de estilo promete y se puede comprobar sin pantalla.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { expect, test } from 'vitest';
import pairs from './pairs.json';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const css = (name: string) => read(`./${name}.css`).replaceAll(/\/\*[\s\S]*?\*\//g, '');
const tokens = new Map([...css('tokens').matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [dark, light] = [luminance(a), luminance(b)].toSorted((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

test('los colores base van en hexadecimal: los leen también el manifiesto y los íconos', () => {
  for (const [name, value] of tokens) if (name.startsWith('color-')) expect(value, name).toMatch(/^#[0-9a-f]{6}$/);
});
test('están las variables que usan las Etapas siguientes', () => {
  const names = ['rosa', 'ocre', 'terracota', 'persiana', 'mar'].map((name) => `color-${name}`);
  names.push('space-1', 'space-2', 'space-3', 'space-4', 'space-5', 'space-6');
  names.push('font-display', 'font-text', 'shadow-card', 'radius-vano', 'leading-body');
  for (const name of names) expect([...tokens.keys()]).toContain(name);
});
test.each(pairs)('contraste AA de $text sobre $on', ({ text, on, min }) => {
  expect(contrast(tokens.get(text)!, tokens.get(on)!)).toBeGreaterThanOrEqual(min);
});
test('la letra no se fija en px ni en pt: así crece con la del teléfono', () => {
  const rules = css('tokens') + css('base') + css('motion') + css('games') + css('house');
  expect(rules.match(/\bfont[\w-]*:[^;{}]*\d(px|pt)\b[^;{}]*/g)).toBeNull();
});
test('todo tamaño de letra va en rem, de 1 o más, o sale de una variable', () => {
  const rules = css('tokens') + css('base') + css('motion') + css('games') + css('house');
  const sizes = [...rules.matchAll(/(?<![\w-])(font-size|--font-base|--size-[\w-]+)\s*:\s*([^;{}]+)/g)];
  expect(sizes.length).toBeGreaterThan(5); // que se haya leído de verdad
  for (const [, name, value] of sizes) expect(value.trim(), name).toMatch(/^(var\(--[\w-]+\)|[1-9]\d*(\.\d+)?rem)$/);
});
test('las duraciones y las curvas salen solo de las variables', () => {
  const rules = (css('base') + css('motion') + css('games') + css('house')).replaceAll(
    /--(dur|ease|stagger)[\w-]*:[^;]+;/g,
    '',
  );
  expect(rules.match(/\b\d*\.?\d+m?s\b|cubic-bezier|linear\(|steps\(/g)).toBeNull();
});
test('la tipografía trae todas las letras del curso y pesa 120 KB o menos', () => {
  const fonts = css('fonts');
  const ranges = fonts
    .match(/unicode-range:[^;]+;/g)!
    .map((rule) =>
      [...rule.matchAll(/U\+([0-9A-F]+)(?:-([0-9A-F]+))?/g)].map((m) =>
        [m[1], m[2] ?? m[1]].map((hex) => Number.parseInt(hex, 16)),
      ),
    );
  const folder = new URL('../../content/', import.meta.url);
  const files = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.json'));
  const texts = files.map((name) => readFileSync(new URL(name.replaceAll('\\', '/'), folder), 'utf8'));
  for (const letter of new Set(Array.from(texts.join('')))) {
    const code = letter.codePointAt(0)!;
    for (const range of ranges)
      expect(
        range.some(([from, to]) => code >= from && code <= to),
        letter,
      ).toBe(true);
  }
  const paths = [...fonts.matchAll(/url\('(@fontsource[^']+\.woff2)'\)/g)].map((m) => m[1]);
  expect(paths).toHaveLength(ranges.length);
  const sizes = paths.map((path) => statSync(new URL(`../../node_modules/${path}`, import.meta.url)).size);
  expect(sizes.reduce((sum, size) => sum + size, 0)).toBeLessThanOrEqual(120 * 1024);
});
test('DESIGN.md trae lo que usan las Etapas siguientes', () => {
  for (const title of ['Dirección de arte 3D', 'Piezas de juego', 'Celebraciones'])
    expect(read('../../DESIGN.md')).toMatch(new RegExp(`^## ${title}$`, 'm'));
});
