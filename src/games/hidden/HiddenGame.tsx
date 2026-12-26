// Tras la persiana: la palabra o frase está detrás de postigos; cada letra acertada abre los suyos. La pista, que es su
// traducción, va arriba. Sin horcas ni castigo dibujado.
import { useEffect } from 'react';
import { Button } from '../../app/components/Button';
import { Icon } from '../../app/components/Icon';
import { useApp } from '../../app/store';
import { BALANCE } from '../../engine/balance';
import { makeRng } from '../../engine/rng';
import { stripAccents } from '../../engine/normalize';
import { GameHeader } from '../ui/GameHeader';
import { costText, count, GAME_NAMES, movesText } from '../ui/labels';
import { hiddenSeed } from '../ui/luck';
import { useStudy } from '../ui/useStudy';
import { HIDDEN_MAX_MISSES, hiddenReward, masked, pickPuzzle, type HiddenState } from './hidden';

const ALPHABET = Array.from('abcdefghijklmnopqrstuvwxyz');
/** Desde esta cantidad de letras seguidas, los postigos van con letra chica. */
const LONG_WORD = 11;

const isLetter = (char: string) => /\p{L}/u.test(char);

export function HiddenGame() {
  const { state, content, dispatch } = useApp();
  const study = useStudy();
  const { active, solved } = state.games.hidden;
  const playing = active?.status === 'playing';
  const affordable = state.wallet.moves >= BALANCE.hiddenCost;
  const ready = active !== null || pickPuzzle(Object.keys(state.memory), content.units, makeRng(0)) !== null;

  const guess = (letter: string) => dispatch({ type: 'hiddenGuessed', letter });
  const start = () => dispatch({ type: 'hiddenStarted', seed: hiddenSeed(state) });

  // En el computador también vale su teclado.
  useEffect(() => {
    const type = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (/^[a-z]$/i.test(event.key)) dispatch({ type: 'hiddenGuessed', letter: event.key.toLowerCase() });
    };
    if (playing) window.addEventListener('keydown', type);
    return () => window.removeEventListener('keydown', type);
  }, [playing, dispatch]);

  /** Lo que falta para jugar, o null si se puede empezar otra. */
  const missing = !ready ? 'words' : !affordable ? 'moves' : null;

  return (
    <main className="screen hidden-game">
      <GameHeader title={GAME_NAMES.hidden} />
      {active ? (
        <>
          <p className="hint">
            <span>En español</span> <strong>{active.hintEs}</strong>
          </p>
          {active.status === 'lost' ? (
            <p className="solution">
              <span>La respuesta era</span> <strong lang="it">{active.answer}</strong>
            </p>
          ) : (
            <Phrase puzzle={active} />
          )}
          <p className="guess-status" role="status">
            {news(active, solved)}
          </p>
          {playing && (
            <>
              <Misses misses={active.misses} />
              <Keys puzzle={active} onGuess={guess} />
            </>
          )}
          {!playing && (
            <div className="dock">
              {!affordable && <p className="dock-title">Te faltan movimientos para otra frase</p>}
              <div className="actions">
                <Button primary onClick={affordable ? start : study}>
                  {affordable ? `Otra frase (${movesText(BALANCE.hiddenCost)})` : 'Hacer una lección'}
                </Button>
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          <p>{`Adivina una palabra o una frase de tus lecciones, letra por letra. Puedes fallar ${HIDDEN_MAX_MISSES - 1} veces.`}</p>
          {missing === 'words' && <p>Las frases salen de lo que ya viste: termina primero una lección.</p>}
          {missing === 'moves' && <p className="question">Te faltan movimientos</p>}
          {missing !== 'words' && (
            <p className="quiet">{`Cada frase usa ${movesText(BALANCE.hiddenCost)}. Tienes ${state.wallet.moves}.`}</p>
          )}
          <div className="dock">
            <div className="actions">
              <Button primary onClick={missing ? study : start}>
                {missing ? 'Hacer una lección' : 'Empezar'}
              </Button>
            </div>
          </div>
        </>
      )}
    </main>
  );
}

/** Lo que pasó con la última letra, o cómo terminó. Sale de lo guardado: al volver a entrar dice lo mismo. */
function news({ status, guessed, misses, answer }: HiddenState, solved: number): string {
  if (status === 'won') return `La descubriste. Ganaste ${costText(hiddenReward(solved - 1))}.`;
  if (status === 'lost') return 'Se acabaron los intentos. No pierdes nada más.';
  const last = guessed.at(-1);
  if (!last) return 'Elige una letra.';
  const times = Array.from(answer.normalize('NFC')).filter((char) => stripAccents(char.toLowerCase()) === last).length;
  if (times > 0) return `La «${last}» está ${count(times, 'vez', 'veces')}.`;
  return `La «${last}» no está. Puedes fallar ${count(HIDDEN_MAX_MISSES - 1 - misses, 'vez', 'veces')} más.`;
}

/** Las palabras separadas, cada una entera en su línea, y cada letra tras su postigo. */
function Phrase({ puzzle }: { puzzle: HiddenState }) {
  const words = masked(puzzle).split(' ');
  const answer = puzzle.answer.normalize('NFC').split(' ');
  const longest = Math.max(...answer.map((word) => Array.from(word).length));
  const letters = Array.from(puzzle.answer.normalize('NFC')).filter(isLetter).length;
  const spoken = words
    .map((word) =>
      Array.from(word)
        .flatMap((char) => (char === '_' ? ['oculta'] : isLetter(char) ? [char] : []))
        .join(', '),
    )
    .join('; ');
  const style: React.CSSProperties & Record<'--longest', number> = { '--longest': longest };

  return (
    <>
      <p className="sr-only">{`Frase de ${letters} letras: ${spoken}.`}</p>
      <div
        className={longest >= LONG_WORD ? 'phrase phrase-long' : 'phrase'}
        style={style}
        lang="it"
        aria-hidden="true"
      >
        {words.map((word, i) => (
          <span key={i} className="word">
            {Array.from(word, (char, k) =>
              char === '_' ? (
                <span key={k} className="tile shutter" />
              ) : isLetter(char) ? (
                <span key={k} className="tile">
                  {char}
                </span>
              ) : (
                <span key={k} className="sign">
                  {char}
                </span>
              ),
            )}
          </span>
        ))}
      </div>
    </>
  );
}

/** Los errores, dichos y contados: un vano por intento. */
function Misses({ misses }: { misses: number }) {
  return (
    <div className="misses">
      <p>{`Errores: ${misses} de ${HIDDEN_MAX_MISSES}`}</p>
      <span aria-hidden="true">
        {Array.from({ length: HIDDEN_MAX_MISSES }, (_, i) => (
          <span key={i} className={i < misses ? 'miss' : undefined} />
        ))}
      </span>
    </div>
  );
}

function Keys({ puzzle, onGuess }: { puzzle: HiddenState; onGuess: (letter: string) => void }) {
  const hits = new Set(Array.from(puzzle.answer.normalize('NFC'), (char) => stripAccents(char.toLowerCase())));
  return (
    <div className="keys" role="group" aria-label="Letras">
      {ALPHABET.map((letter) => {
        const used = puzzle.guessed.includes(letter);
        const hit = used && hits.has(letter);
        return (
          <Button
            key={letter}
            className={used ? `key key-${hit ? 'hit' : 'miss'}` : 'key'}
            disabled={used}
            aria-label={used ? `${letter}, ${hit ? 'acertada' : 'no está'}` : letter}
            onClick={() => onGuess(letter)}
          >
            {letter}
            {hit && <Icon name="check" />}
          </Button>
        );
      })}
    </div>
  );
}
