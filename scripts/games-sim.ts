// `npm run games:sim`: cuánto gana el jugador automático en cada nivel de combinar tres, y los promedios que usa la
// simulación de la economía (src/engine/economy.test.ts).
import { playLevel } from '../src/games/match/bot';
import { goalTarget, levelFor } from '../src/games/match/levels';

const LEVELS = 60;
const GAMES = 200;
const [MIN, MAX] = [0.5, 0.9];

const failed: number[] = [];
let wins = 0;
let movesUsed = 0;
let doneWhenLost = 0;
for (let n = 1; n <= LEVELS; n += 1) {
  let won = 0;
  // Semillas fijas: la misma tabla en cada corrida.
  for (let game = 0; game < GAMES; game += 1) {
    const played = playLevel(n, n * 1000 + game);
    movesUsed += played.movesUsed;
    if (played.won) {
      won += 1;
      continue;
    }
    const { goals } = levelFor(n);
    doneWhenLost += goals.reduce((sum, goal, i) => sum + played.progress[i] / goalTarget(goal), 0) / goals.length;
  }
  wins += won;
  const rate = won / GAMES;
  const out = rate < MIN || rate > MAX;
  if (out) failed.push(n);
  console.log(
    `nivel ${String(n).padStart(2)}   gana ${String(Math.round(rate * 100)).padStart(3)} %${out ? '  <<' : ''}`,
  );
}

const games = LEVELS * GAMES;
console.log();
console.log(
  `Gana ${((wins / games) * 100).toFixed(1)} % de las partidas y usa ${(movesUsed / games).toFixed(1)} jugadas en promedio.`,
);
console.log(
  `Al perder lleva logrado, en promedio, ${((doneWhenLost / (games - wins)) * 100).toFixed(1)} % de los objetivos.`,
);
if (failed.length > 0) {
  console.error(`Fuera de ${MIN * 100} % a ${MAX * 100} %: niveles ${failed.join(', ')}`);
  process.exitCode = 1;
} else {
  console.log(`Los ${LEVELS} niveles quedan entre ${MIN * 100} % y ${MAX * 100} %.`);
}
