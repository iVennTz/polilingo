// Servidor de la prueba de actualización: `node e2e/serve.mjs <carpeta> <puerto>`.
// Sirve la carpeta bajo /polilingo/ y `POST /__swap {"dir": "<otra>"}` la cambia sin reiniciar.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

const BASE = '/polilingo/';
const TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.opus': 'audio/ogg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

const [dir, port] = process.argv.slice(2);
let root = resolve(dir);

/** El archivo pedido; lo que no es un archivo de la carpeta recibe `index.html`. */
async function fileFor(pathname) {
  const path = join(root, pathname.slice(BASE.length));
  if (path.startsWith(root + sep)) {
    try {
      return { path, body: await readFile(path) };
    } catch {
      // No existe o es una carpeta.
    }
  }
  const index = join(root, 'index.html');
  return { path: index, body: await readFile(index) };
}

async function respond(request, response) {
  const { pathname } = new URL(request.url, 'http://localhost');
  if (request.method === 'POST' && pathname === '/__swap') {
    const chunks = await Array.fromAsync(request);
    root = resolve(JSON.parse(Buffer.concat(chunks)).dir);
    response.writeHead(204).end();
    return;
  }
  if (!pathname.startsWith(BASE)) {
    response.writeHead(404).end();
    return;
  }
  const { path, body } = await fileFor(pathname);
  // Sin caché: el navegador tiene que ver de inmediato un service worker nuevo.
  response.writeHead(200, {
    'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  response.end(request.method === 'HEAD' ? undefined : body);
}

// Solo en este computador: `/__swap` acepta cualquier carpeta.
createServer((request, response) => {
  respond(request, response).catch((error) => {
    console.error(error);
    response.writeHead(500).end();
  });
}).listen(Number(port), 'localhost');
