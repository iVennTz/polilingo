// Corre en el navegador de las pruebas (el Chrome ya instalado). `lexicon` es el léxico del idioma de la respuesta:
// el italiano en sentido es-it, el español en it-es.
import { expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import type { Direction, Exercise } from '../../engine/exercises';
import { ExerciseView } from './ExerciseView';

const write = (prompt: string, accepts: string[], direction: Direction = 'es-it'): Exercise => ({
  kind: 'write',
  id: 'x#1',
  itemId: 'u01-p01',
  direction,
  prompt,
  accepts,
});

test('escribir: una respuesta mala muestra la correcta y avisa wrong', async () => {
  const onDone = vi.fn();
  const screen = await render(
    <ExerciseView exercise={write('Buenos días', ['Buongiorno'])} lexicon={new Set()} onDone={onDone} />,
  );
  await screen.getByRole('textbox').fill('Buonasera');
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await expect.element(screen.getByText('La respuesta es: Buongiorno')).toBeVisible();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  expect(onDone).toHaveBeenCalledWith('wrong', 'Buonasera');
});
test('escribir: tilde faltante avisa y cuenta como casi', async () => {
  const screen = await render(
    <ExerciseView exercise={write('porque', ['perché'])} lexicon={new Set()} onDone={vi.fn()} />,
  );
  await screen.getByRole('textbox').fill('perche');
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await expect.element(screen.getByText('Bien. Ojo con la tilde: perché')).toBeVisible();
});
test('escribir: una consonante doble de menos se marca mal y lo explica', async () => {
  const onDone = vi.fn();
  const screen = await render(
    <ExerciseView exercise={write('la mañana', ['la mattina'])} lexicon={new Set()} onDone={onDone} />,
  );
  await screen.getByRole('textbox').fill('la matina');
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await expect.element(screen.getByText('Ojo con la doble consonante. La respuesta es: la mattina')).toBeVisible();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  expect(onDone).toHaveBeenCalledWith('wrong', 'la matina');
});
test('escribir: la tecla Enter comprueba, solo con algo escrito y una sola vez', async () => {
  const onDone = vi.fn();
  const screen = await render(
    <ExerciseView exercise={write('Buenos días', ['Buongiorno'])} lexicon={new Set()} onDone={onDone} />,
  );
  const field = screen.getByRole('textbox');
  const next = screen.getByRole('button', { name: 'Continuar' });
  for (const nothing of ['', '   ']) {
    await field.fill(nothing);
    await userEvent.type(field, '{Enter}');
    await expect.element(next).not.toBeInTheDocument();
  }
  await field.fill('Buonasera');
  await userEvent.type(field, '{Enter}');
  await expect.element(screen.getByText('La respuesta es: Buongiorno')).toBeVisible();
  expect(document.activeElement).not.toBe(field.element()); // el teclado se cierra, como al tocar "Comprobar"
  await userEvent.type(field, '{Enter}');
  expect(onDone).not.toHaveBeenCalled();
  await next.click();
  expect(onDone).toHaveBeenCalledTimes(1);
  expect(onDone).toHaveBeenCalledWith('wrong', 'Buonasera');
});
test('elegir: la opción correcta da correct', async () => {
  const onDone = vi.fn();
  const screen = await render(
    <ExerciseView
      exercise={{
        kind: 'choose',
        id: 'x#1',
        itemId: 'u01-w01',
        direction: 'it-es',
        prompt: 'ciao',
        options: ['hola', 'pan', 'casa', 'sol'],
        answer: 0,
      }}
      lexicon={new Set()}
      onDone={onDone}
    />,
  );
  await screen.getByRole('button', { name: 'hola' }).click();
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  expect(onDone).toHaveBeenCalledWith('correct', 'hola');
});
test('al comprobar una palabra con género, lo dice', async () => {
  const screen = await render(
    <ExerciseView
      exercise={{
        kind: 'choose',
        id: 'x#1',
        itemId: 'u01-w01',
        direction: 'it-es',
        prompt: 'sorella',
        options: ['pan', 'hermana', 'casa', 'sol'],
        answer: 1,
      }}
      lexicon={new Set()}
      gender="f"
      onDone={vi.fn()}
    />,
  );
  await screen.getByRole('button', { name: 'hermana' }).click();
  await expect.element(screen.getByText('Palabra femenina.')).not.toBeInTheDocument();
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await expect.element(screen.getByText('Palabra femenina.')).toBeVisible();
});
test('comprobar está deshabilitado sin respuesta', async () => {
  const screen = await render(<ExerciseView exercise={write('hola', ['ciao'])} lexicon={new Set()} onDone={vi.fn()} />);
  await expect.element(screen.getByRole('button', { name: 'Comprobar' })).toBeDisabled();
});
test('escribir en español: las tildes no cuentan', async () => {
  const onDone = vi.fn();
  const screen = await render(
    <ExerciseView exercise={write('Come stai?', ['¿Cómo estás?'], 'it-es')} lexicon={new Set()} onDone={onDone} />,
  );
  await screen.getByRole('textbox').fill('como estas');
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await expect.element(screen.getByText('Bien', { exact: true })).toBeVisible(); // en italiano habría avisado de la tilde
  await screen.getByRole('button', { name: 'Continuar' }).click();
  expect(onDone).toHaveBeenCalledWith('correct', 'como estas');
});

// Emparejar, ordenar y completar. Su userAnswer sigue la regla de "Comportamiento"
const pairs = [
  { itemId: 'u01-w01', it: 'ciao', es: 'hola' },
  { itemId: 'u01-w02', it: 'pane', es: 'pan' },
  { itemId: 'u01-w03', it: 'sole', es: 'sol' },
];
const match: Exercise = { kind: 'match', id: 'x#1', pairs };
const order: Exercise = {
  kind: 'order',
  id: 'x#1',
  itemId: 'u01-p01',
  promptEs: 'Mañana voy al mercado',
  tokens: ['vado', 'pane', 'domani', 'mercato', 'al', 'sole'],
  solution: ['domani', 'vado', 'al', 'mercato'],
  accepts: [['vado', 'al', 'mercato', 'domani']],
};
type Rendered = Awaited<ReturnType<typeof render>>;
const tapPair = async (screen: Rendered, it: string, es: string) => {
  await screen.getByTestId('match-it').getByText(it, { exact: true }).click();
  await screen.getByTestId('match-es').getByText(es, { exact: true }).click();
};
const arrange = async (screen: Rendered, words: string[]) => {
  for (const word of words) await screen.getByTestId('order-bank').getByText(word, { exact: true }).click();
};

test('emparejar: con un desacierto sigue siendo correct', async () => {
  const onDone = vi.fn();
  const screen = await render(<ExerciseView exercise={match} lexicon={new Set()} onDone={onDone} />);
  await tapPair(screen, 'ciao', 'pan'); // un desacierto
  for (const p of pairs) await tapPair(screen, p.it, p.es);
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  expect(onDone).toHaveBeenCalledWith('correct', 'ciao = hola; pane = pan; sole = sol'); // el desacierto no forma par
});
test('emparejar: con dos desaciertos es wrong', async () => {
  const onDone = vi.fn();
  const screen = await render(<ExerciseView exercise={match} lexicon={new Set()} onDone={onDone} />);
  await tapPair(screen, 'ciao', 'pan');
  await tapPair(screen, 'ciao', 'pan'); // el mismo par equivocado otra vez: dos desaciertos
  for (const p of pairs) await tapPair(screen, p.it, p.es);
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  expect(onDone).toHaveBeenCalledWith('wrong', 'ciao = hola; pane = pan; sole = sol');
});
test('emparejar: la columna española no sigue el orden de la italiana', async () => {
  const [ciao, pane, sole] = pairs;
  const screen = await render(
    <ExerciseView
      exercise={{ kind: 'match', id: 'x#1', pairs: [sole, ciao, pane] }}
      lexicon={new Set()}
      onDone={vi.fn()}
    />,
  );
  const cards = (column: string) =>
    screen
      .getByTestId(column)
      .getByRole('button')
      .elements()
      .map((card) => card.textContent);
  expect(cards('match-it')).toEqual(['sole', 'ciao', 'pane']); // el orden de pairs
  expect(cards('match-es')).toEqual(['hola', 'pan', 'sol']); // el alfabético
});
test('ordenar: armar la solución da correct', async () => {
  const onDone = vi.fn();
  const screen = await render(<ExerciseView exercise={order} lexicon={new Set()} onDone={onDone} />);
  await arrange(screen, ['domani', 'vado', 'al', 'mercato']);
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await expect.element(screen.getByText('Bien', { exact: true })).toBeVisible();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  expect(onDone).toHaveBeenCalledWith('correct', 'domani vado al mercato');
});
test('ordenar: una variante aceptada también da correct', async () => {
  const onDone = vi.fn();
  const screen = await render(<ExerciseView exercise={order} lexicon={new Set()} onDone={onDone} />);
  await arrange(screen, ['vado', 'al', 'mercato', 'domani']); // no es solution: es la variante de accepts
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await expect.element(screen.getByText('Bien', { exact: true })).toBeVisible();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  expect(onDone).toHaveBeenCalledWith('correct', 'vado al mercato domani');
});
test('ordenar: tocar una palabra puesta la devuelve al banco', async () => {
  const onDone = vi.fn();
  const screen = await render(<ExerciseView exercise={order} lexicon={new Set()} onDone={onDone} />);
  const check = screen.getByRole('button', { name: 'Comprobar' });
  await expect.element(check).toBeDisabled();
  await arrange(screen, ['pane']);
  await expect.element(check).toBeEnabled();
  await screen.getByTestId('order-answer').getByText('pane', { exact: true }).click();
  await expect.element(screen.getByTestId('order-bank').getByText('pane', { exact: true })).toBeVisible();
  await expect.element(check).toBeDisabled();
  await arrange(screen, ['domani', 'vado', 'al', 'mercato']);
  await check.click();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  expect(onDone).toHaveBeenCalledWith('correct', 'domani vado al mercato');
});
test('completar: elegir la palabra correcta da correct', async () => {
  const onDone = vi.fn();
  const fill: Exercise = {
    kind: 'fill',
    id: 'x#1',
    itemId: 'u01-w01',
    before: 'Io',
    after: 'italiano',
    answer: 'parlo',
    options: ['parlo', 'mangio', 'vado', 'sono'],
    es: 'Yo hablo italiano',
  };
  const screen = await render(<ExerciseView exercise={fill} lexicon={new Set()} onDone={onDone} />);
  await screen.getByRole('button', { name: 'parlo' }).click();
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  expect(onDone).toHaveBeenCalledWith('correct', 'parlo');
});

// Propias: la línea que dice qué hacer.
const choose = (direction: Direction): Exercise => ({
  kind: 'choose',
  id: 'x#1',
  itemId: 'u01-w01',
  direction,
  prompt: 'ciao',
  options: ['hola', 'pan', 'casa', 'sol'],
  answer: 0,
});
const INSTRUCTIONS: [string, Exercise][] = [
  ['¿Qué significa?', choose('it-es')],
  ['Elige cómo se dice en italiano', choose('es-it')],
  ['Une las parejas', { kind: 'match', id: 'x#1', pairs: [{ itemId: 'u01-w01', it: 'pane', es: 'pan' }] }],
  [
    'Forma la frase en italiano',
    {
      kind: 'order',
      id: 'x#1',
      itemId: 'u01-p01',
      promptEs: 'Hola',
      tokens: ['ciao'],
      solution: ['ciao'],
      accepts: [],
    },
  ],
  [
    'Completa la frase',
    {
      kind: 'fill',
      id: 'x#1',
      itemId: 'u01-w01',
      before: '',
      after: '!',
      answer: 'ciao',
      options: ['ciao'],
      es: 'Hola',
    },
  ],
  ['Escribe en italiano', write('Buenos días', ['Buongiorno'])],
  ['Escribe en español', write('Buongiorno', ['Buenos días'], 'it-es')],
];

test.each(INSTRUCTIONS)('arriba del ejercicio dice "%s"', async (instruction, exercise) => {
  const screen = await render(<ExerciseView exercise={exercise} lexicon={new Set()} onDone={vi.fn()} />);
  await expect.element(screen.getByText(instruction)).toBeVisible();
  expect(screen.container.firstElementChild!.textContent).toBe(instruction);
});
