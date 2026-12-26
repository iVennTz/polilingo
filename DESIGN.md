---
name: Polilingo
description: Pizarra y cal; el color solo aparece para decir "toca aquí" o "esto pasó".
colors:
  mar: '#0c4e84'
  persiana: '#24694a'
  ocre: '#dda63a'
  terracota: '#a8402a'
  rosa: '#eeb0a8'
  bg: '#eef1f0'
  surface: '#ffffff'
  text: '#1b2427'
  muted: '#536063'
  line: '#c6cfcd'
  control: '#748287'
  recess: '#dfe5e3'
  slot: '#b7c2c0'
  primary: '#0c4e84'
  primary-pressed: '#083a64'
  on-primary: '#ffffff'
  ok: '#24694a'
  warn: '#7a5200'
  bad: '#a8402a'
  ok-soft: '#e3f0e8'
  warn-soft: '#fbf0d6'
  bad-soft: '#fae8e1'
typography:
  display:
    fontFamily: 'Atkinson Hyperlegible Next Variable, system-ui, sans-serif'
    fontSize: '1.875rem'
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: '-0.015em'
  headline:
    fontFamily: 'Atkinson Hyperlegible Next Variable, system-ui, sans-serif'
    fontSize: '1.75rem'
    fontWeight: 750
    lineHeight: 1.15
    letterSpacing: '-0.015em'
  action:
    fontFamily: 'Atkinson Hyperlegible Next Variable, system-ui, sans-serif'
    fontSize: '1.25rem'
    fontWeight: 700
    lineHeight: 1.2
  title:
    fontFamily: 'Atkinson Hyperlegible Next Variable, system-ui, sans-serif'
    fontSize: '1.375rem'
    fontWeight: 700
    lineHeight: 1.2
  body:
    fontFamily: 'Atkinson Hyperlegible Next Variable, system-ui, sans-serif'
    fontSize: '1.125rem'
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: 'Atkinson Hyperlegible Next Variable, system-ui, sans-serif'
    fontSize: '1rem'
    fontWeight: 400
    lineHeight: 1.2
rounded:
  vano: '5px'
  control: '8px'
  pill: '999px'
spacing:
  '1': '0.25rem'
  '2': '0.5rem'
  '3': '0.75rem'
  '4': '1rem'
  '5': '1.5rem'
  '6': '2rem'
  side: '16px'
components:
  button:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.text}'
    rounded: '{rounded.control}'
    height: '48px'
    padding: '0.5rem 1rem'
  button-primary:
    backgroundColor: '{colors.primary}'
    textColor: '{colors.on-primary}'
    rounded: '{rounded.control}'
    height: '3.5rem'
    padding: '0.5rem 1rem'
  button-primary-active:
    backgroundColor: '{colors.primary-pressed}'
  lesson-done:
    backgroundColor: '{colors.ok}'
    textColor: '{colors.surface}'
    rounded: '{rounded.vano}'
  lesson-open:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.primary}'
    rounded: '{rounded.vano}'
  lesson-locked:
    backgroundColor: '{colors.recess}'
    textColor: '{colors.muted}'
    rounded: '{rounded.vano}'
  answer:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.text}'
    rounded: '{rounded.control}'
    height: '3.5rem'
  feedback-wrong:
    backgroundColor: '{colors.bad-soft}'
    textColor: '{colors.text}'
---

# Design System: Polilingo

## Overview

**Creative North Star: "La pared de cal"**

La pantalla es pizarra y cal. El color no decora: aparece para decir "toca aquí" o "esto pasó", y por eso lo que hay
que tocar se ve de inmediato. Se siente como una app de sistema del teléfono, sobria y adulta, con un rumbo propio
tomado de las fachadas ligures sin ponerlo como postal.

El gesto propio son los **vanos**: cada lección y cada ejercicio es un hueco alto en la pared. El avance los llena en
tinta y, al terminar, se pintan de verde persiana. La acción principal está siempre abajo, bajo el pulgar.

**Key Characteristics:**

- Cinco colores, cinco oficios; el resto son neutros fríos.
- Una sola familia tipográfica, muy legible, con jerarquía por tamaño y peso.
- Plano: tono y filete, sin sombras.
- Una cosa por pantalla.

