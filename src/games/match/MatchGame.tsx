// La despensa: juntar tres piezas iguales. La jugada se guarda apenas se hace; lo que se ve después son sus pasos, y
// al terminar queda a la vista el tablero guardado. Cerrar la app a mitad no pierde ni cobra nada de nuevo.
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../app/components/Button';
import { Icon } from '../../app/components/Icon';
import { useApp } from '../../app/store';
import { BALANCE } from '../../engine/balance';
import { GameHeader } from '../ui/GameHeader';
import { costText, GAME_NAMES } from '../ui/labels';
import { matchSeed } from '../ui/luck';
import { reducedMotion } from '../ui/motion';
import { useStudy } from '../ui/useStudy';
import type { Board, Cell, Pos } from './board';
import { goalTarget, playSwap, quizReward, type SavedLevel } from './levels';
import { PIECE_NAMES, PieceIcon, SPECIAL_NAMES } from './Pieces';
import { backFrames, swapFrames, type Frame } from './playback';

/** Cuánto hay que arrastrar para que cuente como deslizar. */
const SWIPE_PX = 16;
const ARROWS: Record<string, Pos> = {
  ArrowLeft: { col: -1, row: 0 },
  ArrowRight: { col: 1, row: 0 },
  ArrowUp: { col: 0, row: -1 },
  ArrowDown: { col: 0, row: 1 },
};

/** La jugada que se está mostrando. `view` es la partida tal como quedó: el nivel puede ya haber terminado. */
interface Playing {
  frames: Frame[];
  at: number;
  view: SavedLevel;
}

export function MatchGame() {
  const { state, dispatch } = useApp();
  const { match } = state.games;
  const [playing, setPlaying] = useState<Playing | null>(null);
  const [message, setMessage] = useState('');
  const study = useStudy();

  // Sin partida, pregunta ni resultado que mostrar, el nivel empieza solo: es gratis.
  const idle = !match.active && !match.quiz && !match.last;
  useEffect(() => {
    if (idle) dispatch({ type: 'matchStarted', seed: matchSeed(state) });
  }, [idle, state, dispatch]);

  useEffect(() => {
    const next = () =>
      setPlaying(playing && playing.at + 1 < playing.frames.length ? { ...playing, at: playing.at + 1 } : null);
    const timer = playing ? setTimeout(next, playing.frames[playing.at].ms) : undefined;
    return () => clearTimeout(timer);
  }, [playing]);

  const view = playing?.view ?? match.active;
  const outOfMoves = state.wallet.moves < BALANCE.swapCost;

  function attempt(a: Pos, b: Pos) {
    const saved = match.active;
    if (!saved || playing || outOfMoves) return;
    const { saved: next, result } = playSwap(saved, a, b);
    const animate = !reducedMotion();
    if (!result.valid) {
      setMessage('Ahí no se juntan tres. Prueba otras dos.');
      if (animate) setPlaying({ frames: backFrames(saved.board, a, b), at: 0, view: saved });
      return;
    }
    dispatch({ type: 'matchSwapped', a, b });
    const gone = Object.values(result.cleared).reduce((sum, n) => sum + n, 0);
    setMessage(result.reshuffled ? 'No quedaban jugadas: el tablero se mezcló.' : `Juntaste ${gone} piezas.`);
    if (animate) setPlaying({ frames: swapFrames(saved.board, a, b, result), at: 0, view: next });
  }

  return (
    <main className="screen match-game">
      <GameHeader title={GAME_NAMES.match} detail={view ? `Nivel ${view.level.id}` : undefined} />
      {view ? (
        <>
          <Targets saved={view} />
          <Grid
            board={view.board}
            frame={playing?.frames[playing.at]}
            frameId={playing?.at}
            locked={outOfMoves}
            onSwap={attempt}
          />
          <p className="board-status" role="status">
            {message || 'Toca dos piezas vecinas o desliza una.'}
          </p>
          <p className="quiet">{`Tus movimientos: ${state.wallet.moves}`}</p>
          {outOfMoves && !playing && (
            <div className="dock">
              <p className="dock-title">Te quedaste sin movimientos</p>
              <div className="actions">
                <Button primary onClick={study}>
                  Hacer una lección
                </Button>
              </div>
            </div>
          )}
        </>
      ) : (
        <Outcome onNext={() => setMessage('')} />
      )}
    </main>
  );
}

