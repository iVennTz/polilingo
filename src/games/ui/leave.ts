// Volver de un juego a la sección. Si se entró desde ella se retrocede en el historial, para que «atrás» de Android
// no vuelva a abrir el juego; si no, la sección ocupa esta entrada.
let fromList = false;

export function openedFromList(): void {
  fromList = true;
}

export function leaveGame(replaceWithGames: () => void): void {
  if (!fromList) return replaceWithGames();
  fromList = false;
  history.back();
}
