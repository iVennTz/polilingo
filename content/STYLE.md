# Guía de redacción

Para quien escribe o revisa una unidad (`content/units/uNN.json`). El curso es para una persona adulta que habla español y parte de cero. Cada texto tiene que servirle en la vida diaria en Italia: el bar, la oficina, la vecina.

Las palabras, su orden y su lección vienen de `content/plan/syllabus.json` y no se cambian al redactar. Si una no sirve, se avisa. El modelo es `content/units/u01.json`. Los ejemplos de abajo salen de `u01`, de `u02` y de `content/review-log.md`; esas dos unidades son anteriores a esta guía, y por eso algunos de sus textos sirven de ejemplo malo.

## 1. Forma

- 40 palabras, 10 por lección, y 25 frases: 6, 6, 6 y 7.
- El diálogo va en la lección 4: de 6 a 10 líneas y 3 preguntas.
- La nota `n1` va en la lección 1 y la `n2` en la 3. Al menos 3 frases llevan cada `noteId`.
- La frase `pNN` va en la lección de sus palabras.
- La lección 5 es el repaso: `kind: "review"`, con las listas vacías.

**Bueno:** `u01-p19` ("Di dove sei?") está en la lección 4, con su palabra «di dove».
**Malo:** `u02-p03` usaba «mia» en la lección 1, donde «mia» era la respuesta de otro ejercicio. Hubo que pasarla a la 2.

## 2. Ejercicios

- En cada lección, al menos 2 frases traen tal cual, sueltas, dos palabras distintas de esa lección.
- En cada lección, al menos 2 frases tienen tres palabras o más.
- Una frase tiene entre 2 y 10 palabras.
- Una frase usa solo palabras del curso ya presentadas, las de `function-words.json` y los nombres de `names.json`. Ninguna otra.

**Bueno:** "Buonanotte, a domani!" trae tal cual «buonanotte» y «a domani», las dos de su lección.
**Malo:** contar "Sono cilena, e Lei?" por «cileno». La palabra es «cileno» y la frase dice «cilena»: no la trae tal cual.

## 3. Palabras

- Sin artículo y en la forma que más se usa. El género va en `gender`; si sirve para los dos, el reparto dice `mf` y la unidad no lleva `gender`.
- Si el español tiene dos formas, van las dos con coma.
- Si dos palabras del curso comparten traducción, un paréntesis las distingue.
- Los signos de pregunta van en los dos idiomas o en ninguno.

**Bueno:** «molto» → "muy, mucho"; «buonanotte» → "buenas noches (al irse a dormir)".
**Malo:** «molto» → "muy", a secas, o «come stai» → "¿cómo estás?", con signos solo en español. También `nipote` con `gender: "f"`: vale para los dos géneros.

## 4. Formas

- Toda forma distinta del `it` se declara: en `forms`, si la palabra es de la unidad; en `newForms`, si es de otra. Es la conjugación, el plural, el femenino y el participio.
- `wordIds` nombra todas las palabras del curso que la frase usa, también con otra forma y de unidades anteriores.

```json
{ "id": "u01-w32", "it": "cileno", "es": "chileno", "pos": "adj", "forms": ["cilena"] }
```

```json
"newForms": { "u01-w33": ["parlare", "parliamo"] }
```

**Bueno:** "Lei ha figli, signora?" nombra `u02-w02` («figlio»), que declara la forma «figli».
**Malo:** dejar "Lei parla spagnolo?" sin `u01-w33` porque la palabra es «parlo» y no «parla».

## 5. Variantes

Van en `acceptsIt` y `acceptsEs`. La app da por mala toda respuesta que no esté ahí.

**De sentido, hasta 8 por idioma:** otro orden natural, un sinónimo corriente en Chile, un artículo opcional.

**Tres que se escriben siempre y no cuentan en ese tope.** Ningún comando avisa si faltan:

