# Polilingo

App web para que Poli aprenda italiano: un curso por lecciones cortas, con la interfaz en español de Chile. Se instala
en el teléfono como una app, funciona sin internet después de la primera carga y guarda el avance en el propio
teléfono. No tiene cuentas, analítica ni servicios pagados, y no hay un servidor propio detrás. El italiano suena con
la voz italiana del teléfono; cuando haya voces grabadas sonarán ellas, y la del teléfono quedará de respaldo. Lo único que puede salir a un
tercero es la voz: el reconocimiento de Chrome, solo al tocar "Hablar", y el texto de una frase cuando suena con la voz
del teléfono y esa voz no es local. La grabación de "escucha y repite" no sale del teléfono ni se guarda.

Trae el motor del curso y dos unidades piloto, ya con su diseño; las voces grabadas vienen después. Se publica en
<https://ivenntz.github.io/polilingo/>, con sus páginas de prueba de [voz](https://ivenntz.github.io/polilingo/#/prueba-voz)
y de [3D](https://ivenntz.github.io/polilingo/pruebas/3d.html).

## Comandos

Se necesita Node 24 o superior y Google Chrome instalado (las pruebas lo usan; no se descarga ningún navegador).

| Comando                    | Qué hace                                                                               |
| -------------------------- | -------------------------------------------------------------------------------------- |
| `npm ci`                   | Instala las dependencias con las versiones exactas del proyecto                        |
| `npm run dev`              | Servidor de desarrollo. Ahí no hay service worker                                      |
| `npm run build`            | Compila a `dist/`                                                                      |
| `npm run preview`          | Sirve lo compilado en `http://localhost:4173/polilingo/`                               |
| `npm test`                 | Pruebas de la lógica (Node) y de las pantallas (Chrome)                                |
| `npm run e2e`              | Pruebas de punta a punta. Antes: `npm run build`, y libres los puertos 4173 y 4174     |
| `npm run check`            | Oxlint y revisión del formato                                                          |
| `npm run format`           | Aplica el formato                                                                      |
| `npm run typecheck`        | Revisa los tipos de la app y del service worker                                        |
| `npm run srs:sim`          | Imprime la curva de la simulación del repaso                                           |
| `npm run plan:check`       | Revisa el reparto del curso (`content/plan/syllabus.json`)                             |
| `npm run content:check`    | Revisa el curso entero o, con `-- content/units/uNN.json`, una unidad                  |
| `npm run content:variants` | Con `-- content/units/uNN.json`, escribe las variantes mecánicas que faltan            |
| `npm run content:lexicon`  | Comprueba el italiano de las unidades y del reparto contra los diccionarios            |
| `npm run content:family`   | Textos sobre la familia que faltan por leer (`--material ../../material`, o `--count`) |
| `npm run content:review`   | Cuánto de una unidad cubre una revisión (o `--since`, `--italian`)                     |
| `npm run content:lock`     | Suma al candado los identificadores nuevos                                             |
| `npm run e2e:visual`       | Compara las pantallas con las capturas de referencia. Antes: `npm run build`           |
| `npm run e2e:webgl`        | Pruebas de la casa en 3D; solo en este computador. Antes: `npm run build`              |
| `npm run audio`            | Genera los audios que faltan y borra los que sobran                                    |
| `npm run audio:check`      | Revisa que estén al día y dice cuánto pesan; sin voces grabadas, que no sobre ninguno  |
| `npm run audio:verify`     | Marca los audios que no convencen                                                      |

Antes de cada commit pasan `check`, `typecheck`, `test`, `build` y `e2e`.

Las capturas de referencia viven en `e2e/visual.spec.ts-snapshots/` y son de Windows: no corren al publicar. Cuando un
cambio de diseño es a propósito, se regeneran con `npm run build` y `npm run e2e:visual -- --update-snapshots`, siempre
compilando antes, y se mira cada una antes de guardarla.

`e2e/update.spec.ts` compila dos veces (`dist-a` y `dist-b`) y las sirve con `node e2e/serve.mjs <carpeta> <puerto>`,
que permite cambiar de versión sin reiniciar. Es solo para pruebas locales.

## Cómo agregar una unidad

1. **Reparto.** La unidad tiene que estar en `content/plan/syllabus.json`, que dice qué enseña: palabras, lecciones,
   glosas y si admite a la familia. `npm run plan:check` lo revisa.
2. **Unidad.** Crear `content/units/uNN.json` con la forma de `u01.json`; el detalle está en `src/content/schema.ts`.
   Los identificadores llevan el prefijo de la unidad (`uNN-w01`, `uNN-p01`, `uNN-l1`). Son estables: no se reutilizan
   ni se renumeran, porque el avance guardado los nombra. Las formas conjugadas van en `forms` de su palabra, o en
   `newForms` de la unidad si las estrena sobre una palabra de otra. Las reglas están en `src/content/validate.ts`,
   `validate-plan.ts` y `playable.ts`: entre ellas, de 30 a 47 palabras, de 20 a 28 frases, de 6 a 10 líneas de diálogo,
   de 2 a 4 preguntas, 1 o 2 notas, cinco lecciones (la última de repaso) y cada nota ilustrada por tres frases.
3. **Variantes.** `npm run content:variants -- content/units/uNN.json` escribe las mecánicas que falten. La que quede mal
   en una frase se saca con `noVariants` y su motivo.
4. **Revisión automática.** `npm run content:check -- content/units/uNN.json`. Los errores se corrigen; los avisos van a
   las revisiones. `npm run content:lexicon` comprueba además que cada palabra exista: la que falte y esté bien va a
   `content/plan/lexicon-ok.json` con su motivo.
5. **Dos revisiones** del italiano, sin verse entre sí: gramática, y naturalidad, registro y traducción. El registro
   queda en `content/review-log.md`. `npm run content:review` comprueba que cada una cubra toda la unidad. Desde `u03`
   la familia sale en 4 frases a lo más (`npm run content:family -- --count`), y lo que la nombra lo lee Pablo antes de
   publicarse.
6. **`course.json`.** Agregar `uNN` a `unitIds` de su etapa y correr `npm run content:check`, que revisa el curso
   entero. Un aviso que se queda va a `content/review/accepted.json` con su motivo.
7. **Candado.** `npm run content:lock` suma los identificadores nuevos a `content/ids.lock.json`. Desde ahí ninguno puede
   desaparecer.
8. **Audio.** Anotar la unidad en `content/audio-pending.json`, y también cualquier otra cuyo texto italiano haya
   cambiado. Una unidad pendiente se publica igual: lo que no tenga audio suena con la voz del teléfono.

`npm test` revisa lo mismo que `content:check` sobre todo lo que haya en `content/units/`, y además que `u01` y `u02`
sigan siendo las primeras y que `u02`, la de la familia, los nombre a todos.

## Los audios

Se generan en este computador y van en el repo: `public/audio/` (`s1/`, `s2/`… por etapa del curso y `ui/`, los de la
interfaz) y su índice, `content/audio.json`.

**Hoy no hay ninguno.** Por decisión de Pablo del 2026-12-25 la app se publica con la voz italiana del teléfono: el índice
dice `"voice": null`, todas las unidades están en `content/audio-pending.json` y la app no baja ni avisa nada de audios.
Si el teléfono no tiene voz italiana, la lección lo dice una vez y sigue sin ejercicios de escuchar.

Para sumar las voces: `npm run audio -- --voz <voz>` la primera vez (después usa la del índice), `npm run audio:verify`,
dejar `content/audio-pending.json` en `[]`, poner el aviso de la voz en `public/LICENSES.md` bajo `## Audios en italiano`
y correr `npm run audio:check`. La app y las pruebas cambian solas a los audios. La voz `prueba`, que solo pita, sirve
para probar el generador: `npm test` falla si queda en el índice.

Para generarlos se necesitan `uv` y FFmpeg. Los modelos de voz y de reconocimiento van en `material/voz/modelos/`, o en
`voz/modelos/` dentro de la carpeta que diga `--material`; `material/` no entra en el repo.

Al agregar o corregir un texto:

1. `npm run audio`.
2. `npm run audio:verify`.
3. Si la unidad estaba en `content/audio-pending.json`, sacarla de ahí.

Con un audio marcado:

- `npm run audio -- --oir` arma en `material/voz/oir/` la página para oírlo. Si está bien o mal lo dice Pablo.
- Si está mal: su clave y cómo se dice van en `tools/voz/pronunciacion.json`, y `npm run audio`. Después lo oye de nuevo.
- Si está bien: su clave y su archivo van en `tools/voz/aprobados.json`.
- Nunca se borra un archivo a mano para rehacerlo: la síntesis no sale idéntica dos veces y, como el nombre no cambia,
  el teléfono seguiría con el anterior.

En el teléfono, los de cada etapa del curso los guarda la página con Cache Storage: los de la etapa de su próxima
lección y, cuando le queda una unidad, también los de la siguiente. Los de `audio/ui/` entran en la instalación.

El formato es Opus mono a 24 kbps, con un presupuesto de 12 KB por audio en promedio, 5 MB por etapa del curso y 40 MB
en total.

`USE_RECOGNITION`, en `src/engine/spoken.ts`, apaga el reconocimiento de voz en toda la app: hablar pasa a ser siempre
"escucha y repite".

## Peso y arranque

Medido el 2026-12-25 con las 40 unidades: `dist/assets/index-*.js` pesa 1,61 MB (388 KB con gzip). No puede pasar de
2 MiB, porque Workbox no guardaría el archivo para usarlo sin internet. El 3D de la Casa va aparte y se pide al
dibujarla: Three.js, 0,58 MB, y `HouseView`, 0,05 MB. Con el procesador frenado 4 veces y sin service worker,
"Continuar" se ve entre 0,5 y 0,8 segundos después de abrir en la Casa (tres cargas contra `npm run preview`); el límite
es de 2 segundos.

## Banderas de depuración

Van antes del `#`, por ejemplo `/polilingo/?debug=1&seed=1#/leccion/u01-l1`.

- `?debug=1` expone `window.__polilingo`: `state()` (el estado completo), `currentExercise()` (el ejercicio a la vista,
  con su respuesta) y `finishOnboarding()` (salta la bienvenida). Lo usan las pruebas de punta a punta. Sin la bandera
  no hay nada expuesto.
- `?debug=1` también muestra en la Casa los cuadros por segundo y expone `window.__casa`: `stats()`, `loseContext()` y
  `restoreContext()`.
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
Vitest 5.1.2, Playwright 1.66.0, Oxlint 1.98.0, Oxfmt 0.83.0, Three.js 0.187.0 (con `@types/three` 0.187.0) y la
tipografía `@fontsource-variable/atkinson-hyperlegible-next` 5.3.1 (OFL-1.1).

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
- **Fuera de la instalación por nombre.** La página es la segunda entrada de la compilación (`prueba3d`): `globIgnores`
  la deja fuera junto con `pruebas/**`, y el service worker no responde las navegaciones de `pruebas/` con la app.
  Three.js va en su trozo (`three`) y desde la tarea 4.8 sí entra a la instalación.
- **Aviso de tamaño en 600 kB.** El trozo de Three.js pasa los 500 kB del aviso por defecto y solo lo pide quien lo
  usa.
- **Qué se mide.** El promedio es cuadros sobre tiempo en los últimos 5 segundos; el mínimo, el del cuadro que más
  tardó. Se dibujan siempre los 30 objetos enteros, para que las caras sean las que dice el botón.
- **Al recuperar el contexto gráfico,** `WebGLRenderer` rehace su estado y pierde lo puesto con `setClearColor`: el
  fondo va en `scene.background`. Vale también para la Casa (Etapa 4). Al cambiar de escena después de una pérdida,
  Chrome avisa en consola que se intentó borrar objetos del contexto anterior; no afecta lo que se dibuja.

### Tareas 4.8 y 4.10: la casa en 3D

- **Carga aparte.** `Home` pide `src/house/HouseView.tsx`, y con él Three.js, recién al mostrar la Casa. Los dos trozos
  van en la instalación: abre en 3D sin internet.
- **El plano es el respaldo.** Va si no hay WebGL 2, si el módulo no carga, si el contexto gráfico no vuelve en 3
  segundos, si el 3D anda lento o si ella elige el modo simple. La lista de lugares es la misma en los dos casos.
- **Si el 3D tumba la pestaña** no hay error que atrapar. Mientras se ve queda una marca en `localStorage`
  (`src/house/attempt.ts`), que se quita al salir de la Casa y con la app tapada. Si al abrir sigue ahí, la casa pasa al
  modo simple y se queda en él hasta que ella lo cambie en Yo: reintentar solo podría volver a botar la app.
- **Cómo se mide sin animación.** La casa todavía no se mueve (la tarea 4.9 no está hecha). La primera vez que se ve
  desde que se abrió la app se redibuja igual durante 3 segundos y se cuentan los cuadros; después queda quieta. No se
  nota y vale con movimiento reducido.
- **Un lienzo por entrada.** Al salir se suelta su contexto gráfico: Three.js se queda con unas texturas de un píxel que
  solo se van con él, y el navegador admite pocos contextos a la vez.

### Tarea 2.3: sistema de diseño

- **La dirección y sus reglas** están en [`DESIGN.md`](DESIGN.md); los valores, en `src/styles/tokens.css` y
  `motion.css`. Cada par de texto y fondo va en `src/styles/pairs.json` y se prueba su contraste.
- **Atkinson Hyperlegible Next,** una sola familia variable. Solo el subconjunto latino (34 KB), que trae todas las
  letras del curso; queda en la lista de instalación y se ve sin internet.
- **Plano:** `--shadow-card` vale `none`.
- **`base.css` solo conecta las variables nuevas;** el dibujo de cada pantalla llega en la tarea 2.5.

### Tarea 3.2d: el léxico

- **Qué se usa.** Los diccionarios de npm `italian-words-dict`, `italian-verbs-dict` e `italian-adjectives-dict`
  (3.4.0, de desarrollo) y, para lo que no conocen, `simplemma` (`tools/contenido/conocidas.py`, con `uv`). Sirven solo
  para comprobar: no viajan en la app y ninguna forma se copia de ahí a `content/`.
- **Lo que no cubren.** Faltan muchas palabras invariables («sempre», «due», «ecco»): se comprueban en un diccionario en
  línea y se justifican en `content/plan/lexicon-ok.json`. El diccionario de verbos guarda el gerundio de muchos solo
  con pronombre («parlandosi»), y el léxico se lo quita.
- **Sin red en GitHub.** `npm test` no usa el léxico: las formas conjugadas se declaran a mano en `forms` y `newForms`.
- **Crédito.** Esos datos salen de [Morph-it!](https://docs.sslmit.unibo.it/doku.php?id=resources:morph-it), de Marco
  Baroni y Eros Zanchetta, bajo CC BY-SA 2.0 y LGPL.