## Colors

Neutros fríos de pizarra y cal, y cinco colores de fachada que trabajan.

Cada combinación de texto y fondo que usa la app está en [`src/styles/pairs.json`](src/styles/pairs.json), y las
pruebas miden su contraste. Una combinación nueva se agrega ahí antes de usarla.

### Primary

- **Azul mar** (`#0c4e84`, apretado `#083a64`): la acción principal y la lección que se abre.

### Secondary

- **Verde persiana** (`#24694a`, suave `#e3f0e8`): hecho, bien.

### Tertiary

- **Terracota** (`#a8402a`, suave `#fae8e1`): la respuesta corregida.
- **Ocre** (`#dda63a`, suave `#fbf0d6`; como texto `#7a5200`): casi.
- **Rosa** (`#eeb0a8`): la meta del día cumplida. Es también el pañuelo de Poli: el único de los cinco que no actúa ni
  corrige, así que el retrato no compite con el botón ni con la corrección.

### Neutral

- **Fondo** (`#eef1f0`) y **superficie** (`#ffffff`).
- **Tinta** (`#1b2427`) y **tinta suave** (`#536063`).
- **Filete** (`#c6cfcd`): solo separa. **Borde de control** (`#748287`): 3:1 o más, también sobre el vano cerrado, para lo que se toca.
- **Vano cerrado** (`#dfe5e3`): lo que aún no se abre, lo apretado y el fondo del retrato. **Vano sin llenar**
  (`#b7c2c0`).

### Named Rules

**La regla del color con oficio.** Si un color no dice "toca aquí" o "esto pasó", no va. La barra de abajo y el avance
de la lección son neutros: dónde se está y cuánto falta todavía no son estados.

**La regla de la doble señal.** Todo estado lleva además un signo o una palabra: nada depende del color.

## Typography

**Display Font:** Atkinson Hyperlegible Next Variable (con `system-ui`)
**Body Font:** la misma

**Character:** hecha para leerse: separa I, l y 1, y las tildes se ven. Trae el cero con raya.

### Hierarchy

- **Display** (700, `1.875rem`, 1.15): el enunciado del ejercicio.
- **Headline** (750, `1.75rem`, 1.15): el título de la pantalla.
- **Expected** (750, `1.5rem`, 1.2): la respuesta correcta.
- **Title** (700, `1.375rem`, 1.2): la unidad, el puntaje y la racha del resultado, la carta de bienvenida.
- **Action** (700, `1.25rem`, 1.2, `--size-action`): el botón principal y la pregunta de un diálogo.
- **Body** (400, `1.125rem`, 1.45 con `--leading-body`): todo lo demás.
- **Label** (400 a 700, `1rem`, 1.2): quién habla en un diálogo y la versión. Es el piso. Lo que se toca no baja de
  `1.0625rem`: la barra de abajo y las fichas de emparejar.

### Named Rules

**La regla del rem.** Todo tamaño de letra va en `rem` y ninguno baja de `1rem`: la app crece con la letra del teléfono.

**La regla de lo escrito y lo correcto.** Al corregir, la respuesta correcta va primero, junto a «La respuesta es:», en
grueso (750) y con `--size-expected`. En los ejercicios de escribir, debajo va lo escrito, del mismo tamaño, delgado (400)
y siempre con su rótulo, «Escribiste:»: sin él se leía como si fuera la respuesta. Con la letra al doble va solo lo
correcto, que si no quedaba fuera de la hoja.

## Layout

Una columna de hasta `34rem`, con `16px` a los lados y la escala de espacio en `rem` (`--space-1` a `--space-6`). La
pantalla ocupa el alto visible: el contenido arriba y el pie fijo abajo, con la acción principal a lo ancho; en Aprender
y en Yo, debajo va la barra de secciones. Las lecciones de una unidad son cinco vanos en una fila.

Con letra grande (menos de `17rem` de ancho útil) el pie deja de flotar para no tapar nada, los botones se apilan, la
barra pasa a dos columnas sin íconos y el retrato se achica. Con la pantalla baja, el retrato se achica antes que la
letra. Lo que se toca mide `48px` o más; la acción principal, `3.5rem`.

