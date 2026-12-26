// El crédito de la voz con que se generaron los audios. La de Paola pide nombrar a los autores de Hi-Fi TTS (CC BY 4.0).
const CREDITS: Record<string, string> = {
  'it_IT-paola-medium':
    'Voz en italiano: Paola, hecha con Piper a partir de una voz entrenada con Hi-Fi TTS, de Bakhturina, Lavrukhin, Ginsburg y Zhang (CC BY 4.0).',
  if_sara: 'Voz en italiano: Sara, hecha con Kokoro.',
  prueba: 'Audios de prueba.',
};

/** `voice` es la del índice de audios. */
export function voiceCredit(voice: string): string {
  return Object.hasOwn(CREDITS, voice) ? CREDITS[voice] : `Voz en italiano: ${voice}.`;
}
