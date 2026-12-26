// Los audios de cada etapa del curso, guardados en el teléfono con Cache Storage para que suenen sin conexión. Los de la
// interfaz (stage 0) no pasan por aquí: los guarda el service worker al instalar, y basta con pedirlos.
import type { AudioIndex } from './audio';

export type StageAudio = 'ready' | 'partial' | 'missing';
export const AUDIO_CACHE = 'polilingo-audio';

const TIMEOUT_MS = 10_000;
const PARALLEL = 4;

// La dirección de un audio es también su clave en la caché.
const address = (file: string) => import.meta.env.BASE_URL + file;

const stageUrls = (stage: number, index: AudioIndex) =>
  Object.values(index.clips)
    .filter((clip) => clip.stage === stage)
    .map((clip) => address(clip.file));

/** null donde no hay almacenamiento: entonces todo suena desde la red. */
async function openCache(): Promise<Cache | null> {
  try {
    return await caches.open(AUDIO_CACHE);
  } catch {
    return null;
  }
}

const savedClip = (cache: Cache, url: string) => cache.match(url).catch(() => undefined);

/**
 * El audio desde la red, o null. Una wifi con página de registro responde 200 con otra cosa: solo vale lo que empieza
 * como un archivo Ogg.
 */
async function fetchClip(url: string): Promise<Blob | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) return null;
    const bytes = await response.arrayBuffer();
    if (new TextDecoder().decode(bytes.slice(0, 4)) !== 'OggS') return null;
    return new Blob([bytes], { type: 'audio/ogg' });
  } catch {
    return null;
  }
}

/** Sin espacio no se guarda, y el audio cuenta como no guardado. */
async function store(cache: Cache, url: string, audio: Blob): Promise<boolean> {
  try {
    await cache.put(url, new Response(audio));
    return true;
  } catch {
    return false;
  }
}

/** Cuánto de la etapa del curso está guardado. Sin audios en el índice no hay nada que esperar: `ready`. */
export async function stageAudioStatus(stage: number, index: AudioIndex): Promise<StageAudio> {
  const urls = stageUrls(stage, index);
  if (urls.length === 0) return 'ready';
  const cache = await openCache();
  if (!cache) return 'missing';
  const saved = (await Promise.all(urls.map((url) => savedClip(cache, url)))).filter(Boolean).length;
  if (saved === urls.length) return 'ready';
  return saved > 0 ? 'partial' : 'missing';
}

// Las bajadas en curso, por etapa del curso.
const downloading = new Map<number, Promise<StageAudio>>();

async function fillStage(
  stage: number,
  index: AudioIndex,
  onProgress?: (done: number, total: number) => void,
): Promise<StageAudio> {
  const cache = await openCache();
  if (!cache) return stageAudioStatus(stage, index);
  const urls = stageUrls(stage, index);
  const saved = await Promise.all(urls.map((url) => savedClip(cache, url)));
  const queue = urls.filter((_, i) => !saved[i]);
  let done = urls.length - queue.length;
  const worker = async () => {
    for (let url = queue.shift(); url && navigator.onLine; url = queue.shift()) {
      const audio = await fetchClip(url);
      if (audio && (await store(cache, url, audio))) onProgress?.(++done, urls.length);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return stageAudioStatus(stage, index);
}

/**
 * Baja lo que falte de la etapa del curso, de a cuatro, y dice cómo quedó. Si ya se está bajando, es la misma bajada. No
 * borra nada: otra pestaña puede estar usando un índice anterior.
 */
export function downloadStage(
  stage: number,
  index: AudioIndex,
  onProgress?: (done: number, total: number) => void,
): Promise<StageAudio> {
  let download = downloading.get(stage);
  if (!download) {
    download = fillStage(stage, index, onProgress).finally(() => downloading.delete(stage));
    downloading.set(stage, download);
  }
  return download;
}

/** Borra lo guardado que el índice ya no nombra. Nunca lanza. */
export async function dropOldClips(index: AudioIndex): Promise<void> {
  try {
    const cache = await caches.open(AUDIO_CACHE);
    // La caché devuelve las direcciones completas.
    const named = new Set(Object.values(index.clips).map(({ file }) => new URL(address(file), location.href).href));
    const old = (await cache.keys()).filter(({ url }) => !named.has(url));
    await Promise.all(old.map((request) => cache.delete(request)));
  } catch {
    // Sin almacenamiento no hay nada que limpiar.
  }
}

/**
 * Desde dónde reproducir el audio: una dirección `blob:` si está en el teléfono, la de red si no, o null si no está
 * grabado. `key` ya es `audioKey(texto)`. Lo que devuelve se suelta con `releaseClip`.
 */
export async function clipUrl(key: string, index: AudioIndex): Promise<string | null> {
  if (!Object.hasOwn(index.clips, key)) return null;
  const { file, stage } = index.clips[key];
  const url = address(file);
  let audio: Blob | null | undefined;
  if (stage === 0) audio = await fetchClip(url);
  else {
    const cache = await openCache();
    audio = cache && (await (await savedClip(cache, url))?.blob());
  }
  return audio ? URL.createObjectURL(audio) : url;
}

export function releaseClip(url: string): void {
  if (url.startsWith('blob:')) URL.revokeObjectURL(url);
}

/** El audio está guardado, o se pudo bajar ahora (y queda guardado, si hay espacio). */
export async function ensureClip(key: string, index: AudioIndex): Promise<boolean> {
  if (!Object.hasOwn(index.clips, key)) return false;
  const { file, stage } = index.clips[key];
  const url = address(file);
  const cache = stage === 0 ? null : await openCache();
  if (cache && (await savedClip(cache, url))) return true;
  const audio = await fetchClip(url);
  if (audio && cache) await store(cache, url, audio);
  return audio !== null;
}