El pie tampoco flota donde taparía lo que hay que usar: con la pantalla de `520px` de alto o menos (el teclado abierto),
en el diálogo y en «escucha y repite». Si todo cabe, queda abajo igual; si no, va después del contenido. En Aprender,
cuando no flota, va arriba: al final quedaría después de todas las unidades.

## Elevation & Depth

Sin sombras: `--shadow-card` vale `none` para que nadie invente una. La hondura la dan el tono (fondo, superficie, vano
cerrado), un filete de `1px` sobre el pie y el área teñida de la hoja de corrección.

**La regla del área teñida.** Un estado tiñe un área entera, no un filete de color al costado.

## Shapes

Radio chico: `8px` en controles y hojas (`--radius`), `5px` en vanos y marcas (`--radius-vano`). Los vanos son más altos que anchos. Bordes de `1px`;
`2px` en el campo de escribir y en la lección que se abre. Íconos dibujados de `24px`, trazo de `1.9` y puntas
redondas; el activo de la barra va relleno.

## Components

### Buttons

- **Principal:** azul mar, letra blanca de `1.25rem` en 700, alto `3.5rem`, a lo ancho. Apretado, `#083a64`.
- **Secundario:** superficie con borde de control, 600, alto `48px`. Apretado, vano cerrado.
- **Deshabilitado:** vano cerrado, sin borde y tinta suave: plano, y lo escrito se sigue leyendo.
- **Interruptor:** píldora (`--radius-pill`); encendido, azul mar y el pulgar a la derecha.
- **Aviso:** área de vano cerrado con un signo, sin borde: no parece tarjeta ni botón.
- **Diálogo:** lo que no pierde nada (cancelar) va relleno; lo que confirma, con borde.
- **"Esto está mal":** solo texto subrayado.
- **Foco:** anillo de `3px` en tinta, separado `3px`.

### Vanos de lección

- **Hecha:** persiana, número y visto en blanco.
- **Se abre:** superficie, borde y número en azul mar, más grande.
- **Cerrada:** vano cerrado, número en tinta suave y candado.

### Avance del ejercicio

Un vano por ejercicio, en tinta sobre vano sin llenar, con el texto "N de M" al lado. En el resultado, los mismos vanos
se pintan de persiana.

### Opciones y fichas

- **Opciones:** a lo ancho, una bajo la otra, texto a la izquierda, `3.5rem` de alto. La elegida lleva borde doble azul
  mar. Ya corregido, la correcta lleva borde verde y visto; la elegida por error, borde terracota y cruz. El resto queda
  apagado.
- **Emparejar:** dos columnas iguales, letra de `1.0625rem`; la palabra larga no se parte. Las que no eran pareja
  llevan un anillo cortado, además del color.
- **Ordenar:** fichas que suben a un renglón con filete de control.

### Nota de gramática

El texto se muestra en párrafos de frases enteras, de unas 170 letras como máximo, sin cambiarlo; debajo, los ejemplos
entre filetes.

### Campo de escribir

Al traducir por escrito, Poli (`96px`, neutral) acompaña la frase. Es un adorno: si la frase no cabe al lado, baja
debajo; con la letra muy grande o la pantalla baja, se esconde.

Un `textarea` que crece con lo escrito, borde de control de `2px`, alto `3.5rem` y letra de `--size-action`. La respuesta
es de una línea: Enter corrige. Corregido con error, borde terracota.

### Oír, hablar y diálogo

- **Escuchar otra vez:** borde y letra azul mar, con parlante; «Más lento», secundario. En la misma fila solo si ninguno
  parte su texto.
- **Grabarse y oírse:** dos columnas fijas, para que un botón no se mueva cuando cambia el texto del otro. Tocar dos
  veces seguidas «Grabarme» no corta la grabación.
- **Diálogo escrito:** cada línea en una hoja con filete. Quién habla se ve por su nombre y por el lado, no por un color.

### Pie del ejercicio

La acción principal a lo ancho, pegada abajo. Lo que no hace avanzar («Ahora no puedo hablar», «Esto está mal») va
debajo, como texto subrayado.

### Hoja de corrección

