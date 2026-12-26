// `npm run content:lock`: suma al candado (content/ids.lock.json) los identificadores nuevos.
import { lockIds } from '../src/content/files';

const { added, missing } = await lockIds(process.cwd());
for (const id of missing) console.log(`falta ${id}, que ya estaba en el candado`);
console.log(`content:lock: ${added} identificadores nuevos, ${missing.length} que faltan`);
if (missing.length > 0) process.exitCode = 1;