/** Lo que hay que juntar y las jugadas que quedan en el nivel. */
function Targets({ saved: { level, progress, movesLeft } }: { saved: SavedLevel }) {
  return (
    <div className="targets">
      <ul aria-label="Objetivos">
        {level.goals.map((goal, i) => (
          <li key={i}>
            {goal.kind === 'collect' && (
              <>
                <PieceIcon piece={goal.piece} />
                <span className="sr-only">{`${PIECE_NAMES[goal.piece]}: `}</span>
              </>
            )}
            <span>{`${progress[i]} de ${goalTarget(goal)}${goal.kind === 'score' ? ' puntos' : ''}`}</span>
            {progress[i] >= goalTarget(goal) && (
              <>
                <Icon name="check" />
                <span className="sr-only">, listo</span>
              </>
            )}
          </li>
        ))}
      </ul>
      <p>{`Jugadas: ${movesLeft}`}</p>
    </div>
  );
}

function cellName(cell: Cell | null, { col, row }: Pos): string {
  const where = `fila ${row + 1}, columna ${col + 1}`;
  if (!cell) return where;
  if (cell.special === 'wild') return `Frasco comodín, ${where}`;
  const special = cell.special ? `, ${SPECIAL_NAMES[cell.special]}` : '';
  return `${PIECE_NAMES[cell.piece]}${special}, ${where}`;
}