Sube desde abajo y tiñe su área: persiana suave, ocre suave, terracota suave o vano cerrado (saltado). La frase de
estado parte con una marca cuadrada con su signo y la respuesta correcta queda en su propia línea; Poli, de `56px`, a la
derecha, y con la letra muy grande, debajo. Con error, Poli está neutral: un guiño o un pulgar arriba junto a la cruz
parecen celebrarlo. En emparejar, un par por línea, el italiano en negrita. Al aparecer la hoja, el foco va a
«Continuar». Solo se desplaza el cuerpo (la hoja no pasa del 75 % del alto): «Continuar»
y «Esto está mal» quedan a la vista, en el mismo orden en pantalla y en el foco. El segundo toque de un doble toque no
se la salta.

### Resultado

Poli de `160px` a la izquierda (`120px` con la pantalla baja, `96px` con la letra muy grande), el título, los vanos de la sesión ya pintados de persiana, los aciertos y la racha en
Title; puntos y movimientos, en tinta suave entre filetes. La meta del día, en una franja rosa con su visto. Con pocos
aciertos el tono es el mismo.

### Barra de abajo

Neutra: tinta suave; la sección actual, en tinta, en negrita y con el ícono relleno.

### Poli, el retrato

Busto en tinta y grises sobre vano cerrado, con el pañuelo rosa. Cuadrado, encuadre fijo, como una foto en la pared:
pelo y pañuelo no cambian; cambian cejas, ojos, boca y, si hace falta, una mano. Persona adulta y serena.

### Ícono de la app

El retrato de Poli contenta en un círculo de vano cerrado sobre azul mar (`scripts/icons.mjs`). El enmascarable guarda
el retrato dentro del círculo central del 80 %.

## Movimiento

Todo en `src/styles/motion.css`. Solo opacidad, `scale` y `translate` en vertical; nada se repite, nada pasa de 600 ms y
lo que entra responde desde el primer cuadro.

- **Apretar:** el botón baja a `0,97` en `--dur-fast`.
- **Entradas:** la pantalla (8 px), el ejercicio (16 px) y la hoja (24 px), con opacidad en `--dur-base`.
- **Poli en la hoja:** con un resorte corto si está bien; con error solo aparece, nunca una sacudida.
- **Resultado:** cuatro grupos en orden, separados por `--stagger`; los vanos se pintan de izquierda a derecha.
- **Movimiento reducido:** solo fundidos, de `--dur-fast` como máximo.

## Do's and Don'ts

### Do:

- **Do** reservar el color para la acción y los estados.
- **Do** dejar la acción principal abajo, en el mismo lugar en cada pantalla.
- **Do** escribir las letras en `rem` y medir el contraste de cada par nuevo.
- **Do** tomar duraciones y curvas de `src/styles/motion.css`; con movimiento reducido, nada se desplaza.

### Don't:

- **Don't** usar nada de Duolingo: ni búho, ni su verde, ni su letra redondeada, ni sus personajes.
- **Don't** usar emojis, letra manuscrita ni ánimos vacíos.
- **Don't** simular materiales (madera, papel, azulejo de fondo) ni poner escenas ilustradas de fondo.
- **Don't** pintar el fondo entero de un color de fachada, usar degradados ni filetes de color al costado.
- **Don't** agregar sombras.

## Dirección de arte 3D

La Casa es donde se gana color: la interfaz sigue en pizarra y cal, y cada cosa que se instala trae el suyo. Se ve como
una maqueta limpia: un rincón en corte (dos muros y el piso) mirado desde arriba, en ángulo fijo.

| Material | Colores                                                                                                           |
| -------- | ----------------------------------------------------------------------------------------------------------------- |
| Muros    | cal `#f5f7f6` (el de partida), sombra `#dde3e2`; para pintar: rosa `#e3a79d`, ocre `#d6a04a`, terracota `#b4573f` |
| Pisos    | baldosa clara `#c3cdcb`, pizarra `#5f6d72`, barro cocido `#b2664a`                                                |
| Madera   | castaño claro `#b89268`, nogal `#7c5c43`                                                                          |
| Tela     | lino `#e6e1d8`, azul apagado `#3b6c92`, verde apagado `#3f7a5e`, rosa `#e7b6ae`                                   |
| Metal    | hierro `#3a4448`, latón `#b28a3e`                                                                                 |
| Plantas  | hoja `#4f7a45`, hoja oscura `#35573a`, fruto de limonero `#e0c043`, maceta `#b35d42`                              |