1. **Con el pronombre sujeto.** Si la frase, o una de sus variantes, tiene un verbo conjugado y no dice quién, se agrega la que sí lo dice, en italiano y en español, donde suene natural: "Sono cilena" → "Io sono cilena"; "Soy chilena" → "Yo soy chilena". No con «piove» ni «c'è», ni en fórmulas como «scusi».
2. **Sin el pronombre que no va al comienzo.** Si el pronombre sujeto de un verbo va después de otra cosa, se agrega la variante sin él, en los dos idiomas, donde suene natural: "E tu, dove abiti?" → "E dove abiti?"; "Sí, yo soy chilena" → "Sí, soy chilena".
3. **Con la cifra.** Todo número en palabras se acepta también en cifra, en los dos idiomas: "Son las siete" → "Son las 7". No vale para "un", "una" y "uno" como artículo.

**Mecánicas:** las agrega `npm run content:variants` (quitar el pronombre que abre el texto; "usted" por "Ud." o sin él; "aquí" por "acá"; "chao" por "chau"). Si una queda mal, se borra de las aceptadas y va a `noVariants` con su motivo:

```json
"noVariants": [{ "text": "Gente siete qui.", "reason": "«Gente» no es el verbo: sin «voi» la frase no se entiende." }]
```

- Nunca faltas de ortografía, como "un pò" o "porfavor".
- Si dos frases comparten traducción, cada una acepta la otra.
- **Si cambias el `it` o el `es` de una frase,** borra las variantes, los `noVariants` y las trampas que salían del texto anterior y escríbelos de nuevo desde el corregido.

**Bueno:** "Tu sei Marco?" acepta "Sei Marco?" y "Sei tu Marco?"; "¿Tú eres Marco?" acepta "¿Eres Marco?" y "¿Eres tú Marco?".
**Malo:** "Può ripetere, per favore?" salió sin "Lei può ripetere, per favore?", y la app daba por mala una respuesta correcta. Nadie lo vio hasta la tercera lectura.

## 6. Trampas

Una trampa es el error típico de quien habla español, para explicarlo cuando lo escriba.

- Al menos 5 frases por unidad llevan una, del contraste de su unidad en el reparto (`contrast`).
- `it` es la frase entera con ese único error. `noteEs` dice en una línea por qué, sin reto: "En italiano, a + le se junta: alle".
- Nunca una frase que un italiano aceptaría en el habla corriente.
- Nunca un error que sea solo una tilde: la app ya lo da por "casi".
- No van en frases con un nombre de la familia.

```json
"traps": [{ "it": "Sto cilena, e Lei?", "noteEs": "Para la nacionalidad se usa «essere»: sono cilena." }]
```

**Bueno:** "Buonanote, a domani!", con "«Buonanotte» lleva dos t."
**Malo:** "Io sono cilena, e Lei?", porque el pronombre de más no es un error. O "Lei e molto gentile!", porque solo le falta la tilde.

## 7. Notas de gramática

- Hasta 90 palabras, en español, con 2 o 3 ejemplos.
- Nada falso por simplificar: "en general" o "normalmente" cuando hay excepciones.
- Los ejemplos usan palabras del curso o de las `glosses` de la unidad.

**Bueno:** «En general, mio y mia llevan artículo […]. Con un solo pariente normalmente se quita» (`u02-n1`).
**Malo:** la primera `u01-n2` daba «sto» para todos los estados y llevaba a decir "sto stanca", cuando es "sono stanca". La primera `u01-n1` mandaba tratar de tu a todos los vecinos, y depende de la confianza.

## 8. Registro

- «Lei» en trámites, salud y comercio. «Tu» con familia, amigas y vecinos de confianza.
- «Lei» de cortesía va siempre con mayúscula.
- El español es de Chile, neutro y de "tú": "boleta", "departamento", "auto". Sin modismos que solo entienda un grupo.
- Una frase no mezcla los dos tratos.

**Bueno:** "Scusi, come si chiama?" → "Disculpe, ¿cómo se llama?": usted en los dos idiomas.
**Malo:** "Scusi, come ti chiami?": «scusi» es de usted y «ti chiami», de tú.

## 9. Familia

- Un nombre de la familia aparece solo si la unidad lo permite (`family: true` en el reparto), y con su parentesco.
- A lo más 4 frases por unidad traen un nombre de la familia o una palabra de parentesco, con o sin posesivo ("Ho un figlio", "La nonna è qui"). Lo cuenta `npm run content:family -- --count`.
- «Famiglia», «familia», «i miei» y «dai miei» sin sustantivo no cuentan para ese tope, pero se leen igual.
- Una frase con parentesco, o con una de esas palabras, se lee como dicha por Poli. Así que nunca dice dónde vive alguien, su edad, salud, trabajo o pareja, ni su aspecto físico.
- «Marito» y «moglie» van solo cuando la frase dice que son de un personaje inventado del curso ("il marito di Bruna"), nunca de quien aprende ni de su familia: ni "mio marito" ni "la moglie di mio figlio". Cuentan para el tope de 4.
- Nadie de la familia es `speaker`.

