// La prueba de voz (riesgo A): qué voces tiene el teléfono, cómo suenan, qué entiende el reconocimiento y qué le
// hace el teclado a lo escrito. El resultado se copia como texto.
import { useEffect, useId, useState } from 'react';
import uiAudio from '../../../content/ui-audio.json';
import { spokenMatches } from '../../engine/spoken';
import { listenOnce, sttSupported, type ListenResult } from '../../speech/stt';
import { listVoices, speak, type VoiceInfo } from '../../speech/tts';
import { Button } from '../components/Button';
import { AnswerInput } from '../exercises/Write';

const WRITE_PROMPT = 'Escribe: Buongiorno, come stai?';

/** Lo último que dio el reconocimiento en cada frase. */
type Results = Partial<Record<string, ListenResult>>;

// De una voz no se dice "Sí" ni "No": esas palabras son solo del veredicto.
const voiceText = ({ name, lang, localService }: VoiceInfo) => `${name}, ${lang}, ${localService ? 'local' : 'remota'}`;
const verdict = (alternatives: string[], phrase: string) => (spokenMatches(alternatives, phrase) ? 'Sí' : 'No');
const noResult = ({ reason, detail }: Extract<ListenResult, { ok: false }>) =>
  `Sin resultado: ${reason}${detail ? ` (${detail})` : ''}`;

function reportLine(phrase: string, result: ListenResult | undefined): string {
  if (!result) return `${phrase} | Sin resultado`;
  if (!result.ok) return `${phrase} | ${noResult(result)}`;
  return `${phrase} | ${result.alternatives.join(' / ')} | ${verdict(result.alternatives, phrase)}`;
}

function buildReport(voices: VoiceInfo[], results: Results, written: string): string {
  return [
    'Voces:',
    ...voices.map(voiceText),
    'Frases:',
    ...uiAudio.voiceTest.map((phrase) => reportLine(phrase, results[phrase])),
    `Escrito: ${written}`,
    `userAgent: ${navigator.userAgent}`,
    `sttSupported: ${sttSupported()}`,
    `onLine: ${navigator.onLine}`,
    `fontSize: ${getComputedStyle(document.body).fontSize}`,
  ].join('\n');
}

export function VoiceTest() {
  const [voices, setVoices] = useState<VoiceInfo[]>([]);
  const [results, setResults] = useState<Results>({});
  const [listening, setListening] = useState(false);
  const [playing, setPlaying] = useState(0); // cuántas frases pedidas no han terminado: otra "Oír" corta la anterior
  const [written, setWritten] = useState('');
  const [copy, setCopy] = useState<{ done: true } | { done: false; text: string }>();
  const promptId = useId();

  useEffect(() => {
    const read = () => void listVoices().then(setVoices);
    read();
    // El teléfono puede entregar las voces tarde, o cambiarlas si ella instala una.
    globalThis.speechSynthesis?.addEventListener('voiceschanged', read);
    return () => globalThis.speechSynthesis?.removeEventListener('voiceschanged', read);
  }, []);

  async function hear(phrase: string) {
    setPlaying((count) => count + 1);
    await speak(phrase);
    setPlaying((count) => count - 1);
  }

  async function copyReport() {
    const text = buildReport(voices, results, written);
    try {
      await navigator.clipboard.writeText(text);
      setCopy({ done: true });
    } catch {
      setCopy({ done: false, text });
    }
  }

  async function say(phrase: string) {
    setListening(true);
    // Lo del intento anterior no puede pasar por lo de este.
    setResults((shown) => ({ ...shown, [phrase]: undefined }));
    const result = await listenOnce();
    setResults((shown) => ({ ...shown, [phrase]: result }));
    setListening(false);
  }

  return (
    <main className="screen">
      <ul>
        {/* La lista llega entera de una vez y el teléfono puede repetir nombre e idioma: la posición la distingue. */}
        {voices.map((voice, i) => (
          <li key={`${i} ${voice.name}`}>{voiceText(voice)}</li>
        ))}
      </ul>
      <ul>
        {uiAudio.voiceTest.map((phrase) => {
          const result = results[phrase];
          return (
            <li key={phrase}>
              <p lang="it">{phrase}</p>
              <div className="actions">
                {/* Lo que suena se colaría por el micrófono. */}
                <Button disabled={listening} onClick={() => void hear(phrase)}>
                  Oír
                </Button>
                <Button disabled={listening || playing > 0} onClick={() => void say(phrase)}>
                  Decir
                </Button>
                {result?.ok && (
                  <>
                    {result.alternatives.map((alternative, i) => (
                      <span key={`${i} ${alternative}`} lang="it">
                        {alternative}
                      </span>
                    ))}
                    <span>{verdict(result.alternatives, phrase)}</span>
                  </>
                )}
                {result && !result.ok && <span>{noResult(result)}</span>}
              </div>
            </li>
          );
        })}
      </ul>
      <p id={promptId} className="prompt">
        {WRITE_PROMPT}
      </p>
      <AnswerInput
        aria-labelledby={promptId}
        lang="it"
        value={written}
        onChange={(event) => setWritten(event.target.value)}
      />
      <Button primary className="check" onClick={() => void copyReport()}>
        Copiar resultado
      </Button>
      {copy?.done === true && <p role="status">Copiado</p>}
      {copy?.done === false && (
        <>
          <p role="status">No se pudo copiar. Selecciona el texto de abajo.</p>
          <pre className="report-text">{copy.text}</pre>
        </>
      )}
    </main>
  );
}