- **Luz:** un sol direccional desde arriba a la izquierda, a unos 40°, tibio (`#fff1dc`, cerca de 5.000 K), con un
  relleno de cielo frío (`#dbe7ee`) y rebote de piso (`#b9ada0`). No cambia con la hora.
- **Detalle:** volúmenes simples, pocas caras, color liso sin fotos ni vetas, materiales mates. Un mueble se reconoce
  por la silueta a tamaño de teléfono.
- **Bordes y sombras:** aristas con un bisel mínimo, sin contorno dibujado; una sola sombra suave y corta bajo cada
  objeto, nunca negra.
- **Qué no se hace:** nada brillante ni de plástico, personajes que caminen, postales (mar, botes, motos), texto dentro
  de la escena, partículas, modo noche ni cámara que gire sola.

## Piezas de juego

Todas llevan contorno en tinta de `2px` y relleno liso: se distinguen por la silueta aunque se vean en grises.

| Pieza    | Silueta                                 | Color     | Sin color se reconoce por |
| -------- | --------------------------------------- | --------- | ------------------------- |
| Albahaca | dos hojas en punta sobre un tallo corto | `#4f7a45` | la forma en V con tallo   |
| Limón    | óvalo inclinado con las dos puntas      | `#e0b93a` | las puntas                |
| Focaccia | cuadrado de esquinas redondas con hoyos | `#c98f4e` | los hoyos                 |
| Aceituna | óvalo vertical con el carozo fuera      | `#5d5a2b` | el agujero al centro      |
| Azulejo  | rombo con una flor de cuatro pétalos    | `#2f6b99` | es el único en rombo      |
| Concha   | abanico de borde ondulado con estrías   | `#d98f86` | el borde ondulado         |

Nombres de los juegos:

- **`match`: "La despensa".** Tablero de vanos cuadrados en cal; juntar tres iguales. Sin explosiones ni brillos.
- **`hidden`: "Tras la persiana".** Cada letra está detrás de un postigo verde apagado con sus lamas; al acertar, se
  abre. Las palabras van separadas y la pista, arriba. Sin horcas ni castigo dibujado; teclado de teclas de `48px`.
- **`wheel`: "Rosa de los vientos".** Un disco de ocho rumbos en cal y vano cerrado, con filetes finos, el valor en
  letra grande y una aguja fija arriba. El rumbo ganador se pinta de persiana y su premio se dice en texto. Sin colores
  alternados, luces ni casillas de quiebra.

## Celebraciones

Pintar es la celebración: sin confeti, fuegos ni personajes que salten. Ninguna bloquea el botón para seguir, y con
movimiento reducido el estado aparece de una vez, en `--dur-fast` como máximo.

| Caso                   | Intensidad | Qué se mueve                                                         | Cuánto dura                          |
| ---------------------- | ---------- | -------------------------------------------------------------------- | ------------------------------------ |
| Fin de lección         | baja       | los vanos de la sesión se pintan de persiana, de izquierda a derecha | `--dur-slow` + 3 `--stagger`, ≤0,6 s |
| Meta diaria            | baja       | aparece la franja rosa con su visto                                  | `--dur-base`, tras `--dur-wait`      |
| Hito de racha          | media      | el número de la racha llega con resorte y Poli celebra               | `--dur-slow` con `--ease-spring`     |
| Fin de unidad          | media      | sus cinco vanos se pintan en fila y queda el nombre de la unidad     | `--dur-slow` + 4 `--stagger`, ≤0,6 s |
| Fin de etapa del curso | alta       | la pared de la etapa se pinta por filas y la Casa recibe un objeto   | tres tiempos de `--dur-slow`, ≤1,5 s |
| Fin del curso          | alta       | todos los vanos se pintan en una ola, la franja rosa y Poli celebra  | una sola vez, ≤2,4 s                 |
