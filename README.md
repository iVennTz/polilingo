# Polilingo

## Decisiones

Lo que se eligió en cada tarea y por qué. Las tareas siguientes suman lo suyo.

### Tarea 1.1: proyecto base

- **Versiones.** `.npmrc` fija `save-exact=true` y `min-release-age=7` (días): todo queda con versión exacta y npm
  instala lo más nuevo que lleve 7 días o más publicado. Cada actualización va en su propio commit.
- **TypeScript 7.0.2.** La 7.1.2 se publicó el 2026-12-17 y al instalar no cumplía los 7 días. No hizo falta volver
  a la 6.x: las herramientas del proyecto funcionan con la 7.
- **React Compiler activo,** con `reactCompilerPreset` sobre `@rolldown/plugin-babel`. Oxlint trae sus reglas y
  `npm run check` rechaza el código que las viola. `@babel/core` va en la 7, la versión mayor que pide
  `babel-plugin-react-compiler`.
- **Formato con Oxfmt** (comillas simples y 120 columnas). No hizo falta Biome.
- **Pruebas en el navegador con el Chrome instalado** (`channel: 'chrome'`): no se descarga ningún navegador.
- **Reglas de Oxlint.** Categorías `correctness` y `suspicious` como error, con reglas de tipos. Se apagan dos:
  `react/react-in-jsx-scope` (con el JSX automático no se importa React en cada archivo) y
  `eslint/no-underscore-dangle` (choca con `__APP_VERSION__` y `window.__polilingo`). Se encienden además
  `react/rules-of-hooks` y `react/unsupported-syntax`, que esas categorías no incluyen.
- **Fin de línea LF** (`.gitattributes`). Este computador tiene `core.autocrlf=true`: sin fijarlo, un checkout deja
  CRLF y el formateador rechaza los archivos.
- **Esquema estricto** (`z.strictObject`): un campo mal escrito en el contenido falla en vez de perderse en
  silencio. El esquema revisa formas y prefijos; que lo referenciado exista lo revisa `validate.ts`.
