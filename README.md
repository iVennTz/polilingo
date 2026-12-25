# Polilingo

App web para que Poli aprenda italiano: un curso por lecciones cortas, con la interfaz en español de Chile. Se instala
en el teléfono como una app, funciona sin internet después de la primera carga y guarda el avance en el propio
teléfono. No tiene cuentas, analítica ni servicios pagados, y no hay un servidor propio detrás. Lo único que puede
salir a un tercero es la voz: el reconocimiento de Chrome, solo al tocar "Hablar", y el texto de una frase al
escucharla si la voz italiana del teléfono no es local.

Hoy trae la Etapa 1: el motor del curso y dos unidades piloto, con un estilo provisional. Está publicada en
<https://ivenntz.github.io/polilingo/>, con sus páginas de prueba de [voz](https://ivenntz.github.io/polilingo/#/prueba-voz)
y de [3D](https://ivenntz.github.io/polilingo/pruebas/3d.html).

## Comandos

Se necesita Node 24 o superior y Google Chrome instalado (las pruebas lo usan; no se descarga ningún navegador).

| Comando             | Qué hace                                                                           |
| ------------------- | ---------------------------------------------------------------------------------- |
| `npm ci`            | Instala las dependencias con las versiones exactas del proyecto                    |
| `npm run dev`       | Servidor de desarrollo. Ahí no hay service worker                                  |
| `npm run build`     | Compila a `dist/`                                                                  |
| `npm run preview`   | Sirve lo compilado en `http://localhost:4173/polilingo/`                           |
| `npm test`          | Pruebas de la lógica (Node) y de las pantallas (Chrome)                            |
| `npm run e2e`       | Pruebas de punta a punta. Antes: `npm run build`, y libres los puertos 4173 y 4174 |
| `npm run check`     | Oxlint y revisión del formato                                                      |
| `npm run format`    | Aplica el formato                                                                  |
| `npm run typecheck` | Revisa los tipos de la app y del service worker                                    |
| `npm run srs:sim`   | Imprime la curva de la simulación del repaso                                       |

Antes de cada commit pasan `check`, `typecheck`, `test`, `build` y `e2e`.

`e2e/update.spec.ts` compila dos veces (`dist-a` y `dist-b`) y las sirve con `node e2e/serve.mjs <carpeta> <puerto>`,
que permite cambiar de versión sin reiniciar. Es solo para pruebas locales.

## Cómo agregar una unidad

1. Crear `content/units/uNN.json` con la forma de `u01.json`; el detalle está en `src/content/schema.ts`. Los
   identificadores llevan el prefijo de la unidad (`uNN-w01`, `uNN-p01`, `uNN-l1`). Son estables: no se reutilizan ni
   se renumeran, porque el avance guardado los nombra.
2. Cumplir las reglas de `src/content/validate.ts`:
   - de 30 a 47 palabras, de 20 a 28 frases, de 6 a 10 líneas de diálogo, de 2 a 4 preguntas y 1 o 2 notas;
   - cinco lecciones: cuatro de contenido y la última de repaso, con las listas vacías;
   - cada palabra, cada frase y el diálogo en exactamente una lección de contenido, con hasta 12 palabras (11 en la
     del diálogo) y 7 frases por lección;
   - cada frase usa palabras ya presentadas, ninguna palabra repite una de otra unidad y cada nota sale en alguna
     lección.
3. Agregar `uNN` a `unitIds` de su etapa en `content/course.json`. El archivo de la unidad se carga solo.
4. Correr `npm test`. `src/content/real-content.test.ts` pide además:
   - que todo sustantivo tenga género. Si vale para los dos, como «nipote» (`u02-w13`), va sin `gender` y su
     identificador se exceptúa en esa prueba;
   - que la respuesta correcta de las preguntas del diálogo no esté siempre en el mismo lugar;
   - que cada nota la ilustren al menos tres frases;
   - que cada lección de contenido tenga al menos dos palabras que aparezcan tal cual, sueltas, en alguna de sus frases
     (de ahí salen los dos ejercicios de completar) y al menos dos frases de tres palabras o más (las de ordenar);
   - que, armada con varias semillas, cada lección salga completa (15 ejercicios; 12 el repaso) y pase por todas sus
     palabras y frases;
   - que `u01` y `u02` sigan siendo las primeras (los números van con dos dígitos) y que `u02`, la de la familia, los
     nombre a todos.
5. Revisar el italiano antes de publicarlo. La revisión de las dos primeras unidades quedó en `content/review-log.md`.

## Banderas de depuración

Van antes del `#`, por ejemplo `/polilingo/?debug=1&seed=1#/leccion/u01-l1`.

- `?debug=1` expone `window.__polilingo`: `state()` (el estado completo), `currentExercise()` (el ejercicio a la vista,
  con su respuesta) y `finishOnboarding()` (salta la bienvenida). Lo usan las pruebas de punta a punta. Sin la bandera
  no hay nada expuesto.
- `?seed=N` fija el azar: la misma lección arma los mismos ejercicios en el mismo orden.

`#/prueba-voz` es la página que prueba las voces, el reconocimiento y el teclado del teléfono.

`pruebas/3d.html` (bajo `/polilingo/`) es la página suelta que mide el 3D en el teléfono. No es una ruta de la app, no
queda guardada para usarse sin internet y se retira con la Etapa 4.

## Publicación

Regla del 2026-12-23: el push que publica lo ejecuta el agente, por delegación de Pablo, y **cada publicación necesita
su sí en la conversación** de esa publicación, salvo que su pedido ya la incluya. Sin ese sí no hay push, repo remoto
ni deploy.

Publicar es hacer push a `main`: `.github/workflows/deploy.yml` corre las pruebas y, solo si pasan, publica en GitHub
Pages bajo `/polilingo/`. Como el repo es público y un historial publicado no se
despublica, antes de cada push se revisa todo el historial: sin material privado y sin credenciales.

## Licencias

Los avisos de las librerías que viajan en lo compilado están en [`public/LICENSES.md`](public/LICENSES.md), que se
publica con la app. `src/licenses.test.ts` falla si falta alguno o si una actualización deja uno atrasado.

## Qué queda para las Etapas siguientes

| Etapa | Qué entrega                                                                                                                     |
| ----- | ------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Publicada; falta hacer una lección en un teléfono                                                                               |
| 0     | Pruebas de riesgo: la voz y el 3D en el teléfono, y el plano desde un video                                                     |
| 1b    | Voz grabada y "escucha y repite" cuando no hay reconocimiento                                                                   |
| 2     | Dirección creativa: el estilo definitivo y el personaje                                                                         |
| 3     | El contenido completo (38 unidades más), prueba de nivel y saltar etapas del curso                                              |
| 4     | La casa: una maqueta 3D que se va decorando                                                                                     |
| 5     | Juegos (combinar tres, frase escondida y ruleta) y la economía completa. Puntos, movimientos, materiales y giros ya se acumulan |
| 6     | Pulido: cartas, sonidos, celebraciones, accesibilidad y recuperar el respaldo compartiéndolo                                    |
| 7     | Revisión independiente, publicación final y entrega                                                                             |

Desde la primera publicación, todo dato nuevo del estado guardado sube su versión, convierte la anterior en `migrate`
y repite la prueba de actualización partiendo de `e2e/fixtures/state-vN.json`.

## Versiones instaladas

React 19.3.1, Vite 8.4.4, TypeScript 7.0.2, Zod 4.6.7, idb 8.0.4, ts-fsrs 6.0.1, vite-plugin-pwa 2.0.0, Workbox 7.4.1,
Vitest 5.1.2, Playwright 1.66.0, Oxlint 1.98.0, Oxfmt 0.83.0 y Three.js 0.187.0 (con `@types/three` 0.187.0).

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

### Tarea 1.17: pruebas de punta a punta

- **Las pruebas responden leyendo el ejercicio** (`window.__polilingo`), no el texto del contenido: cambiar una unidad
  no las rompe.
- **La barra de avance se encoge** (`width: 0` en `base.css`): con su ancho propio, desde letra al 150 % empujaba la
  lección fuera de la pantalla.

### Tarea 1.17b: página de la prueba 3D

- **Three.js 0.187.0.** La 0.188.0 se publicó el 2026-12-21 y al instalar no cumplía los 7 días.
- **Fuera de la instalación por nombre.** La página es la segunda entrada de la compilación (`prueba3d`) y Three.js va
  en su trozo (`three`): `globIgnores` deja fuera los dos y `pruebas/**`, y el service worker no responde las
  navegaciones de `pruebas/` con la app.
- **Aviso de tamaño en 600 kB.** El trozo de Three.js pasa los 500 kB del aviso por defecto y solo lo pide quien lo
  usa.
- **Qué se mide.** El promedio es cuadros sobre tiempo en los últimos 5 segundos; el mínimo, el del cuadro que más
  tardó. Se dibujan siempre los 30 objetos enteros, para que las caras sean las que dice el botón.
- **Al recuperar el contexto gráfico,** `WebGLRenderer` rehace su estado y pierde lo puesto con `setClearColor`: el
  fondo va en `scene.background`. Vale también para la Casa (Etapa 4). Al cambiar de escena después de una pérdida,
  Chrome avisa en consola que se intentó borrar objetos del contexto anterior; no afecta lo que se dibuja.