function Grid({
  board,
  frame,
  frameId,
  locked,
  onSwap,
}: {
  board: Board;
  frame?: Frame; // el cuadro que se está mostrando; sin él, el tablero está quieto
  frameId?: number;
  locked: boolean; // sin movimientos
  onSwap: (a: Pos, b: Pos) => void;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const [focus, setFocus] = useState(0);
  const press = useRef<{ index: number; x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const grid = useRef<HTMLDivElement>(null);
  const cells = frame?.cells ?? board.cells;
  const posOf = (i: number): Pos => ({ col: i % board.cols, row: Math.floor(i / board.cols) });
  const inside = ({ col, row }: Pos) => col >= 0 && col < board.cols && row >= 0 && row < board.rows;
  const busy = frame !== undefined;

  function swap(a: number, b: Pos) {
    setSelected(null);
    onSwap(posOf(a), b);
  }

  function tap(i: number) {
    if (busy || locked) return;
    if (selected === null || selected === i) return setSelected(selected === i ? null : i);
    const [a, b] = [posOf(selected), posOf(i)];
    if (Math.abs(a.col - b.col) + Math.abs(a.row - b.row) === 1) return swap(selected, b);
    setSelected(i);
  }

  function drag(event: React.PointerEvent) {
    const start = press.current;
    if (!start || busy || locked) return;
    const [dx, dy] = [event.clientX - start.x, event.clientY - start.y];
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_PX) return;
    press.current = null;
    swiped.current = true;
    const from = posOf(start.index);
    const to =
      Math.abs(dx) > Math.abs(dy)
        ? { col: from.col + Math.sign(dx), row: from.row }
        : { col: from.col, row: from.row + Math.sign(dy) };
    if (inside(to)) swap(start.index, to);
  }

  function arrow(event: React.KeyboardEvent, i: number) {
    if (event.key === 'Escape') return setSelected(null);
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    const from = posOf(i);
    const to = { col: from.col + step.col, row: from.row + step.row };
    const next = inside(to) ? grid.current?.children[to.row * board.cols + to.col] : undefined;
    if (next instanceof HTMLElement) next.focus();
  }

  const style: React.CSSProperties & Record<'--cols' | '--step', string | number> = {
    '--cols': board.cols,
    '--step': `${frame?.ms ?? 0}ms`,
  };

  return (
    <div ref={grid} className="board" role="group" aria-label="Tablero" data-busy={busy} style={style}>
      {cells.map((cell, i) => {
        const from = frame?.from.get(i);
        const motion = frame?.gone.has(i)
          ? 'piece-gone'
          : from
            ? `piece-${frame?.kind === 'fall' ? 'fall' : 'swap'}`
            : frame?.born.has(i)
              ? 'piece-born'
              : '';
        const offset: React.CSSProperties & Record<'--dx' | '--dy', number> = {
          '--dx': from?.[0] ?? 0,
          '--dy': from?.[1] ?? 0,
        };
        return (
          <button
            key={i}
            type="button"
            className="cell"
            aria-label={cellName(cell, posOf(i))}
            aria-pressed={selected === i}
            tabIndex={focus === i ? 0 : -1}
            onFocus={() => setFocus(i)}
            onKeyDown={(event) => arrow(event, i)}
            onPointerDown={(event) => {
              press.current = { index: i, x: event.clientX, y: event.clientY };
              swiped.current = false;
              // Con el mouse, sin esto el arrastre deja de avisar al salir de la casilla.
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={drag}
            onPointerUp={() => (press.current = null)}
            onPointerCancel={() => (press.current = null)}
            onClick={(event) => {
              // El clic que cierra un arrastre no es un toque. El del teclado (`detail` 0) siempre vale.
              if (swiped.current && event.detail > 0) return;
              tap(i);
            }}
          >
            {cell && (
              // La llave cambia con el cuadro solo en lo que se mueve: así su animación parte de nuevo.
              <span key={motion ? `${frameId}` : 'still'} className={`piece ${motion}`} style={offset}>
                <PieceIcon piece={cell.piece} special={cell.special} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** El fin del nivel: cómo resultó, lo ganado y, si se ganó, una pregunta para sumar un poco más. */
function Outcome({ onNext }: { onNext: () => void }) {
  const { state, dispatch } = useApp();
  const { match } = state.games;
  const { last } = match;
  // La pregunta sale del estado al responderla: aquí queda para mostrar la corrección.
  const [answered, setAnswered] = useState<{ quiz: NonNullable<typeof match.quiz>; choice: number } | null>(null);
  const quiz = match.quiz ?? answered?.quiz;
  const right = answered !== null && answered.choice === answered.quiz.answer;

  return (
    <>
      <section className="outcome">
        {last && (
          <>
            <h3>{last.won ? `Nivel ${last.level} ganado` : 'Se acabaron las jugadas'}</h3>
            <p>
              {Object.keys(last.reward).length > 0
                ? `Ganaste ${costText(last.reward)}.`
                : 'Esta vez no alcanzó para materiales.'}
            </p>
          </>
        )}
        {quiz && (
          <>
            <p className="question">
              ¿Qué significa <span lang="it">{`«${quiz.promptIt}»`}</span>?
            </p>
            <ul className="choices options">
              {quiz.options.map((option, i) => {
                const mark = !answered ? '' : i === quiz.answer ? 'right' : i === answered.choice ? 'wrong' : '';
                return (
                  <li key={option}>
                    <Button
                      className={mark && `choice-${mark}`}
                      disabled={answered !== null}
                      aria-pressed={answered?.choice === i}
                      onClick={() => {
                        setAnswered({ quiz, choice: i });
                        dispatch({ type: 'matchAnswered', correct: i === quiz.answer });
                      }}
                    >
                      <span>{option}</span>
                      {mark && <Icon name={mark === 'right' ? 'check' : 'cross'} />}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <p role="status">
          {answered &&
            (right
              ? `Bien: ${costText(quizReward(match.level - 1))} más.`
              : `Significa «${answered.quiz.options[answered.quiz.answer]}». No pierdes nada.`)}
        </p>
      </section>
      {!match.quiz && last && (
        <div className="dock">
          <div className="actions">
            <Button
              primary
              onClick={() => {
                onNext();
                dispatch({ type: 'matchStarted', seed: matchSeed(state) });
              }}
            >
              {last.won ? `Jugar el nivel ${match.level}` : 'Intentar de nuevo'}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
