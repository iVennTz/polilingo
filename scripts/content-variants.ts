// `npm run content:variants -- content/units/uNN.json`: escribe en la unidad las variantes mecánicas que faltan.
import { resolve } from 'node:path';
import { addVariants } from '../src/content/files';

const [file] = process.argv.slice(2);
if (!file) {
  console.log('Falta la unidad: npm run content:variants -- content/units/uNN.json');
  process.exit(1);
}
const added = await addVariants(resolve(process.cwd(), file));
console.log(`content:variants: ${added} variantes agregadas en ${file}`);