**Bueno:** "Zia Ximena, come stai?": lleva el parentesco y no afirma nada de la vida de nadie.
**Malo:** los diálogos de `u01` y `u02`, donde Poli es `speaker`; desde `u03` lo protagoniza Elena. Tampoco "La nonna è malata": habla de la salud de alguien.

## 10. Personajes

- **Elena,** que aprende italiano, protagoniza los diálogos.
- **Marta** y **Anna,** amigas. **Marco. Bruna,** la vecina. **Carlo** y **Giulia.**
- Los demás van por su oficio, en italiano: "farmacista", "impiegata".
- Sin apellidos, tampoco inventados: el repo es público.

**Bueno:** "La mia amica si chiama Marta."
**Malo:** ponerle nombre y apellido a la empleada de una oficina. Su `speaker` es "impiegata".

## 11. Diálogo

- Suena a conversación, no a lista de vocabulario. Cuenta lo que dice `dialogueEs` en el reparto.
- La respuesta correcta cambia de lugar entre preguntas, y cada pregunta tiene una sola.
- Entre el diálogo y los ejemplos de las notas caben hasta 8 palabras no enseñadas. El redactor las devuelve en su respuesta para `glosses`; no las escribe en el reparto.
- No usa gramática que todavía no se enseña.

**Bueno:** en `u01`, Anna dice "Che bel nome!" porque es lo que se dice al oír un nombre; «bel» y «nome» están en `glosses`. Las respuestas de sus preguntas están en los lugares 2, 1 y 3.
**Malo:** cerrar `u01` con "Piano piano imparerai!": «imparerai» es un futuro, y se enseña en `u31`. O traducir "Sei gentile!" por "¡Eres amable!", un calco: se dice "¡Qué amable!".

## 12. Pauta de la primera revisión: gramática

Lee todo texto italiano: palabras, `forms`, `newForms`, frases, variantes, trampas, diálogo, notas y sus ejemplos. En cada uno mira:

- género, artículos y concordancia;
- conjugación y auxiliar (essere o avere);
- preposiciones, solas y fundidas con el artículo;
- consonantes dobles y tildes;
- posesivos, con y sin artículo.

En las trampas, comprueba dos cosas: que la frase esté mal de verdad y que su explicación sea cierta. En las notas, que la regla no sea falsa por corta.

Un **error** es italiano incorrecto o una explicación falsa. Lo que es correcto y podría sonar mejor es una **sugerencia.**

**Bueno:** anotar como error que `u01-n2` lleva a decir "sto stanca".
**Malo:** marcar como error "mia mamma" porque la tradición prefiere "la mia mamma". Las dos son correctas.

## 13. Pauta de la segunda revisión: sentido

Traduce cada frase al español **sin mirar la traducción** y después compara. En cada texto mira:

- que las dos versiones digan lo mismo, y que suenen naturales en Italia y en Chile;
- la situación y el registro (punto 8);
- variantes que faltan o sobran (punto 5), en los dos idiomas. En especial, la que lleva el pronombre sujeto, la que lo quita cuando no va al comienzo y la que lleva la cifra;
- alternativas de un ejercicio que también serían correctas;
- que cada pregunta del diálogo tenga una sola respuesta;
- que ningún personaje lleve apellido, tampoco uno inventado;
- que cumpla el punto 9 todo texto con un nombre de la familia, con una palabra de parentesco, con o sin posesivo ("Ho un figlio", "La nonna è malata", "i miei due nipoti"), o con «famiglia», «familia», «i miei» o «dai miei» sin sustantivo.

**Bueno:** notar que «nipote» también es "nieta", y que `u02-p09` tiene que aceptar "Claudia es mi nieta".
**Malo:** dar por buena una frase porque la traducción "se entiende". "¡Eres amable!" se entendía, y no es lo que se dice en Chile.
